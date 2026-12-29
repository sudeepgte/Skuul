import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../school-admin/api';
import { Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import { ClubCoverImage } from '../../school-admin/components/ClubCoverImage';
import './communities.css';

interface CommunityItem {
  id: string;
  name: string;
  category: string;
  logoFileId?: string | null;
  description: string | null;
  coordinatorName: string | null;
  eligibleClasses?: string[];
  eligibleSections?: string[];
  isEligible: boolean;
  memberCount: number;
  maxMembers: number | null;
  meetingSchedule: string | null;
  meetingLocation: string | null;
  meetingMode?: string;
  meetingDetails?: string | null;
  membershipType: string;
  membershipStatus: string | null;
  upcomingActivities: { id: string; title: string; activityDate: string; location?: string | null }[];
}

interface CommunityDetail {
  id: string;
  name: string;
  category: string;
  logoFileId?: string | null;
  description: string | null;
  schoolName: string;
  coordinator: { name: string; department: string | null; subject: string | null } | null;
  eligibleClasses: string[];
  eligibleSections?: string[];
  isEligible: boolean;
  memberCount: number;
  maxMembers: number | null;
  meetingSchedule: string | null;
  meetingLocation: string | null;
  meetingMode?: string;
  meetingDetails?: string | null;
  membershipType: string;
  membershipStatus: string | null;
  performanceStatus?: string | null;
  activities: {
    id: string;
    title: string;
    description: string | null;
    activityDate: string;
    startTime: string | null;
    endTime: string | null;
    location: string | null;
    status: string;
    myAttendance: string | null;
  }[];
  members: { id: string; fullName: string; classLabel: string | null }[];
  announcements: { id: string; title: string; description: string; priority: string; publishedAt: string }[];
  achievements: { id: string; title: string; achievementDate: string; studentName: string }[];
  certificates?: { id: string; title: string; achievementDate: string; studentName: string; evidenceFileId?: string | null }[];
  myStats: { totalActivities: number; attendedCount: number; achievementsCount: number };
}

type DetailTab = 'overview' | 'activities' | 'announcements' | 'discussions' | 'members' | 'achievements' | 'performance' | 'certificates';

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'CL';
}

function bannerTone(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('robot') || c.includes('cod') || c.includes('tech')) return 'tone-info';
  if (c.includes('art') || c.includes('music') || c.includes('dance')) return 'tone-pink';
  if (c.includes('sport') || c.includes('env') || c.includes('science')) return 'tone-teal';
  if (c.includes('entrep') || c.includes('lit')) return 'tone-amber';
  return 'tone-info';
}

