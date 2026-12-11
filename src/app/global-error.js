"use client";

import Link from 'next/link';

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en" style={{ backgroundColor: '#0B0D10', colorScheme: 'dark' }}>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#0B0D10',
          color: '#F3F5F8',
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
          padding: 24,
        }}
      >
        <div style={{ maxWidth: 560, width: '100%', background: '#12161C', border: '1px solid #222934', borderRadius: 16, padding: 28, boxShadow: '0 10px 28px rgba(0,0,0,0.35)' }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(180deg,#E5484D 0%,#B83A3F 100%)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, marginBottom: 16 }}>V</div>
          <p style={{ margin: '0 0 8px', color: '#F08A8E', fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Application error</p>
          <h1 style={{ margin: '0 0 10px', fontSize: 28, lineHeight: 1.2, letterSpacing: '-0.02em' }}>Something went wrong</h1>
          <p style={{ margin: '0 0 18px', color: '#9AA4B2', lineHeight: 1.7 }}>
            The app hit an unexpected error. Your saved data was not changed by this screen.
          </p>
          {process.env.NODE_ENV !== 'production' && error?.message ? (
            <pre style={{ margin: '0 0 18px', padding: 12, background: '#0F1318', border: '1px solid #222934', borderRadius: 8, color: '#E7A6A9', whiteSpace: 'pre-wrap', fontSize: 12, lineHeight: 1.6 }}>
              {String(error.message)}
            </pre>
          ) : null}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => reset()}
              style={{ background: '#E5484D', color: '#fff', border: '1px solid #E5484D', borderRadius: 8, padding: '10px 16px', fontWeight: 600, cursor: 'pointer', minHeight: 40 }}
            >
              Try again
            </button>
            <Link
              href="/"
              style={{ background: '#171C24', color: '#F3F5F8', border: '1px solid #2D3643', borderRadius: 8, padding: '10px 16px', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 40 }}
            >
              Go to home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
