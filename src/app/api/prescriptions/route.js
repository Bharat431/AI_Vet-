import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { listPrescriptionsByOwner, createPrescription, getPetById } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString, asEnum, asDateString } from '@/lib/server/validate';

const STATUSES = ['Active', 'Completed'];
const ENTRY_TYPES = ['prescription', 'visit'];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const prescriptions = await listPrescriptionsByOwner(user.id);
  return NextResponse.json({ prescriptions });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 20 * 1024 });
    const petId = asTrimmedString(body.petId, { max: 80, allowEmpty: false });
    const entryType = asEnum(body.entryType, ENTRY_TYPES, 'prescription');
    const medication = asTrimmedString(body.medication, { max: 120, allowEmpty: true }) ?? '';
    const dosage = asTrimmedString(body.dosage, { max: 120, allowEmpty: true }) ?? '';
    const schedule = asTrimmedString(body.schedule, { max: 200, allowEmpty: true }) ?? '';
    const startDate = asDateString(body.startDate, { allowEmpty: true }) ?? '';
    const endDate = asDateString(body.endDate, { allowEmpty: true }) ?? '';
    const instructions = asTrimmedString(body.instructions, { max: 1500, allowEmpty: true }) ?? '';
    const prescribedBy = asTrimmedString(body.prescribedBy, { max: 120, allowEmpty: true }) ?? '';
    const clinic = asTrimmedString(body.clinic, { max: 120, allowEmpty: true }) ?? '';
    const visitSummary = asTrimmedString(body.visitSummary, { max: 2000, allowEmpty: true }) ?? '';
    const date = asDateString(body.date, { allowEmpty: true }) ?? '';
    const status = asEnum(body.status, STATUSES, 'Active');
    const notes = asTrimmedString(body.notes, { max: 1500, allowEmpty: true }) ?? '';

    if (!petId) return NextResponse.json({ error: 'Please select a pet.' }, { status: 400 });
    if (entryType === 'prescription' && !medication) {
      return NextResponse.json({ error: 'Drug/medication name is required for prescriptions.' }, { status: 400 });
    }
    if (!medication && !visitSummary && !instructions) {
      return NextResponse.json({ error: 'Add a title, summary, or notes for this record.' }, { status: 400 });
    }

    const pet = await getPetById(user.id, petId);
    if (!pet) return NextResponse.json({ error: 'Selected pet was not found for this account.' }, { status: 400 });

    const prescription = await createPrescription(user.id, {
      petId,
      petName: pet.name,
      entryType,
      medication,
      dosage,
      schedule,
      startDate,
      endDate,
      instructions,
      prescribedBy,
      clinic,
      visitSummary,
      date: date || new Date().toISOString().slice(0, 10),
      status,
      notes,
    });
    return NextResponse.json({ prescription }, { status: 201 });
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to create record.') }, { status });
  }
}
