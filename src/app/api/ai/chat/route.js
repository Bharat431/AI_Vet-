import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { runChat, getSelection } from '@/lib/ai/service';
import { listPetsByOwner, listAppointmentsByOwner, listPrescriptionsByOwner } from '@/lib/data';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asTrimmedString, asEnum, isPlainObject, limitText } from '@/lib/server/validate';

const TASKS = ['triage_notes', 'care_checklist', 'prescription_explainer'];
const PROVIDERS = ['nvidia', 'openrouter', 'groq', 'openai'];

// Only a selected record may come from the client. Pet/appointment/owner context is
// always rebuilt from the database so it cannot be overridden by request payloads.
function sanitizeRecordContext(ctx) {
  if (!isPlainObject(ctx)) return null;
  const out = {};
  const allowed = ['recordType','recordMedication','recordDosage','recordSchedule','recordInstructions','recordVisitSummary','recordStatus','recordDate','recordPrescribedBy','recordClinic'];
  for (const k of allowed) {
    if (ctx[k] !== undefined && ctx[k] !== null && String(ctx[k]).trim() !== '') out[k] = limitText(ctx[k], 4000);
  }
  return Object.keys(out).length ? out : null;
}

async function buildFullContext(user, { selectedPetId, recordContext }) {
  const [pets, appointments, prescriptions] = await Promise.all([
    listPetsByOwner(user.id),
    listAppointmentsByOwner(user.id),
    listPrescriptionsByOwner(user.id),
  ]);
  const ownerName = user.name || 'Pet owner';
  const activePet = pets.find((p) => p.id === selectedPetId) || null;
  const petLines = pets.map((p) => {
    const appts = appointments.filter((a) => a.petId === p.id).slice(0, 8);
    const apptStr = appts.length ? appts.map((a) => `${a.date || 'N/A'} ${a.time || ''} (${a.reason || a.type || 'Visit'}${a.status ? ', ' + a.status : ''})`).join('; ') : 'No appointments recorded';
    return `- ${p.name} | Owner: ${p.ownerName || ownerName} | Category/Species: ${p.category || p.species || 'N/A'} | Breed: ${p.breed || 'N/A'} | Age: ${p.age !== '' && p.age !== undefined ? p.age + ' yr' : 'N/A'} | Weight: ${p.weight !== '' && p.weight !== undefined ? p.weight + ' kg' : 'N/A'} | Allergies/Conditions: ${p.allergies || 'None noted'} | Notes: ${p.notes || 'None'} | Appointments: ${apptStr}`;
  });
  const recordLines = prescriptions.slice(0, 12).map((r) => `- ${r.petName || 'Pet'} | ${r.entryType === 'visit' ? 'Visit/History' : 'Prescription'} | ${r.medication || r.visitSummary || 'Record'} | Date: ${r.date || 'N/A'} | Status: ${r.status || 'N/A'}${r.dosage ? ' | Dosage: '+r.dosage : ''}${r.schedule ? ' | Schedule: '+r.schedule : ''}${r.prescribedBy ? ' | Prescribed by: '+r.prescribedBy : ''}`);
  const apptLines = appointments.slice(0, 20).map((a) => `- ${a.petName || 'Pet'} | Date: ${a.date || 'N/A'} | Time: ${a.time || 'N/A'} | Reason: ${a.reason || a.type || 'Visit'} | Status: ${a.status || 'Scheduled'} | Clinic: ${a.clinic || 'N/A'} | Owner: ${ownerName}`);
  const nextApptForActive = activePet ? appointments.filter((a)=>a.petId===activePet.id).sort((a,b)=>`${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)).find((a)=>a.status !== 'Cancelled') || appointments.filter((a)=>a.petId===activePet.id)[0] : null;

  const context = {
    ownerName,
    allPetsSummary: petLines.join('\n') || 'No pets registered.',
    appointmentsSummary: apptLines.join('\n') || 'No appointments recorded.',
    prescriptionsSummary: recordLines.join('\n') || 'No prescriptions/history records.',
  };
  if (activePet) {
    context.name = activePet.name;
    context.category = activePet.category || activePet.species || '';
    context.species = activePet.species || activePet.category || '';
    context.breed = activePet.breed || '';
    context.age = activePet.age ?? '';
    context.weight = activePet.weight ?? '';
    context.allergies = activePet.allergies || '';
    context.notes = activePet.notes || '';
    context.ownerName = activePet.ownerName || ownerName;
    if (nextApptForActive) {
      context.appointmentDate = nextApptForActive.date || '';
      context.appointmentTime = nextApptForActive.time || '';
      context.appointmentReason = nextApptForActive.reason || nextApptForActive.type || '';
      context.appointmentStatus = nextApptForActive.status || '';
      context.appointmentClinic = nextApptForActive.clinic || '';
      context.appointmentNotes = nextApptForActive.notes || '';
    }
  }
  if (recordContext && typeof recordContext === 'object') {
    Object.assign(context, recordContext);
  }
  return context;
}

/**
 * Chat endpoint used by the AI Assistant UI.
 * Supports pet/record context and returns source/disclaimer metadata so the UI
 * can clearly indicate live vs fallback/rate-limited responses.
 */
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    // Rate limit expensive AI endpoint (per user + IP).
    const ip = getClientIp(request);
    const rl = checkRateLimit(`ai:chat:${user.id}:${ip}`, { limit: 20, windowMs: 10 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'AI rate limit reached. Please wait before trying again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 40 * 1024 });
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const task = asEnum(body.task || 'triage_notes', TASKS, 'triage_notes');
    const provider = body.provider ? asEnum(body.provider, PROVIDERS, null) : undefined;
    const model = asTrimmedString(body.model || body.modelId, { max: 120, allowEmpty: true }) || undefined;
    // Client context is deliberately ignored for pets/records: the server rebuilds it
    // from the persisted database on every request so answers always use live data.
    const recordContext = sanitizeRecordContext(body.recordContext);

    const selectedPetId = asTrimmedString(body.selectedPetId, { max: 80, allowEmpty: true }) || '';
    const trimmed = messages
      .filter((m) => isPlainObject(m) && typeof m.content === 'string' && typeof m.role === 'string')
      .map((m) => ({
        role: ['user', 'assistant'].includes(m.role) ? m.role : 'user',
        content: limitText(m.content, 12000),
      }))
      .filter((m) => m.content.trim().length > 0)
      .slice(-12);

    if (trimmed.length === 0) {
      return NextResponse.json({ error: 'At least one message is required.' }, { status: 400 });
    }

    // Always inject real-time DB records for the signed-in owner.
    const fullContext = await buildFullContext(user, { selectedPetId, recordContext });
    const result = await runChat({ messages: trimmed, task, provider, model, petContext: fullContext, recordContext });
    const active = await getSelection();

    return NextResponse.json({
      ok: true,
      reply: { role: 'assistant', content: result.content },
      meta: {
        provider: result.provider,
        model: result.model,
        task: result.task,
        usage: result.usage || null,
        activeProvider: active.provider,
        activeModel: active.modelId,
        source: result.source || 'live_api',
        disclaimer: result.disclaimer || null,
        reason: result.meta?.reason || null,
        status: result.meta?.status || null,
      },
    });
  } catch (err) {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
    const isRateLimited = status === 429;
    return NextResponse.json(
      {
        error: isRateLimited
          ? 'The AI provider is rate-limited right now. Please wait a moment and try again.'
          : safeErrorMessage(err, 'AI request failed.'),
        code: isRateLimited ? 'rate_limited' : 'ai_error',
      },
      { status }
    );
  }
}
