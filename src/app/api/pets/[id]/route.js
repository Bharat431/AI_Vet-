import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { getPetById, updatePet, deletePet } from '@/lib/data';

export async function GET(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const pet = await getPetById(user.id, params.id);
  if (!pet) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ pet });
}

export async function PUT(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json();
    const pet = await updatePet(user.id, params.id, body);
    if (!pet) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ pet });
  } catch {
    return NextResponse.json({ error: 'Failed to update pet.' }, { status: 500 });
  }
}

export async function DELETE(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const ok = await deletePet(user.id, params.id);
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