export function CommunitiesView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [clubs, setClubs] = useState<CommunityItem[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'OPEN' | 'APPROVAL_REQUIRED'>('ALL');
  const [availFilter, setAvailFilter] = useState<'ALL' | 'OPEN_SEATS' | 'FULL'>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'MEMBERS' | 'RECENT'>('NAME');
  const [loading, setLoading] = useState(true);
  const [activeClubId, setActiveClubId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CommunityDetail | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [memberSearch, setMemberSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<{ id: string; name: string; pending: boolean } | null>(null);
  const [previewCert, setPreviewCert] = useState<{ fileId: string; title: string } | null>(null);

  const loadList = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ communities: CommunityItem[] }>(
        '/student-portal/communities',
        accessToken,
      );
      setClubs(res.communities);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load communities', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  const loadDetail = useCallback(
    async (clubId: string) => {
      try {
        const res = await apiRequest<CommunityDetail>(
          `/student-portal/communities/${clubId}`,
          accessToken,
        );
        setDetail(res);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load club details', 'error');
      }
    },
    [accessToken, onNotify],
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadList();
      if (activeClubId) {
        void apiRequest<CommunityDetail>(`/student-portal/communities/${activeClubId}`, accessToken)
          .then((res) => setDetail(res))
          .catch(() => {});
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loadList, activeClubId, accessToken]);

  useEffect(() => {
    if (activeClubId) {
      setDetailTab('overview');
      setMemberSearch('');
      void loadDetail(activeClubId);
    } else {
      setDetail(null);
    }
  }, [activeClubId, loadDetail]);

  async function join(clubId: string, membershipType: string) {
    if (busyId === clubId) return;
    try {
      setBusyId(clubId);
      await apiRequest(`/student-portal/communities/${clubId}/join`, accessToken, { method: 'POST' });
      onNotify(
        membershipType === 'OPEN' ? 'Joined club!' : 'Membership request submitted (Pending approval)',
        'success',
      );
      await loadList();
      if (activeClubId === clubId) await loadDetail(clubId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Join failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function executeLeave(clubId: string) {
    if (busyId === clubId) return;
    try {
      setBusyId(clubId);
      await apiRequest(`/student-portal/communities/${clubId}/leave`, accessToken, { method: 'POST' });
      setConfirmLeave(null);
      onNotify('Club membership updated', 'success');
      await loadList();
      if (activeClubId === clubId) await loadDetail(clubId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const categories = useMemo(
    () => Array.from(new Set(clubs.map((c) => c.category))).sort(),
    [clubs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = clubs.filter((c) => {
      if (category && c.category !== category) return false;
      if (typeFilter !== 'ALL' && c.membershipType !== typeFilter) return false;
      const isFull = Boolean(c.maxMembers && c.memberCount >= c.maxMembers);
      if (availFilter === 'FULL' && !isFull) return false;
      if (availFilter === 'OPEN_SEATS' && isFull) return false;
      if (q) {
        const hay = `${c.name} ${c.category} ${c.description ?? ''} ${c.coordinatorName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...rows].sort((a, b) => {
      if (sortBy === 'MEMBERS') return b.memberCount - a.memberCount;
      if (sortBy === 'RECENT') return 0;
      return a.name.localeCompare(b.name);
    });
  }, [clubs, search, category, typeFilter, availFilter, sortBy]);

  const myClubs = filtered.filter((c) => c.membershipStatus === 'APPROVED');
  const pendingClubs = filtered.filter(
    (c) => c.membershipStatus === 'PENDING' || c.membershipStatus === 'REJECTED',
  );
  const discoverClubs = filtered.filter(
    (c) => !c.membershipStatus || c.membershipStatus === 'REMOVED',
  );

  const totalJoined = clubs.filter((c) => c.membershipStatus === 'APPROVED').length;
  const totalPending = clubs.filter((c) => c.membershipStatus === 'PENDING').length;
  const totalUpcoming = clubs.reduce((sum, c) => sum + c.upcomingActivities.length, 0);

  const upcomingFeed = useMemo(
    () =>
      clubs
        .flatMap((c) =>
          c.upcomingActivities.map((a) => ({ ...a, clubName: c.name, clubId: c.id })),
        )
        .sort((a, b) => new Date(a.activityDate).getTime() - new Date(b.activityDate).getTime())
        .slice(0, 6),
    [clubs],
  );

  const filteredMembers = useMemo(() => {
    if (!detail) return [];
    const q = memberSearch.trim().toLowerCase();
    if (!q) return detail.members;
    return detail.members.filter(
      (m) => m.fullName.toLowerCase().includes(q) || (m.classLabel ?? '').toLowerCase().includes(q),
    );
  }, [detail, memberSearch]);

  const hasFilters = Boolean(search || category || typeFilter !== 'ALL' || availFilter !== 'ALL');

  // ---- DEDICATED 6-TAB CLUB DETAILS WORKSPACE ----
  if (activeClubId) {
    return (
      <div className="cm-wrap">
        <div>
          <button type="button" className="cm-btn-ghost" onClick={() => setActiveClubId(null)}>
            ← Back to Communities
          </button>
        </div>

        {!detail ? (
          <div className="cm-skeleton" />
        ) : (
          <>
            <section className="cm-hero">
              <div className="cm-hero-banner">
                <div className="cm-hero-main">
                  {detail.logoFileId ? (
                    <ClubCoverImage
                      fileId={detail.logoFileId}
                      accessToken={accessToken}
                      alt={detail.name}
                      className="cm-logo"
                      style={{ width: 64, height: 64, objectFit: 'cover', padding: 0 }}
                    />
                  ) : (
                    <div className="cm-logo" style={{ width: 64, height: 64, fontSize: '1.25rem' }}>
                      {initialsOf(detail.name)}
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: '#F5F8F7' }}>
                        {detail.name}
                      </h2>
                      <span className="cm-pill info">{detail.category}</span>
                      <StatusBadge status={detail.membershipStatus ?? detail.membershipType} />
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: '0.88rem', color: '#B5C9CB', lineHeight: 1.5 }}>
                      {detail.description || 'Explore this school community, join activities, and collaborate with peers.'}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {!detail.membershipStatus ||
                  detail.membershipStatus === 'REMOVED' ||
                  detail.membershipStatus === 'REJECTED' ? (
                    <button
                      type="button"
                      className="cm-btn-pink"
                      disabled={busyId === detail.id}
                      onClick={() => void join(detail.id, detail.membershipType)}
                    >
                      {detail.membershipType === 'OPEN' ? 'Join Club' : 'Request Membership'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cm-btn-ghost"
                      disabled={busyId === detail.id}
                      onClick={() =>
                        setConfirmLeave({
                          id: detail.id,
                          name: detail.name,
                          pending: detail.membershipStatus === 'PENDING',
                        })
                      }
                    >
                      {detail.membershipStatus === 'PENDING' ? 'Withdraw Request' : 'Leave Club'}
                    </button>
                  )}
                </div>
              </div>
              <div className="cm-hero-meta">
                <div><div className="cm-kpi-lbl">School</div><div style={{ fontSize: '0.86rem', fontWeight: 700 }}>{detail.schoolName}</div></div>
                <div><div className="cm-kpi-lbl">Coordinator</div><div style={{ fontSize: '0.86rem', fontWeight: 700 }}>{detail.coordinator?.name || 'TBA'}</div></div>
                <div><div className="cm-kpi-lbl">Members</div><div style={{ fontSize: '0.86rem', fontWeight: 700 }}>{detail.memberCount}{detail.maxMembers ? ` / ${detail.maxMembers}` : ' / Unlimited'}</div></div>
                <div><div className="cm-kpi-lbl">Schedule</div><div style={{ fontSize: '0.86rem', fontWeight: 700 }}>{detail.meetingSchedule || 'TBA'}</div></div>
                <div><div className="cm-kpi-lbl">Location</div><div style={{ fontSize: '0.86rem', fontWeight: 700 }}>{detail.meetingLocation || 'TBA'}</div></div>
              </div>
            </section>

            <div className="cm-tabs" role="tablist">
              {(
                [
                  ['overview', 'Overview'],
                  ['activities', `Activities (${detail.activities.length})`],
                  ['announcements', `Announcements (${detail.announcements.length})`],
                  ['discussions', 'Discussions'],
                  ['members', `Members (${detail.members.length})`],
                  ['achievements', `Achievements (${detail.achievements.length})`],
                  ['performance', 'Performance Status'],
                  ['certificates', `Certificates (${detail.certificates?.length ?? 0})`],
                ] as [DetailTab, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === k}
                  className={`cm-tab ${detailTab === k ? 'active' : ''}`}
                  onClick={() => setDetailTab(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {detailTab === 'overview' && (
              <div className="cm-two-col">
                <div className="cm-panel">
                  <strong style={{ fontSize: '1rem' }}>About the Club</strong>
                  <p style={{ margin: 0, fontSize: '0.88rem', color: '#B5C9CB', lineHeight: 1.6 }}>
                    {detail.description || 'No description provided yet.'}
                  </p>
                  <div className="cm-meta-list" style={{ paddingTop: 10, borderTop: '1px solid rgba(190,220,220,0.12)' }}>
                    <div className="cm-meta-row"><span>Meeting Mode</span><strong>{detail.meetingMode || 'In-person'}</strong></div>
                    <div className="cm-meta-row"><span>Meeting Schedule</span><strong>{detail.meetingSchedule || 'TBA'}</strong></div>
                    <div className="cm-meta-row"><span>Venue / Location</span><strong>{detail.meetingLocation || 'TBA'}</strong></div>
                    <div className="cm-meta-row">
                      <span>Eligible Classes</span>
                      <strong>
                        {detail.eligibleClasses.length > 0 ? detail.eligibleClasses.join(', ') : 'All classes'}
                        {detail.eligibleSections && detail.eligibleSections.length > 0
                          ? ` (${detail.eligibleSections.join(', ')})`
                          : ''}
                      </strong>
                    </div>
                  </div>
                  {detail.meetingDetails && (
                    <div style={{ fontSize: '0.82rem', color: '#8EA9AC' }}>{detail.meetingDetails}</div>
                  )}
                </div>

                <div className="cm-panel">
                  <strong style={{ fontSize: '1rem' }}>Your Participation</strong>
                  <div className="cm-stat-grid">
                    <div className="cm-stat-box">
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#F5F8F7' }}>{detail.myStats.totalActivities}</div>
                      <div className="cm-kpi-lbl">Sessions</div>
                    </div>
                    <div className="cm-stat-box">
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#45C69A' }}>{detail.myStats.attendedCount}</div>
                      <div className="cm-kpi-lbl">Attended</div>
                    </div>
                    <div className="cm-stat-box">
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#E77D9B' }}>{detail.myStats.achievementsCount}</div>
                      <div className="cm-kpi-lbl">Awards</div>
                    </div>
                  </div>
                  <div style={{ paddingTop: 12, borderTop: '1px solid rgba(190,220,220,0.12)' }}>
                    <div className="cm-kpi-lbl" style={{ marginBottom: 6 }}>Coordinator Profile</div>
                    {detail.coordinator ? (
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                        <div className="cm-logo" style={{ width: 40, height: 40, fontSize: '0.8rem' }}>
                          {initialsOf(detail.coordinator.name)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{detail.coordinator.name}</div>
                          <div style={{ fontSize: '0.76rem', color: '#8EA9AC' }}>
                            {[detail.coordinator.department, detail.coordinator.subject].filter(Boolean).join(' · ') || 'Club Coordinator'}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span style={{ fontSize: '0.82rem', color: '#8EA9AC' }}>Coordinator not assigned yet.</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'activities' && (
              <div className="cm-panel">
                <strong style={{ fontSize: '1rem' }}>Club Sessions &amp; Activities</strong>
                {detail.activities.length === 0 ? (
                  <div className="cm-empty">No sessions or activities scheduled yet.</div>
                ) : (
                  detail.activities.map((a) => (
                    <div key={a.id} className="cm-list-row">
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{a.title}</div>
                        <div style={{ fontSize: '0.78rem', color: '#8EA9AC', marginTop: 2 }}>
                          {formatDate(a.activityDate)}
                          {a.startTime ? ` · ${a.startTime}${a.endTime ? `–${a.endTime}` : ''}` : ''}
                          {a.location ? ` · ${a.location}` : ''}
                        </div>
                        {a.description && <div style={{ fontSize: '0.8rem', color: '#B5C9CB', marginTop: 4 }}>{a.description}</div>}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <StatusBadge status={a.status} />
                        {a.myAttendance && <StatusBadge status={a.myAttendance} />}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'announcements' && (
              <div className="cm-panel">
                <strong style={{ fontSize: '1rem' }}>Announcements</strong>
                {detail.announcements.length === 0 ? (
                  <div className="cm-empty">No announcements published yet.</div>
                ) : (
                  detail.announcements.map((an) => (
                    <div key={an.id} className="cm-list-row">
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{an.title}</div>
                        <div style={{ fontSize: '0.82rem', color: '#B5C9CB', marginTop: 4 }}>{an.description}</div>
                        <div style={{ fontSize: '0.72rem', color: '#8EA9AC', marginTop: 4 }}>{formatDate(an.publishedAt)}</div>
                      </div>
                      <StatusBadge status={an.priority} />
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'discussions' && (
              <div className="cm-panel">
                <div className="cm-empty">
                  <strong style={{ color: '#F5F8F7', display: 'block', marginBottom: 6 }}>
                    Community Discussions Live in Social Feed
                  </strong>
                  Share club updates, project showcases, #hashtags, comments, and reactions inside the school-scoped <strong>Social Feed</strong> (separate from private Messages).
                </div>
              </div>
            )}

            {detailTab === 'members' && (
              <div className="cm-panel">
                <div className="cm-section-head" style={{ marginBottom: 4 }}>
                  <strong style={{ fontSize: '1rem' }}>Approved Members ({detail.members.length})</strong>
                  <input
                    type="search"
                    className="cm-input"
                    style={{ maxWidth: 260 }}
                    placeholder="Search members…"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                  />
                </div>
                {filteredMembers.length === 0 ? (
                  <div className="cm-empty">No matching approved members found.</div>
                ) : (
                  <div className="cm-members-grid">
                    {filteredMembers.map((m) => (
                      <div key={m.id} className="cm-list-row" style={{ justifyContent: 'flex-start' }}>
                        <div className="cm-logo" style={{ width: 38, height: 38, fontSize: '0.76rem' }}>
                          {initialsOf(m.fullName)}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{m.fullName}</div>
                          <div style={{ fontSize: '0.74rem', color: '#8EA9AC' }}>
                            {m.classLabel ? `Class ${m.classLabel}` : 'Approved Member'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {detailTab === 'achievements' && (
              <div className="cm-panel">
                <strong style={{ fontSize: '1rem' }}>Verified Club Achievements</strong>
                {detail.achievements.length === 0 ? (
                  <div className="cm-empty">No verified club achievements yet.</div>
                ) : (
                  detail.achievements.map((ach) => (
                    <div key={ach.id} className="cm-list-row">
                      <div>
                        <div style={{ fontWeight: 700 }}>{ach.title}</div>
                        <div style={{ fontSize: '0.78rem', color: '#8EA9AC' }}>
                          {ach.studentName} · {formatDate(ach.achievementDate)}
                        </div>
                      </div>
                      <StatusBadge status="VERIFIED" />
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'performance' && (
              <div className="cm-panel">
                <strong style={{ fontSize: '1rem' }}>Performance Status (Updated by Teacher)</strong>
                {!detail.performanceStatus ? (
                  <div className="cm-empty">No performance status updated by your teacher yet.</div>
                ) : (
                  <div className="cm-list-row">
                    <div>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>Teacher Feedback</div>
                      <div style={{ fontSize: '0.9rem', color: '#F5F8F7', lineHeight: 1.5 }}>
                        {detail.performanceStatus}
                      </div>
                    </div>
                    <StatusBadge status="UPDATED" />
                  </div>
                )}
              </div>
            )}

            {detailTab === 'certificates' && (
              <div className="cm-panel">
                <strong style={{ fontSize: '1rem' }}>Club Certificates</strong>
                {(detail.certificates?.length ?? 0) === 0 ? (
                  <div className="cm-empty">No certificates issued yet for this club.</div>
                ) : (
                  (detail.certificates ?? []).map((cert) => (
                    <div key={cert.id} className="cm-list-row" style={{ gap: 14, alignItems: 'center' }}>
                      {cert.evidenceFileId && (
                        <button
                          type="button"
                          onClick={() => setPreviewCert({ fileId: cert.evidenceFileId!, title: cert.title })}
                          style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', flexShrink: 0 }}
                          title="Click to view certificate"
                        >
                          <ClubCoverImage
                            fileId={cert.evidenceFileId}
                            accessToken={accessToken}
                            alt={cert.title}
                            style={{ width: 88, height: 60, objectFit: 'cover', borderRadius: 8, border: '1px solid rgba(190,220,220,0.2)', display: 'block' }}
                          />
                        </button>
                      )}
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700 }}>{cert.title}</div>
                        <div style={{ fontSize: '0.78rem', color: '#8EA9AC' }}>
                          {cert.studentName} · {formatDate(cert.achievementDate)}
                        </div>
                      </div>
                      <StatusBadge status="VERIFIED" />
                    </div>
                  ))
                )}
              </div>
            )}
            {previewCert && (
              <Modal title={`Certificate — ${previewCert.title}`} onClose={() => setPreviewCert(null)}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
                  <ClubCoverImage
                    fileId={previewCert.fileId}
                    accessToken={accessToken}
                    alt={previewCert.title}
                    style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 10, border: '1px solid rgba(190,220,220,0.2)' }}
                  />
                  <button type="button" className="cm-btn-ghost" onClick={() => setPreviewCert(null)}>Close</button>
                </div>
              </Modal>
            )}
          </>
        )}

        {confirmLeave && (
          <Modal title={confirmLeave.pending ? 'Withdraw Membership Request?' : 'Leave Club?'} onClose={() => setConfirmLeave(null)}>
            <p style={{ fontSize: '0.88rem', color: '#B5C9CB', marginTop: 0 }}>
              {confirmLeave.pending
                ? `Are you sure you want to withdraw your pending request for "${confirmLeave.name}"?`
                : `Are you sure you want to leave "${confirmLeave.name}"? You can request to join again later if eligible.`}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="cm-btn-ghost" onClick={() => setConfirmLeave(null)}>Cancel</button>
              <button type="button" className="cm-btn-pink" onClick={() => void executeLeave(confirmLeave.id)}>
                {confirmLeave.pending ? 'Withdraw' : 'Leave Club'}
              </button>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  // ---- MAIN COMMUNITIES DIRECTORY ----
  function renderCard(c: CommunityItem) {
    const pct = c.maxMembers ? Math.min(100, Math.round((c.memberCount / c.maxMembers) * 100)) : 0;
    const isFull = Boolean(c.maxMembers && c.memberCount >= c.maxMembers);
    return (
      <article key={c.id} className="cm-card">
        <div className={`cm-card-banner ${bannerTone(c.category)}`}>
          {c.logoFileId ? (
            <ClubCoverImage
              fileId={c.logoFileId}
              accessToken={accessToken}
              alt={c.name}
              className="cm-logo"
              style={{ objectFit: 'cover', padding: 0 }}
            />
          ) : (
            <div className="cm-logo">{initialsOf(c.name)}</div>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <span className="cm-pill info">{c.category}</span>
            <StatusBadge status={c.membershipStatus ?? c.membershipType} />
          </div>
        </div>
        <div className="cm-card-body">
          <div>
            <h4 className="cm-card-title">{c.name}</h4>
            <div className="cm-card-sub">
              {c.coordinatorName ? `Coord: ${c.coordinatorName}` : 'Coordinator TBA'}
              {c.meetingSchedule ? ` · ${c.meetingSchedule}` : ''}
            </div>
          </div>
          <p className="cm-card-desc">
            {c.description || 'Explore club activities, collaborate with classmates, and grow your skills.'}
          </p>
          <div className="cm-cap-wrap">
            <div className="cm-cap-label">
              <span>{c.memberCount}{c.maxMembers ? ` / ${c.maxMembers}` : ''} members</span>
              <span>{isFull ? 'Full' : 'Open to Request'}</span>
            </div>
            {c.maxMembers && (
              <div className="cm-cap-bar">
                <div className="cm-cap-fill" style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
          {c.upcomingActivities[0] && (
            <div style={{ fontSize: '0.76rem', color: '#8EA9AC' }}>
              Next: <strong style={{ color: '#F5F8F7' }}>{c.upcomingActivities[0].title}</strong> ({formatDate(c.upcomingActivities[0].activityDate)})
            </div>
          )}
          <div className="cm-actions">
            <button
              type="button"
              className="cm-btn-ghost"
              style={{ flex: 1 }}
              onClick={() => setActiveClubId(c.id)}
            >
              {c.membershipStatus === 'APPROVED' ? 'Open Community' : 'View Details'}
            </button>
            {!c.membershipStatus || c.membershipStatus === 'REMOVED' || c.membershipStatus === 'REJECTED' ? (
              <button
                type="button"
                className="cm-btn-pink"
                style={{ flex: 1 }}
                disabled={busyId === c.id}
                onClick={() => void join(c.id, c.membershipType)}
              >
                {c.membershipType === 'OPEN' ? 'Join Club' : 'Request'}
              </button>
            ) : (
              <button
                type="button"
                className="cm-btn-ghost"
                disabled={busyId === c.id}
                onClick={() =>
                  setConfirmLeave({
                    id: c.id,
                    name: c.name,
                    pending: c.membershipStatus === 'PENDING',
                  })
                }
              >
                {c.membershipStatus === 'PENDING' ? 'Withdraw' : 'Leave'}
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="cm-wrap">
      <header className="cm-header">
        <div className="cm-header-top">
          <div>
            <h2 className="cm-title">Communities</h2>
            <p className="cm-subtitle">
              Find your people. Explore your interests. Build something amazing together.
            </p>
          </div>
        </div>
        <div className="cm-kpi-row">
          <div className="cm-kpi"><div className="cm-kpi-val">{clubs.length}</div><div className="cm-kpi-lbl">Available Clubs</div></div>
          <div className="cm-kpi accent"><div className="cm-kpi-val">{totalJoined}</div><div className="cm-kpi-lbl">My Communities</div></div>
          <div className="cm-kpi"><div className="cm-kpi-val">{totalPending}</div><div className="cm-kpi-lbl">Pending Requests</div></div>
          <div className="cm-kpi"><div className="cm-kpi-val">{totalUpcoming}</div><div className="cm-kpi-lbl">Upcoming Sessions</div></div>
        </div>
      </header>

      <div className="cm-toolbar">
        <div className="cm-controls">
          <input
            type="search"
            className="cm-input"
            placeholder="Search club name, category, or coordinator…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select className="cm-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}>
            <option value="ALL">All Membership Types</option>
            <option value="OPEN">Open Membership</option>
            <option value="APPROVAL_REQUIRED">Approval Required</option>
          </select>
          <select className="cm-select" value={availFilter} onChange={(e) => setAvailFilter(e.target.value as typeof availFilter)}>
            <option value="ALL">All Availability</option>
            <option value="OPEN_SEATS">Available Seats</option>
            <option value="FULL">Full</option>
          </select>
          <select className="cm-select" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="NAME">Sort: Alphabetical</option>
            <option value="MEMBERS">Sort: Most Members</option>
            <option value="RECENT">Sort: Default</option>
          </select>
          {hasFilters && (
            <button
              type="button"
              className="cm-btn-ghost"
              onClick={() => { setSearch(''); setCategory(''); setTypeFilter('ALL'); setAvailFilter('ALL'); }}
            >
              Clear
            </button>
          )}
        </div>
        {categories.length > 0 && (
          <div className="cm-chips">
            <button type="button" className={`cm-chip ${category === '' ? 'active' : ''}`} onClick={() => setCategory('')}>
              All ({clubs.length})
            </button>
            {categories.map((cat) => (
              <button key={cat} type="button" className={`cm-chip ${category === cat ? 'active' : ''}`} onClick={() => setCategory(cat)}>
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="cm-grid">
          <div className="cm-skeleton" />
          <div className="cm-skeleton" />
          <div className="cm-skeleton" />
        </div>
      ) : clubs.length === 0 ? (
        <div className="cm-empty">
          No active clubs yet. Clubs published by your School Admin will appear here automatically.
        </div>
      ) : (
        <>
          {myClubs.length > 0 && (
            <section>
              <div className="cm-section-head">
                <h3 className="cm-section-title">My Communities</h3>
                <span className="cm-section-count">{myClubs.length}</span>
              </div>
              <div className="cm-grid">{myClubs.map(renderCard)}</div>
            </section>
          )}

          {pendingClubs.length > 0 && (
            <section>
              <div className="cm-section-head">
                <h3 className="cm-section-title">Pending Applications</h3>
                <span className="cm-section-count">{pendingClubs.length}</span>
              </div>
              <div className="cm-grid">{pendingClubs.map(renderCard)}</div>
            </section>
          )}

          {discoverClubs.length > 0 && (
            <section>
              <div className="cm-section-head">
                <h3 className="cm-section-title">Discover Communities</h3>
                <span className="cm-section-count">{discoverClubs.length}</span>
              </div>
              <div className="cm-grid">{discoverClubs.map(renderCard)}</div>
            </section>
          )}

          {upcomingFeed.length > 0 && (
            <section className="cm-panel">
              <div className="cm-section-head" style={{ marginBottom: 4 }}>
                <h3 className="cm-section-title">Upcoming Club Activities</h3>
                <span className="cm-section-count">{upcomingFeed.length}</span>
              </div>
              {upcomingFeed.map((act) => (
                <div key={act.id} className="cm-list-row">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{act.title}</div>
                    <div style={{ fontSize: '0.76rem', color: '#8EA9AC' }}>
                      {act.clubName} · {formatDate(act.activityDate)}
                      {act.location ? ` · ${act.location}` : ''}
                    </div>
                  </div>
                  <button type="button" className="cm-btn-ghost" onClick={() => setActiveClubId(act.clubId)}>
                    Open Club
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}

      {confirmLeave && (
        <Modal title={confirmLeave.pending ? 'Withdraw Membership Request?' : 'Leave Club?'} onClose={() => setConfirmLeave(null)}>
          <p style={{ fontSize: '0.88rem', color: '#B5C9CB', marginTop: 0 }}>
            {confirmLeave.pending
              ? `Are you sure you want to withdraw your pending request for "${confirmLeave.name}"?`
              : `Are you sure you want to leave "${confirmLeave.name}"?`}
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="cm-btn-ghost" onClick={() => setConfirmLeave(null)}>Cancel</button>
            <button type="button" className="cm-btn-pink" onClick={() => void executeLeave(confirmLeave.id)}>
              {confirmLeave.pending ? 'Withdraw' : 'Leave Club'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
