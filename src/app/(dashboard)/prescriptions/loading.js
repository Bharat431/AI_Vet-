export default function Loading() {
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="skeleton skeleton-line" style={{ width: 100, height: 10 }} />
          <div className="skeleton skeleton-title" style={{ width: 280, height: 30, marginTop: 10 }} />
          <div className="skeleton skeleton-line" style={{ width: 360 }} />
        </div>
      </div>
      <div className="grid grid-2">
        <div className="card"><div className="card-body">
          <div className="skeleton skeleton-title" style={{ width: '35%' }} />
          {[0,1,2,3,4].map((i) => <div key={i} className="skeleton skeleton-line" style={{ height: 14, margin: '14px 0' }} />)}
        </div></div>
        <div className="card"><div className="card-body">
          <div className="skeleton skeleton-title" style={{ width: '35%' }} />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-block" style={{ marginTop: 12 }} />
        </div></div>
      </div>
    </div>
  );
}
