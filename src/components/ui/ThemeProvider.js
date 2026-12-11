'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const ThemeContext = createContext({ mode: 'system', resolved: 'dark', setMode: () => {} });
const KEY = 'aivet_theme';

function resolve(mode) {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState('system');
  const [resolved, setResolved] = useState('dark');

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY);
      const initial = (stored === 'light' || stored === 'dark' || stored === 'system') ? stored : 'system';
      setModeState(initial);
      setResolved(resolve(initial));
    } catch {
      setResolved(resolve('system'));
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const next = resolve(mode);
    setResolved(next);
    root.setAttribute('data-theme', next);
    root.setAttribute('data-theme-mode', mode);
    root.style.colorScheme = next;
    try { localStorage.setItem(KEY, mode); } catch {}
  }, [mode]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => { if (mode === 'system') { const next = resolve('system'); setResolved(next); document.documentElement.setAttribute('data-theme', next); document.documentElement.style.colorScheme = next; } };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [mode]);

  // Enable theme color transitions only after mount (prevents initial flash/animation).
  useEffect(() => {
    const t = setTimeout(() => document.documentElement.classList.add('theme-ready'), 50);
    return () => clearTimeout(t);
  }, []);

  const value = useMemo(() => ({ mode, resolved, setMode: setModeState }), [mode, resolved]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
