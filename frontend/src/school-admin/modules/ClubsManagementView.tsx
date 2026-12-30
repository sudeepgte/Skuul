import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../components/ui';
import { ClubCoverImage } from '../components/ClubCoverImage';
import type { StudentRecord, TeacherRecord } from '../types';
import './clubs-management.css';

const CLUB_CATEGORIES = [
  'STEM', 'Robotics', 'Science', 'Technology', 'Coding', 'Arts', 'Music',
  'Dance', 'Sports', 'Literature', 'Environment', 'Entrepreneurship', 'Other',
];

export type WorkspaceTab =
  | 'OVERVIEW' | 'MEMBERS' | 'REQUESTS' | 'SESSIONS' | 'ACTIVITIES'
  | 'ANNOUNCEMENTS' | 'ATTENDANCE' | 'STATUS' | 'ACHIEVEMENTS' | 'CERTIFICATES' | 'REPORTS' | 'SETTINGS';

interface ClubSummary {
  totalClubs: number;
  activeClubs: number;
  inactiveClubs: number;
  totalMembers: number;
  pendingRequests: number;
  upcomingSessions: number;
}

interface ClubItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  logoFileId: string | null;
  eligibleClasses: string[];
  eligibleSections: string[];
  maxMembers: number | null;
  meetingSchedule: string | null;
  meetingLocation: string | null;
  meetingMode: string;
  meetingDetails: string | null;
  membershipType: 'OPEN' | 'APPROVAL_REQUIRED';
  status: 'ACTIVE' | 'INACTIVE' | 'CLOSED';
  coordinatorId: string | null;
  coordinator: { id: string; user: { fullName: string | null; email: string } } | null;
  nextSession: { id: string; title: string; activityDate: string; startTime: string | null } | null;
  _count: { memberships: number; activities: number };
}

interface ClubDetail extends ClubItem {
  memberships: {
    id: string;
    status: string;
    remarks: string | null;
    createdAt: string;
    reviewedAt: string | null;
    student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
  }[];
  activities: {
    id: string;
    title: string;
    description: string | null;
    activityDate: string;
    startTime: string | null;
    endTime: string | null;
    location: string | null;
    meetingMode: string;
    activityKind: string;
    capacity: number | null;
    status: string;
    attendances: { id: string; studentId: string; status: string }[];
  }[];
  achievements?: {
    id: string;
    title: string;
    description: string | null;
    achievementDate: string;
    status: string;
    student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
  }[];
  certificates?: {
    id: string;
    title: string;
    description: string | null;
    achievementDate: string;
    status: string;
    evidenceFileId?: string | null;
    student: { id: string; studentClass: string | null; section: string | null; user: { fullName: string | null } };
  }[];
}

