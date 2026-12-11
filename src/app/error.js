"use client";

import Link from 'next/link';

export default function Error({ error, reset }) {
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--bg, #0B0D10)', color: 'var(--text, #F3F5F8)' }}>
      <div className="card" style={{ maxWidth: 560, width: '100%' }}>
        <div className="card-body" style={{ padding: 28 }}>
          <p style={{ margin: '0 0 8px', color: 'var(--accent-text, #F08A8E)', fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Page error</p>
          <h2 style={{ margin: '0 0 10px', fontSize: 26, lineHeight: 1.2, letterSpacing: '-0.02em', color: 'var(--text, #F3F5F8)' }}>Something went wrong</h2>
          <p style={{ margin: '0 0 18px', color: 'var(--text-muted, #9AA4B2)', lineHeight: 1.7 }}>
            This page hit an unexpected error. You can try again without losing saved records.
          </p>
          {process.env.NODE_ENV !== 'production' && error?.message ? (
            <div className="notice" style={{ marginBottom: 16, color: '#E7A6A9', wordBreak: 'break-word' }}>
              {String(error.message)}
            </div>
          ) : null}
          <div className="row">
            <button className="btn btn-primary" onClick={() => reset()}>Try again</button>
            <Link className="btn btn-secondary" href="/dashboard">Go to dashboard</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
