import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE_URL = '/api/v1';

interface SchoolInfo {
  id: string;
  name: string;
  code: string;
  status: string;
}

interface SchoolAdminDashboardProps {
  accessToken: string;
  adminEmail: string;
  school: SchoolInfo | null;
  onSignOut: () => void;
}

type SidebarSection = 'TEACHER' | 'STUDENT';

type TeacherTab =
  | 'ALL'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'INVITATIONS'
  | 'BULK_UPLOAD';

type StudentTab = 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED';

interface TeacherItem {
  id: string;
  employeeId: string | null;
  department: string | null;
  subject: string | null;
  designation: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  user: {
    id: string;
    email: string;
    fullName: string | null;
    status: string;
  };
}

interface StudentItem {
  id: string;
  admissionNumber: string | null;
  studentClass: string | null;
  section: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  user: {
    id: string;
    email: string;
    fullName: string | null;
    status: string;
  };
}

const TEACHER_TABS: { key: TeacherTab; label: string }[] = [
  { key: 'ALL', label: 'All Teachers' },
  { key: 'PENDING', label: 'Pending Registrations' },
  { key: 'APPROVED', label: 'Approved Teachers' },
  { key: 'REJECTED', label: 'Rejected Registrations' },
  { key: 'INVITATIONS', label: 'Invitations' },
  { key: 'BULK_UPLOAD', label: 'Bulk Upload' },
];

