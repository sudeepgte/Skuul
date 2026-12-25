import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge } from '../../school-admin/components/ui';

interface ExplorePayload {
  students: { id: string; userId: string; displayName: string; schoolName: string | null; city: string | null; interests: string[] }[];
  schools: { id: string; name: string; city: string | null; board: string | null }[];
  clubs: { id: string; name: string; category: string; description: string | null; memberCount: number }[];
  projects: { id: string; title: string; category: string; authorName: string; schoolName: string | null }[];
}

export function ExploreView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [search, setSearch] = useState('');
  const [data, setData] = useState<ExplorePayload | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      setData(await apiRequest<ExplorePayload>(`/student-portal/explore${qs}`, accessToken));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load explore', 'error');
    }
  }, [accessToken, onNotify, search]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="sa-panel">
      <div className="sa-toolbar">
        <input
          className="sa-input"
          style={{ width: '100%', maxWidth: 440, minWidth: 0 }}
          placeholder="Discover students, schools, clubs, projects..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {!data ? (
        <p>Loading discovery...</p>
      ) : (
        <div className="sa-grid-2">
          <div>
            <h3 className="sa-panel-title" style={{ marginBottom: 8 }}>Students ({data.students.length})</h3>
            {data.students.length === 0 ? (
              <EmptyState title="No discoverable students" description="Only students with matching visibility settings appear here. Personal contacts are never exposed." />
            ) : (
              data.students.map((s) => (
                <div key={s.id} className="st-post-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{s.displayName}</strong>
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      onClick={() =>
                        void apiRequest(`/student-portal/social/follow/${s.userId}`, accessToken, { method: 'POST' }).then((r: unknown) =>
                          onNotify((r as { following: boolean }).following ? 'Following!' : 'Unfollowed', 'success'),
                        )
                      }
                    >
                      Follow
                    </button>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                    {[s.schoolName ?? 'School', s.city].filter(Boolean).join(' · ')}
                  </div>
                </div>
              ))
            )}
          </div>

          <div>
            <h3 className="sa-panel-title" style={{ marginBottom: 8 }}>Clubs ({data.clubs.length})</h3>
            {data.clubs.length === 0 ? (
              <EmptyState title="No active clubs" description="Active clubs from your school appear here." />
            ) : (
              data.clubs.map((c) => (
                <div key={c.id} className="st-post-card">
                  <strong>{c.name}</strong> <StatusBadge status={c.category} />
                  <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>{c.memberCount} members</div>
                </div>
              ))
            )}

            <h3 className="sa-panel-title" style={{ margin: '14px 0 8px' }}>Approved Schools ({data.schools.length})</h3>
            {data.schools.map((sc) => (
              <div key={sc.id} className="st-post-card">
                <strong>{sc.name}</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{sc.city ?? '-'} · {sc.board ?? '-'}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
