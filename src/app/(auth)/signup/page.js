'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', city: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  function onChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setError('');
    const email = form.email.trim().toLowerCase();
    const name = form.name.trim();
    if (!name || !email || !form.password) {
      setError('Name, email, and password are required.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          password: form.password,
          phone: form.phone.trim(),
          city: form.city.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          const wait = data.retryAfterSec ? ` Try again in ${data.retryAfterSec}s.` : '';
          setError((data.error || 'Too many attempts.') + wait);
        } else {
          setError(data.error || 'Unable to create account.');
        }
        return;
      }
      // Replace so the browser Back button cannot return to the signup form.
      // Refresh ensures the newly set session cookie is reflected immediately.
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

          <p style={{ color: 'var(--accent-text)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', margin: '0 0 10px' }}>Get started</p>
          <h1 className="auth-title">Create account</h1>
          <p className="auth-desc">Set up your owner profile to manage pets, appointments, and care records.</p>

          <form onSubmit={onSubmit} noValidate aria-busy={loading}>
            <div className="form-group">
              <label htmlFor="name">Full name</label>
              <input id="name" name="name" type="text" autoComplete="name" required maxLength={80} value={form.name} onChange={onChange} placeholder="Your name" disabled={loading} />
            </div>
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} value={form.email} onChange={onChange} placeholder="you@example.com" disabled={loading} />
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={form.password} onChange={onChange} placeholder="At least 8 characters" disabled={loading} />
              <div className="help-text">Use at least 8 characters. Credentials are stored in the local app account store.</div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="phone">Phone (optional)</label>
                <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={40} value={form.phone} onChange={onChange} placeholder="Phone number" disabled={loading} />
              </div>
              <div className="form-group">
                <label htmlFor="city">City (optional)</label>
                <input id="city" name="city" type="text" autoComplete="address-level2" maxLength={80} value={form.city} onChange={onChange} placeholder="City" disabled={loading} />
              </div>
            </div>

            {error ? <div className="alert alert-error" role="alert" style={{ marginTop: 8 }}>{error}</div> : null}

            <div className="form-actions" style={{ marginTop: 24 }}>
              <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: 44 }} disabled={loading}>
                {loading ? (<><span className="spinner" aria-hidden="true" style={{ marginRight: 8 }} />Creating account...</>) : 'Create account'}
              </button>
            </div>
          </form>

          <div className="auth-footer">
            Already have an account? <Link href="/login" className="auth-link">Sign in</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