export function SchoolAdminDashboard({
  accessToken,
  adminEmail,
  school,
  onSignOut,
}: SchoolAdminDashboardProps) {
  const isApproved = school?.status === 'APPROVED';
  const [sidebarSection, setSidebarSection] = useState<SidebarSection>('TEACHER');
  const [activeTab, setActiveTab] = useState<TeacherTab>('ALL');
  const [studentTab, setStudentTab] = useState<StudentTab>('ALL');
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);
  const [bulkFileName, setBulkFileName] = useState<string | null>(null);

  const fetchTeachers = useCallback(async () => {
    if (!isApproved) return;
    try {
      const response = await fetch(`${API_BASE_URL}/teachers`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const payload = await response.json();
      if (response.ok && payload.success) {
        setTeachers(payload.data.teachers);
      }
    } catch {
      // ignore network error
    }
  }, [accessToken, isApproved]);

  const fetchStudents = useCallback(async () => {
    if (!isApproved) return;
    try {
      const response = await fetch(`${API_BASE_URL}/students`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const payload = await response.json();
      if (response.ok && payload.success) {
        setStudents(payload.data.students);
      }
    } catch {
      // ignore network error
    }
  }, [accessToken, isApproved]);

  useEffect(() => {
    void fetchTeachers();
    void fetchStudents();
  }, [fetchTeachers, fetchStudents]);

  if (!isApproved) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card" style={{ maxWidth: 640, width: '100%' }}>
          <h1>Pending Super Admin Verification</h1>
          <p className="subtitle">
            Signed in as <span className="mono">{adminEmail}</span>
          </p>
          <div className="alert alert-error" role="status">
            {school ? (
              <>
                Your school <strong>{school.name}</strong> (Code:{' '}
                <span className="mono">{school.code}</span>) currently has status{' '}
                <strong className="mono">{school.status}</strong>. Your School Admin Dashboard will
                open once the Super Admin approves your school.
              </>
            ) : (
              'No school is linked to this account yet. Please contact Super Admin.'
            )}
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

  const filteredTeachers = teachers.filter((t) => {
    if (activeTab === 'ALL') return true;
    if (activeTab === 'PENDING') return t.status === 'PENDING';
    if (activeTab === 'APPROVED') return t.status === 'APPROVED';
    if (activeTab === 'REJECTED') return t.status === 'REJECTED';
    return false;
  });

  async function handleTeacherStatus(id: string, status: 'APPROVED' | 'REJECTED') {
    try {
      const response = await fetch(`${API_BASE_URL}/teachers/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status }),
      });
      if (response.ok) {
        await fetchTeachers();
      }
    } catch {
      // ignore
    }
  }

  async function handleStudentStatus(id: string, status: 'APPROVED' | 'REJECTED') {
    try {
      const response = await fetch(`${API_BASE_URL}/students/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ status }),
      });
      if (response.ok) {
        await fetchStudents();
      }
    } catch {
      // ignore
    }
  }

  const filteredStudents = students.filter((s) => {
    if (studentTab === 'ALL') return true;
    return s.status === studentTab;
  });

  function handleSendInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviteMessage(`Invitation queued for ${inviteEmail.trim()}`);
    setInviteEmail('');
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
        <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.7, marginBottom: 4 }}>
          SCHOOL ADMIN
        </div>
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{school.name}</div>
        <div className="mono" style={{ fontSize: 12, color: '#60a5fa', marginBottom: 4 }}>
          Code: {school.code}
        </div>
        <div className="mono" style={{ fontSize: 12, opacity: 0.75, marginBottom: 16 }}>
          {adminEmail}
        </div>
        <nav aria-label="School Admin Sidebar" style={{ display: 'grid', gap: 8 }}>
          <button
            type="button"
            className={`btn ${sidebarSection === 'TEACHER' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => setSidebarSection('TEACHER')}
          >
            Teacher Management
          </button>
          <button
            type="button"
            className={`btn ${sidebarSection === 'STUDENT' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={() => setSidebarSection('STUDENT')}
          >
            Student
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
        {sidebarSection === 'STUDENT' ? (
          <>
            <h1 style={{ marginTop: 0 }}>Student Management</h1>
            <p className="subtitle" style={{ marginBottom: 16 }}>
              Review and approve student registrations for <strong>{school.name}</strong>.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
              {(
                [
                  { key: 'ALL', label: 'All Students' },
                  { key: 'PENDING', label: 'Pending Registrations' },
                  { key: 'APPROVED', label: 'Approved Students' },
                  { key: 'REJECTED', label: 'Rejected Registrations' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`btn ${studentTab === tab.key ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setStudentTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {filteredStudents.length === 0 ? (
              <div
                style={{
                  padding: 24,
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: 12,
                  textAlign: 'center',
                }}
              >
                No students found in this category.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {filteredStudents.map((student) => (
                  <div
                    key={student.id}
                    style={{
                      padding: 16,
                      border: '1px solid var(--border, #e2e8f0)',
                      borderRadius: 12,
                      background: 'var(--surface, #fff)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {student.user.fullName ?? student.user.email} ({student.status})
                      </div>
                      <div className="mono" style={{ fontSize: 12, opacity: 0.75 }}>
                        {student.user.email} · Class {student.studentClass ?? 'N/A'}-
                        {student.section ?? 'N/A'} · Adm: {student.admissionNumber ?? 'N/A'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {student.status !== 'APPROVED' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => void handleStudentStatus(student.id, 'APPROVED')}
                        >
                          Approve
                        </button>
                      )}
                      {student.status !== 'REJECTED' && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => void handleStudentStatus(student.id, 'REJECTED')}
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <h1 style={{ marginTop: 0 }}>Teacher Management</h1>
        <p className="subtitle" style={{ marginBottom: 16 }}>
          Manage teacher registrations, approvals, invitations, and bulk uploads for{' '}
          <strong>{school.name}</strong>.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
          {TEACHER_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                className={`btn ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'INVITATIONS' ? (
          <div
            style={{
              padding: 20,
              border: '1px solid var(--border, #e2e8f0)',
              borderRadius: 12,
              background: 'var(--surface, #fff)',
              maxWidth: 480,
            }}
          >
            <h3 style={{ marginTop: 0 }}>Invite Teacher</h3>
            {inviteMessage && (
              <div className="alert alert-success" role="status" style={{ marginBottom: 12 }}>
                {inviteMessage}
              </div>
            )}
            <form onSubmit={handleSendInvite}>
              <div className="form-group">
                <label htmlFor="invite-email">Teacher Email</label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  placeholder="teacher@school.edu"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ marginTop: 8 }}>
                Send Invitation
              </button>
            </form>
          </div>
        ) : activeTab === 'BULK_UPLOAD' ? (
          <div
            style={{
              padding: 20,
              border: '1px solid var(--border, #e2e8f0)',
              borderRadius: 12,
              background: 'var(--surface, #fff)',
              maxWidth: 480,
            }}
          >
            <h3 style={{ marginTop: 0 }}>Bulk Upload Teachers</h3>
            <p className="subtitle" style={{ marginBottom: 12 }}>
              Upload a CSV file with teacher names and emails.
            </p>
            <input
              type="file"
              accept=".csv"
              onChange={(e) => setBulkFileName(e.target.files?.[0]?.name ?? null)}
            />
            {bulkFileName && (
              <div className="alert alert-success" style={{ marginTop: 12 }}>
                Selected file: <span className="mono">{bulkFileName}</span>
              </div>
            )}
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div
            style={{
              padding: 24,
              border: '1px solid var(--border, #e2e8f0)',
              borderRadius: 12,
              textAlign: 'center',
            }}
          >
            No teachers found in this category.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {filteredTeachers.map((teacher) => (
              <div
                key={teacher.id}
                style={{
                  padding: 16,
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: 12,
                  background: 'var(--surface, #fff)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {teacher.user.fullName ?? teacher.user.email} ({teacher.status})
                  </div>
                  <div className="mono" style={{ fontSize: 12, opacity: 0.75 }}>
                    {teacher.user.email} · {teacher.subject ?? 'N/A'} ·{' '}
                    {teacher.department ?? 'N/A'} · ID: {teacher.employeeId ?? 'N/A'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {teacher.status !== 'APPROVED' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void handleTeacherStatus(teacher.id, 'APPROVED')}
                    >
                      Approve
                    </button>
                  )}
                  {teacher.status !== 'REJECTED' && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void handleTeacherStatus(teacher.id, 'REJECTED')}
                    >
                      Reject
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
          </>
        )}
      </section>
    </div>
  );
}
