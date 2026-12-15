"use client";

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar, Topbar } from '@/components/layout/Shell';

const titles = {
  '/dashboard': 'Overview',
  '/pets': 'My Pets',
  '/appointments': 'Appointments',
  '/prescriptions': 'Prescriptions & History',
  '/ai-assistant': 'AI Assistant',
};

export default function DashboardLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('aivet_sidebar_collapsed');
      setCollapsed(stored === '1');
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem('aivet_sidebar_collapsed', collapsed ? '1' : '0'); } catch {}
  }, [collapsed]);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') setMobileOpen(false); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [mobileOpen]);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store', signal: controller.signal });
        if (!mounted) return;
        if (!res.ok) { router.replace('/login'); return; }
        const data = await res.json().catch(() => ({}));
        if (mounted) setUser(data.user || null);
      } catch {
        // If auth check fails (network/server), send user to login instead of hanging on a blank screen.
        // Only redirect while this effect is still active. Under React Strict Mode
        // the first effect is aborted during cleanup, and that abort must NOT
        // send the user back to /login right after a successful sign-in.
        if (mounted) router.replace('/login');
      } finally {
        clearTimeout(timeout);
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; clearTimeout(timeout); controller.abort(); };
  }, [router]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError('');
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) throw new Error('Logout request failed');
      setUser(null);
      router.replace('/login');
      router.refresh();
    } catch {
      setLogoutError('Could not log out. Please try again.');
      setLoggingOut(false);
    }
  }

  async function handleSwitchOwner(userId) {
    try {
      const res = await fetch('/api/auth/switch', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId }),
      });
      if (res.ok) window.location.href = '/dashboard';
    } catch {
      // no-op: stay on current page
    }
  }

  const title = titles[pathname] || 'Dashboard';

  if (loading) {
    return (
      <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`} style={{ minHeight: '100vh', background: '#0B0D10', color: '#F3F5F8' }}>
        <aside className="sidebar">
          <div className="sidebar-brand">
            <span className="brand-mark" aria-hidden="true">V</span>
            <div><div className="brand-name">AI Vet Task</div><div className="brand-sub">Owner portal</div></div>
          </div>
        </aside>
        <main className="main">
          <div className="topbar"><div className="topbar-left"><div className="topbar-title">Loading workspace...</div></div></div>
          <div className="content">
            <div className="card"><div className="card-body">
              <div className="skeleton skeleton-title" />
              <div className="skeleton skeleton-line" style={{ width: '60%' }} />
              <div className="skeleton skeleton-line" style={{ width: '42%' }} />
            </div></div>
          </div>
        </main>
      </div>
    );
  }

  // Defensive fallback: never render a blank screen.
  if (!user) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0B0D10', color: '#F3F5F8', padding: 24 }}>
        <div className="card" style={{ maxWidth: 480, width: '100%' }}>
          <div className="card-body">
            <h2 style={{ margin: 0, fontSize: 20 }}>Session required</h2>
            <p style={{ marginTop: 8, color: '#9AA4B2' }}>Redirecting to sign in...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''} ${mobileOpen ? 'mobile-nav-open' : ''}`}>
      <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      <Sidebar
        user={user}
        onLogout={handleLogout}
        logoutError={logoutError}
        loggingOut={loggingOut}
        onSwitchOwner={handleSwitchOwner}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <main className="main">
        <Topbar title={title} onMenu={() => setMobileOpen(true)} />
        <div className={`content ${pathname === '/ai-assistant' ? 'assistant-content' : ''}`}>{children}</div>
      </main>
    </div>
  );
}
