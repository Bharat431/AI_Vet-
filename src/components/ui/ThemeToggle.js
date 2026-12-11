'use client';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from './ThemeProvider';

function SunIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.22 4.22l1.77 1.77M17.01 17.01l1.77 1.77M2 12h2.5M19.5 12H22M4.22 19.78l1.77-1.77M17.01 6.99l1.77-1.77"/></svg>;
}
function MoonIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3c.2 0 .4 0 .6.02A7 7 0 0 0 21 12.17c0 .21 0 .42-.01.62z"/></svg>;
}

export function ThemeToggle({ className = '' }) {
  const { mode, setMode, resolved } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    function onDoc(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  return (
    <div ref={ref} style={{ position: 'relative' }} className={className}>
      <button type="button" className="icon-btn" aria-label="Theme settings" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(v => !v)} title={`Theme: ${mode}`}>
        {resolved === 'dark' ? <MoonIcon /> : <SunIcon />}
      </button>
      {open && (
        <div className="popover" role="menu" aria-label="Theme" style={{ right: 0 }}>
          <div className="popover-section">
            <div className="popover-label">Appearance</div>
            <div className="segmented" style={{ width: '100%' }}>
              {['system','light','dark'].map((m) => (
                <button key={m} type="button" className={`seg-btn ${mode === m ? 'active' : ''}`} style={{ flex: 1 }} onClick={() => setMode(m)}>
                  {m[0].toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
