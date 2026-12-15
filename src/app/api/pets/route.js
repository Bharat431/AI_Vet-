import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { listPetsByOwner, createPet } from '@/lib/data';
import { readJsonBody, safeErrorMessage } from '@/lib/server/http';
import { asTrimmedString, asNumberOrEmpty, asEnum } from '@/lib/server/validate';

const CATEGORIES = ['Dog', 'Cat', 'Bird', 'Rabbit', 'Hamster', 'Guinea Pig', 'Fish', 'Reptile / Turtle', 'Ferret', 'Horse', 'Other'];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const pets = await listPetsByOwner(user.id);
  return NextResponse.json({ pets, owner: { id: user.id, name: user.name, email: user.email } });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await readJsonBody(request, { maxBytes: 16 * 1024 });
    const name = asTrimmedString(body.name, { max: 60, allowEmpty: false });
    const categoryRaw = asTrimmedString(body.category || body.species, { max: 40, allowEmpty: true }) ?? '';
    const category = CATEGORIES.includes(categoryRaw) ? categoryRaw : (categoryRaw || '');
    const species = category || (asTrimmedString(body.species, { max: 40, allowEmpty: true }) ?? '');
    const breed = asTrimmedString(body.breed, { max: 60, allowEmpty: true }) ?? '';
    const allergies = asTrimmedString(body.allergies, { max: 200, allowEmpty: true }) ?? '';
    const notes = asTrimmedString(body.notes, { max: 1000, allowEmpty: true }) ?? '';
    const ownerName = asTrimmedString(body.ownerName, { max: 80, allowEmpty: true }) || user.name || '';
    const age = asNumberOrEmpty(body.age, { min: 0, max: 80 });
    const weight = asNumberOrEmpty(body.weight, { min: 0, max: 500 });

    if (!name) return NextResponse.json({ error: 'Pet name is required.' }, { status: 400 });
    if (!category && !species) return NextResponse.json({ error: 'Please select a category/species.' }, { status: 400 });
    if (age === null) return NextResponse.json({ error: 'Age must be a valid number.' }, { status: 400 });
    if (weight === null) return NextResponse.json({ error: 'Weight must be a valid number.' }, { status: 400 });

    const pet = await createPet(user.id, { name, species, category, breed, age, weight, allergies, notes, ownerName });
    return NextResponse.json({ pet }, { status: 201 });
  } catch (err) {
    const status = err?.status || 500;
    return NextResponse.json({ error: safeErrorMessage(err, 'Failed to create pet.') }, { status });
  }
}
