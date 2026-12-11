export default function Loading() {
  return (
    <div>
      <div className="page-header">
        <div>
          <div className="skeleton skeleton-line" style={{ width: 100, height: 10 }} />
          <div className="skeleton skeleton-title" style={{ width: 200, height: 30, marginTop: 10 }} />
          <div className="skeleton skeleton-line" style={{ width: 420 }} />
        </div>
      </div>
      <div className="chat-layout">
        <div className="card"><div className="card-body">
          <div className="skeleton skeleton-title" style={{ width: '45%' }} />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" style={{ width: '70%' }} />
        </div></div>
        <div className="card chat-panel"><div className="card-body">
          <div className="skeleton skeleton-title" style={{ width: '30%' }} />
          <div className="skeleton skeleton-block" style={{ height: 220, marginTop: 12 }} />
        </div></div>
      </div>
    </div>
  );
}
