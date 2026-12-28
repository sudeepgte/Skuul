import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../api';
import { EmptyState, Modal, PaginationBar, StatusBadge, formatDate } from '../components/ui';
import { StudentProfileModal } from '../components/StudentProfileModal';
import type { BulkImportJob, Pagination, StudentRecord } from '../types';

export type StudentTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'INVITATIONS' | 'BULK_UPLOAD';
type Tab = StudentTab;

interface InvitationItem {
  id: string;
  email: string;
  fullName: string | null;
  admissionNumber: string | null;
  studentClass: string | null;
  section: string | null;
  status: string;
  expiresAt: string;
}

interface RefStudent {
  id: string;
  admissionNumber: string;
  academicYear: string;
  fullName: string;
  studentClass: string | null;
  section: string | null;
  matchStatus: string;
}

export function StudentManagementView({
  accessToken,
  schoolCode,
  onNotify,
  activeTab,
  onTabChange,
}: {
  accessToken: string;
  schoolCode: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  activeTab?: StudentTab;
  onTabChange?: (tab: StudentTab) => void;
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
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [summary, setSummary] = useState({ ALL: 0, PENDING: 0, APPROVED: 0, REJECTED: 0 });
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [section, setSection] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailStudent, setDetailStudent] = useState<StudentRecord | null>(null);
  const [editAcademic, setEditAcademic] = useState<StudentRecord | null>(null);
  const [academicForm, setAcademicForm] = useState({
    studentClass: '',
    section: '',
    academicYear: '',
    admissionNumber: '',
  });
  const [rejectModal, setRejectModal] = useState<StudentRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    fullName: '',
    admissionNumber: '',
    studentClass: '',
    section: '',
  });

  const [jobs, setJobs] = useState<BulkImportJob[]>([]);
  const [references, setReferences] = useState<RefStudent[]>([]);
  const [previewJob, setPreviewJob] = useState<BulkImportJob | null>(null);

  const loadStudents = useCallback(
    async (page = 1) => {
      try {
        const params = new URLSearchParams();
        if (['PENDING', 'APPROVED', 'REJECTED'].includes(tab)) params.set('status', tab);
        if (search.trim()) params.set('search', search.trim());
        if (studentClass.trim()) params.set('studentClass', studentClass.trim());
        if (section.trim()) params.set('section', section.trim());
        params.set('page', String(page));
        const res = await apiRequest<{
          students: StudentRecord[];
          summary: typeof summary;
          pagination: Pagination;
        }>(`/students?${params.toString()}`, accessToken);
        setStudents(res.students);
        setSummary(res.summary);
        setPagination(res.pagination);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Failed to load students', 'error');
      }
    },
    [accessToken, onNotify, search, section, studentClass, tab],
  );

  const loadExtras = useCallback(async () => {
    try {
      const [iRes, jRes, rRes] = await Promise.all([
        apiRequest<{ invitations: InvitationItem[] }>('/students/invitations', accessToken),
        apiRequest<{ jobs: BulkImportJob[] }>('/students/import/jobs', accessToken),
        apiRequest<{ references: RefStudent[] }>('/students/references', accessToken),
      ]);
      setInvitations(iRes.invitations);
      setJobs(jRes.jobs);
      setReferences(rRes.references);
    } catch {
      // handled per tab
    }
  }, [accessToken]);

  useEffect(() => {
    void loadStudents(1);
    void loadExtras();
  }, [loadStudents, loadExtras]);

  async function approve(id: string) {
    try {
      await apiRequest(`/students/${id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      onNotify('Student approved and notified', 'success');
      await loadStudents(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  }

  async function submitReject(e: FormEvent) {
    e.preventDefault();
    if (!rejectModal) return;
    try {
      await apiRequest(`/students/${rejectModal.id}/status`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'REJECTED', rejectionReason: rejectReason.trim() }),
      });
      setRejectModal(null);
      setRejectReason('');
      onNotify('Student registration rejected', 'success');
      await loadStudents(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  }

  async function submitAcademic(e: FormEvent) {
    e.preventDefault();
    if (!editAcademic) return;
    try {
      await apiRequest(`/students/${editAcademic.id}/academic`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify(academicForm),
      });
      setEditAcademic(null);
      onNotify('Student class & academic details updated', 'success');
      await loadStudents(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  }

  async function bulkApprove() {
    if (selectedIds.length === 0) return;
    try {
      const res = await apiRequest<{ approvedCount: number }>('/students/bulk-approve', accessToken, {
        method: 'POST',
        body: JSON.stringify({ studentIds: selectedIds }),
      });
      setSelectedIds([]);
      onNotify(`Bulk approved ${res.approvedCount} student(s)`, 'success');
      await loadStudents(pagination.page);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk approve failed', 'error');
    }
  }

  async function createInvitation(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/students/invitations', accessToken, {
        method: 'POST',
        body: JSON.stringify(inviteForm),
      });
      setInviteForm({ email: '', fullName: '', admissionNumber: '', studentClass: '', section: '' });
      onNotify(`Student invitation created (School Code: ${schoolCode})`, 'success');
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
      const job = await apiRequest<BulkImportJob>('/students/import/preview', accessToken, {
        method: 'POST',
        body: fd,
      });
      setPreviewJob(job);
      onNotify('File parsed! Review validation preview before confirming.', 'success');
      await loadExtras();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Preview failed', 'error');
    }
  }

  async function confirmImport(jobId: string) {
    try {
      const res = await apiRequest<{ importedRows: number }>(
        `/students/import/${jobId}/confirm`,
        accessToken,
        { method: 'POST' },
      );
      setPreviewJob(null);
      onNotify(`Imported ${res.importedRows} student reference record(s)`, 'success');
      await loadExtras();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Confirm import failed', 'error');
    }
  }

  return (
    <div className="sa-panel">
      <div className="sa-tabs">
        {(
          [
            ['ALL', `All Students (${summary.ALL})`],
            ['PENDING', `Pending (${summary.PENDING})`],
            ['APPROVED', `Approved (${summary.APPROVED})`],
            ['REJECTED', `Rejected (${summary.REJECTED})`],
            ['INVITATIONS', `Invitations (${invitations.length})`],
            ['BULK_UPLOAD', 'Bulk Upload & Refs'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`sa-tab ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].includes(tab) && (
        <>
          <div className="sa-toolbar">
            <input
              className="sa-input"
              placeholder="Search name, email, admission no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <input
              className="sa-input"
              placeholder="Class"
              value={studentClass}
              onChange={(e) => setStudentClass(e.target.value)}
            />
            <input
              className="sa-input"
              placeholder="Section"
              value={section}
              onChange={(e) => setSection(e.target.value)}
            />
            {selectedIds.length > 0 && (
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void bulkApprove()}>
                Bulk Approve ({selectedIds.length})
              </button>
            )}
          </div>

          {students.length === 0 ? (
            <EmptyState
              title="No students found"
              description={`Students can register using School Code ${schoolCode}, or you can invite them / import reference records.`}
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th />
                    <th>Student</th>
                    <th>Admission No.</th>
                    <th>Class / Section</th>
                    <th>Consent</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td>
                        {s.status === 'PENDING' && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, s.id] : prev.filter((x) => x !== s.id),
                              )
                            }
                          />
                        )}
                      </td>
                      <td>
                        <strong>{s.user.fullName || '-'}</strong>
                        <div style={{ fontSize: '0.77rem', color: 'var(--muted)' }}>{s.user.email}</div>
                      </td>
                      <td className="mono">{s.admissionNumber || '-'}</td>
                      <td>
                        {s.studentClass || '-'}
                        {s.section ? ` - ${s.section}` : ''}
                      </td>
                      <td>
                        <StatusBadge status={s.consentAccepted ? 'GRANTED' : 'PENDING'} />
                      </td>
                      <td>
                        <StatusBadge status={s.isActiveInSchool ? s.status : 'DISABLED'} />
                      </td>
                      <td>
                        <div className="sa-actions">
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() => setDetailStudent(s)}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary sa-btn-sm"
                            onClick={() => {
                              setEditAcademic(s);
                              setAcademicForm({
                                studentClass: s.studentClass ?? '',
                                section: s.section ?? '',
                                academicYear: s.academicYear ?? '',
                                admissionNumber: s.admissionNumber ?? '',
                              });
                            }}
                          >
                            Edit Class
                          </button>
                          {s.status !== 'APPROVED' && (
                            <button
                              type="button"
                              className="btn btn-primary sa-btn-sm"
                              onClick={() => void approve(s.id)}
                            >
                              Approve
                            </button>
                          )}
                          {s.status === 'PENDING' && (
                            <button
                              type="button"
                              className="btn btn-secondary sa-btn-sm"
                              onClick={() => setRejectModal(s)}
                            >
                              Reject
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
          <PaginationBar pagination={pagination} onPage={(p) => void loadStudents(p)} />
        </>
      )}

      {tab === 'INVITATIONS' && (
        <>
          <form onSubmit={(e) => void createInvitation(e)} className="sa-form-grid" style={{ marginBottom: 16 }}>
            <input
              className="sa-input"
              type="email"
              required
              placeholder="Student Email"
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
              placeholder="Admission Number"
              value={inviteForm.admissionNumber}
              onChange={(e) => setInviteForm((f) => ({ ...f, admissionNumber: e.target.value }))}
            />
            <input
              className="sa-input"
              placeholder="Class"
              value={inviteForm.studentClass}
              onChange={(e) => setInviteForm((f) => ({ ...f, studentClass: e.target.value }))}
            />
            <input
              className="sa-input"
              placeholder="Section"
              value={inviteForm.section}
              onChange={(e) => setInviteForm((f) => ({ ...f, section: e.target.value }))}
            />
            <button type="submit" className="btn btn-primary sa-btn-sm">
              Send Invitation
            </button>
          </form>

          {invitations.length === 0 ? (
            <EmptyState title="No invitations sent" description="Send individual student invitations above." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Admission No.</th>
                    <th>Class / Section</th>
                    <th>Status</th>
                    <th>Expires</th>
                  </tr>
                </thead>
                <tbody>
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td>{inv.email}</td>
                      <td className="mono">{inv.admissionNumber || '-'}</td>
                      <td>
                        {inv.studentClass || '-'}
                        {inv.section ? ` - ${inv.section}` : ''}
                      </td>
                      <td>
                        <StatusBadge status={inv.status} />
                      </td>
                      <td>{formatDate(inv.expiresAt)}</td>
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
              Required columns: <span className="mono">admission_number, full_name</span>. Does not create login accounts automatically.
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
                        `/students/import/${previewJob.id}/errors`,
                        accessToken,
                        'student-import-errors.csv',
                      )
                    }
                  >
                    Download Error CSV
                  </button>
                </div>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--muted)', margin: 0 }}>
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 style={{ margin: '10px 0 8px' }}>Imported Reference Records ({references.length})</h4>
          {references.length === 0 ? (
            <EmptyState title="No reference records" description="Upload a CSV/XLSX student roster to match incoming registrations." />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Admission No.</th>
                    <th>Year</th>
                    <th>Name</th>
                    <th>Class</th>
                    <th>Match Status</th>
                  </tr>
                </thead>
                <tbody>
                  {references.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.admissionNumber}</td>
                      <td>{r.academicYear}</td>
                      <td>{r.fullName}</td>
                      <td>
                        {r.studentClass || '-'}
                        {r.section ? `-${r.section}` : ''}
                      </td>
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

      {detailStudent && (
        <StudentProfileModal
          student={detailStudent}
          accessToken={accessToken}
          onClose={() => setDetailStudent(null)}
          onChanged={() => loadStudents(pagination.page)}
          onNotify={onNotify}
          onEditAcademic={(s) => {
            setEditAcademic(s);
            setAcademicForm({
              studentClass: s.studentClass ?? '',
              section: s.section ?? '',
              academicYear: s.academicYear ?? '',
              admissionNumber: s.admissionNumber ?? '',
            });
          }}
        />
      )}

      {editAcademic && (
        <Modal title="Update Class & Academic Year" onClose={() => setEditAcademic(null)}>
          <form onSubmit={(e) => void submitAcademic(e)} className="sa-form-grid">
            <div className="sa-field">
              <label>Admission Number</label>
              <input
                className="sa-input"
                value={academicForm.admissionNumber}
                onChange={(e) => setAcademicForm((f) => ({ ...f, admissionNumber: e.target.value }))}
              />
            </div>
            <div className="sa-field">
              <label>Class</label>
              <input
                className="sa-input"
                value={academicForm.studentClass}
                onChange={(e) => setAcademicForm((f) => ({ ...f, studentClass: e.target.value }))}
              />
            </div>
            <div className="sa-field">
              <label>Section</label>
              <input
                className="sa-input"
                value={academicForm.section}
                onChange={(e) => setAcademicForm((f) => ({ ...f, section: e.target.value }))}
              />
            </div>
            <div className="sa-field">
              <label>Academic Year</label>
              <input
                className="sa-input"
                value={academicForm.academicYear}
                onChange={(e) => setAcademicForm((f) => ({ ...f, academicYear: e.target.value }))}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Save Academic Grouping
              </button>
            </div>
          </form>
        </Modal>
      )}

      {rejectModal && (
        <Modal title="Reject Student Registration" onClose={() => setRejectModal(null)}>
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
    </div>
  );
}
