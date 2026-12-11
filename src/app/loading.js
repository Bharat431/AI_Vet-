export default function Loading() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: '#0B0D10',
        color: '#F3F5F8',
        padding: 24,
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif',
      }}
    >
      <div style={{ width: '100%', maxWidth: 420, background: '#12161C', border: '1px solid #222934', borderRadius: 16, padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: 'linear-gradient(180deg,#E5484D 0%,#B83A3F 100%)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>V</div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 650 }}>AI Vet Task</div>
            <div style={{ fontSize: 12, color: '#9AA4B2', marginTop: 2 }}>Loading...</div>
          </div>
        </div>
        <div style={{ height: 10, borderRadius: 999, background: '#171C24', overflow: 'hidden', border: '1px solid #222934' }}>
          <div style={{ width: '45%', height: '100%', background: '#E5484D', borderRadius: 999 }} />
        </div>
        <div style={{ marginTop: 14, fontSize: 13, color: '#9AA4B2' }}>Preparing your workspace.</div>
      </div>
    </main>
  );
}
