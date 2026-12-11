export default function Loading() {
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="skeleton skeleton-line" style={{ width: 100, height: 10 }} />
          <div className="skeleton skeleton-title" style={{ width: 180, height: 30, marginTop: 10 }} />
          <div className="skeleton skeleton-line" style={{ width: 340 }} />
        </div>
      </div>
      <div className="grid grid-2">
        {[0,1,2,3].map((i) => (
          <div key={i} className="card"><div className="card-body">
            <div className="skeleton skeleton-title" style={{ width: '45%' }} />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line" style={{ width: '80%' }} />
            <div className="skeleton skeleton-line" style={{ width: '60%' }} />
          </div></div>
        ))}
      </div>
    </div>
  );
}
