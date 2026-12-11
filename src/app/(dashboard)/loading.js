export default function Loading() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: '#0B0D10',
        color: '#F3F5F8',
        padding: 24,
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
      }}
      aria-busy="true"
      aria-live="polite"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#12161C', border: '1px solid #222934', borderRadius: 12, padding: '14px 16px' }}>
        <div style={{ width: 16, height: 16, border: '2px solid rgba(127,127,127,0.25)', borderTopColor: '#E5484D', borderRadius: '50%' }} />
        <span style={{ fontSize: 14, color: '#9AA4B2' }}>Loading...</span>
      </div>
    </div>
  );
}
