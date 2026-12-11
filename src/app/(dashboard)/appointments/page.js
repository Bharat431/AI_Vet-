'use client';

import { useEffect, useMemo, useState } from 'react';
import { formatDateTime } from '@/lib/utils';

const emptyForm = { petId: '', petName: '', date: '', time: '', clinic: '', reason: '', status: 'Scheduled', notes: '' };

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [filterPetId, setFilterPetId] = useState('all');

  async function load() {
    setLoading(true);
    try {
      const [aRes, pRes] = await Promise.all([
        fetch('/api/appointments', { cache: 'no-store' }),
        fetch('/api/pets', { cache: 'no-store' }),
      ]);
      const aData = await aRes.json();
      const pData = await pRes.json();
      setAppointments(aData.appointments || []);
      setPets(pData.pets || []);
      const stored = typeof window !== 'undefined' ? localStorage.getItem('aivet_selected_pet_id') : '';
      if (stored) {
        setForm((f) => ({ ...f, petId: stored, petName: (pData.pets || []).find((p) => p.id === stored)?.name || '' }));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const sorted = useMemo(() => {
    const list = filterPetId === 'all' ? appointments : appointments.filter((a) => a.petId === filterPetId);
    return [...list].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [appointments, filterPetId]);

  function onPetChange(petId) {
    const pet = pets.find((p) => p.id === petId);
    setForm({ ...form, petId, petName: pet?.name || '' });
    if (petId && typeof window !== 'undefined') localStorage.setItem('aivet_selected_pet_id', petId);
  }

  function validate() {
    if (!form.petId) return 'Please select a pet.';
    if (!form.date) return 'Date is required.';
    if (!form.time) return 'Time is required.';
    return '';
  }

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const v = validate();
    if (v) { setError(v); setSaving(false); return; }
    try {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to book appointment.');
        return;
      }
      const keepPet = { petId: form.petId, petName: form.petName };
      setForm({ ...emptyForm, ...keepPet });
      setShowForm(false);
      await load();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id, status) {
    await fetch(`/api/appointments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  async function remove(id) {
    if (!confirm('Delete this appointment record?')) return;
    await fetch(`/api/appointments/${id}`, { method: 'DELETE' });
    await load();
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <p style={{ color: 'var(--accent-text)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>Scheduling</p>
          <h1 className="page-title">Appointments</h1>
          <p className="page-subtitle">Book and manage vet visits for a specific pet.</p>
        </div>
        <div className="row">
          <select value={filterPetId} onChange={(e) => setFilterPetId(e.target.value)} aria-label="Filter by pet" style={{ minWidth: 180 }}>
            <option value="all">All pets</option>
            {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn btn-primary" onClick={() => { setShowForm((v) => !v); setError(''); }}>
            {showForm ? 'Close form' : 'Book appointment'}
          </button>
        </div>
      </div>

      <div className="split-layout">
        <div className="stack-gap">
          {showForm ? (
            <div className="card">
          <div className="card-header">
            <h2 className="card-title">New appointment</h2>
          </div>
          <div className="card-body">
            <form onSubmit={onSubmit} noValidate>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="pet">Pet *</label>
                  <select id="pet" value={form.petId} onChange={(e) => onPetChange(e.target.value)} required>
                    <option value="">Select a pet</option>
                    {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  {pets.length === 0 && <div className="help-text">Add a pet first so appointments can be linked to the right profile.</div>}
                </div>
                <div className="form-group">
                  <label htmlFor="status">Status</label>
                  <select id="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="date">Date *</label>
                  <input id="date" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label htmlFor="time">Time *</label>
                  <input id="time" type="time" required value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="clinic">Clinic / vet note</label>
                  <input id="clinic" value={form.clinic} onChange={(e) => setForm({ ...form, clinic: e.target.value })} placeholder="e.g. City Vet Clinic, Dr. Lee" />
                </div>
                <div className="form-group">
                  <label htmlFor="reason">Reason</label>
                  <input id="reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Annual checkup, limping" />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="notes">Notes (optional)</label>
                <textarea id="notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Anything the clinic should know" />
              </div>
              {error ? <div className="error-text" role="alert">{error}</div> : null}
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving || pets.length === 0}>{saving ? 'Booking...' : 'Book appointment'}</button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
          ) : null}
        </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Appointment history</h2>
          <span className="small muted">{sorted.length} {filterPetId === 'all' ? 'total' : 'for selected pet'}</span>
        </div>
        <div className="card-body" style={{ paddingTop: 8 }}>
          {loading ? (
            <div className="muted">Loading appointments...</div>
          ) : sorted.length === 0 ? (
            <div className="empty-state">
              <h3>No appointments {filterPetId === 'all' ? 'yet' : 'for this pet'}</h3>
              <p>Book a visit to keep your pet&apos;s care on track.</p>
              <button className="btn btn-primary btn-sm" onClick={() => setShowForm(true)} disabled={pets.length === 0}>Book appointment</button>
              {pets.length === 0 && <div className="help-text" style={{ marginTop: 10 }}>Add a pet profile first.</div>}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Pet</th>
                    <th>Date & time</th>
                    <th>Clinic / Vet</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((a) => (
                    <tr key={a.id}>
                      <td>{a.petName || '—'}</td>
                      <td>{formatDateTime(`${a.date}T${a.time || '00:00'}`)}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{a.clinic || '—'}</td>
                      <td style={{ color: 'var(--text-muted)', maxWidth: 260 }}>
                        <div>{a.reason || '—'}</div>
                        {a.notes ? <div className="small muted" style={{ marginTop: 4 }}>{a.notes}</div> : null}
                      </td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>
                        <div className="row" style={{ gap: 6 }}>
                          {a.status !== 'Scheduled' && <button className="btn btn-ghost btn-sm" onClick={() => updateStatus(a.id, 'Scheduled')}>Scheduled</button>}
                          {a.status !== 'Completed' && <button className="btn btn-ghost btn-sm" onClick={() => updateStatus(a.id, 'Completed')}>Complete</button>}
                          {a.status !== 'Cancelled' && <button className="btn btn-ghost btn-sm" onClick={() => updateStatus(a.id, 'Cancelled')}>Cancel</button>}
                          <button className="btn btn-ghost btn-sm" onClick={() => remove(a.id)} style={{ color: 'var(--accent-text)' }}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const s = String(status || '').toLowerCase();
  const cls = s === 'scheduled' ? 'badge-accent' : s === 'completed' ? 'badge-success' : 'badge-muted';
  return <span className={`badge ${cls}`}>{status || 'Unknown'}</span>;
}
