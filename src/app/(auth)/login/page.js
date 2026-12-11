'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Unable to sign in.');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card card">
        <div className="card-body" style={{ padding: 32 }}>
          <div className="auth-brand">
            <span className="brand-mark" aria-hidden="true">V</span>
            <div>
              <div className="brand-name">AI Vet Task</div>
              <div className="brand-sub">Pet owner care portal</div>
            </div>
          </div>

          <h1 className="auth-title">Sign in</h1>
          <p className="auth-desc">Access your pets, appointments, prescriptions, and AI assistant.</p>

          <form onSubmit={onSubmit} noValidate>
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
              />
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Enter your password"
              />
            </div>

            {error ? <div className="error-text" role="alert">{error}</div> : null}

            <div className="form-actions" style={{ marginTop: 24 }}>
              <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: 44 }} disabled={loading}>
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </div>
          </form>

          <div className="auth-footer">
            Don&apos;t have an account? <Link href="/signup" className="auth-link">Create one</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
