'use client';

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

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!res.ok) {
          router.replace('/login');
          return;
        }
        const data = await res.json();
        if (mounted) setUser(data.user);
      } catch {
        router.replace('/login');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [router]);

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
    }
  }

  async function handleSwitchOwner(userId) {
    const res = await fetch('/api/auth/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      // Reload to re-fetch all owner-scoped data and keep UI consistent.
      window.location.href = '/dashboard';
    }
  }

  const title = titles[pathname] || 'Dashboard';

  if (loading) {
    return (
      <div className="app-shell">
        <aside className="sidebar">
          <div className="sidebar-brand">
            <span className="brand-mark" aria-hidden="true">V</span>
            <div>
              <div className="brand-name" style={{ fontSize: 15 }}>AI Vet Task</div>
              <div className="brand-sub">Owner portal</div>
            </div>
          </div>
        </aside>
        <main className="main">
          <div className="topbar"><div className="topbar-title">Loading...</div></div>
          <div className="content" style={{ color: 'var(--text-muted)' }}>Checking session...</div>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar user={user} onLogout={handleLogout} onSwitchOwner={handleSwitchOwner} />
      <main className="main">
        <Topbar
          title={title}
          right={<span className="small muted">Signed in as {user?.name || 'owner'}</span>}
        />
        <div className="content">{children}</div>
      </main>
    </div>
  );
}
