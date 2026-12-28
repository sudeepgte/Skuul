import { Link } from 'react-router-dom';

export function NotFoundPage({
  title = 'Page Not Found',
  message = 'The School Admin route you requested does not exist or has been moved.',
  backTo = '/school-admin/dashboard',
  backLabel = 'Back to Dashboard',
}: {
  title?: string;
  message?: string;
  backTo?: string;
  backLabel?: string;
}) {
  return (
    <div className="sa-panel" role="alert" style={{ padding: 32, maxWidth: 560 }}>
      <div
        style={{
          fontSize: '0.72rem',
          fontWeight: 800,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: '#DA7B93',
          marginBottom: 8,
        }}
      >
        404 · Route Not Found
      </div>
      <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>{title}</h2>
      <p style={{ margin: '0 0 18px', color: 'var(--muted)', fontSize: '0.9rem', lineHeight: 1.5 }}>
        {message}
      </p>
      <Link to={backTo} className="btn btn-primary sa-btn-sm" style={{ textDecoration: 'none' }}>
        {backLabel}
      </Link>
    </div>
  );
}

export default NotFoundPage;
