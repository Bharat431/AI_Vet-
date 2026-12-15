import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getPetById, updatePet, deletePet } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString, asNumberOrEmpty } from '@/lib/server/validate';

export async function GET(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const pet = await getPetById(user.id, params.id);
  if (!pet) return NextResponse.json({ error: 'Pet not found' }, { status: 404 });
  return NextResponse.json({ pet });
}

export async function PUT(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 16 * 1024 });
    // Validate/sanitize only provided fields.
    const patch = {};
    if (body.name !== undefined) {
      const name = asTrimmedString(body.name, { max: 60, allowEmpty: false });
      if (!name) return NextResponse.json({ error: 'Pet name is required.' }, { status: 400 });
      patch.name = name;
    }
    if (body.category !== undefined || body.species !== undefined) {
      const category = asTrimmedString(body.category ?? body.species, { max: 40, allowEmpty: true }) ?? '';
      patch.category = category;
      patch.species = category;
    }
    if (body.breed !== undefined) patch.breed = asTrimmedString(body.breed, { max: 60 }) ?? '';
    if (body.ownerName !== undefined) patch.ownerName = asTrimmedString(body.ownerName, { max: 80 }) ?? '';
    if (body.allergies !== undefined) patch.allergies = asTrimmedString(body.allergies, { max: 200 }) ?? '';
    if (body.notes !== undefined) patch.notes = asTrimmedString(body.notes, { max: 1000 }) ?? '';
    if (body.age !== undefined) {
      const age = asNumberOrEmpty(body.age, { min: 0, max: 80 });
      if (age === null) return NextResponse.json({ error: 'Age must be a valid number.' }, { status: 400 });
      patch.age = age;
    }
    if (body.weight !== undefined) {
      const weight = asNumberOrEmpty(body.weight, { min: 0, max: 500 });
      if (weight === null) return NextResponse.json({ error: 'Weight must be a valid number.' }, { status: 400 });
      patch.weight = weight;
    }

    const pet = await updatePet(user.id, params.id, patch);
    if (!pet) return NextResponse.json({ error: 'Pet not found' }, { status: 404 });
    return NextResponse.json({ pet });
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to update pet.') }, { status });
  }
}

export async function DELETE(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const ok = await deletePet(user.id, params.id);
  if (!ok) return NextResponse.json({ error: 'Pet not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
