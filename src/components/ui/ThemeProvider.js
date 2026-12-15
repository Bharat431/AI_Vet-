'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

/** The product uses one fixed dark clinical palette; no light/system mode is exposed. */
const ThemeContext = createContext({ mode: 'dark', resolved: 'dark', setMode: () => {} });

export function ThemeProvider({ children }) {
  const [mode] = useState('dark');
  const [resolved] = useState('dark');

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', 'dark');
    root.setAttribute('data-theme-mode', 'dark');
    root.style.colorScheme = 'dark';
  }, []);

  // Enable theme color transitions only after mount (prevents initial flash/animation).
  useEffect(() => {
    const timer = setTimeout(() => document.documentElement.classList.add('theme-ready'), 50);
    return () => clearTimeout(timer);
  }, []);

  const value = useMemo(() => ({ mode, resolved, setMode: () => {} }), [mode, resolved]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
