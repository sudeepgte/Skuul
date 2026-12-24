interface StudentDashboardProps {
  studentEmail: string;
  onSignOut: () => void;
}

export function StudentDashboard({ studentEmail, onSignOut }: StudentDashboardProps) {
  return (
    <div className="auth-wrapper">
      <div className="auth-card" style={{ maxWidth: 640, width: '100%' }}>
        <h1>Student Dashboard</h1>
        <p className="subtitle">
          Welcome, <span className="mono">{studentEmail}</span>
        </p>
        <div className="alert alert-success" role="status">
          Your student account is <strong>APPROVED</strong> and active.
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: '100%', marginTop: 12 }}
          onClick={onSignOut}
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
