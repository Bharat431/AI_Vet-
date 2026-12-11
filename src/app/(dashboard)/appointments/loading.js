export default function Loading() {
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="skeleton skeleton-line" style={{ width: 100, height: 10 }} />
          <div className="skeleton skeleton-title" style={{ width: 220, height: 30, marginTop: 10 }} />
          <div className="skeleton skeleton-line" style={{ width: 320 }} />
        </div>
      </div>
      <div className="card"><div className="card-body">
        <div className="skeleton skeleton-title" style={{ width: '30%' }} />
        {[0,1,2,3,4].map((i) => <div key={i} className="skeleton skeleton-line" style={{ height: 14, margin: '14px 0' }} />)}
      </div></div>
    </div>
  );
}
