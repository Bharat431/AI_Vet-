'use client';

import { useEffect, useMemo, useState } from 'react';
import { formatDate } from '@/lib/utils';

const emptyForm = {
  entryType: 'prescription',
  petId: '',
  petName: '',
  medication: '',
  dosage: '',
  schedule: '',
  startDate: '',
  endDate: '',
  prescribedBy: '',
  clinic: '',
  visitSummary: '',
  date: '',
  status: 'Active',
  instructions: '',
  notes: '',
};

async function readResponse(res, fallbackMessage) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || fallbackMessage);
  return data;
}

export default function PrescriptionsPage() {
  const [items, setItems] = useState([]);
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filterPetId, setFilterPetId] = useState('all');

  // AI panel state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSource, setAiSource] = useState('');
  const [selection, setSelection] = useState({ provider: 'openrouter', modelId: '', task: 'prescription_explainer' });

  function flash(message) {
    setNotice(message);
    if (typeof window !== 'undefined') window.setTimeout(() => setNotice(''), 4000);
  }

  async function load() {
    setLoading(true);
    try {
      const [rRes, pRes, sRes] = await Promise.all([
        fetch('/api/prescriptions', { cache: 'no-store' }),
        fetch('/api/pets', { cache: 'no-store' }),
        fetch('/api/models/selection', { cache: 'no-store' }),
      ]);
      const [rData, pData] = await Promise.all([
        readResponse(rRes, 'Could not load records.'),
        readResponse(pRes, 'Could not load pets.'),
      ]);
      const sData = sRes.ok ? await sRes.json() : null;
      setItems(rData.prescriptions || []);
      setPets(pData.pets || []);
      if (sData?.selection && sData.selection.provider !== 'mock') setSelection(sData.selection);

      const stored = typeof window !== 'undefined' ? localStorage.getItem('aivet_selected_pet_id') : '';
      if (stored) {
        const pet = (pData.pets || []).find((x) => x.id === stored);
        setForm((f) => ({ ...f, petId: stored, petName: pet?.name || '' }));
      }
    } catch (err) {
      setError(err.message || 'Could not load records. Please refresh.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    return filterPetId === 'all' ? items : items.filter((i) => i.petId === filterPetId);
  }, [items, filterPetId]);

  function onPetChange(petId) {
    const pet = pets.find((p) => p.id === petId);
    setForm({ ...form, petId, petName: pet?.name || '' });
    if (petId && typeof window !== 'undefined') localStorage.setItem('aivet_selected_pet_id', petId);
  }

  function validate() {
    if (!form.petId) return 'Please select a pet.';
    if (form.entryType === 'prescription' && !form.medication.trim()) return 'Drug name is required for a prescription.';
    if (form.entryType === 'visit' && !form.medication.trim() && !form.visitSummary.trim() && !form.instructions.trim()) {
      return 'Add a visit title, summary, or notes.';
    }
    return '';
  }

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const v = validate();
    if (v) { setError(v); setSaving(false); return; }
    try {
      const res = await fetch('/api/prescriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      await readResponse(res, 'Failed to save record.');
      const keepPet = { petId: form.petId, petName: form.petName };
      setForm({ ...emptyForm, ...keepPet, entryType: form.entryType });
      setShowForm(false);
      flash('Record saved.');
      await load();
    } catch (err) {
      setError(err.message || 'Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function markCompleted(id) {
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/prescriptions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Completed' }),
      });
      await readResponse(res, 'Failed to mark record complete.');
      flash('Record marked completed.');
      await load();
    } catch (err) {
      setError(err.message || 'Could not update record. Please try again.');
    } finally {
      setBusyId('');
    }
  }

  async function removeRecord(id) {
    if (!confirm('Delete this record?')) return;
    setBusyId(id);
    setError('');
    try {
      const res = await fetch(`/api/prescriptions/${id}`, { method: 'DELETE' });
      await readResponse(res, 'Failed to delete record.');
      flash('Record deleted.');
      await load();
    } catch (err) {
      setError(err.message || 'Could not delete record. Please try again.');
    } finally {
      setBusyId('');
    }
  }

  // Avoid reading localStorage during render (SSR/hydration). load() restores selected pet into form state.
  const activePet = pets.find((p) => p.id === form.petId) || null;

  async function askAi() {
    const prompt = aiPrompt.trim();
    if (!prompt) return;
    setAiLoading(true);
    setAiError('');
    setAiReply('');
    setAiSource('');
    try {
      // The server rebuilds full pet/appointment/record context from the database;
      // this page only supplies the active pet id and the owner's question.
      const res = await fetch('/api/ai/infer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selection?.provider || 'openrouter',
          modelId: selection?.modelId || '',
          task: 'prescription_explainer',
          prompt,
          selectedPetId: activePet?.id || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data.error || 'AI request failed.');
        return;
      }
      setAiReply(data.reply || 'No response.');
      setAiSource(data.source || '');
    } catch {
      setAiError('Network error. Please try again.');
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <p style={{ color: 'var(--accent-text)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>Care records</p>
          <h1 className="page-title">Prescriptions & History</h1>
          <p className="page-subtitle">Log prescriptions and visit/medical history per pet. Use the AI panel for plain-language help (non-diagnostic).</p>
        </div>
        <div className="row">
          <select value={filterPetId} onChange={(e) => setFilterPetId(e.target.value)} aria-label="Filter by pet" style={{ minWidth: 180 }}>
            <option value="all">All pets</option>
            {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn btn-primary" onClick={() => { setShowForm((v) => !v); setError(''); }}>
            {showForm ? 'Close form' : 'Add record'}
          </button>
        </div>
      </div>

      {notice ? <div className="alert alert-success" role="status" style={{ marginBottom: 14 }}>{notice}</div> : null}
      {error ? <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</div> : null}

      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div>
          {showForm && (
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-header">
                <h2 className="card-title">Add record</h2>
              </div>
              <div className="card-body">
                <form onSubmit={onSubmit} noValidate>
                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="entryType">Record type</label>
                      <select id="entryType" value={form.entryType} onChange={(e) => setForm({ ...form, entryType: e.target.value })}>
                        <option value="prescription">Prescription</option>
                        <option value="visit">Visit / medical history</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="pet">Pet *</label>
                      <select id="pet" value={form.petId} onChange={(e) => onPetChange(e.target.value)} required>
                        <option value="">Select a pet</option>
                        {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="medication">{form.entryType === 'prescription' ? 'Drug name *' : 'Title / medication (optional)'}</label>
                      <input id="medication" value={form.medication} onChange={(e) => setForm({ ...form, medication: e.target.value })} placeholder={form.entryType === 'prescription' ? 'e.g. Amoxicillin' : 'e.g. Wellness visit / Amoxicillin'} />
                    </div>
                    <div className="form-group">
                      <label htmlFor="date">Date</label>
                      <input id="date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                    </div>
                  </div>

                  {form.entryType === 'prescription' ? (
                    <>
                      <div className="form-row">
                        <div className="form-group">
                          <label htmlFor="dosage">Dosage</label>
                          <input id="dosage" value={form.dosage} onChange={(e) => setForm({ ...form, dosage: e.target.value })} placeholder="e.g. 250 mg" />
                        </div>
                        <div className="form-group">
                          <label htmlFor="schedule">Schedule</label>
                          <input id="schedule" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} placeholder="e.g. Every 12 hours for 7 days" />
                        </div>
                      </div>
                      <div className="form-row">
                        <div className="form-group">
                          <label htmlFor="startDate">Start date</label>
                          <input id="startDate" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                        </div>
                        <div className="form-group">
                          <label htmlFor="endDate">End date</label>
                          <input id="endDate" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="form-group">
                      <label htmlFor="visitSummary">Visit summary</label>
                      <textarea id="visitSummary" rows={3} value={form.visitSummary} onChange={(e) => setForm({ ...form, visitSummary: e.target.value })} placeholder="What happened at the visit, diagnosis notes from vet, follow-up plan..." />
                    </div>
                  )}

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="prescribedBy">Prescribed by / Vet</label>
                      <input id="prescribedBy" value={form.prescribedBy} onChange={(e) => setForm({ ...form, prescribedBy: e.target.value })} placeholder="Vet name" />
                    </div>
                    <div className="form-group">
                      <label htmlFor="clinic">Clinic</label>
                      <input id="clinic" value={form.clinic} onChange={(e) => setForm({ ...form, clinic: e.target.value })} placeholder="Clinic name" />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label htmlFor="status">Status</label>
                      <select id="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                        <option value="Active">Active</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="notes">Extra notes</label>
                      <input id="notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional notes" />
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="instructions">{form.entryType === 'prescription' ? 'Instructions / label notes' : 'Care instructions / follow-up'}</label>
                    <textarea id="instructions" rows={3} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Give with food, watch for side effects, return if..." />
                  </div>

                  {error ? <div className="error-text" role="alert">{error}</div> : null}
                  <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={saving || pets.length === 0}>{saving ? 'Saving...' : 'Save record'}</button>
                    <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                  </div>
                  {pets.length === 0 && <div className="help-text">Add a pet profile before creating records.</div>}
                </form>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Records</h2>
              <span className="small muted">{filtered.length} {filterPetId === 'all' ? 'total' : 'for selected pet'}</span>
            </div>
            <div className="card-body" style={{ paddingTop: 8 }}>
              {loading ? (
                <div className="muted">Loading records...</div>
              ) : filtered.length === 0 ? (
                <div className="empty-state">
                  <h3>No records yet</h3>
                  <p>Add a prescription or visit history entry to keep care organized per pet.</p>
                  <button className="btn btn-primary btn-sm" onClick={() => setShowForm(true)} disabled={pets.length === 0}>Add record</button>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Pet</th>
                        <th>Record</th>
                        <th>Details</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((r) => (
                        <tr key={r.id}>
                          <td>{formatDate(r.date) || '—'}</td>
                          <td>{r.petName || '—'}</td>
                          <td>
                            <div style={{ fontWeight: 550 }}>{r.medication || (r.entryType === 'visit' ? 'Visit record' : 'Prescription')}</div>
                            <div className="small muted" style={{ marginTop: 4 }}>
                              {r.entryType === 'visit' ? 'Visit / medical history' : 'Prescription'}
                              {r.prescribedBy ? ` · ${r.prescribedBy}` : ''}
                              {r.clinic ? ` · ${r.clinic}` : ''}
                            </div>
                          </td>
                          <td style={{ color: 'var(--text-muted)', maxWidth: 320 }}>
                            {r.entryType === 'prescription' ? (
                              <>
                                <div>{[r.dosage, r.schedule].filter(Boolean).join(' · ') || '—'}</div>
                                {(r.startDate || r.endDate) && <div className="small muted" style={{ marginTop: 4 }}>{r.startDate || '?'} to {r.endDate || '?'}</div>}
                              </>
                            ) : (
                              <div>{r.visitSummary || r.instructions || '—'}</div>
                            )}
                            {r.instructions && r.entryType === 'prescription' ? <div className="small muted" style={{ marginTop: 4 }}>{r.instructions}</div> : null}
                          </td>
                          <td><span className={`badge ${r.status === 'Active' ? 'badge-accent' : 'badge-muted'}`}>{r.status}</span></td>
                          <td>
                            <div className="row" style={{ gap: 6 }}>
                              {r.status === 'Active' ? (
                                <button className="btn btn-ghost btn-sm" disabled={busyId === r.id} onClick={() => markCompleted(r.id)}>Complete</button>
                              ) : null}
                              <button className="btn btn-ghost btn-sm" disabled={busyId === r.id} onClick={() => removeRecord(r.id)} style={{ color: 'var(--accent-text)' }}>Delete</button>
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

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">AI care assistant</h2>
            <span className="badge badge-accent">{selection?.provider || '—'}</span>
          </div>
          <div className="card-body">
            <p className="small muted" style={{ marginTop: 0 }}>
              Ask about prescription schedules, side-effect watch-outs, or care follow-ups for the active pet. Uses your currently selected model.
            </p>
            <div className="notice" style={{ marginBottom: 14 }}>
              <strong style={{ color: 'var(--text)' }}>Non-diagnostic disclaimer:</strong> This tool provides general information only and is not a substitute for a licensed veterinarian. For urgent symptoms, contact an emergency clinic.
            </div>

            <div className="small muted" style={{ marginBottom: 10 }}>
              <div><strong style={{ color: 'var(--text-muted)' }}>Active model:</strong> <span className="mono">{selection?.provider || '—'} / {selection?.modelId || '(default)'}</span></div>
              <div style={{ marginTop: 4 }}><strong style={{ color: 'var(--text-muted)' }}>Pet context:</strong> {activePet ? `${activePet.name}${activePet.species ? ` (${activePet.species})` : ''}` : 'No pet selected'}</div>
            </div>

            <div className="form-group">
              <label htmlFor="aiPrompt">Question</label>
              <textarea
                id="aiPrompt"
                rows={5}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. Explain this prescription schedule in plain language and what I should confirm with my vet."
              />
            </div>
            <div className="row">
              <button className="btn btn-primary" onClick={askAi} disabled={aiLoading || !aiPrompt.trim()}>
                {aiLoading ? 'Asking...' : 'Ask assistant'}
              </button>
              <button className="btn btn-ghost" onClick={() => { setAiPrompt(''); setAiReply(''); setAiError(''); setAiSource(''); }}>Clear</button>
            </div>

            {aiError ? <div className="error-text" role="alert" style={{ marginTop: 12 }}>{aiError}</div> : null}

            {aiReply ? (
              <div style={{ marginTop: 16 }}>
                <div className="spread" style={{ marginBottom: 8 }}>
                  <div className="small muted">Response</div>
                  {aiSource ? <span className="badge">{aiSource}</span> : null}
                </div>
                <div className="msg msg-assistant" style={{ maxWidth: '100%' }}>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{aiReply}</div>
                </div>
              </div>
            ) : (
              <div className="empty-state" style={{ marginTop: 16, padding: 20 }}>
                <h3 style={{ fontSize: 14 }}>No AI response yet</h3>
                <p style={{ marginBottom: 0 }}>Ask a question to get a plain-language explanation.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
