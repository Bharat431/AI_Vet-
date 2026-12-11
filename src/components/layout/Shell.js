'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

const navItems = [
  { href: '/dashboard', label: 'Overview', icon: OverviewIcon },
  { href: '/pets', label: 'My Pets', icon: PawIcon },
  { href: '/appointments', label: 'Appointments', icon: CalendarIcon },
  { href: '/prescriptions', label: 'Prescriptions', icon: RxIcon },
  { href: '/ai-assistant', label: 'AI Assistant', icon: SparkIcon },
];

export function Sidebar({ user, onLogout, onSwitchOwner }) {
  const pathname = usePathname();
  const [profiles, setProfiles] = useState([]);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/profiles', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) setProfiles(data.profiles || []);
      } catch {
        // ignore - switcher is a convenience feature
      }
    })();
    return () => { mounted = false; };
  }, [user?.id]);

  async function handleSwitch(e) {
    const userId = e.target.value;
    if (!userId || userId === user?.id) return;
    setSwitching(true);
    try {
      await onSwitchOwner?.(userId);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-mark" aria-hidden="true">V</span>
        <div>
          <div className="brand-name" style={{ fontSize: 15 }}>AI Vet Task</div>
          <div className="brand-sub">Owner portal</div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Main navigation">
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className={`nav-item ${active ? 'active' : ''}`}>
              <Icon className="nav-icon" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="user-block">
          <div className="user-name">{user?.name || 'Pet Owner'}</div>
          <div className="user-email">{user?.email || ''}</div>
          {(user?.phone || user?.city) ? (
            <div className="small muted" style={{ marginTop: 6 }}>
              {[user.phone, user.city].filter(Boolean).join(' • ')}
            </div>
          ) : null}
        </div>

        {profiles.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            <label htmlFor="owner-switcher" className="small muted" style={{ display: 'block', marginBottom: 6 }}>Active owner</label>
            <select
              id="owner-switcher"
              value={user?.id || ''}
              onChange={handleSwitch}
              disabled={switching}
              style={{ width: '100%', padding: '8px 10px', fontSize: 12 }}
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>{p.name}{p.email ? ` (${p.email})` : ''}</option>
              ))}
            </select>
            <div className="small muted" style={{ marginTop: 6 }}>Demo switcher (local profiles).</div>
          </div>
        )}

        <button className="btn btn-secondary btn-sm" style={{ width: '100%' }} onClick={onLogout}>
          Sign out
        </button>
      </div>
    </aside>
  );
}

export function Topbar({ title, right }) {
  return (
    <header className="topbar">
      <div className="topbar-title">{title}</div>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

/* Simple inline SVG icons (no external dependency). */
function OverviewIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" />
    </svg>
  );
}
function PawIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7" cy="7" r="2" /><circle cx="17" cy="7" r="2" /><circle cx="4.5" cy="13" r="1.8" /><circle cx="19.5" cy="13" r="1.8" />
      <path d="M12 20c-2.5 0-5-1.8-5-4.2 0-2 1.7-3.3 3.2-3.8.7-.2 1.2-.7 1.8-.7s1.1.5 1.8.7c1.5.5 3.2 1.8 3.2 3.8 0 2.4-2.5 4.2-5 4.2z" />
    </svg>
  );
}
function CalendarIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}
function RxIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 3h6a4 4 0 0 1 0 8H7zM7 3v18M7 11l9 10M16 11l-4 4" />
    </svg>
  );
}
function SparkIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM18.5 14l.9 2.3 2.1.8-2.1.8-.9 2.3-.8-2.3-2.2-.8 2.2-.8.8-2.3z" />
    </svg>
  );
}
