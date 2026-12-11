import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { listAppointmentsByOwner, createAppointment } from '@/lib/data';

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
    const body = await request.json();
    const date = String(body.date || '').trim();
    const time = String(body.time || '').trim();
    const status = String(body.status || 'Scheduled');
    if (!body.petId) return NextResponse.json({ error: 'Please select a pet for the appointment.' }, { status: 400 });
    if (!date || !time) return NextResponse.json({ error: 'Date and time are required.' }, { status: 400 });
    if (!['Scheduled', 'Completed', 'Cancelled'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
    }
    const appointment = await createAppointment(user.id, {
      ...body,
      date,
      time,
      status,
      clinic: String(body.clinic || '').trim(),
      reason: String(body.reason || '').trim(),
      notes: String(body.notes || '').trim(),
    });
    return NextResponse.json({ appointment }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create appointment.' }, { status: 500 });
  }
}
