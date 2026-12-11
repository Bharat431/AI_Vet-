'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatDateTime } from '@/lib/utils';

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [pets, setPets] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [selectedPetId, setSelectedPetId] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [pRes, aRes, rRes] = await Promise.all([
          fetch('/api/pets', { cache: 'no-store' }),
          fetch('/api/appointments', { cache: 'no-store' }),
          fetch('/api/prescriptions', { cache: 'no-store' }),
        ]);
        const [pData, aData, rData] = await Promise.all([
          pRes.ok ? pRes.json() : { pets: [] },
          aRes.ok ? aRes.json() : { appointments: [] },
          rRes.ok ? rRes.json() : { prescriptions: [] },
        ]);
        if (!mounted) return;
        const petList = pData.pets || [];
        setPets(petList);
        setAppointments(aData.appointments || []);
        setPrescriptions(rData.prescriptions || []);
        const stored = typeof window !== 'undefined' ? localStorage.getItem('aivet_selected_pet_id') : '';
        const next = petList.find((p) => p.id === stored)?.id || petList[0]?.id || '';
        setSelectedPetId(next);
        if (next && typeof window !== 'undefined') localStorage.setItem('aivet_selected_pet_id', next);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  function onSelectPet(id) {
    setSelectedPetId(id);
    if (typeof window !== 'undefined') {
      if (id) localStorage.setItem('aivet_selected_pet_id', id);
      else localStorage.removeItem('aivet_selected_pet_id');
    }
  }

  const activePet = useMemo(() => pets.find((p) => p.id === selectedPetId) || null, [pets, selectedPetId]);

  const stats = useMemo(() => {
    const now = new Date();
    const scopedAppts = selectedPetId ? appointments.filter((a) => a.petId === selectedPetId) : appointments;
    const scopedRx = selectedPetId ? prescriptions.filter((p) => p.petId === selectedPetId) : prescriptions;
    const upcoming = scopedAppts.filter((a) => {
      const dt = new Date(`${a.date}T${a.time || '00:00'}`);
      return !Number.isNaN(dt.getTime()) && dt >= now && a.status !== 'Cancelled';
    });
    const activeRx = scopedRx.filter((p) => p.status === 'Active');
    return {
      pets: pets.length,
      upcoming: upcoming.length,
      activeRx: activeRx.length,
      records: scopedRx.length,
    };
  }, [pets, appointments, prescriptions, selectedPetId]);

  const nextAppointments = useMemo(() => {
    const now = new Date();
    return appointments
      .filter((a) => {
        if (selectedPetId && a.petId !== selectedPetId) return false;
        const dt = new Date(`${a.date}T${a.time || '00:00'}`);
        return !Number.isNaN(dt.getTime()) && dt >= now && a.status !== 'Cancelled';
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      .slice(0, 4);
  }, [appointments, selectedPetId]);

  const recentRecords = useMemo(() => {
    return prescriptions
      .filter((p) => (selectedPetId ? p.petId === selectedPetId : true))
      .slice(0, 4);
  }, [prescriptions, selectedPetId]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">A quick view of your pets, upcoming visits, and care records.</p>
        </div>
        <div className="row">
          <Link href="/appointments" className="btn btn-secondary">Book appointment</Link>
          <Link href="/ai-assistant" className="btn btn-primary">Open AI assistant</Link>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-body" style={{ padding: 16 }}>
          <div className="spread" style={{ gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div className="small muted" style={{ marginBottom: 4 }}>Active pet context</div>
              {activePet ? (
                <>
                  <div style={{ fontSize: 18, fontWeight: 650 }}>{activePet.name}</div>
                  <div className="small muted">
                    {[activePet.species, activePet.breed].filter(Boolean).join(' · ') || 'Pet profile'}
                    {activePet.age !== '' && activePet.age !== undefined ? ` · ${activePet.age} yr` : ''}
                    {activePet.weight !== '' && activePet.weight !== undefined ? ` · ${activePet.weight} kg` : ''}
                  </div>
                </>
              ) : (
                <div className="muted">No pet selected yet. Add a pet to personalize the dashboard and AI assistant.</div>
              )}
            </div>
            <div className="row">
              <select
                aria-label="Switch active pet"
                value={selectedPetId}
                onChange={(e) => onSelectPet(e.target.value)}
                style={{ minWidth: 220 }}
              >
                <option value="">{pets.length ? 'All pets (no active filter)' : 'No pets available'}</option>
                {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <Link href="/pets" className="btn btn-secondary btn-sm">Manage pets</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        <StatCard label="Registered pets" value={loading ? '-' : stats.pets} meta="Profiles you manage" />
        <StatCard label="Upcoming appointments" value={loading ? '-' : stats.upcoming} meta={selectedPetId ? 'For active pet' : 'All pets'} />
        <StatCard label="Active prescriptions" value={loading ? '-' : stats.activeRx} meta={selectedPetId ? 'For active pet' : 'All pets'} />
        <StatCard label="History records" value={loading ? '-' : stats.records} meta={selectedPetId ? 'For active pet' : 'All pets'} />
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Upcoming appointments</h2>
            <Link href="/appointments" className="btn btn-ghost btn-sm">View all</Link>
          </div>
          <div className="card-body" style={{ paddingTop: 8 }}>
            {loading ? (
              <div className="muted">Loading appointments...</div>
            ) : nextAppointments.length === 0 ? (
              <div className="empty-state">
                <h3>No upcoming appointments</h3>
                <p>{selectedPetId ? 'No scheduled visits for this pet.' : 'Schedule a visit to keep your pet\'s care on track.'}</p>
                <Link href="/appointments" className="btn btn-primary btn-sm">Book an appointment</Link>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Pet</th>
                    <th>When</th>
                    <th>Reason</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {nextAppointments.map((a) => (
                    <tr key={a.id}>
                      <td>{a.petName || '-'}</td>
                      <td>{formatDateTime(`${a.date}T${a.time || '00:00'}`)}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{a.reason || a.type || 'Visit'}</td>
                      <td><StatusBadge status={a.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Recent prescriptions & history</h2>
            <Link href="/prescriptions" className="btn btn-ghost btn-sm">View all</Link>
          </div>
          <div className="card-body" style={{ paddingTop: 8 }}>
            {loading ? (
              <div className="muted">Loading records...</div>
            ) : recentRecords.length === 0 ? (
              <div className="empty-state">
                <h3>No records yet</h3>
                <p>{selectedPetId ? 'No prescriptions or visit history for this pet yet.' : 'Add prescriptions or visit history to keep care organized.'}</p>
                <Link href="/prescriptions" className="btn btn-primary btn-sm">Add record</Link>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Pet</th>
                    <th>Record</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentRecords.map((r) => (
                    <tr key={r.id}>
                      <td>{r.petName || '-'}</td>
                      <td>
                        <div style={{ fontWeight: 550 }}>{r.medication || (r.entryType === 'visit' ? 'Visit record' : 'Prescription')}</div>
                        <div className="small muted">{r.entryType === 'visit' ? 'Visit/medical history' : 'Prescription'}</div>
                      </td>
                      <td><span className={`badge ${r.status === 'Active' ? 'badge-accent' : 'badge-muted'}`}>{r.status || '—'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Quick actions</h2>
        </div>
        <div className="card-body">
          <div className="grid grid-4">
            <QuickAction href="/pets" title="Add a pet profile" desc="Store species, breed, age, weight, allergies, and notes." />
            <QuickAction href="/appointments" title="Schedule a visit" desc="Book and manage upcoming appointments per pet." />
            <QuickAction href="/prescriptions" title="Track prescriptions" desc="Record medications and visit/medical history." />
            <QuickAction href="/ai-assistant" title="Ask the AI assistant" desc="Use build.nvidia or OpenRouter with pet context." />
          </div>
          <div className="notice notice-accent" style={{ marginTop: 18 }}>
            The AI assistant provides general, non-diagnostic guidance only. For urgent symptoms or emergencies, contact a veterinarian or emergency clinic immediately.
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, meta }) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-meta">{meta}</div>
    </div>
  );
}

function QuickAction({ href, title, desc }) {
  return (
    <Link href={href} className="card" style={{ padding: 14, display: 'block', borderColor: '#262E39', background: '#141920' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{title}</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{desc}</div>
        </div>
        <span style={{ color: '#E07A7E', fontSize: 16, lineHeight: 1 }} aria-hidden="true">→</span>
      </div>
    </Link>
  );
}

function StatusBadge({ status }) {
  const s = String(status || '').toLowerCase();
  const cls = s === 'scheduled' ? 'badge-accent' : s === 'completed' ? 'badge-success' : 'badge-muted';
  return <span className={`badge ${cls}`}>{status || 'Unknown'}</span>;
}
