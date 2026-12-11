import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="auth-shell">
      <div className="container" style={{ maxWidth: 980 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 0.8fr)', gap: 32, alignItems: 'center' }}>
          <div>
            <div className="auth-brand" style={{ marginBottom: 24 }}>
              <span className="brand-mark" aria-hidden="true">V</span>
              <div>
                <div className="brand-name">AI Vet Task</div>
                <div className="brand-sub">Pet owner care portal</div>
              </div>
            </div>

            <p style={{ color: '#E8A5A7', fontSize: 13, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', margin: '0 0 14px' }}>
              Clinical clarity for everyday pet care
            </p>
            <h1 style={{ fontSize: 44, lineHeight: 1.1, margin: '0 0 16px', letterSpacing: '-0.02em', fontWeight: 700 }}>
              Manage your pets, appointments, and care guidance in one place.
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 17, lineHeight: 1.7, margin: '0 0 28px', maxWidth: 640 }}>
              A clean, professional dashboard for pet owners. Track visits and prescriptions, manage multiple pets,
              and use AI-assisted guidance for symptom triage summaries, care plans, and prescription questions.
            </p>

            <div className="row" style={{ marginBottom: 28 }}>
              <Link href="/signup" className="btn btn-primary">Create account</Link>
              <Link href="/login" className="btn btn-secondary">Sign in</Link>
            </div>

            <div className="row" style={{ gap: 18, color: 'var(--text-muted)', fontSize: 13 }}>
              <span>Multi-pet profiles</span>
              <span style={{ color: '#3A4350' }}>•</span>
              <span>Appointment tracking</span>
              <span style={{ color: '#3A4350' }}>•</span>
              <span>Multi-provider AI</span>
            </div>
          </div>

          <div className="card" style={{ padding: 24 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
              What&apos;s included
            </div>
            <div className="stack" style={{ gap: 14 }}>
              <FeatureRow title="Pet management" desc="Add and manage profiles for one or more pets." />
              <FeatureRow title="Appointments" desc="Book, track, and review upcoming and past visits." />
              <FeatureRow title="Prescriptions & history" desc="Keep medication and visit records organized." />
              <FeatureRow title="AI assistant" desc="Task-aware guidance with NVIDIA NIM, OpenRouter, or OpenAI." />
            </div>
            <div className="notice" style={{ marginTop: 18 }}>
              Demo-ready: runs locally with mock data and mock AI responses when API keys are not configured.
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function FeatureRow({ title, desc }) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span style={{ width: 8, height: 8, borderRadius: 99, background: '#E5484D', marginTop: 7, flex: '0 0 8px' }} />
      <div>
        <div style={{ fontSize: 14, fontWeight: 550, color: 'var(--text)' }}>{title}</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{desc}</div>
      </div>
    </div>
  );
}