export function ClubsManagementView({
  accessToken,
  onNotify,
  activeClubId: controlledClubId,
  onSelectClub,
  activeWorkspaceTab,
  onWorkspaceTabChange,
  openCreate,
  onCloseCreate,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeClubId?: string | null;
  onSelectClub?: (clubId: string | null) => void;
  activeWorkspaceTab?: WorkspaceTab;
  onWorkspaceTabChange?: (tab: WorkspaceTab) => void;
  openCreate?: boolean;
  onCloseCreate?: () => void;
}) {
  const [clubs, setClubs] = useState<ClubItem[]>([]);
  const [summary, setSummary] = useState<ClubSummary>({
    totalClubs: 0, activeClubs: 0, inactiveClubs: 0, totalMembers: 0, pendingRequests: 0, upcomingSessions: 0,
  });
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [academicOpts, setAcademicOpts] = useState<{ classes: string[]; sectionsByClass: Record<string, string[]> }>({
    classes: [], sectionsByClass: {},
  });

  // Filters
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [coordFilter, setCoordFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  // Create modal
  const [showCreate, setShowCreateState] = useState(Boolean(openCreate));
  useEffect(() => {
    if (openCreate) setShowCreateState(true);
  }, [openCreate]);
  const setShowCreate = useCallback(
    (next: boolean) => {
      if (!next && onCloseCreate) onCloseCreate();
      setShowCreateState(next);
    },
    [onCloseCreate],
  );
  const [saving, setSaving] = useState(false);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '', category: 'Robotics', description: '', logoFileId: '',
    coordinatorId: '', maxMembers: '', membershipType: 'APPROVAL_REQUIRED' as 'OPEN' | 'APPROVAL_REQUIRED',
    eligibleClasses: [] as string[], eligibleSections: [] as string[],
    meetingSchedule: '', meetingLocation: '', meetingMode: 'IN_PERSON', meetingDetails: '',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
  });
  const [customCategory, setCustomCategory] = useState('');
  const [meetingLink, setMeetingLink] = useState('');

  // Detail workspace
  const [internalClubId, setInternalClubId] = useState<string | null>(controlledClubId ?? null);
  const activeClubId = controlledClubId !== undefined ? controlledClubId : internalClubId;
  const setActiveClubId = useCallback(
    (next: string | null) => {
      if (onSelectClub) onSelectClub(next);
      else setInternalClubId(next);
    },
    [onSelectClub],
  );
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [wTab, setWTab] = useState<WorkspaceTab>(activeWorkspaceTab ?? 'OVERVIEW');
  useEffect(() => {
    if (activeWorkspaceTab) setWTab(activeWorkspaceTab);
  }, [activeWorkspaceTab]);
  void onWorkspaceTabChange;
  const [sessionForm, setSessionForm] = useState({
    title: '', description: '', activityDate: '', startTime: '', endTime: '', location: '', meetingMode: 'IN_PERSON', activityKind: 'SESSION', capacity: '',
  });
  const [addStudentId, setAddStudentId] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [createStep, setCreateStep] = useState<1 | 2 | 3>(1);
  const [editingClubId, setEditingClubId] = useState<string | null>(null);
  const [previewCert, setPreviewCert] = useState<{ fileId: string; title: string } | null>(null);
  const [attendanceActivityId, setAttendanceActivityId] = useState('');
  const [annForm, setAnnForm] = useState({ title: '', description: '' });

  const loadList = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (catFilter) params.set('category', catFilter);
      if (coordFilter) params.set('coordinatorId', coordFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('membershipType', typeFilter);

      const [cRes, tRes, sRes, aRes] = await Promise.all([
        apiRequest<{ clubs: ClubItem[]; summary: ClubSummary }>(`/school-admin/clubs?${params.toString()}`, accessToken),
        apiRequest<{ teachers: TeacherRecord[] }>('/teachers?status=APPROVED&limit=100', accessToken),
        apiRequest<{ students: StudentRecord[] }>('/students?status=APPROVED&limit=100', accessToken),
        apiRequest<{ classes: string[]; sectionsByClass: Record<string, string[]> }>('/school-admin/clubs/academic-options', accessToken),
      ]);
      setClubs(cRes.clubs);
      setSummary(cRes.summary);
      setTeachers(tRes.teachers);
      setStudents(sRes.students);
      setAcademicOpts(aRes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load clubs', 'error');
    }
  }, [accessToken, onNotify, search, catFilter, coordFilter, statusFilter, typeFilter]);

  const loadDetail = useCallback(async (clubId: string) => {
    try {
      const res = await apiRequest<ClubDetail>(`/school-admin/clubs/${clubId}`, accessToken);
      setDetail(res);
      if (res.activities.length > 0) {
        const now = new Date();
        const todayAct = res.activities.find((a) => {
          const d = new Date(a.activityDate);
          return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
        });
        setAttendanceActivityId((prev) =>
          prev && res.activities.some((a) => a.id === prev) ? prev : (todayAct?.id ?? res.activities[0].id),
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load club details', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => { void loadList(); }, [loadList]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadList();
      if (activeClubId) {
        void apiRequest<ClubDetail>(`/school-admin/clubs/${activeClubId}`, accessToken)
          .then((res) => setDetail(res))
          .catch(() => {});
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [loadList, activeClubId, accessToken]);
  useEffect(() => {
    if (activeClubId) {
      if (!activeWorkspaceTab) setWTab('OVERVIEW');
      void loadDetail(activeClubId);
    } else {
      setDetail(null);
    }
  }, [activeClubId, activeWorkspaceTab, loadDetail]);

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    for (const cls of form.eligibleClasses) {
      for (const sec of academicOpts.sectionsByClass[cls] ?? []) set.add(sec);
    }
    return Array.from(set).sort();
  }, [form.eligibleClasses, academicOpts]);

  function toggleArr(field: 'eligibleClasses' | 'eligibleSections', val: string) {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].includes(val) ? prev[field].filter((x) => x !== val) : [...prev[field], val],
    }));
  }

  async function uploadCover(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) {
      onNotify('Only PNG, JPG, or WEBP images are allowed', 'error');
      return;
    }
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'CLUB_LOGO');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      setForm((f) => ({ ...f, logoFileId: saved.id }));
      setCoverPreview(URL.createObjectURL(file));
      onNotify('Cover image uploaded', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Image upload failed', 'error');
    }
  }

  async function createClub(e: FormEvent) {
    e.preventDefault();
    if (createStep !== 3) return;
    if (saving) return;
    const errs: Record<string, string> = {};
    const trimmedName = form.name.trim();
    const trimmedDesc = form.description.trim();
    const resolvedCategory = form.category === 'Other' ? customCategory.trim() : form.category;
    const trimmedLink = meetingLink.trim();

    if (!trimmedName) {
      errs.name = 'Club name is required.';
    } else if (trimmedName.length < 3) {
      errs.name = 'Club name must be at least 3 characters.';
    } else if (trimmedName.length > 100) {
      errs.name = 'Club name must be 100 characters or less.';
    }

    if (form.category === 'Other' && !resolvedCategory) {
      errs.customCategory = 'Please specify the custom category.';
    } else if (form.category === 'Other' && resolvedCategory.length < 2) {
      errs.customCategory = 'Category must be at least 2 characters.';
    }

    if (!trimmedDesc) {
      errs.description = 'Description is required.';
    } else if (trimmedDesc.length < 10) {
      errs.description = 'Description must be at least 10 characters.';
    }

    if (!form.coordinatorId) {
      errs.coordinatorId = 'Please select a coordinator teacher.';
    }

    if (form.maxMembers !== '') {
      const n = Number(form.maxMembers);
      if (!Number.isInteger(n) || n < 1 || n > 5000) {
        errs.maxMembers = 'Max members must be a whole number between 1 and 5000.';
      }
    }

    const trimmedSchedule = form.meetingSchedule.trim();
    if (trimmedSchedule) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const dmy = trimmedSchedule.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
      const ymd = trimmedSchedule.match(/\b(\d{4})[/-](\d{1,2})[/-](\d{1,2})\b/);
      let parsedDate: Date | null = null;

      if (ymd) {
        const y = Number(ymd[1]);
        const mo = Number(ymd[2]);
        const d = Number(ymd[3]);
        parsedDate = new Date(y, mo - 1, d);
        if (parsedDate.getFullYear() !== y || parsedDate.getMonth() !== mo - 1 || parsedDate.getDate() !== d) {
          errs.meetingSchedule = 'Please enter a valid schedule date (e.g. DD/MM/YYYY).';
          parsedDate = null;
        }
      } else if (dmy) {
        const d = Number(dmy[1]);
        const mo = Number(dmy[2]);
        const yRaw = dmy[3];
        if (yRaw.length !== 4) {
          errs.meetingSchedule = 'Please enter a valid 4-digit year (e.g. DD/MM/YYYY).';
        } else {
          const y = Number(yRaw);
          parsedDate = new Date(y, mo - 1, d);
          if (parsedDate.getFullYear() !== y || parsedDate.getMonth() !== mo - 1 || parsedDate.getDate() !== d) {
            errs.meetingSchedule = 'Please enter a valid schedule date (e.g. DD/MM/YYYY).';
            parsedDate = null;
          }
        }
      }

      if (parsedDate && parsedDate < today) {
        errs.meetingSchedule = 'Schedule date cannot be in the past. Please choose today or a future date.';
      }
    }

    if ((form.meetingMode === 'ONLINE' || form.meetingMode === 'HYBRID') && trimmedLink) {
      try {
        const u = new URL(trimmedLink);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          errs.meetingLink = 'Meeting link must start with http:// or https://';
        }
      } catch {
        errs.meetingLink = 'Please enter a valid URL (e.g. https://meet.google.com/...).';
      }
    }

    setFormErrors(errs);
    if (Object.keys(errs).length > 0) {
      onNotify(Object.values(errs)[0], 'error');
      return;
    }

    const resolvedLocation =
      form.meetingLocation.trim() || (form.meetingMode === 'ONLINE' ? trimmedLink : '');
    const resolvedDetails =
      trimmedLink && resolvedLocation !== trimmedLink
        ? [form.meetingDetails.trim(), `Meeting Link: ${trimmedLink}`].filter(Boolean).join('\n')
        : form.meetingDetails.trim();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: resolvedCategory,
        description: form.description.trim(),
        coordinatorId: form.coordinatorId || undefined,
        maxMembers: form.maxMembers ? Number(form.maxMembers) : undefined,
        membershipType: form.membershipType,
        eligibleClasses: form.eligibleClasses,
        eligibleSections: form.eligibleSections,
        meetingSchedule: form.meetingSchedule.trim() || undefined,
        meetingLocation: resolvedLocation || undefined,
        meetingMode: form.meetingMode,
        meetingDetails: resolvedDetails || undefined,
        status: form.status,
        logoFileId: form.logoFileId || undefined,
      };
      if (editingClubId) {
        await apiRequest(`/school-admin/clubs/${editingClubId}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/school-admin/clubs', accessToken, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowCreate(false);
      setEditingClubId(null);
      setFormErrors({});
      setCreateStep(1);
      setCoverPreview(null);
      setCustomCategory('');
      setMeetingLink('');
      setForm({
        name: '', category: 'Robotics', description: '', logoFileId: '',
        coordinatorId: '', maxMembers: '', membershipType: 'APPROVAL_REQUIRED',
        eligibleClasses: [], eligibleSections: [],
        meetingSchedule: '', meetingLocation: '', meetingMode: 'IN_PERSON', meetingDetails: '', status: 'ACTIVE',
      });
      onNotify(editingClubId ? 'Club updated successfully' : 'Club created successfully', 'success');
      await loadList();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create club', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(c: ClubItem) {
    try {
      const next = c.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await apiRequest(`/school-admin/clubs/${c.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      onNotify(`Club ${next === 'ACTIVE' ? 'activated' : 'deactivated'}`, 'success');
      await loadList();
      if (activeClubId === c.id) await loadDetail(c.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  }

  async function startEditClub(c: ClubItem) {
    try {
      const full = await apiRequest<ClubDetail>(`/school-admin/clubs/${c.id}`, accessToken);
      const isPreset = CLUB_CATEGORIES.includes(full.category);
      setEditingClubId(full.id);
      setForm({
        name: full.name,
        category: isPreset ? full.category : 'Other',
        description: full.description ?? '',
        logoFileId: full.logoFileId ?? '',
        coordinatorId: full.coordinator?.id ?? '',
        maxMembers: full.maxMembers != null ? String(full.maxMembers) : '',
        membershipType: (full.membershipType as 'OPEN' | 'APPROVAL_REQUIRED') || 'APPROVAL_REQUIRED',
        eligibleClasses: full.eligibleClasses ?? [],
        eligibleSections: full.eligibleSections ?? [],
        meetingSchedule: full.meetingSchedule ?? '',
        meetingLocation: full.meetingLocation ?? '',
        meetingMode: 'IN_PERSON',
        meetingDetails: full.meetingDetails ?? '',
        status: (full.status as 'ACTIVE' | 'INACTIVE') || 'ACTIVE',
      });
      setCustomCategory(isPreset ? '' : full.category);
      setMeetingLink('');
      setCoverPreview(null);
      setFormErrors({});
      setCreateStep(1);
      setShowCreate(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load club for editing', 'error');
    }
  }

  async function removeClub(c: ClubItem) {
    if (!window.confirm(`Delete "${c.name}"? This action cannot be undone.`)) return;
    try {
      await apiRequest(`/school-admin/clubs/${c.id}`, accessToken, { method: 'DELETE' });
      onNotify('Club deleted', 'success');
      if (activeClubId === c.id) setActiveClubId(null);
      await loadList();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot delete club', 'error');
    }
  }

  async function reviewMembership(id: string, status: 'APPROVED' | 'REJECTED' | 'REMOVED') {
    try {
      await apiRequest(`/school-admin/clubs/memberships/${id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(`Membership ${status.toLowerCase()}`, 'success');
      if (activeClubId) await loadDetail(activeClubId);
      await loadList();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function createSessionOrActivity(e: FormEvent, kind: 'SESSION' | 'ACTIVITY') {
    e.preventDefault();
    if (!detail) return;
    if (!sessionForm.title.trim() || !sessionForm.activityDate) {
      onNotify('Title and date are required', 'error');
      return;
    }
    try {
      await apiRequest(`/school-admin/clubs/${detail.id}/activities`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: sessionForm.title.trim(),
          description: sessionForm.description.trim() || undefined,
          activityDate: sessionForm.activityDate,
          startTime: sessionForm.startTime || undefined,
          endTime: sessionForm.endTime || undefined,
          location: sessionForm.location.trim() || undefined,
          meetingMode: sessionForm.meetingMode,
          activityKind: kind,
          capacity: sessionForm.capacity ? Number(sessionForm.capacity) : undefined,
        }),
      });
      setSessionForm({ title: '', description: '', activityDate: '', startTime: '', endTime: '', location: '', meetingMode: 'IN_PERSON', activityKind: 'SESSION', capacity: '' });
      onNotify(`${kind === 'SESSION' ? 'Session' : 'Activity'} scheduled`, 'success');
      await loadDetail(detail.id);
      await loadList();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Scheduling failed', 'error');
    }
  }

  async function publishAnnouncement(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    try {
      await apiRequest('/school-admin/announcements', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: `[${detail.name}] ${annForm.title.trim()}`,
          description: annForm.description.trim(),
          category: 'CLUB',
          targetAudience: 'STUDENTS',
          status: 'PUBLISHED',
        }),
      });
      setAnnForm({ title: '', description: '' });
      onNotify('Club announcement published', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Announcement failed', 'error');
    }
  }

  // ---- DEDICATED 9-TAB CLUB DETAILS WORKSPACE ----
  if (activeClubId && detail) {
    const approvedMembers = detail.memberships.filter((m) => m.status === 'APPROVED');
    const pendingReqs = detail.memberships.filter((m) => m.status === 'PENDING');
    const sessions = detail.activities.filter((a) => a.activityKind !== 'ACTIVITY');
    const activities = detail.activities.filter((a) => a.activityKind === 'ACTIVITY');
    const attActivity = detail.activities.find((a) => a.id === attendanceActivityId) ?? detail.activities[0];

    return (
      <div className="sa-panel cm-sa-wrap">
        <div className="cm-sa-detail-head">
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            {detail.logoFileId ? (
              <ClubCoverImage
                fileId={detail.logoFileId}
                accessToken={accessToken}
                alt={detail.name}
                style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 12 }}
              />
            ) : (
              <div className="cm-sa-avatar" style={{ width: 52, height: 52, fontSize: '1.1rem' }}>
                {detail.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <button
                type="button"
                className="btn btn-secondary sa-btn-sm"
                style={{ marginBottom: 6, padding: '4px 10px', fontSize: '0.75rem' }}
                onClick={() => setActiveClubId(null)}
              >
                ← Back to Directory
              </button>
              <h2 className="sa-panel-title" style={{ margin: 0 }}>{detail.name}</h2>
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                {detail.category} · {detail.membershipType === 'OPEN' ? 'Open Membership' : 'Approval Required'} · {approvedMembers.length}{detail.maxMembers ? `/${detail.maxMembers}` : ''} members
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <StatusBadge status={detail.status} />
            <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void toggleStatus(detail)}>
              {detail.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        </div>

        <div className="cm-sa-tabs" role="tablist">
          {(
            [
              ['OVERVIEW', 'Overview'],
              ['MEMBERS', `Members (${approvedMembers.length})`],
              ['SESSIONS', `Sessions (${sessions.length})`],
              ['ACTIVITIES', `Activities (${activities.length})`],
              ['ANNOUNCEMENTS', 'Announcements'],
              ['ATTENDANCE', 'Attendance'],
              ['STATUS', 'Updated Status'],
              ['ACHIEVEMENTS', `Achievements (${detail.achievements?.length ?? 0})`],
              ['CERTIFICATES', `Certificates (${detail.certificates?.length ?? 0})`],
              ['REPORTS', 'Reports'],
              ['SETTINGS', 'Settings'],
            ] as [WorkspaceTab, string][]
          ).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={wTab === k} className={`cm-sa-tab ${wTab === k ? 'active' : ''}`} onClick={() => setWTab(k)}>
              {l}
            </button>
          ))}
        </div>

        {wTab === 'OVERVIEW' && (
          <div className="sa-grid-2">
            <div className="cm-sa-section">
              <h4 className="cm-sa-section-title">Club Information</h4>
              <p style={{ margin: 0, fontSize: '0.88rem' }}>{detail.description || 'No description provided.'}</p>
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                <strong>Coordinator:</strong> {detail.coordinator?.user.fullName || detail.coordinator?.user.email || 'Unassigned'}
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                <strong>Eligible Classes:</strong> {detail.eligibleClasses.length ? detail.eligibleClasses.join(', ') : 'All classes'}
                {detail.eligibleSections.length ? ` (Sections: ${detail.eligibleSections.join(', ')})` : ''}
              </div>
            </div>
            <div className="cm-sa-section">
              <h4 className="cm-sa-section-title">Meeting Details</h4>
              <div style={{ fontSize: '0.84rem' }}><strong>Mode:</strong> {detail.meetingMode}</div>
              <div style={{ fontSize: '0.84rem' }}><strong>Schedule:</strong> {detail.meetingSchedule || 'TBA'}</div>
              <div style={{ fontSize: '0.84rem' }}><strong>Location:</strong> {detail.meetingLocation || 'TBA'}</div>
              {detail.meetingDetails && <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{detail.meetingDetails}</div>}
            </div>
          </div>
        )}

        {wTab === 'MEMBERS' && (
          <div className="cm-sa-section">
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!addStudentId) return;
              void apiRequest(`/school-admin/clubs/${detail.id}/memberships`, accessToken, {
                method: 'POST', body: JSON.stringify({ studentId: addStudentId }),
              }).then(() => { setAddStudentId(''); onNotify('Member enrolled', 'success'); return loadDetail(detail.id); })
                .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed', 'error'));
            }} className="cm-sa-filters">
              <select className="sa-select" style={{ maxWidth: 280 }} value={addStudentId} onChange={(e) => setAddStudentId(e.target.value)}>
                <option value="">Select approved student to enroll…</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.user.fullName || s.user.email} ({s.studentClass ?? '-'})</option>)}
              </select>
              <button type="submit" className="btn btn-primary sa-btn-sm">Enroll Student</button>
            </form>
            {approvedMembers.length === 0 ? (
              <EmptyState title="No members yet" description="Approved students will appear here." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class / Section</th><th>Joined</th><th>Action</th></tr></thead>
                <tbody>
                  {approvedMembers.map((m) => (
                    <tr key={m.id}>
                      <td>{m.student.user.fullName || 'Student'}</td>
                      <td>{m.student.studentClass || '—'} {m.student.section || ''}</td>
                      <td>{formatDate(m.createdAt)}</td>
                      <td><button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void reviewMembership(m.id, 'REMOVED')}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {wTab === 'REQUESTS' && (
          <div className="cm-sa-section">
            {pendingReqs.length === 0 ? (
              <EmptyState title="No pending requests" description="Student membership requests awaiting approval appear here." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class</th><th>Requested</th><th>Actions</th></tr></thead>
                <tbody>
                  {pendingReqs.map((m) => (
                    <tr key={m.id}>
                      <td>{m.student.user.fullName || 'Student'}</td>
                      <td>{m.student.studentClass || '—'} {m.student.section || ''}</td>
                      <td>{formatDate(m.createdAt)}</td>
                      <td>
                        <div className="sa-actions">
                          <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void reviewMembership(m.id, 'APPROVED')}>Approve</button>
                          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void reviewMembership(m.id, 'REJECTED')}>Reject</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {(wTab === 'SESSIONS' || wTab === 'ACTIVITIES') && (
          <div className="cm-sa-section">
            {wTab === 'ACTIVITIES' && (
              <>
                <h4 className="cm-sa-section-title">Schedule New Activity</h4>
                <form onSubmit={(e) => void createSessionOrActivity(e, 'ACTIVITY')} className="sa-form-grid">
                  <input className="sa-input" required placeholder="Title" value={sessionForm.title} onChange={(e) => setSessionForm((s) => ({ ...s, title: e.target.value }))} />
                  <input className="sa-input" type="date" required value={sessionForm.activityDate} onChange={(e) => setSessionForm((s) => ({ ...s, activityDate: e.target.value }))} />
                  <input className="sa-input" type="time" value={sessionForm.startTime} onChange={(e) => setSessionForm((s) => ({ ...s, startTime: e.target.value }))} />
                  <input className="sa-input" type="time" value={sessionForm.endTime} onChange={(e) => setSessionForm((s) => ({ ...s, endTime: e.target.value }))} />
                  <input className="sa-input" placeholder="Location" value={sessionForm.location} onChange={(e) => setSessionForm((s) => ({ ...s, location: e.target.value }))} />
                  <select className="sa-select" value={sessionForm.meetingMode} onChange={(e) => setSessionForm((s) => ({ ...s, meetingMode: e.target.value }))}>
                    <option value="IN_PERSON">In-person</option><option value="ONLINE">Online</option><option value="HYBRID">Hybrid</option>
                  </select>
                  <button type="submit" className="btn btn-primary sa-btn-sm">Schedule</button>
                </form>
              </>
            )}
            {(wTab === 'SESSIONS' ? sessions : activities).length === 0 ? (
              <EmptyState title={`No ${wTab.toLowerCase()} yet`} description="Schedule sessions or workshops for club members." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Title</th><th>Date</th><th>Time</th><th>Mode / Location</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {(wTab === 'SESSIONS' ? sessions : activities).map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.title}</strong></td>
                      <td>{formatDate(a.activityDate)}</td>
                      <td>{a.startTime || '—'} {a.endTime ? `– ${a.endTime}` : ''}</td>
                      <td>{a.meetingMode} · {a.location || 'TBA'}</td>
                      <td><StatusBadge status={a.status} /></td>
                      <td>
                        {a.status === 'SCHEDULED' && (
                          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() =>
                            void apiRequest(`/school-admin/clubs/activities/${a.id}`, accessToken, {
                              method: 'PATCH', body: JSON.stringify({ status: 'CANCELLED' }),
                            }).then(() => loadDetail(detail.id))
                          }>Cancel</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {wTab === 'ANNOUNCEMENTS' && (
          <form className="cm-sa-section" onSubmit={(e) => void publishAnnouncement(e)}>
            <h4 className="cm-sa-section-title">Publish Club Announcement</h4>
            <input className="sa-input" required placeholder="Announcement title" value={annForm.title} onChange={(e) => setAnnForm((a) => ({ ...a, title: e.target.value }))} />
            <textarea className="sa-textarea" required placeholder="Message to club members…" value={annForm.description} onChange={(e) => setAnnForm((a) => ({ ...a, description: e.target.value }))} />
            <div><button type="submit" className="btn btn-primary sa-btn-sm">Publish Announcement</button></div>
          </form>
        )}

        {wTab === 'ATTENDANCE' && (
          <div className="cm-sa-section">
            {detail.activities.length === 0 ? (
              <EmptyState title="No sessions available" description="Create a session first to record attendance." />
            ) : (
              <>
                <select className="sa-select" style={{ width: '100%', maxWidth: 560, marginBottom: 12 }} value={attActivity?.id ?? ''} onChange={(e) => setAttendanceActivityId(e.target.value)}>
                  {detail.activities.map((a) => {
                    const d = new Date(a.activityDate);
                    const now = new Date();
                    const isToday = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
                    return (
                      <option key={a.id} value={a.id}>
                        {a.title} ({formatDate(a.activityDate)}){isToday ? ' — Today' : ''}
                      </option>
                    );
                  })}
                </select>
                {attActivity && approvedMembers.length > 0 && (
                  <table className="sa-table">
                    <thead><tr><th>Member</th><th>Attendance Status</th></tr></thead>
                    <tbody>
                      {approvedMembers.map((m) => {
                        const existing = attActivity.attendances.find((at) => at.studentId === m.student.id);
                        return (
                          <tr key={m.id}>
                            <td>{m.student.user.fullName || 'Student'}</td>
                            <td>{existing ? <StatusBadge status={existing.status} /> : 'Unmarked'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </div>
        )}

        {wTab === 'STATUS' && (
          <div className="cm-sa-section">
            <h4 className="cm-sa-section-title">Updated Student Status (by Teacher)</h4>
            {approvedMembers.length === 0 ? (
              <EmptyState title="No approved members" description="Approved club members and their teacher-updated status will appear here." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class</th><th>Updated Status</th></tr></thead>
                <tbody>
                  {approvedMembers.map((m) => {
                    const statusVal = (m as { remarks?: string | null }).remarks;
                    return (
                      <tr key={m.id}>
                        <td>{m.student.user.fullName || 'Student'}</td>
                        <td>{m.student.studentClass ?? '—'} {m.student.section ?? ''}</td>
                        <td>{statusVal || 'Pending teacher update'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {wTab === 'ACHIEVEMENTS' && (
          <div className="cm-sa-section">
            <h4 className="cm-sa-section-title">Club Achievements &amp; Competition Winners</h4>
            {(detail.achievements?.length ?? 0) === 0 ? (
              <EmptyState title="No achievements yet" description="Club competition winners recorded by the teacher will appear here." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class</th><th>Achievement</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                  {(detail.achievements ?? []).map((ach) => (
                    <tr key={ach.id}>
                      <td><strong>{ach.student.user.fullName || 'Student'}</strong></td>
                      <td>{ach.student.studentClass ?? '—'} {ach.student.section ?? ''}</td>
                      <td>
                        <div>{ach.title}</div>
                        {ach.description && <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{ach.description}</div>}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(ach.achievementDate)}</td>
                      <td><StatusBadge status={ach.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {wTab === 'CERTIFICATES' && (
          <div className="cm-sa-section">
            <h4 className="cm-sa-section-title">Issued Club Certificates</h4>
            {(detail.certificates?.length ?? 0) === 0 ? (
              <EmptyState title="No certificates issued yet" description="Certificates issued by the teacher for this club will appear here." />
            ) : (
              <table className="sa-table">
                <thead><tr><th>Student</th><th>Class</th><th>Certificate</th><th>Photo</th><th>Issue Date</th><th>Status</th></tr></thead>
                <tbody>
                  {(detail.certificates ?? []).map((cert) => (
                    <tr key={cert.id}>
                      <td><strong>{cert.student.user.fullName || 'Student'}</strong></td>
                      <td>{cert.student.studentClass ?? '—'} {cert.student.section ?? ''}</td>
                      <td>
                        <div>{cert.title.replace(/^\[CERTIFICATE\]\s*/, '')}</div>
                        {cert.description && <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>{cert.description}</div>}
                      </td>
                      <td>
                        {cert.evidenceFileId ? (
                          <button
                            type="button"
                            onClick={() => setPreviewCert({ fileId: cert.evidenceFileId!, title: cert.title.replace(/^\[CERTIFICATE\]\s*/, '') })}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                            title="Click to view certificate"
                          >
                            <ClubCoverImage
                              fileId={cert.evidenceFileId}
                              accessToken={accessToken}
                              alt={cert.title}
                              style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)', display: 'block' }}
                            />
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>—</span>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(cert.achievementDate)}</td>
                      <td><StatusBadge status={cert.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
                style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 10, border: '1px solid var(--border)' }}
              />
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setPreviewCert(null)}>Close</button>
            </div>
          </Modal>
        )}

        {wTab === 'REPORTS' && (
          <div className="cm-sa-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h4 className="cm-sa-section-title" style={{ margin: 0 }}>Club Summary Report</h4>
              <button
                type="button"
                className="btn btn-primary sa-btn-sm"
                onClick={() => {
                  const rows = [
                    ['Club Name', detail.name],
                    ['Category', detail.category],
                    ['Status', detail.status],
                    ['Approved Members', String(approvedMembers.length)],
                    ['Total Sessions', String(sessions.length)],
                    ['Total Activities', String(activities.length)],
                  ];
                  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${detail.name.toLowerCase().replace(/\s+/g, '-')}-report.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                  onNotify('Club report downloaded', 'success');
                }}
              >
                Download Club Report (CSV)
              </button>
            </div>
            <div className="cm-sa-kpis">
              <div className="cm-sa-kpi teal"><div className="cm-sa-kpi-val">{approvedMembers.length}</div><div className="cm-sa-kpi-lbl">Approved Members</div></div>
              <div className="cm-sa-kpi"><div className="cm-sa-kpi-val">{sessions.length}</div><div className="cm-sa-kpi-lbl">Total Sessions</div></div>
              <div className="cm-sa-kpi"><div className="cm-sa-kpi-val">{activities.length}</div><div className="cm-sa-kpi-lbl">Activities</div></div>
            </div>
          </div>
        )}

        {wTab === 'SETTINGS' && (
          <div className="cm-sa-section">
            <h4 className="cm-sa-section-title">Club Status &amp; Lifecycle</h4>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void toggleStatus(detail)}>
                {detail.status === 'ACTIVE' ? 'Deactivate Club' : 'Activate Club'}
              </button>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void removeClub(detail)}>
                Delete Club
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- MAIN CLUBS DIRECTORY ----
  if (showCreate) {
    return (
      <div className="sa-panel cm-sa-wrap">
        <div className="cm-sa-detail-head" style={{ marginBottom: 16 }}>
          <div>
            <h2 className="sa-panel-title" style={{ margin: 0 }}>{editingClubId ? 'Edit Club' : 'Create New Club'}</h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--muted)' }}>
              {editingClubId ? 'Update the club details across the 3 steps below.' : 'Complete the 3 steps below to create a new school club.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary sa-btn-sm"
            onClick={() => { setShowCreate(false); setEditingClubId(null); setFormErrors({}); setCreateStep(1); }}
          >
            ← Back to Clubs
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {([
              [1, '1. Basic Info'],
              [2, '2. Coordinator'],
              [3, '3. Meeting & Status'],
            ] as const).map(([step, label]) => {
              const active = createStep === step;
              const done = createStep > step;
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() => { if (step <= createStep) setCreateStep(step); }}
                  style={{
                    flex: 1,
                    padding: '8px 10px',
                    borderRadius: 10,
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    border: active ? '1px solid #f28b9c' : done ? '1px solid rgba(56, 178, 172, 0.5)' : '1px solid rgba(255,255,255,0.12)',
                    background: active ? 'rgba(242, 139, 156, 0.16)' : done ? 'rgba(56, 178, 172, 0.12)' : 'rgba(255,255,255,0.03)',
                    color: active ? '#f28b9c' : done ? '#81e6d9' : 'var(--muted)',
                    cursor: step <= createStep ? 'pointer' : 'default',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <form noValidate onSubmit={(e) => void createClub(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {createStep === 1 && (
            <div className="cm-sa-section">
              <h4 className="cm-sa-section-title">A. Basic Information</h4>
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label>Club Name *</label>
                  <input className="sa-input" value={form.name} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })); setFormErrors((err) => ({ ...err, name: '' })); }} />
                  {formErrors.name && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>{formErrors.name}</span>}
                </div>
                <div className="sa-field"><label>Category *</label><select className="sa-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>{CLUB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
              </div>
              {form.category === 'Other' && (
                <div className="sa-field">
                  <label>Specify Category *</label>
                  <input
                    className="sa-input"
                    placeholder="Enter custom category"
                    value={customCategory}
                    onChange={(e) => { setCustomCategory(e.target.value); setFormErrors((err) => ({ ...err, customCategory: '' })); }}
                  />
                  {formErrors.customCategory && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>{formErrors.customCategory}</span>}
                </div>
              )}
              <div className="sa-field">
                <label>Description *</label>
                <textarea className="sa-textarea" value={form.description} onChange={(e) => { setForm((f) => ({ ...f, description: e.target.value })); setFormErrors((err) => ({ ...err, description: '' })); }} />
                {formErrors.description && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>{formErrors.description}</span>}
              </div>
              <div className="sa-field">
                <label>Cover Image (optional, PNG/JPG/WEBP)</label>
                <input className="sa-input" type="file" accept=".png,.jpg,.jpeg,.webp" onChange={(e) => void uploadCover(e.target.files?.[0])} />
                {coverPreview && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                    <img src={coverPreview} alt="Cover preview" style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 8 }} />
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => { setCoverPreview(null); setForm((f) => ({ ...f, logoFileId: '' })); }}>Remove</button>
                  </div>
                )}
              </div>
            </div>
            )}

            {createStep === 2 && (
            <div className="cm-sa-section">
              <h4 className="cm-sa-section-title">B. Coordinator &amp; Membership</h4>
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label>Coordinator Teacher *</label>
                  <select className="sa-select" value={form.coordinatorId} onChange={(e) => { setForm((f) => ({ ...f, coordinatorId: e.target.value })); setFormErrors((err) => ({ ...err, coordinatorId: '' })); }}>
                    <option value="">Select approved teacher…</option>
                    {teachers.map((t) => <option key={t.id} value={t.id}>{t.user.fullName || t.user.email}</option>)}
                  </select>
                  {formErrors.coordinatorId && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>{formErrors.coordinatorId}</span>}
                </div>
                <div className="sa-field">
                  <label>Max Members (blank = unlimited)</label>
                  <input className="sa-input" type="number" min={1} max={5000} value={form.maxMembers} onChange={(e) => { setForm((f) => ({ ...f, maxMembers: e.target.value })); setFormErrors((err) => ({ ...err, maxMembers: '' })); }} />
                  {formErrors.maxMembers && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>{formErrors.maxMembers}</span>}
                </div>
                <div className="sa-field">
                  <label>Membership Type *</label>
                  <select className="sa-select" value={form.membershipType} onChange={(e) => setForm((f) => ({ ...f, membershipType: e.target.value as 'OPEN' | 'APPROVAL_REQUIRED' }))}>
                    <option value="OPEN">Open Membership</option>
                    <option value="APPROVAL_REQUIRED">Approval Required</option>
                  </select>
                </div>
              </div>
              {academicOpts.classes.length > 0 && (
                <div className="sa-field">
                  <label>Eligible Classes</label>
                  <div className="cm-sa-chips">
                    {academicOpts.classes.map((cls) => (
                      <button key={cls} type="button" className={`cm-sa-chip ${form.eligibleClasses.includes(cls) ? 'active' : ''}`} onClick={() => toggleArr('eligibleClasses', cls)}>{cls}</button>
                    ))}
                  </div>
                </div>
              )}
              {availableSections.length > 0 && (
                <div className="sa-field">
                  <label>Eligible Sections (optional)</label>
                  <div className="cm-sa-chips">
                    {availableSections.map((sec) => (
                      <button key={sec} type="button" className={`cm-sa-chip ${form.eligibleSections.includes(sec) ? 'active' : ''}`} onClick={() => toggleArr('eligibleSections', sec)}>{sec}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            )}

            {createStep === 3 && (
            <div className="cm-sa-section">
              <h4 className="cm-sa-section-title">C. Activity Status &amp; Information</h4>
              <div className="sa-form-grid">
                <div className="sa-field">
                  <label>Schedule</label>
                  <input className="sa-input" placeholder="e.g. 30/12/2026 or Fridays 3:30 PM" value={form.meetingSchedule} onChange={(e) => { setForm((f) => ({ ...f, meetingSchedule: e.target.value })); setFormErrors((err) => ({ ...err, meetingSchedule: '' })); }} />
                  {formErrors.meetingSchedule && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>{formErrors.meetingSchedule}</span>}
                </div>
                <div className="sa-field">
                  <label>📅 Activity Date</label>
                  <input
                    className="sa-input"
                    type="date"
                    style={{ colorScheme: 'dark' }}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const existingTime = form.meetingSchedule.split(' ').slice(1).join(' ');
                      setForm((f) => ({ ...f, meetingSchedule: existingTime ? `${val} ${existingTime}` : val }));
                    }}
                  />
                </div>
                <div className="sa-field">
                  <label>⏰ Activity Time</label>
                  <input
                    className="sa-input"
                    type="time"
                    style={{ colorScheme: 'dark' }}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const existingDate = form.meetingSchedule.split(' ')[0] || '';
                      setForm((f) => ({ ...f, meetingSchedule: existingDate ? `${existingDate} ${val}` : val }));
                    }}
                  />
                </div>
                <div className="sa-field"><label>Location</label><input className="sa-input" placeholder="e.g. Robotics Lab" value={form.meetingLocation} onChange={(e) => setForm((f) => ({ ...f, meetingLocation: e.target.value }))} /></div>
                <div className="sa-field">
                  <label>Activity Mode</label>
                  <select className="sa-select" value={form.meetingMode} onChange={(e) => setForm((f) => ({ ...f, meetingMode: e.target.value }))}>
                    <option value="IN_PERSON">Offline</option>
                  </select>
                </div>
                <div className="sa-field">
                  <label>Status</label>
                  <select className="sa-select" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as 'ACTIVE' | 'INACTIVE' }))}>
                    <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>
              {(form.meetingMode === 'ONLINE' || form.meetingMode === 'HYBRID') && (
                <div className="sa-field">
                  <label>Online Meeting Link</label>
                  <input
                    className="sa-input"
                    type="url"
                    placeholder="https://meet.google.com/..."
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                  />
                </div>
              )}
              <div className="sa-field"><label>Activity Details / Instructions</label><textarea className="sa-textarea" value={form.meetingDetails} onChange={(e) => setForm((f) => ({ ...f, meetingDetails: e.target.value }))} /></div>
            </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
              <div>
                {createStep > 1 ? (
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setCreateStep((s) => (s === 3 ? 2 : 1))}>
                    ← Back
                  </button>
                ) : (
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => { setShowCreate(false); setFormErrors({}); setCreateStep(1); }}>
                    Cancel
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {createStep < 3 ? (
                  <button
                    key="wizard-next"
                    type="button"
                    className="btn btn-primary sa-btn-sm"
                    onClick={() => {
                      const errs: Record<string, string> = {};
                      if (createStep === 1) {
                        const n = form.name.trim();
                        const d = form.description.trim();
                        const c = form.category === 'Other' ? customCategory.trim() : form.category;
                        if (!n) errs.name = 'Club name is required.';
                        else if (n.length < 3) errs.name = 'Club name must be at least 3 characters.';
                        if (form.category === 'Other' && !c) errs.customCategory = 'Please specify the custom category.';
                        if (!d) errs.description = 'Description is required.';
                        else if (d.length < 10) errs.description = 'Description must be at least 10 characters.';
                      } else if (createStep === 2) {
                        if (!form.coordinatorId) errs.coordinatorId = 'Please select a coordinator teacher.';
                        if (form.maxMembers !== '') {
                          const num = Number(form.maxMembers);
                          if (!Number.isInteger(num) || num < 1 || num > 5000) {
                            errs.maxMembers = 'Max members must be a whole number between 1 and 5000.';
                          }
                        }
                      }
                      setFormErrors((prev) => ({ ...prev, ...errs }));
                      if (Object.keys(errs).length > 0) {
                        onNotify(Object.values(errs)[0], 'error');
                        return;
                      }
                      setCreateStep((s) => (s === 1 ? 2 : 3));
                    }}
                  >
                    Next →
                  </button>
                ) : (
                  <button key="wizard-submit" type="submit" className="btn btn-primary sa-btn-sm" disabled={saving}>
                    {saving ? (editingClubId ? 'Saving…' : 'Creating…') : (editingClubId ? 'Save Changes' : 'Create Club')}
                  </button>
                )}
              </div>
            </div>
          </form>
      </div>
    );
  }

  return (
    <div className="sa-panel cm-sa-wrap">
      <div className="cm-sa-kpis">
        <div className="cm-sa-kpi"><div className="cm-sa-kpi-val">{summary.totalClubs}</div><div className="cm-sa-kpi-lbl">Total Clubs</div></div>
        <div className="cm-sa-kpi teal"><div className="cm-sa-kpi-val">{summary.activeClubs}</div><div className="cm-sa-kpi-lbl">Active Clubs</div></div>
        <div className="cm-sa-kpi"><div className="cm-sa-kpi-val">{summary.inactiveClubs}</div><div className="cm-sa-kpi-lbl">Inactive Clubs</div></div>
        <div className="cm-sa-kpi teal"><div className="cm-sa-kpi-val">{summary.totalMembers}</div><div className="cm-sa-kpi-lbl">Total Members</div></div>
        <div className="cm-sa-kpi orange"><div className="cm-sa-kpi-val">{summary.pendingRequests}</div><div className="cm-sa-kpi-lbl">Pending Requests</div></div>
        <div className="cm-sa-kpi"><div className="cm-sa-kpi-val">{summary.upcomingSessions}</div><div className="cm-sa-kpi-lbl">Upcoming Sessions</div></div>
      </div>

      <div className="cm-sa-filters" style={{ justifyContent: 'space-between' }}>
        <div className="cm-sa-filters" style={{ flex: 1 }}>
          <input className="sa-input" style={{ maxWidth: 240 }} placeholder="Search club name…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="sa-select" style={{ maxWidth: 160 }} value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option value="">All Categories</option>
            {CLUB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="sa-select" style={{ maxWidth: 180 }} value={coordFilter} onChange={(e) => setCoordFilter(e.target.value)}>
            <option value="">All Coordinators</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.user.fullName || t.user.email}</option>)}
          </select>
          <select className="sa-select" style={{ maxWidth: 140 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
          </select>
          <select className="sa-select" style={{ maxWidth: 170 }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All Types</option>
            <option value="OPEN">Open Membership</option><option value="APPROVAL_REQUIRED">Approval Required</option>
          </select>
        </div>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setShowCreate(true)}>+ Create Club</button>
      </div>

      {clubs.length === 0 ? (
        <EmptyState title="No clubs found" description="Create clubs, assign approved teachers as coordinators, and connect students." />
      ) : (
        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr><th>Club</th><th>Coordinator</th><th>Type &amp; Eligibility</th><th>Members</th><th>Next Session</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <div className="cm-sa-avatar">{c.name.slice(0, 2).toUpperCase()}</div>
                      <div><strong>{c.name}</strong><div style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>{c.category}</div></div>
                    </div>
                  </td>
                  <td>{c.coordinator?.user.fullName || c.coordinator?.user.email || 'Unassigned'}</td>
                  <td style={{ fontSize: '0.78rem' }}>
                    <div>{c.membershipType === 'OPEN' ? 'Open' : 'Approval Required'}</div>
                    <div style={{ color: 'var(--muted)' }}>{c.eligibleClasses.length ? c.eligibleClasses.join(', ') : 'All classes'}</div>
                  </td>
                  <td>{c._count.memberships}{c.maxMembers ? ` / ${c.maxMembers}` : ' / ∞'}</td>
                  <td style={{ fontSize: '0.78rem' }}>{c.nextSession ? `${c.nextSession.title} (${formatDate(c.nextSession.activityDate)})` : 'TBA'}</td>
                  <td><StatusBadge status={c.status} /></td>
                  <td>
                    <div className="sa-actions" style={{ display: 'flex', gap: 6, flexWrap: 'nowrap', alignItems: 'center', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setActiveClubId(c.id)}>View Club</button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void startEditClub(c)}>Edit</button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void toggleStatus(c)}>{c.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void removeClub(c)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </div>
  );
}