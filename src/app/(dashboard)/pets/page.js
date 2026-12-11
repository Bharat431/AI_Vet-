'use client';

import { useEffect, useState } from 'react';

const emptyForm = { name: '', species: '', breed: '', age: '', weight: '', allergies: '', notes: '' };

export default function PetsPage() {
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/pets', { cache: 'no-store' });
      const data = await res.json();
      const list = data.pets || [];
      setPets(list);
      // Restore/pick a selected pet for a smoother multi-pet workflow.
      const stored = typeof window !== 'undefined' ? localStorage.getItem('aivet_selected_pet_id') : '';
      const nextSelected = list.find((p) => p.id === stored)?.id || list[0]?.id || '';
      setSelectedPetId(nextSelected);
      if (nextSelected) localStorage.setItem('aivet_selected_pet_id', nextSelected);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function persistSelected(id) {
    setSelectedPetId(id);
    if (typeof window !== 'undefined') {
      if (id) localStorage.setItem('aivet_selected_pet_id', id);
      else localStorage.removeItem('aivet_selected_pet_id');
    }
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setShowForm(true);
  }

  function openEdit(pet) {
    setEditing(pet);
    setForm({
      name: pet.name || '',
      species: pet.species || '',
      breed: pet.breed || '',
      age: pet.age ?? '',
      weight: pet.weight ?? '',
      allergies: pet.allergies || '',
      notes: pet.notes || '',
    });
    setError('');
    setShowForm(true);
  }

  function validate() {
    if (!form.name.trim()) return 'Pet name is required.';
    if (form.name.trim().length > 60) return 'Pet name is too long.';
    if (form.age !== '' && isNaN(Number(form.age))) return 'Age must be a number.';
    if (form.weight !== '' && isNaN(Number(form.weight))) return 'Weight must be a number.';
    return '';
  }

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    const v = validate();
    if (v) { setError(v); setSaving(false); return; }
    try {
      const url = editing ? `/api/pets/${editing.id}` : '/api/pets';
      const method = editing ? 'PUT' : 'POST';
      const payload = {
        ...form,
        name: form.name.trim(),
        species: form.species.trim(),
        breed: form.breed.trim(),
        allergies: form.allergies.trim(),
        notes: form.notes.trim(),
        age: form.age === '' ? '' : Number(form.age),
        weight: form.weight === '' ? '' : Number(form.weight),
      };
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to save pet.');
        return;
      }
      if (!editing && data.pet?.id) {
        persistSelected(data.pet.id);
      }
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm);
      await load();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(pet) {
    if (!confirm(`Remove ${pet.name}? This cannot be undone.`)) return;
    await fetch(`/api/pets/${pet.id}`, { method: 'DELETE' });
    if (selectedPetId === pet.id) {
      persistSelected('');
    }
    await load();
  }

  const selectedPet = pets.find((p) => p.id === selectedPetId) || null;

  return (
    <div>
      <div className="page-header">
        <div>
          <p style={{ color: 'var(--accent-text)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>Pet profiles</p>
          <h1 className="page-title">My Pets</h1>
          <p className="page-subtitle">Manage profiles for each of your pets. Select a pet to use across appointments and records.</p>
        </div>
        <div className="row">
          {pets.length > 0 && (
            <select
              aria-label="Select active pet"
              value={selectedPetId}
              onChange={(e) => persistSelected(e.target.value)}
              style={{ minWidth: 220 }}
            >
              <option value="">Select active pet...</option>
              {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <button className="btn btn-primary" onClick={openCreate}>Add pet</button>
        </div>
      </div>

      <div className="split-layout">
        <div className="stack-gap">
          {selectedPet && (
            <div className="card" style={{ borderColor: 'rgba(229,72,77,0.25)' }}>
              <div className="card-body" style={{ padding: 16 }}>
                <div className="spread">
                  <div>
                    <div className="small muted" style={{ marginBottom: 4 }}>Active pet</div>
                    <div style={{ fontSize: 16, fontWeight: 650 }}>{selectedPet.name}</div>
                    <div className="small muted">{[selectedPet.species, selectedPet.breed].filter(Boolean).join(' · ') || 'No species/breed set'}</div>
                  </div>
                  <div className="row">
                    <span className="badge badge-accent">Selected</span>
                    <button className="btn btn-secondary btn-sm" onClick={() => openEdit(selectedPet)}>Edit</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {showForm ? (
            <div className="card">
          <div className="card-header">
            <h2 className="card-title">{editing ? 'Edit pet' : 'Add a new pet'}</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</button>
          </div>
          <div className="card-body">
            <form onSubmit={onSubmit} noValidate>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="name">Pet name *</label>
                  <input id="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Luna" />
                </div>
                <div className="form-group">
                  <label htmlFor="species">Species</label>
                  <input id="species" value={form.species} onChange={(e) => setForm({ ...form, species: e.target.value })} placeholder="e.g. Dog, Cat" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="breed">Breed</label>
                  <input id="breed" value={form.breed} onChange={(e) => setForm({ ...form, breed: e.target.value })} placeholder="e.g. Golden Retriever" />
                </div>
                <div className="form-group">
                  <label htmlFor="age">Age (years)</label>
                  <input id="age" type="number" min="0" step="0.1" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} placeholder="e.g. 3" />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="weight">Weight (kg)</label>
                  <input id="weight" type="number" min="0" step="0.1" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} placeholder="e.g. 12.5" />
                </div>
                <div className="form-group">
                  <label htmlFor="allergies">Allergies / conditions</label>
                  <input id="allergies" value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="e.g. chicken allergy, arthritis" />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="notes">Notes</label>
                <textarea id="notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Behavior notes, vet preferences, etc." />
              </div>
              {error ? <div className="error-text" role="alert">{error}</div> : null}
              <div className="form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : (editing ? 'Save changes' : 'Add pet')}</button>
                <button type="button" className="btn btn-secondary" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
          ) : (
            <div className="card">
              <div className="card-body">
                <h2 className="card-title" style={{ marginBottom: 6 }}>Add a pet profile</h2>
                <p className="small muted" style={{ marginBottom: 14 }}>Create a profile to track appointments, prescriptions, and care notes.</p>
                <button className="btn btn-primary" onClick={openCreate}>Add pet</button>
              </div>
            </div>
          )}
        </div>

        <div>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Pet profiles</h2>
              <span className="small muted">{pets.length} {pets.length === 1 ? 'pet' : 'pets'}</span>
            </div>
        <div className="card-body" style={{ paddingTop: 8 }}>
          {loading ? (
            <div className="muted">Loading pets...</div>
          ) : pets.length === 0 ? (
            <div className="empty-state">
              <h3>No pets yet</h3>
              <p>Add your first pet profile to start tracking appointments and care.</p>
              <button className="btn btn-primary btn-sm" onClick={openCreate}>Add a pet</button>
            </div>
          ) : (
            <div className="grid-cards">
              {pets.map((pet) => (
                <div key={pet.id} className="card" style={{ background: 'var(--surface-raised)', borderColor: pet.id === selectedPetId ? 'var(--accent-border)' : 'var(--border)' }}>
                  <div className="card-body">
                    <div className="spread" style={{ marginBottom: 12, gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 18, fontWeight: 650, marginBottom: 2 }}>{pet.name}</div>
                        <div className="muted small">{[pet.species, pet.breed].filter(Boolean).join(' · ') || 'No species/breed set'}</div>
                      </div>
                      <div className="row" style={{ gap: 6 }}>
                        {pet.id === selectedPetId ? <span className="badge badge-accent">Active</span> : <span className="badge">{pet.species || 'Pet'}</span>}
                      </div>
                    </div>
                    <div className="kv" style={{ marginBottom: 14 }}>
                      <div className="k">Age</div><div>{pet.age !== '' && pet.age !== null && pet.age !== undefined ? `${pet.age} yr` : '—'}</div>
                      <div className="k">Weight</div><div>{pet.weight !== '' && pet.weight !== null && pet.weight !== undefined ? `${pet.weight} kg` : '—'}</div>
                      <div className="k">Allergies</div><div>{pet.allergies || '—'}</div>
                      <div className="k">Notes</div><div>{pet.notes || '—'}</div>
                    </div>
                    <div className="row">
                      <button className="btn btn-secondary btn-sm" onClick={() => persistSelected(pet.id)}>{pet.id === selectedPetId ? 'Selected' : 'Select'}</button>
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(pet)}>Edit</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => onDelete(pet)} style={{ color: 'var(--accent-text)' }}>Remove</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
