import { Link } from 'react-router-dom';

export function UnauthorizedPage({
  message = 'You do not have permission to view this School Admin section.',
}: {
  message?: string;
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
        403 · Unauthorized
      </div>
      <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem' }}>Access Restricted</h2>
      <p style={{ margin: '0 0 18px', color: 'var(--muted)', fontSize: '0.9rem', lineHeight: 1.5 }}>
        {message}
      </p>
      <Link
        to="/school-admin/dashboard"
        className="btn btn-secondary sa-btn-sm"
        style={{ textDecoration: 'none' }}
      >
        Back to Dashboard
      </Link>
    </div>
  );
}

export default UnauthorizedPage;
