import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { listAppointmentsByOwner, createAppointment, getPetById } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString, asDateString, asTimeString, asEnum } from '@/lib/server/validate';

const STATUSES = ['Scheduled', 'Completed', 'Cancelled'];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const appointments = await listAppointmentsByOwner(user.id);
  return NextResponse.json({ appointments });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 16 * 1024 });
    const petId = asTrimmedString(body.petId, { max: 80, allowEmpty: false });
    const date = asDateString(body.date, { allowEmpty: false });
    const time = asTimeString(body.time, { allowEmpty: false });
    const status = asEnum(body.status || 'Scheduled', STATUSES, null) || 'Scheduled';
    const clinic = asTrimmedString(body.clinic, { max: 120, allowEmpty: true }) ?? '';
    const reason = asTrimmedString(body.reason, { max: 300, allowEmpty: true }) ?? '';
    const notes = asTrimmedString(body.notes, { max: 1000, allowEmpty: true }) ?? '';
    const type = asTrimmedString(body.type, { max: 60, allowEmpty: true }) ?? 'General visit';

    if (!petId) return NextResponse.json({ error: 'Please select a pet for the appointment.' }, { status: 400 });
    if (!date || !time) return NextResponse.json({ error: 'Date and time are required.' }, { status: 400 });

    // Ownership check: pet must belong to the authenticated owner.
    const pet = await getPetById(user.id, petId);
    if (!pet) return NextResponse.json({ error: 'Selected pet was not found for this account.' }, { status: 400 });

    const appointment = await createAppointment(user.id, {
      petId,
      petName: pet.name,
      date,
      time,
      status,
      clinic,
      reason,
      notes,
      type,
    });
    return NextResponse.json({ appointment }, { status: 201 });
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to create appointment.') }, { status });
  }
}
