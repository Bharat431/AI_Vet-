export default function Loading() {
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="skeleton skeleton-line" style={{ width: 120, height: 10 }} />
          <div className="skeleton skeleton-title" style={{ width: 220, height: 30, marginTop: 10 }} />
          <div className="skeleton skeleton-line" style={{ width: 360 }} />
        </div>
      </div>
      <div className="grid grid-4" style={{ marginBottom: 20 }}>
        {[0,1,2,3].map((i) => (
          <div key={i} className="card stat">
            <div className="skeleton skeleton-line" style={{ width: '45%', height: 10 }} />
            <div className="skeleton skeleton-title" style={{ width: '35%', height: 30, marginTop: 10 }} />
            <div className="skeleton skeleton-line" style={{ width: '60%' }} />
          </div>
        ))}
      </div>
      <div className="grid grid-2">
        {[0,1].map((i) => (
          <div key={i} className="card"><div className="card-body">
            <div className="skeleton skeleton-title" style={{ width: '40%' }} />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" style={{ width: '70%' }} />
          </div></div>
        ))}
      </div>
    </div>
  );
}
