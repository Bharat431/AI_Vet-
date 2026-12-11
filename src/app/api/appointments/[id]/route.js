import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { updateAppointment, deleteAppointment, getPetById } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString, asDateString, asTimeString, asEnum } from '@/lib/server/validate';

const STATUSES = ['Scheduled', 'Completed', 'Cancelled'];

export async function PATCH(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 16 * 1024 });
    const patch = {};

    if (body.status !== undefined) {
      const status = asEnum(body.status, STATUSES, null);
      if (!status) return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
      patch.status = status;
    }
    if (body.date !== undefined) {
      const date = asDateString(body.date, { allowEmpty: false });
      if (!date) return NextResponse.json({ error: 'Invalid date.' }, { status: 400 });
      patch.date = date;
    }
    if (body.time !== undefined) {
      const time = asTimeString(body.time, { allowEmpty: false });
      if (!time) return NextResponse.json({ error: 'Invalid time.' }, { status: 400 });
      patch.time = time;
    }
    if (body.clinic !== undefined) patch.clinic = asTrimmedString(body.clinic, { max: 120 }) ?? '';
    if (body.reason !== undefined) patch.reason = asTrimmedString(body.reason, { max: 300 }) ?? '';
    if (body.notes !== undefined) patch.notes = asTrimmedString(body.notes, { max: 1000 }) ?? '';
    if (body.type !== undefined) patch.type = asTrimmedString(body.type, { max: 60 }) ?? 'General visit';

    // If petId changes, ensure the new pet belongs to this owner.
    if (body.petId !== undefined) {
      const petId = asTrimmedString(body.petId, { max: 80, allowEmpty: false });
      if (!petId) return NextResponse.json({ error: 'Invalid petId.' }, { status: 400 });
      const pet = await getPetById(user.id, petId);
      if (!pet) return NextResponse.json({ error: 'Selected pet was not found for this account.' }, { status: 400 });
      patch.petId = pet.id;
      patch.petName = pet.name;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update.' }, { status: 400 });
    }

    const appointment = await updateAppointment(user.id, params.id, patch);
    if (!appointment) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ appointment });
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to update appointment.') }, { status });
  }
}

export async function DELETE(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const ok = await deleteAppointment(user.id, params.id);
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
