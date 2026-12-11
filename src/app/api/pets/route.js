import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { listPetsByOwner, createPet } from '@/lib/data';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const pets = await listPetsByOwner(user.id);
  return NextResponse.json({ pets });
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json();
    if (!body.name || !String(body.name).trim()) {
      return NextResponse.json({ error: 'Pet name is required.' }, { status: 400 });
    }
    const pet = await createPet(user.id, body);
    return NextResponse.json({ pet }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create pet.' }, { status: 500 });
  }
}
