'use client';

/** Dark palette is fixed; this is a non-interactive status indicator. */
export function ThemeToggle({ className = '' }) {
  return (
    <span className={`icon-btn ${className}`.trim()} title="Dark theme" aria-label="Dark theme enabled">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12.79A9 9 0 1 1 11.21 3c.2 0 .4 0 .6.02A7 7 0 0 0 21 12.17c0 .21 0 .42-.01.62z" />
      </svg>
    </span>
  );
}
