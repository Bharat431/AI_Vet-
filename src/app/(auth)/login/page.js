'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setError('');
    const email = form.email.trim().toLowerCase();
    if (!email || !form.password) {
      setError('Email and password are required.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: form.password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          const wait = data.retryAfterSec ? ` Try again in ${data.retryAfterSec}s.` : '';
          setError((data.error || 'Too many attempts.') + wait);
        } else {
          setError(data.error || 'Unable to sign in.');
        }
        return;
      }
      // Hard navigation guarantees the new session cookie is included and the
      // dashboard performs a fresh auth check immediately after login.
      if (typeof window !== 'undefined') {
        window.location.assign('/dashboard');
        return;
      }
      router.replace('/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-shell" style={{ position: 'relative' }}>
      <div style={{ position: 'absolute', top: 16, right: 16 }}><ThemeToggle /></div>
      <div className="auth-card card">
        <div className="card-body" style={{ padding: 32 }}>
          <div className="auth-brand">
            <span className="brand-mark" aria-hidden="true">V</span>
            <div>
              <div className="brand-name">AI Vet Task</div>
              <div className="brand-sub">Pet owner care portal</div>
            </div>
          </div>

          <p style={{ color: 'var(--accent-text)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', margin: '0 0 10px' }}>Welcome back</p>
          <h1 className="auth-title">Sign in</h1>
          <p className="auth-desc">Access your pets, appointments, prescriptions, and AI assistant.</p>

          <form onSubmit={onSubmit} noValidate aria-busy={loading}>
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" disabled={loading} />
            </div>
            <div className="form-group">
              <label htmlFor="passcode">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="passcode"
                  name="passcode"
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  maxLength={128}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Enter your password"
                  disabled={loading}
                  aria-describedby="passcode-help"
                  style={{
                    paddingRight: 72,
                    WebkitTextSecurity: showPassword ? 'none' : 'disc',
                  }}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-controls="passcode"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  disabled={loading}
                  style={{
                    position: 'absolute',
                    top: '50%',
                    right: 6,
                    transform: 'translateY(-50%)',
                    minHeight: 28,
                    padding: '0 8px',
                  }}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <span id="passcode-help" className="sr-only">
                Password is hidden by default. Use the Show button to reveal it.
              </span>
            </div>

            {error ? <div className="alert alert-error" role="alert" style={{ marginTop: 8 }}>{error}</div> : null}

            <div className="form-actions" style={{ marginTop: 24 }}>
              <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: 44 }} disabled={loading}>
                {loading ? (<><span className="spinner" aria-hidden="true" style={{ marginRight: 8 }} />Signing in...</>) : 'Sign in'}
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
