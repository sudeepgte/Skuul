import { useCallback, useEffect, useState } from 'react';

const API_BASE_URL = '/api/v1';

export type SchoolStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'INACTIVE';

type SchoolFilter = 'ALL' | SchoolStatus;

interface SchoolItem {
  id: string;
  name: string;
  code: string | null;
  status: SchoolStatus;
  createdAt: string;
  admin: {
    id: string;
    email: string;
    fullName: string | null;
    status: string;
  };
}

interface SchoolsSummary {
  ALL: number;
  PENDING_APPROVAL: number;
  APPROVED: number;
  REJECTED: number;
  SUSPENDED: number;
  INACTIVE: number;
}

interface SuperAdminDashboardProps {
  accessToken: string;
  adminEmail: string;
  onSignOut: () => void;
}

const FILTER_TABS: { key: SchoolFilter; label: string }[] = [
  { key: 'ALL', label: 'All Schools' },
  { key: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { key: 'APPROVED', label: 'Approved School' },
  { key: 'REJECTED', label: 'Rejected Schools' },
  { key: 'SUSPENDED', label: 'Suspended School' },
  { key: 'INACTIVE', label: 'Inactive Schools' },
];

export function SuperAdminDashboard({
  accessToken,
  adminEmail,
  onSignOut,
}: SuperAdminDashboardProps) {
  const [activeFilter, setActiveFilter] = useState<SchoolFilter>('ALL');
  const [schools, setSchools] = useState<SchoolItem[]>([]);
  const [summary, setSummary] = useState<SchoolsSummary>({
    ALL: 0,
    PENDING_APPROVAL: 0,
    APPROVED: 0,
    REJECTED: 0,
    SUSPENDED: 0,
    INACTIVE: 0,
  });
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchSchools = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = activeFilter === 'ALL' ? '' : `?status=${activeFilter}`;
      const response = await fetch(`${API_BASE_URL}/schools${query}`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setError(payload.error?.message ?? 'Failed to load schools.');
        return;
      }
      setSchools(payload.data.schools);
      setSummary(payload.data.summary);
    } catch {
      setError('Unable to reach the schools API.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeFilter]);

  useEffect(() => {
    void fetchSchools();
  }, [fetchSchools]);

  async function handleStatusChange(schoolId: string, status: SchoolStatus) {
    setUpdatingId(schoolId);
    setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/schools/${schoolId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        setError(payload.error?.message ?? 'Failed to update school status.');
        return;
      }
      await fetchSchools();
    } catch {
      setError('Unable to update school status.');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div style={{ display: 'flex', minHeight: '72vh', gap: 24, alignItems: 'flex-start' }}>
      <aside
        style={{
          width: 240,
          flexShrink: 0,
          background: 'var(--surface, #fff)',
          border: '1px solid var(--border, #e2e8f0)',
          borderRadius: 12,
          padding: 16,
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.7, marginBottom: 8 }}>
          SUPER ADMIN
        </div>
        <div className="mono" style={{ fontSize: 12, marginBottom: 16, wordBreak: 'break-all' }}>
          {adminEmail}
        </div>
        <nav aria-label="Super Admin Sidebar">
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'flex-start' }}
          >
            School Management
          </button>
        </nav>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ width: '100%', marginTop: 16 }}
          onClick={onSignOut}
        >
          Sign Out
        </button>
      </aside>

      <section style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{ marginTop: 0 }}>School Management</h1>
        <p className="subtitle" style={{ marginBottom: 16 }}>
          Review and manage registered schools across all lifecycle states.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                className={`btn ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setActiveFilter(tab.key)}
              >
                {tab.label} ({summary[tab.key]})
              </button>
            );
          })}
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        {loading ? (
          <p>Loading schools...</p>
        ) : schools.length === 0 ? (
          <div
            style={{
              padding: 24,
              border: '1px solid var(--border, #e2e8f0)',
              borderRadius: 12,
              textAlign: 'center',
            }}
          >
            No schools found in this category.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {schools.map((school) => (
              <div
                key={school.id}
                style={{
                  padding: 16,
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: 12,
                  background: 'var(--surface, #fff)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 16 }}>{school.name}</div>
                  <div style={{ fontSize: 13, opacity: 0.8, marginTop: 4 }}>
                    Admin: {school.admin.fullName ? `${school.admin.fullName} · ` : ''}
                    <span className="mono">{school.admin.email}</span>
                  </div>
                  <div style={{ fontSize: 12, opacity: 0.65, marginTop: 4 }}>
                    Status: <span className="mono">{school.status}</span> · Registered{' '}
                    {new Date(school.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <label htmlFor={`status-${school.id}`} style={{ fontSize: 12 }}>
                    Status:
                  </label>
                  <select
                    id={`status-${school.id}`}
                    value={school.status}
                    disabled={updatingId === school.id}
                    onChange={(e) =>
                      void handleStatusChange(school.id, e.target.value as SchoolStatus)
                    }
                  >
                    <option value="PENDING_APPROVAL">Pending Approval</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
