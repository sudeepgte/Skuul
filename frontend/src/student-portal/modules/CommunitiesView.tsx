import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { EmptyState, StatusBadge, formatDate } from '../../school-admin/components/ui';

interface CommunityItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  coordinatorName: string | null;
  isEligible: boolean;
  memberCount: number;
  maxMembers: number | null;
  meetingSchedule: string | null;
  membershipType: string;
  membershipStatus: string | null;
  upcomingActivities: { id: string; title: string; activityDate: string }[];
}

export function CommunitiesView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [clubs, setClubs] = useState<CommunityItem[]>([]);
  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ communities: CommunityItem[] }>('/student-portal/communities', accessToken);
      setClubs(res.communities);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load clubs', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="sa-panel">
      <h3 className="sa-panel-title" style={{ marginBottom: 12 }}>School Clubs &amp; Communities ({clubs.length})</h3>
      {clubs.length === 0 ? (
        <EmptyState title="No club memberships yet" description="Active clubs created by your School Admin will appear here." />
      ) : (
        <div className="sa-grid-2">
          {clubs.map((c) => (
            <div key={c.id} className="st-post-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{c.name}</strong>
                <StatusBadge status={c.membershipStatus ?? c.membershipType} />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', margin: '4px 0' }}>
                {c.category} · {c.memberCount}{c.maxMembers ? ` / ${c.maxMembers}` : ''} members · {c.meetingSchedule ?? 'Schedule TBA'}
              </div>
              {c.description && <p style={{ fontSize: '0.84rem' }}>{c.description}</p>}
              {c.upcomingActivities.length > 0 && (
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: 8 }}>
                  Next: {c.upcomingActivities[0].title} ({formatDate(c.upcomingActivities[0].activityDate)})
                </div>
              )}
              <div className="sa-actions">
                {!c.membershipStatus || c.membershipStatus === 'REMOVED' || c.membershipStatus === 'REJECTED' ? (
                  <button
                    type="button"
                    className="btn btn-primary sa-btn-sm"
                    disabled={!c.isEligible}
                    onClick={() =>
                      void apiRequest(`/student-portal/communities/${c.id}/join`, accessToken, { method: 'POST' })
                        .then(() => {
                          onNotify('Membership request submitted', 'success');
                          return load();
                        })
                        .catch((err: Error) => onNotify(err.message, 'error'))
                    }
                  >
                    {c.membershipType === 'OPEN' ? 'Join Club' : 'Request Membership'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    onClick={() =>
                      void apiRequest(`/student-portal/communities/${c.id}/leave`, accessToken, { method: 'POST' })
                        .then(() => load())
                    }
                  >
                    Leave Club
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
