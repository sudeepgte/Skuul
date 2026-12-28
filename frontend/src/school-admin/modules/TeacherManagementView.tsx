import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, PaginationBar, StatusBadge, formatDate } from '../components/ui';
import { TeacherProfileModal } from '../components/TeacherProfileModal';
import { TeacherAssignmentPanel } from '../components/TeacherAssignmentPanel';
import '../components/teacher-assignment.css';
import type { BulkImportJob, Pagination, TeacherAssignment, TeacherRecord } from '../types';

export type TeacherTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'ASSIGNMENTS' | 'INVITATIONS' | 'BULK_UPLOAD';
type Tab = TeacherTab;

interface InvitationItem {
  id: string;
  email: string;
  fullName: string | null;
  employeeId: string | null;
  department: string | null;
  subject: string | null;
  status: string;
  expiresAt: string;
}

interface RefTeacher {
  id: string;
  employeeId: string;
  email: string;
  fullName: string;
  department: string | null;
  subject: string | null;
  matchStatus: string;
}

export function TeacherManagementView({
  accessToken,
  schoolCode,
  onNotify,
  activeTab,
  onTabChange,
}: {
  accessToken: string;
  schoolCode: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeTab?: TeacherTab;
  onTabChange?: (tab: TeacherTab) => void;
}) {
  const [internalTab, setInternalTab] = useState<Tab>(activeTab ?? 'ALL');
  const tab = activeTab ?? internalTab;
  const setTab = useCallback(
    (next: Tab) => {
      if (onTabChange) onTabChange(next);
      else setInternalTab(next);
    },
    [onTabChange],
  );
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [summary, setSummary] = useState({ ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 });
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [subject, setSubject] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailTeacher, setDetailTeacher] = useState<TeacherRecord | null>(null);
  const [rejectModal, setRejectModal] = useState<TeacherRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [infoModal, setInfoModal] = useState<TeacherRecord | null>(null);
  const [infoNote, setInfoNote] = useState('');

  // Assignments
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);

  // Invitations
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    fullName: '',
    employeeId: '',
    department: '',
    subject: '',
  });

  // Bulk import
  const [jobs, setJobs] = useState<BulkImportJob[]>([]);
  const [references, setReferences] = useState<RefTeacher[]>([]);
  const [previewJob, setPreviewJob] = useState<BulkImportJob | null>(null);

  const loadTeachers = useCallback(
    async (page = 1) => {
      try {
        const params = new URLSearchParams();
        if (['PENDING', 'APPROVED', 'REJECTED'].includes(tab)) params.set('status', tab);
        if (search.trim()) params.set('search', search.trim());
        if (department.trim()) params.set('department', department.trim());
        if (subject.trim()) params.set('subject', subject.trim());
        params.set('page', String(page));
        const res = await apiRequest<{
          teachers: TeacherRecord[];
          summary: typeof summary;
          pagination: Pagination;
        }>(`/teachers?${params.toString()}`, accessToken);
        setTeachers(res.teachers);
        setSummary(res.summary);
        setPagination(res.pagination);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load teachers', 'error');
      }
    },
    [accessToken, department, onNotify, search, subject, tab],
  );

  const loadExtras = useCallback(async () => {
    try {
      const [aRes, iRes, jRes, rRes] = await Promise.all([
        apiRequest<{ assignments: TeacherAssignment[] }>('/teachers/assignments', accessToken),
        apiRequest<{ invitations: InvitationItem[] }>('/teachers/invitations', accessToken),
        apiRequest<{ jobs: BulkImportJob[] }>('/teachers/import/jobs', accessToken),
        apiRequest<{ references: RefTeacher[] }>('/teachers/references', accessToken),
      ]);
      setAssignments(aRes.assignments);
      setInvitations(iRes.invitations);
      setJobs(jRes.jobs);
      setReferences(rRes.references);
    } catch {
      // handled per tab
    }
  }, [accessToken]);

  useEffect(() => {
    void loadTeachers(1);
    void loadExtras();
  }, [loadTeachers, loadExtras]);

  async function approveTeacher(id: string) {
    try {
      await apiRequest(`/teachers/${id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      onNotify('Teacher approved and notified', 'success');
      await loadTeachers(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  }

  async function submitReject(e: FormEvent) {
    e.preventDefault();
    if (!rejectModal) return;
    try {
      await apiRequest(`/teachers/${rejectModal.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'REJECTED', rejectionReason: rejectReason.trim() }),
      });
      setRejectModal(null);
      setRejectReason('');
      onNotify('Teacher rejected with reason recorded', 'success');
      await loadTeachers(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  }

  async function submitInfoRequest(e: FormEvent) {
    e.preventDefault();
    if (!infoModal) return;
    try {
      await apiRequest(`/teachers/${infoModal.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PENDING', infoRequestNote: infoNote.trim() }),
      });
      setInfoModal(null);
      setInfoNote('');
      onNotify('Additional information requested', 'success');
      await loadTeachers(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Request failed', 'error');
    }
  }

  async function bulkApprove() {
    if (selectedIds.length === 0) return;
    try {
      const res = await apiRequest<{ approvedCount: number }>('/teachers/bulk-approve', accessToken, {
        method: 'POST',
        body: JSON.stringify({ teacherIds: selectedIds }),
      });
      setSelectedIds([]);
      onNotify(`Bulk approved ${res.approvedCount} teacher(s)`, 'success');
      await loadTeachers(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk approve failed', 'error');
    }
  }

  async function toggleActive(t: TeacherRecord) {
    try {
      await apiRequest(`/teachers/${t.id}/activation`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ isActiveInSchool: !t.isActiveInSchool }),
      });
      onNotify(`Teacher ${t.isActiveInSchool ? 'deactivated' : 'reactivated'}`, 'success');
      await loadTeachers(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function createInvitation(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/teachers/invitations', accessToken, {
        method: 'POST',
        body: JSON.stringify(inviteForm),
      });
      setInviteForm({ email: '', fullName: '', employeeId: '', department: '', subject: '' });
      onNotify(`Teacher invitation created (School Code: ${schoolCode})`, 'success');
      await loadExtras();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Invitation failed', 'error');
    }
  }

  async function uploadPreview(file: File | undefined) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const job = await apiRequest<BulkImportJob>('/teachers/import/preview', accessToken, {
        method: 'POST',
        body: fd,
      });
      setPreviewJob(job);
      onNotify('File parsed! Review validation preview before confirming.', 'success');
      await loadExtras();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import preview failed', 'error');
    }
  }

  async function confirmImport(jobId: string) {
    try {
      const res = await apiRequest<{ importedRows: number }>(
        `/teachers/import/${jobId}/confirm`,
        accessToken,
        { method: 'POST' },
      );
      setPreviewJob(null);
      onNotify(`Imported ${res.importedRows} teacher reference record(s)`, 'success');
      await loadExtras();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Confirm import failed', 'error');
    }
  }

  const assignedTeacherCount = useMemo(() => {
    const ids = new Set(assignments.filter((a) => a.isActive).map((a) => a.teacherId));
    return ids.size;
  }, [assignments]);

  const unassignedTeacherCount = Math.max(0, summary.APPROVED - assignedTeacherCount);

  return (
    <div className="sa-panel">
      <div className="tm-header-card">
        <div className="tm-header-top">
          <div>
            <h1 className="tm-title">Teacher Management</h1>
            <p className="tm-subtitle">
              Manage teacher profiles, academic assignments and teaching responsibilities.
            </p>
          </div>
          <span className="sa-pill info">School Code: {schoolCode}</span>
        </div>

        <div className="tm-kpi-grid">
          <div className="tm-kpi-card">
            <div className="tm-kpi-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            </div>
            <div>
              <div className="tm-kpi-label">Total Teachers</div>
              <div className="tm-kpi-value">{summary.ALL}</div>
            </div>
          </div>

          <div className="tm-kpi-card">
            <div className="tm-kpi-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></svg>
            </div>
            <div>
              <div className="tm-kpi-label">Approved Teachers</div>
              <div className="tm-kpi-value">{summary.APPROVED}</div>
            </div>
          </div>

          <div className="tm-kpi-card">
            <div className="tm-kpi-icon pink" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><polyline points="9 10 11 12 15 8"/></svg>
            </div>
            <div>
              <div className="tm-kpi-label">Assigned Teachers</div>
              <div className="tm-kpi-value">{assignedTeacherCount}</div>
            </div>
          </div>

          <div className="tm-kpi-card">
            <div className="tm-kpi-icon burgundy" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>
            </div>
            <div>
              <div className="tm-kpi-label">Unassigned Teachers</div>
              <div className="tm-kpi-value">{unassignedTeacherCount}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="tm-tabs-bar" role="tablist" aria-label="Teacher Management sections">
        {(
          [
            ['ALL', 'All Teachers', summary.ALL],
            ['PENDING', 'Pending', summary.PENDING],
            ['APPROVED', 'Approved', summary.APPROVED],
            ['REJECTED', 'Rejected', summary.REJECTED],
            ['ASSIGNMENTS', 'Class & Subject Assignment', assignments.filter((a) => a.isActive).length],
            ['INVITATIONS', 'Invitations', invitations.length],
            ['BULK_UPLOAD', 'Bulk Upload & References', null],
          ] as [Tab, string, number | null][]
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`tm-tab-pill ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            <span>{label}</span>
            {count !== null && <span className="tm-tab-count">{count}</span>}
          </button>
        ))}
      </div>

      {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].includes(tab) && (
        <>
          <div className="sa-toolbar">
            <input
              className="sa-input"
              placeholder="Search name, email, employee ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <input
              className="sa-input"
              placeholder="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
            <input
              className="sa-input"
              placeholder="Subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            {selectedIds.length > 0 && (
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void bulkApprove()}>
                Bulk Approve ({selectedIds.length})
              </button>
            )}
          </div>

          {teachers.length === 0 ? (
            <EmptyState
              title="No teachers found"
              description={`Share School Code ${schoolCode} with teachers so they can register, or send an invitation.`}
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th />
                    <th>Teacher</th>
                    <th>Employee ID</th>
                    <th>Department / Subject</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {teachers.map((t) => (
                    <tr key={t.id}>
                      <td>
                        {t.status === 'PENDING' && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(t.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id),
                              )
                            }
                          />
                        )}
                      </td>
                      <td>
                        <strong>{t.user.fullName || '-'}</strong>
                        <div style={{ fontSize: '0.77rem', color: 'var(--muted)' }}>{t.user.email}</div>
                      </td>
                      <td className="mono">{t.employeeId || '-'}</td>
                      <td>
                        {t.department || '-'} / {t.subject || '-'}
                      </td>
                      <td>
                        <StatusBadge status={t.isActiveInSchool ? t.status : 'DISABLED'} />
                      </td>
                      <td>
                        <div className="sa-actions">
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() => setDetailTeacher(t)}
                          >
                            View
                          </button>
                          {t.status !== 'APPROVED' && (
                            <button
                              type="button"
                              className="btn btn-primary sa-btn-sm"
                              onClick={() => void approveTeacher(t.id)}
                            >
                              Approve
                            </button>
                          )}
                          {t.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary sa-btn-sm"
                                onClick={() => setInfoModal(t)}
                              >
                                Request Info
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary sa-btn-sm"
                                onClick={() => setRejectModal(t)}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {t.status === 'APPROVED' && (
                            <button
                              type="button"
                              className="btn btn-secondary sa-btn-sm"
                              onClick={() => void toggleActive(t)}
                            >
                              {t.isActiveInSchool ? 'Deactivate' : 'Reactivate'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <PaginationBar pagination={pagination} onPage={(p) => void loadTeachers(p)} />
        </>
      )}

      {tab === 'ASSIGNMENTS' && (
        <TeacherAssignmentPanel
          accessToken={accessToken}
          onNotify={onNotify}
          onChanged={() => void loadExtras()}
        />
      )}

      {tab === 'INVITATIONS' && (
        <>
          <form onSubmit={(e) => void createInvitation(e)} className="sa-form-grid" style={{ marginBottom: 16 }}>
            <input
              className="sa-input"
              type="email"
              required
              placeholder="Teacher Email"
              value={inviteForm.email}
              onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
            />
            <input
              className="sa-input"
              placeholder="Full Name"
              value={inviteForm.fullName}
              onChange={(e) => setInviteForm((f) => ({ ...f, fullName: e.target.value }))}
            />
            <input
              className="sa-input"
              placeholder="Employee ID"
              value={inviteForm.employeeId}
              onChange={(e) => setInviteForm((f) => ({ ...f, employeeId: e.target.value }))}
            />
            <input
              className="sa-input"
              placeholder="Department"
              value={inviteForm.department}
              onChange={(e) => setInviteForm((f) => ({ ...f, department: e.target.value }))}
            />
            <input
              className="sa-input"
              placeholder="Subject"
              value={inviteForm.subject}
              onChange={(e) => setInviteForm((f) => ({ ...f, subject: e.target.value }))}
            />
            <button type="submit" className="btn btn-primary sa-btn-sm">
              Send Invitation
            </button>
          </form>

          {invitations.length === 0 ? (
            <EmptyState title="No invitations sent" description="Invite individual teachers using the form above." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Employee ID</th>
                    <th>Dept / Subject</th>
                    <th>Status</th>
                    <th>Expires</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td>{inv.email}</td>
                      <td className="mono">{inv.employeeId || '-'}</td>
                      <td>
                        {inv.department || '-'} / {inv.subject || '-'}
                      </td>
                      <td>
                        <StatusBadge status={inv.status} />
                      </td>
                      <td>{formatDate(inv.expiresAt)}</td>
                      <td>
                        {inv.status === 'PENDING' && (
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() =>
                              void apiRequest(`/teachers/invitations/${inv.id}`, accessToken, {
                                method: 'DELETE',
                              }).then(() => loadExtras())
                            }
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'BULK_UPLOAD' && (
        <>
          <div className="sa-toolbar">
            <label className="btn btn-primary sa-btn-sm" style={{ cursor: 'pointer' }}>
              Upload CSV / XLSX
              <input
                type="file"
                accept=".csv,.xlsx"
                hidden
                onChange={(e) => void uploadPreview(e.target.files?.[0])}
              />
            </label>
            <span style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
              Required columns: <span className="mono">employee_id, email, full_name</span>. Imports create reference records only (no auto login accounts).
            </span>
          </div>

          {previewJob && (
            <div className="sa-panel" style={{ marginBottom: 14, background: 'var(--bg)' }}>
              <div className="sa-panel-head">
                <h4 style={{ margin: 0 }}>Preview: {previewJob.fileName}</h4>
                <div className="sa-actions">
                  <button
                    type="button"
                    className="btn btn-primary sa-btn-sm"
                    disabled={previewJob.validRows === 0}
                    onClick={() => void confirmImport(previewJob.id)}
                  >
                    Confirm Import ({previewJob.validRows} valid)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    onClick={() =>
                      void apiDownload(
                        `/teachers/import/${previewJob.id}/errors`,
                        accessToken,
                        'teacher-import-errors.csv',
                      )
                    }
                  >
                    Download Error CSV
                  </button>
                </div>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--muted)', margin: '0 0 8px' }}>
                Total: {previewJob.totalRows} · Valid: {previewJob.validRows} · Duplicates:{' '}
                {previewJob.duplicateRows} · Invalid: {previewJob.invalidRows} · Matches:{' '}
                {previewJob.matchedRows}
              </p>
            </div>
          )}

          {jobs.length > 0 && (
            <div className="sa-table-wrap" style={{ marginBottom: 16 }}>
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Status</th>
                    <th>Total / Valid / Imported</th>
                    <th>Errors</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id}>
                      <td>{j.fileName}</td>
                      <td>
                        <StatusBadge status={j.status} />
                      </td>
                      <td>
                        {j.totalRows} / {j.validRows} / {j.importedRows}
                      </td>
                      <td>
                        {j.invalidRows + j.duplicateRows > 0 ? (
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() =>
                              void apiDownload(
                                `/teachers/import/${j.id}/errors`,
                                accessToken,
                                `errors-${j.id.slice(0, 8)}.csv`,
                              )
                            }
                          >
                            CSV ({j.invalidRows + j.duplicateRows})
                          </button>
                        ) : (
                          'None'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 style={{ margin: '10px 0 8px' }}>Imported Reference Records ({references.length})</h4>
          {references.length === 0 ? (
            <EmptyState title="No reference records" description="Upload a CSV/XLSX roster to match self-registered teachers." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Employee ID</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Match Status</th>
                  </tr>
                </thead>
                <tbody>
                  {references.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.employeeId}</td>
                      <td>{r.fullName}</td>
                      <td>{r.email}</td>
                      <td>
                        <StatusBadge status={r.matchStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {detailTeacher && (
        <TeacherProfileModal
          teacher={detailTeacher}
          accessToken={accessToken}
          onClose={() => setDetailTeacher(null)}
          onChanged={async () => {
            await loadTeachers(pagination.page);
          }}
          onNotify={onNotify}
        />
      )}

      {rejectModal && (
        <Modal title="Reject Teacher Registration" onClose={() => setRejectModal(null)}>
          <form onSubmit={(e) => void submitReject(e)}>
            <div className="sa-field">
              <label>Rejection Reason (Mandatory)</label>
              <textarea
                className="sa-textarea"
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
              Confirm Reject
            </button>
          </form>
        </Modal>
      )}

      {infoModal && (
        <Modal title="Request Additional Information" onClose={() => setInfoModal(null)}>
          <form onSubmit={(e) => void submitInfoRequest(e)}>
            <div className="sa-field">
              <label>Message to Teacher</label>
              <textarea
                className="sa-textarea"
                required
                value={infoNote}
                onChange={(e) => setInfoNote(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm" style={{ marginTop: 12 }}>
              Send Request
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
