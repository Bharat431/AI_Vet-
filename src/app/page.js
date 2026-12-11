import Link from 'next/link';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export default function HomePage() {
  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 10, background: 'color-mix(in srgb, var(--bg) 88%, transparent)', backdropFilter: 'blur(10px)', borderBottom: '1px solid var(--border)' }}>
        <div className="container" style={{ minHeight: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div className="row" style={{ gap: 10 }}>
            <span className="brand-mark" aria-hidden="true">V</span>
            <div>
              <div className="brand-name">AI Vet Task</div>
              <div className="brand-sub">Pet owner care portal</div>
            </div>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <ThemeToggle />
            <Link href="/login" className="btn btn-secondary">Sign in</Link>
            <Link href="/signup" className="btn btn-primary">Create account</Link>
          </div>
        </div>
      </header>

      <div className="container" style={{ paddingTop: 56, paddingBottom: 56 }}>
        <div className="landing-hero">
          <div>
            <p style={{ color: 'var(--accent-text)', fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', margin: '0 0 14px' }}>
              Clinical clarity for everyday pet care
            </p>
            <h1 style={{ fontSize: 'clamp(32px, 5vw, 48px)', lineHeight: 1.08, margin: '0 0 16px', letterSpacing: '-0.02em', fontWeight: 750, maxWidth: 760 }}>
              Manage your pets, appointments, and care guidance in one place.
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 17, lineHeight: 1.75, margin: '0 0 28px', maxWidth: 640 }}>
              A calm owner portal for pet profiles, visit scheduling, prescriptions, and practical AI-assisted guidance. Built for clarity, not noise.
            </p>
            <div className="row" style={{ marginBottom: 24 }}>
              <Link href="/signup" className="btn btn-primary" style={{ minHeight: 44, padding: '0 20px' }}>Create account</Link>
              <Link href="/login" className="btn btn-secondary" style={{ minHeight: 44, padding: '0 20px' }}>Sign in</Link>
            </div>
            <div className="landing-features">
              <Feature icon="paw" title="Pet profiles" desc="Keep key details, allergies, and notes in one record." />
              <Feature icon="cal" title="Visits & meds" desc="Track appointments, prescriptions, and history." />
              <Feature icon="ai" title="Care guidance" desc="Ask for plain-language checklists and explanations." />
            </div>
          </div>

          <div className="card" style={{ overflow: 'hidden' }} aria-label="Product preview">
            <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: 'var(--surface-raised)' }}>
              <div className="row" style={{ gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: '#E5484D', opacity: 0.7 }} />
                <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--border-strong)' }} />
                <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--border-strong)' }} />
              </div>
              <span className="small muted">Dashboard preview</span>
            </div>
            <div style={{ padding: 18, background: 'var(--surface-sunken)' }}>
              <div className="grid grid-2" style={{ marginBottom: 14 }}>
                <PreviewStat label="Registered pets" value="3" meta="Profiles you manage" />
                <PreviewStat label="Upcoming visits" value="2" meta="Next: Bella, Fri 10:30" />
              </div>
              <div className="card" style={{ marginBottom: 14 }}>
                <div className="card-header" style={{ padding: '12px 14px' }}><span className="card-title">Upcoming appointments</span></div>
                <div style={{ padding: '6px 14px' }}>
                  {[
                    ['Bella', 'Fri 10:30 AM', 'Checkup', 'Scheduled'],
                    ['Milo', 'Mon 2:00 PM', 'Vaccination', 'Scheduled'],
                  ].map((r) => (
                    <div key={r[0]+r[1]} style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 1fr auto', gap: 10, padding: '10px 0', borderBottom: '1px solid var(--border)', fontSize: 12, alignItems: 'center' }}>
                      <span style={{ fontWeight: 600 }}>{r[0]}</span>
                      <span className="muted tabular">{r[1]}</span>
                      <span className="muted">{r[2]}</span>
                      <span className="badge badge-accent">{r[3]}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="notice" style={{ margin: 0, fontSize: 12 }}>
                <strong style={{ color: 'var(--text)' }}>Safety note:</strong> AI guidance is non-diagnostic. Contact a veterinarian for urgent symptoms.
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginTop: 40, paddingTop: 20, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }} className="small muted">
          <span>AI Vet Task — demo owner portal</span>
          <span>Local JSON storage. No secrets in client code.</span>
        </div>
      </div>
    </main>
  );
}

function Feature({ icon, title, desc }) {
  return (
    <div className="card" style={{ padding: 16, background: 'var(--surface)' }}>
      <div style={{ width: 32, height: 32, borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10, border: '1px solid var(--accent-border)' }}>
        {icon === 'paw' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"><circle cx="7" cy="7" r="1.8"/><circle cx="17" cy="7" r="1.8"/><circle cx="4.5" cy="13" r="1.6"/><circle cx="19.5" cy="13" r="1.6"/><path d="M12 20c-2.6 0-5.2-1.8-5.2-4.3 0-2 1.7-3.3 3.3-3.8.7-.2 1.2-.8 1.9-.8s1.2.6 1.9.8c1.6.5 3.3 1.8 3.3 3.8 0 2.5-2.6 4.3-5.2 4.3z"/></svg>}
        {icon === 'cal' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>}
        {icon === 'ai' && <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3z"/></svg>}
      </div>
      <div style={{ fontSize: 14, fontWeight: 650, marginBottom: 4, letterSpacing: '-0.01em' }}>{title}</div>
      <div className="small muted">{desc}</div>
    </div>
  );
}

function PreviewStat({ label, value, meta }) {
  return (
    <div className="card stat" style={{ padding: 14 }}>
      <div className="stat-label" style={{ marginBottom: 8 }}>{label}</div>
      <div className="stat-value" style={{ fontSize: 26 }}>{value}</div>
      <div className="stat-meta">{meta}</div>
    </div>
  );
}
