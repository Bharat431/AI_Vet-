'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@/components/ui/ThemeProvider';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const navItems = [
  { href: '/dashboard', label: 'Overview', icon: OverviewIcon },
  { href: '/pets', label: 'My Pets', icon: PawIcon },
  { href: '/appointments', label: 'Appointments', icon: CalendarIcon },
  { href: '/prescriptions', label: 'Prescriptions', icon: RxIcon },
  { href: '/ai-assistant', label: 'AI Assistant', icon: SparkIcon },
];

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'PO';
}

export function Sidebar({ user, onLogout, onSwitchOwner, logoutError, loggingOut, collapsed, onToggleCollapse, mobileOpen, onCloseMobile }) {
  const pathname = usePathname();
  const [profiles, setProfiles] = useState([]);
  const [switching, setSwitching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const { mode, setMode } = useTheme();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/profiles', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) setProfiles(data.profiles || []);
      } catch {}
    })();
    return () => { mounted = false; };
  }, [user?.id]);

  useEffect(() => {
    function onDoc(e) { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  useEffect(() => { setMenuOpen(false); }, [pathname, mobileOpen]);

  async function handleSwitch(e) {
    const userId = e.target.value;
    if (!userId || userId === user?.id) return;
    setSwitching(true);
    try { await onSwitchOwner?.(userId); } finally { setSwitching(false); }
  }

  return (
    <aside className="sidebar" aria-label="Sidebar">
      <div className="sidebar-brand">
        <span className="brand-mark" aria-hidden="true">V</span>
        <div style={{ minWidth: 0 }}>
          <div className="brand-name">AI Vet Task</div>
          <div className="brand-sub">Owner portal</div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Main navigation">
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className={`nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onCloseMobile} title={collapsed ? item.label : undefined}>
              <Icon className="nav-icon" />
              <span className="nav-label">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-footer" ref={menuRef} style={{ position: 'relative' }}>
        {menuOpen && (
          <div className="popover" style={{ left: 0, right: 0, bottom: 'calc(100% + 8px)', top: 'auto', width: 'auto' }}>
            <div className="popover-section" style={{ paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{user?.name || 'Pet Owner'}</div>
              <div className="small muted" style={{ marginTop: 2, wordBreak: 'break-word' }}>{user?.email || ''}</div>
            </div>
            <div className="popover-section">
              <div className="popover-label">Appearance</div>
              <div className="segmented" role="radiogroup" aria-label="Theme mode" style={{ width: '100%' }}>
                {['system','light','dark'].map((m) => (
                  <button key={m} type="button" className={`seg-btn ${mode === m ? 'active' : ''}`} style={{ flex: 1, minWidth: 0 }} onClick={() => setMode(m)} aria-pressed={mode===m}>
                    {m[0].toUpperCase() + m.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            {profiles.length > 0 && (
              <div className="popover-section" style={{ paddingTop: 0 }}>
                <label htmlFor="owner-switcher" className="popover-label" style={{ display: 'block' }}>Switch demo profile</label>
                <select id="owner-switcher" value={user?.id || ''} onChange={handleSwitch} disabled={switching} style={{ width: '100%', minHeight: 36, fontSize: 12 }}>
                  {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <div className="small muted" style={{ marginTop: 6 }}>Demo/local only.</div>
              </div>
            )}
            <div style={{ padding: 6, borderTop: '1px solid var(--border)', display: 'grid', gap: 4 }}>
              <button type="button" className="menu-item muted" onClick={onToggleCollapse}>
                <span style={{ width: 16, display: 'inline-flex' }}>{collapsed ? '»' : '«'}</span>
                <span>{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
              </button>
            </div>
          </div>
        )}

        <button type="button" className="sidebar-profile" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label={`User options for ${user?.name || 'Pet Owner'}`} title={collapsed ? 'Profile options' : undefined}>
          <span className="avatar" aria-hidden="true">{initials(user?.name)}</span>
          <span className="user-meta">
            <span className="user-name">{user?.name || 'Pet Owner'}</span>
            <span className="user-email">{user?.email || ''}</span>
          </span>
        </button>
        <button type="button" className="sidebar-logout" onClick={onLogout} disabled={loggingOut} aria-label="Log out" title={collapsed ? 'Log out' : undefined}>
          <LogoutIcon className="nav-icon" style={{ width: 16, height: 16 }} />
          <span className="sidebar-logout-label">{loggingOut ? 'Logging out...' : 'Log out'}</span>
        </button>
        {logoutError ? <p className="sidebar-logout-error" role="alert">{logoutError}</p> : null}
      </div>
    </aside>
  );
}

export function Topbar({ title, onMenu }) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button type="button" className="mobile-menu-btn" onClick={onMenu} aria-label="Open menu">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
        <div className="topbar-title">{title}</div>
      </div>
      <div className="topbar-right">
        <ThemeToggle />
      </div>
    </header>
  );
}

/* Icons (inline SVG, 1.75px stroke, 20px grid, currentColor) */
function OverviewIcon({ className, style }) {
  return <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/></svg>;
}
function PawIcon({ className, style }) {
  return <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="7" cy="7" r="1.8"/><circle cx="17" cy="7" r="1.8"/><circle cx="4.5" cy="13" r="1.6"/><circle cx="19.5" cy="13" r="1.6"/><path d="M12 20c-2.6 0-5.2-1.8-5.2-4.3 0-2 1.7-3.3 3.3-3.8.7-.2 1.2-.8 1.9-.8s1.2.6 1.9.8c1.6.5 3.3 1.8 3.3 3.8 0 2.5-2.6 4.3-5.2 4.3z"/></svg>;
}
function CalendarIcon({ className, style }) {
  return <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>;
}
function RxIcon({ className, style }) {
  return <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h6a4 4 0 0 1 0 8H7zM7 3v18M7 11l9 10M16 11l-4 4"/></svg>;
}
function SparkIcon({ className, style }) {
  return <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3zM18.5 14l.9 2.3 2.1.8-2.1.8-.9 2.3-.8-2.3-2.2-.8 2.2-.8.8-2.3z"/></svg>;
}
function LogoutIcon({ className, style }) {
  return <svg className={className} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
}
