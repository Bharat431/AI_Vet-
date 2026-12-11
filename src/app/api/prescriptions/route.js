import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/server';
import { listPrescriptionsByOwner, createPrescription } from '@/lib/data';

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
    const body = await request.json();
    const entryType = body.entryType === 'visit' ? 'visit' : 'prescription';
    if (!body.petId) return NextResponse.json({ error: 'Please select a pet.' }, { status: 400 });
    if (!String(body.medication || '').trim() && entryType === 'prescription') {
      return NextResponse.json({ error: 'Drug/medication name is required for prescriptions.' }, { status: 400 });
    }
    if (!String(body.medication || '').trim() && !String(body.visitSummary || '').trim() && !String(body.instructions || '').trim()) {
      return NextResponse.json({ error: 'Add a title, summary, or notes for this record.' }, { status: 400 });
    }
    const prescription = await createPrescription(user.id, {
      ...body,
      entryType,
      medication: String(body.medication || '').trim(),
      dosage: String(body.dosage || '').trim(),
      schedule: String(body.schedule || '').trim(),
      instructions: String(body.instructions || '').trim(),
      visitSummary: String(body.visitSummary || '').trim(),
      prescribedBy: String(body.prescribedBy || '').trim(),
      clinic: String(body.clinic || '').trim(),
      notes: String(body.notes || '').trim(),
      status: body.status === 'Completed' ? 'Completed' : 'Active',
    });
    return NextResponse.json({ prescription }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create record.' }, { status: 500 });
  }
}
