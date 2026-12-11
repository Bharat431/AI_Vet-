import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { updatePrescription, deletePrescription, getPetById } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString, asEnum, asDateString } from '@/lib/server/validate';

const STATUSES = ['Active', 'Completed'];
const ENTRY_TYPES = ['prescription', 'visit'];

export async function PATCH(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 20 * 1024 });
    const patch = {};

    if (body.entryType !== undefined) {
      const entryType = asEnum(body.entryType, ENTRY_TYPES, null);
      if (!entryType) return NextResponse.json({ error: 'Invalid entry type.' }, { status: 400 });
      patch.entryType = entryType;
    }
    if (body.petId !== undefined) {
      const petId = asTrimmedString(body.petId, { max: 80, allowEmpty: false });
      if (!petId) return NextResponse.json({ error: 'Invalid petId.' }, { status: 400 });
      const pet = await getPetById(user.id, petId); // ownership check
      if (!pet) return NextResponse.json({ error: 'Selected pet was not found for this account.' }, { status: 400 });
      patch.petId = pet.id;
      patch.petName = pet.name;
    }
    if (body.status !== undefined) {
      const status = asEnum(body.status, STATUSES, null);
      if (!status) return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
      patch.status = status;
    }
    if (body.medication !== undefined) patch.medication = asTrimmedString(body.medication, { max: 120 }) ?? '';
    if (body.dosage !== undefined) patch.dosage = asTrimmedString(body.dosage, { max: 120 }) ?? '';
    if (body.schedule !== undefined) patch.schedule = asTrimmedString(body.schedule, { max: 200 }) ?? '';
    if (body.instructions !== undefined) patch.instructions = asTrimmedString(body.instructions, { max: 1500 }) ?? '';
    if (body.prescribedBy !== undefined) patch.prescribedBy = asTrimmedString(body.prescribedBy, { max: 120 }) ?? '';
    if (body.clinic !== undefined) patch.clinic = asTrimmedString(body.clinic, { max: 120 }) ?? '';
    if (body.visitSummary !== undefined) patch.visitSummary = asTrimmedString(body.visitSummary, { max: 2000 }) ?? '';
    if (body.notes !== undefined) patch.notes = asTrimmedString(body.notes, { max: 1500 }) ?? '';
    if (body.startDate !== undefined) {
      const v = asDateString(body.startDate, { allowEmpty: true }); if (v === null) return NextResponse.json({ error: 'Invalid startDate.' }, { status: 400 }); patch.startDate = v;
    }
    if (body.endDate !== undefined) {
      const v = asDateString(body.endDate, { allowEmpty: true }); if (v === null) return NextResponse.json({ error: 'Invalid endDate.' }, { status: 400 }); patch.endDate = v;
    }
    if (body.date !== undefined) {
      const v = asDateString(body.date, { allowEmpty: true }); if (v === null) return NextResponse.json({ error: 'Invalid date.' }, { status: 400 }); patch.date = v;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update.' }, { status: 400 });
    }

    const prescription = await updatePrescription(user.id, params.id, patch);
    if (!prescription) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ prescription });
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to update record.') }, { status });
  }
}

export async function DELETE(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const ok = await deletePrescription(user.id, params.id);
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
