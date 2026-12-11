import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { updatePrescription, deletePrescription } from '@/lib/data';

export async function PATCH(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const body = await request.json();
    const prescription = await updatePrescription(user.id, params.id, body);
    if (!prescription) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ prescription });
  } catch {
    return NextResponse.json({ error: 'Failed to update record.' }, { status: 500 });
  }
}

export async function DELETE(_request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const ok = await deletePrescription(user.id, params.id);
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
