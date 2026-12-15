import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getSelection, infer } from '@/lib/ai/service';
import { listPetsByOwner, listAppointmentsByOwner, listPrescriptionsByOwner } from '@/lib/data';
import { readJsonBody, getClientIp, safeErrorMessage } from '@/lib/server/http';
import { checkRateLimit, rateLimitError } from '@/lib/server/rateLimit';
import { asTrimmedString, asEnum, isPlainObject, limitText } from '@/lib/server/validate';

const TASKS = ['triage_notes', 'care_checklist', 'prescription_explainer'];
const PROVIDERS = ['nvidia', 'openrouter', 'openai', 'groq'];

function sanitizePetContext(ctx) {
  if (!isPlainObject(ctx)) return null;
  const out = {};
  const allowed = ['ownerName','name','category','species','breed','age','weight','conditions','notes','allergies','appointmentDate','appointmentTime','appointmentReason','appointmentStatus','appointmentClinic','appointmentNotes','appointmentsSummary','allPetsSummary','prescriptionsSummary','recordType','recordMedication','recordDosage','recordSchedule','recordInstructions','recordVisitSummary','recordStatus','recordDate','recordPrescribedBy','recordClinic'];
  for (const k of allowed) {
    if (ctx[k] !== undefined && ctx[k] !== null && String(ctx[k]).trim() !== '') out[k] = limitText(ctx[k], 2500);
  }
  return Object.keys(out).length ? out : null;
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`ai:infer:${user.id}:${ip}`, { limit: 20, windowMs: 10 * 60 * 1000 });
    if (!rl.ok) {
      const e = rateLimitError(rl, 'AI rate limit reached. Please wait before trying again.');
      return NextResponse.json(e.body, { status: e.status, headers: e.headers });
    }

    const body = await readJsonBody(request, { maxBytes: 24 * 1024 });
    const active = await getSelection();

    const provider = asEnum(body.provider || active.provider, PROVIDERS, active.provider);
    const task = asEnum(body.task || active.task, TASKS, 'triage_notes');
    const modelId = asTrimmedString(body.modelId || body.model || active.modelId, { max: 120, allowEmpty: true }) || '';
    const prompt = asTrimmedString(body.prompt, { max: 4000, allowEmpty: false });
    const selectedPetId = asTrimmedString(body.selectedPetId, { max: 80, allowEmpty: true }) || '';

    if (!prompt) return NextResponse.json({ error: 'A prompt is required.' }, { status: 400 });

    const [pets, appointments, prescriptions] = await Promise.all([
      listPetsByOwner(user.id), listAppointmentsByOwner(user.id), listPrescriptionsByOwner(user.id),
    ]);
    const ownerName = user.name || 'Pet owner';
    const activePet = pets.find((p) => p.id === selectedPetId) || null;
    const petContext = {
      ownerName,
      allPetsSummary: pets.map((p) => `- ${p.name} | Owner: ${p.ownerName || ownerName} | Category/Species: ${p.category || p.species || 'N/A'} | Breed: ${p.breed || 'N/A'} | Age: ${p.age ?? ''} | Weight: ${p.weight ?? ''} | Allergies/Conditions: ${p.allergies || 'None noted'} | Notes: ${p.notes || 'None'}`).join('\n') || 'No pets registered.',
      appointmentsSummary: appointments.map((a) => `- ${a.petName || 'Pet'} | Date: ${a.date || 'N/A'} | Time: ${a.time || 'N/A'} | Reason: ${a.reason || a.type || 'Visit'} | Status: ${a.status || 'Scheduled'} | Owner: ${ownerName}`).join('\n') || 'No appointments recorded.',
      prescriptionsSummary: prescriptions.slice(0, 12).map((r) => `- ${r.petName || 'Pet'} | ${r.entryType === 'visit' ? 'Visit/History' : 'Prescription'} | ${r.medication || r.visitSummary || 'Record'} | Date: ${r.date || 'N/A'} | Status: ${r.status || 'N/A'}`).join('\n') || 'No records.',
    };
    if (activePet) {
      Object.assign(petContext, {
        name: activePet.name,
        category: activePet.category || activePet.species || '',
        species: activePet.species || activePet.category || '',
        breed: activePet.breed || '',
        age: activePet.age ?? '',
        weight: activePet.weight ?? '',
        allergies: activePet.allergies || '',
        notes: activePet.notes || '',
      });
      const next = appointments.find((a) => a.petId === activePet.id && a.status !== 'Cancelled');
      if (next) Object.assign(petContext, {
        appointmentDate: next.date || '', appointmentTime: next.time || '', appointmentReason: next.reason || next.type || '',
        appointmentStatus: next.status || '', appointmentClinic: next.clinic || '',
      });
    }
    const cleanContext = sanitizePetContext(petContext);
    const result = await infer({ provider, modelId, task, prompt, petContext: cleanContext });
    return NextResponse.json(result);
  } catch (err) {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
    return NextResponse.json({
      error: safeErrorMessage(err, 'AI inference failed.'),
      code: status === 429 ? 'rate_limited' : 'ai_error',
    }, { status });
  }
}
