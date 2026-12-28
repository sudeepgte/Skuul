import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiRequest } from '../api';
import { Modal, StatusBadge, formatDate } from '../components/ui';
import type { TeacherAssignment } from '../types';

interface AssignmentTeacherOption {
  id: string;
  subject: string | null;
  department: string | null;
  employeeId: string | null;
  user: { fullName: string | null; email: string };
}

interface AcademicYearOption {
  id: string;
  name: string;
  isCurrent: boolean;
}

interface AssignmentOptionsResponse {
  teachers: AssignmentTeacherOption[];
  academicYears: AcademicYearOption[];
  classes: string[];
  sectionsByClass: Record<string, string[]>;
  subjects: string[];
}

interface AssignmentHistoryLog {
  id: string;
  action: string;
  summary: string;
  actorEmail: string;
  createdAt: string;
}

interface AssignmentHistoryResponse {
  logs: AssignmentHistoryLog[];
  inactiveAssignments: TeacherAssignment[];
}

export function TeacherAssignmentPanel({
  accessToken,
  onNotify,
  onChanged,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onChanged?: () => void;
}) {
  const [options, setOptions] = useState<AssignmentOptionsResponse>({
    teachers: [],
    academicYears: [],
    classes: [],
    sectionsByClass: {},
    subjects: [],
  });
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Section A – Teacher Selection
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherId, setTeacherId] = useState('');

  // Section B – Academic Details
  const [academicYearId, setAcademicYearId] = useState('');
  const [className, setClassName] = useState('');
  const [section, setSection] = useState('');
  const [roleLabel, setRoleLabel] = useState('SUBJECT_TEACHER');

  // Section C – Subject Selection
  const [subjectSearch, setSubjectSearch] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [customSubject, setCustomSubject] = useState('');

  // Assignment History filters
  const [search, setSearch] = useState('');
  const [filterTeacherId, setFilterTeacherId] = useState('');
  const [filterYearId, setFilterYearId] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ACTIVE');

  // Edit modal
  const [editing, setEditing] = useState<TeacherAssignment | null>(null);
  const [editClassName, setEditClassName] = useState('');
  const [editSection, setEditSection] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editAcademicYearId, setEditAcademicYearId] = useState('');
  const [editRoleLabel, setEditRoleLabel] = useState('SUBJECT_TEACHER');
  const [editSaving, setEditSaving] = useState(false);

  // History modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTeacherName, setHistoryTeacherName] = useState('');
  const [historyData, setHistoryData] = useState<AssignmentHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [optRes, assignRes] = await Promise.all([
        apiRequest<AssignmentOptionsResponse>('/teachers/assignments/options', accessToken),
        apiRequest<{ assignments: TeacherAssignment[] }>('/teachers/assignments', accessToken),
      ]);
      setOptions(optRes);
      setAssignments(assignRes.assignments ?? []);
      setAcademicYearId((prev) => {
        if (prev) return prev;
        const current = optRes.academicYears.find((y) => y.isCurrent) ?? optRes.academicYears[0];
        return current?.id ?? '';
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load teacher assignments', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return options.teachers;
    return options.teachers.filter((t) => {
      const name = (t.user.fullName || '').toLowerCase();
      const email = t.user.email.toLowerCase();
      const emp = (t.employeeId || '').toLowerCase();
      const subj = (t.subject || '').toLowerCase();
      return name.includes(q) || email.includes(q) || emp.includes(q) || subj.includes(q);
    });
  }, [options.teachers, teacherSearch]);

  const selectedTeacher = useMemo(
    () => options.teachers.find((t) => t.id === teacherId) ?? null,
    [options.teachers, teacherId],
  );

  const availableSections = useMemo(() => {
    if (!className.trim()) return [];
    const exact = options.sectionsByClass[className.trim()];
    if (exact) return exact;
    const matchKey = Object.keys(options.sectionsByClass).find(
      (k) => k.toLowerCase() === className.trim().toLowerCase(),
    );
    return matchKey ? options.sectionsByClass[matchKey] : [];
  }, [className, options.sectionsByClass]);

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return options.subjects;
    return options.subjects.filter((s) => s.toLowerCase().includes(q));
  }, [options.subjects, subjectSearch]);

  const toggleSubject = (subj: string) => {
    setSelectedSubjects((prev) =>
      prev.includes(subj) ? prev.filter((item) => item !== subj) : [...prev, subj],
    );
  };

  const addCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!selectedSubjects.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedSubjects((prev) => [...prev, trimmed]);
    }
    setCustomSubject('');
  };

  const resetForm = () => {
    setTeacherSearch('');
    setTeacherId('');
    const current = options.academicYears.find((y) => y.isCurrent) ?? options.academicYears[0];
    setAcademicYearId(current?.id ?? '');
    setClassName('');
    setSection('');
    setRoleLabel('SUBJECT_TEACHER');
    setSubjectSearch('');
    setSelectedSubjects([]);
    setCustomSubject('');
  };

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const subjectsToAssign = Array.from(
      new Set([
        ...selectedSubjects,
        ...(customSubject.trim() ? [customSubject.trim()] : []),
      ]),
    );
    if (!teacherId) {
      onNotify('Please select an approved teacher', 'error');
      return;
    }
    if (!className.trim()) {
      onNotify('Please enter or select a class', 'error');
      return;
    }
    if (subjectsToAssign.length === 0) {
      onNotify('Please select or add at least one subject', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/teachers/assignments', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          teacherId,
          academicYearId: academicYearId || undefined,
          className: className.trim(),
          section: section.trim() || undefined,
          subjects: subjectsToAssign,
          roleLabel,
        }),
      });
      onNotify(
        `Saved ${subjectsToAssign.length} subject assignment(s) for ${className.trim()}${section.trim() ? `-${section.trim()}` : ''}`,
        'success',
      );
      setSection('');
      setSelectedSubjects([]);
      setCustomSubject('');
      await loadData();
      onChanged?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create assignment', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const openEditModal = (a: TeacherAssignment) => {
    setEditing(a);
    setEditClassName(a.className);
    setEditSection(a.section ?? '');
    setEditSubject(a.subject);
    setEditAcademicYearId(a.academicYear?.id ?? '');
    setEditRoleLabel(a.roleLabel || 'SUBJECT_TEACHER');
  };

  async function handleEditSave(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditSaving(true);
    try {
      await apiRequest(`/teachers/assignments/${editing.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          academicYearId: editAcademicYearId || null,
          className: editClassName.trim(),
          section: editSection.trim() || undefined,
          subject: editSubject.trim(),
          roleLabel: editRoleLabel,
        }),
      });
      onNotify('Assignment updated', 'success');
      setEditing(null);
      await loadData();
      onChanged?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update assignment', 'error');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDeactivate(a: TeacherAssignment) {
    try {
      await apiRequest(`/teachers/assignments/${a.id}/deactivate`, accessToken, {
        method: 'PATCH',
      });
      onNotify('Assignment deactivated (history preserved)', 'success');
      await loadData();
      onChanged?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to deactivate assignment', 'error');
    }
  }

  async function handleReactivate(a: TeacherAssignment) {
    try {
      await apiRequest(`/teachers/assignments/${a.id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: true }),
      });
      onNotify('Assignment reactivated', 'success');
      await loadData();
      onChanged?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to reactivate assignment', 'error');
    }
  }

  async function openHistoryModal(tId?: string, teacherLabel?: string) {
    setHistoryOpen(true);
    setHistoryTeacherName(teacherLabel || 'All Teachers');
    setHistoryLoading(true);
    try {
      const qs = tId ? `?teacherId=${encodeURIComponent(tId)}` : '';
      const res = await apiRequest<AssignmentHistoryResponse>(
        `/teachers/assignments/history${qs}`,
        accessToken,
      );
      setHistoryData(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load assignment history', 'error');
    } finally {
      setHistoryLoading(false);
    }
  }

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (filterStatus === 'ACTIVE' && !a.isActive) return false;
      if (filterStatus === 'INACTIVE' && a.isActive) return false;
      if (filterTeacherId && a.teacherId !== filterTeacherId) return false;
      if (filterYearId && (a.academicYear?.id ?? '') !== filterYearId) return false;
      if (!q) return true;
      const teacherName = (a.teacher?.user?.fullName || a.teacher?.user?.email || '').toLowerCase();
      return (
        teacherName.includes(q) ||
        a.className.toLowerCase().includes(q) ||
        (a.section ?? '').toLowerCase().includes(q) ||
        a.subject.toLowerCase().includes(q) ||
        (a.academicYear?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [assignments, filterStatus, filterTeacherId, filterYearId, search]);

  return (
    <div className="ta-workspace">
      {/* Assignment Creation Card */}
      <div className="ta-card">
        <div className="ta-card-header">
          <div>
            <h3 className="ta-card-title">
              <span>Assign Class &amp; Subjects</span>
            </h3>
            <p className="ta-card-desc">
              Assign approved teachers to classes, sections, and subjects. Changes sync immediately to Teacher My Classes and Learning Content.
            </p>
          </div>
          <button
            type="button"
            className="ta-btn ta-btn-secondary ta-btn-sm"
            onClick={() => void openHistoryModal()}
          >
            <span>Audit History</span>
          </button>
        </div>

        <form onSubmit={(e) => void handleCreate(e)}>
          <div className="ta-sections-grid">
            {/* Section A – Teacher Selection */}
            <div className="ta-section-box">
              <div className="ta-section-label">
                <span className="ta-section-step">A</span>
                <span>Teacher Selection</span>
              </div>

              <div className="ta-field">
                <label htmlFor="assign-teacher-search">Search Approved Teachers</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="assign-teacher-search"
                    className="ta-input"
                    placeholder="Filter by name, employee ID, or subject..."
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="ta-field">
                <label htmlFor="assign-teacher">Approved Teacher *</label>
                <select
                  id="assign-teacher"
                  className="ta-select"
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  required
                >
                  <option value="">
                    {filteredTeachers.length === 0
                      ? 'No matching approved teachers'
                      : `Select approved teacher (${filteredTeachers.length})...`}
                  </option>
                  {filteredTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.user.fullName || t.user.email}
                      {t.employeeId ? ` · ${t.employeeId}` : ''}
                      {t.subject ? ` · ${t.subject}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {selectedTeacher && (
                <div className="ta-teacher-preview">
                  <div>
                    <strong>{selectedTeacher.user.fullName || selectedTeacher.user.email}</strong>
                    <div style={{ fontSize: '0.76rem', color: '#9BB6BA' }}>
                      {selectedTeacher.user.email}
                      {selectedTeacher.employeeId ? ` · ID: ${selectedTeacher.employeeId}` : ''}
                    </div>
                  </div>
                  {selectedTeacher.department && (
                    <span className="sa-pill info">{selectedTeacher.department}</span>
                  )}
                </div>
              )}
            </div>

            {/* Section B – Academic Details */}
            <div className="ta-section-box">
              <div className="ta-section-label">
                <span className="ta-section-step">B</span>
                <span>Academic Details</span>
              </div>

              <div className="ta-field-grid">
                <div className="ta-field">
                  <label htmlFor="assign-year">Academic Year</label>
                  <select
                    id="assign-year"
                    className="ta-select"
                    value={academicYearId}
                    onChange={(e) => setAcademicYearId(e.target.value)}
                  >
                    <option value="">All / Unspecified Year</option>
                    {options.academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name} {y.isCurrent ? '(Current)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="ta-field">
                  <label htmlFor="assign-role">Teacher Role</label>
                  <select
                    id="assign-role"
                    className="ta-select"
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                  >
                    <option value="SUBJECT_TEACHER">Subject Teacher</option>
                    <option value="CLASS_TEACHER">Class Teacher</option>
                    <option value="LAB_INSTRUCTOR">Lab Instructor</option>
                  </select>
                </div>

                <div className="ta-field">
                  <label htmlFor="assign-class">Class *</label>
                  <input
                    id="assign-class"
                    className="ta-input"
                    list="sa-class-options"
                    placeholder="e.g. Grade 10"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    required
                  />
                  <datalist id="sa-class-options">
                    {options.classes.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div className="ta-field">
                  <label htmlFor="assign-section">Section (Optional)</label>
                  <input
                    id="assign-section"
                    className="ta-input"
                    list="sa-section-options"
                    placeholder="e.g. A, B"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                  />
                  <datalist id="sa-section-options">
                    {availableSections.map((sec) => (
                      <option key={sec} value={sec} />
                    ))}
                  </datalist>
                </div>
              </div>
            </div>

            {/* Section C – Subject Selection */}
            <div className="ta-section-box full">
              <div className="ta-section-label">
                <span className="ta-section-step">C</span>
                <span>Subject Selection *</span>
              </div>

              <div className="ta-subject-toolbar">
                <input
                  className="ta-input"
                  placeholder="Search available subjects..."
                  value={subjectSearch}
                  onChange={(e) => setSubjectSearch(e.target.value)}
                />
                <input
                  className="ta-input"
                  placeholder="Or add custom subject (e.g. Physics)"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSubject();
                    }
                  }}
                />
                <button
                  type="button"
                  className="ta-btn ta-btn-secondary"
                  onClick={addCustomSubject}
                >
                  <span>+ Add Subject</span>
                </button>
              </div>

              {filteredSubjects.length > 0 ? (
                <div className="ta-subject-options">
                  {filteredSubjects.map((subj) => {
                    const active = selectedSubjects.includes(subj);
                    return (
                      <button
                        key={subj}
                        type="button"
                        className={`ta-subject-pill ${active ? 'selected' : ''}`}
                        onClick={() => toggleSubject(subj)}
                      >
                        <span>{active ? '✓' : '+'}</span>
                        <span>{subj}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#9BB6BA' }}>
                  No catalog subjects match your search. Use "Add Subject" to enter a custom subject.
                </p>
              )}

              {selectedSubjects.length > 0 ? (
                <div className="ta-selected-chips" aria-label="Selected subjects">
                  {selectedSubjects.map((s) => (
                    <span key={s} className="ta-chip">
                      <span>{s}</span>
                      <button
                        type="button"
                        className="ta-chip-remove"
                        onClick={() => toggleSubject(s)}
                        aria-label={`Remove ${s}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#9BB6BA' }}>
                  Select one or more subjects above to assign to this class.
                </p>
              )}
            </div>
          </div>

          {/* Section D – Actions */}
          <div className="ta-actions-bar">
            <button
              type="button"
              className="ta-btn ta-btn-secondary"
              onClick={resetForm}
              disabled={submitting}
            >
              <span>Cancel / Reset</span>
            </button>
            <button
              type="submit"
              className="ta-btn ta-btn-primary"
              disabled={submitting}
            >
              <span>{submitting ? 'Saving Assignment...' : 'Save Teacher Assignment'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Assignment History & Active Directory Card */}
      <div className="ta-card">
        <div className="ta-card-header">
          <div>
            <h3 className="ta-card-title">
              <span>Assignment History &amp; Active Allocations ({filteredAssignments.length})</span>
            </h3>
            <p className="ta-card-desc">
              Review, edit, deactivate, or inspect historical class and subject assignments across your school.
            </p>
          </div>
        </div>

        <div className="ta-filter-grid">
          <div style={{ position: 'relative' }}>
            <input
              className="ta-input"
              placeholder="Search teacher, class, section, or subject..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="ta-select"
            value={filterTeacherId}
            onChange={(e) => setFilterTeacherId(e.target.value)}
          >
            <option value="">All Teachers</option>
            {options.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.user.fullName || t.user.email}
              </option>
            ))}
          </select>
          <select
            className="ta-select"
            value={filterYearId}
            onChange={(e) => setFilterYearId(e.target.value)}
          >
            <option value="">All Academic Years</option>
            {options.academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>
          <select
            className="ta-select"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          >
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive / Historical</option>
            <option value="ALL">All Statuses</option>
          </select>
        </div>

        {loading ? (
          <p className="sa-muted">Loading teacher assignments...</p>
        ) : filteredAssignments.length === 0 ? (
          <div className="ta-empty-box">
            <div className="ta-empty-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </div>
            <h4>No teacher assignments found</h4>
            <p>
              Use the assignment form above to allocate an approved teacher to a class and subjects, or adjust your search filters.
            </p>
          </div>
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Teacher</th>
                  <th>Class</th>
                  <th>Section</th>
                  <th>Subjects</th>
                  <th>Academic Year</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssignments.map((a) => {
                  const teacherName = a.teacher?.user?.fullName || a.teacher?.user?.email || 'Teacher';
                  return (
                    <tr key={a.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{teacherName}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                          {a.teacher?.user?.email}
                        </div>
                      </td>
                      <td>{a.className}</td>
                      <td>{a.section ? `Section ${a.section}` : 'All'}</td>
                      <td>
                        <span className="ta-chip" style={{ padding: '3px 10px' }}>
                          {a.subject}
                        </span>
                      </td>
                      <td>{a.academicYear?.name ?? 'All Years'}</td>
                      <td>{a.roleLabel.replace(/_/g, ' ')}</td>
                      <td>
                        <StatusBadge status={a.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td>{a.updatedAt ? formatDate(a.updatedAt) : '—'}</td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          <button
                            type="button"
                            className="ta-btn ta-btn-secondary ta-btn-sm"
                            onClick={() => openEditModal(a)}
                          >
                            <span>Edit</span>
                          </button>
                          {a.isActive ? (
                            <button
                              type="button"
                              className="ta-btn ta-btn-danger ta-btn-sm"
                              onClick={() => void handleDeactivate(a)}
                            >
                              <span>Deactivate</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="ta-btn ta-btn-primary ta-btn-sm"
                              onClick={() => void handleReactivate(a)}
                            >
                              <span>Reactivate</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="ta-btn ta-btn-secondary ta-btn-sm"
                            onClick={() => void openHistoryModal(a.teacherId, teacherName)}
                          >
                            <span>History</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <Modal title="Edit Teacher Assignment" onClose={() => setEditing(null)}>
          <form onSubmit={(e) => void handleEditSave(e)} className="ta-field-grid">
            <div className="ta-field">
              <label>Class *</label>
              <input
                className="ta-input"
                list="sa-class-options"
                value={editClassName}
                onChange={(e) => setEditClassName(e.target.value)}
                required
              />
            </div>
            <div className="ta-field">
              <label>Section</label>
              <input
                className="ta-input"
                value={editSection}
                onChange={(e) => setEditSection(e.target.value)}
                placeholder="Optional"
              />
            </div>
            <div className="ta-field">
              <label>Subject *</label>
              <input
                className="ta-input"
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                required
              />
            </div>
            <div className="ta-field">
              <label>Academic Year</label>
              <select
                className="ta-select"
                value={editAcademicYearId}
                onChange={(e) => setEditAcademicYearId(e.target.value)}
              >
                <option value="">All / Unspecified Year</option>
                {options.academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="ta-field" style={{ gridColumn: '1 / -1' }}>
              <label>Role</label>
              <select
                className="ta-select"
                value={editRoleLabel}
                onChange={(e) => setEditRoleLabel(e.target.value)}
              >
                <option value="SUBJECT_TEACHER">Subject Teacher</option>
                <option value="CLASS_TEACHER">Class Teacher</option>
                <option value="LAB_INSTRUCTOR">Lab Instructor</option>
              </select>
            </div>
            <div className="ta-actions-bar" style={{ gridColumn: '1 / -1', width: '100%' }}>
              <button type="button" className="ta-btn ta-btn-secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="submit" className="ta-btn ta-btn-primary" disabled={editSaving}>
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {historyOpen && (
        <Modal
          title={`Assignment History — ${historyTeacherName}`}
          onClose={() => setHistoryOpen(false)}
        >
          {historyLoading ? (
            <p className="sa-muted">Loading assignment history...</p>
          ) : !historyData ? (
            <div className="ta-empty-box">
              <h4>No history available</h4>
              <p>No assignment history records were found.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h4 style={{ marginBottom: 8 }}>Audit Trail ({historyData.logs.length})</h4>
                {historyData.logs.length === 0 ? (
                  <p className="sa-muted">No audit events recorded yet.</p>
                ) : (
                  <div className="sa-table-wrap">
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>Action</th>
                          <th>Summary</th>
                          <th>Actor</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historyData.logs.map((log) => (
                          <tr key={log.id}>
                            <td><StatusBadge status={log.action} /></td>
                            <td>{log.summary}</td>
                            <td>{log.actorEmail}</td>
                            <td>{formatDate(log.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h4 style={{ marginBottom: 8 }}>
                  Deactivated / Past Assignments ({historyData.inactiveAssignments.length})
                </h4>
                {historyData.inactiveAssignments.length === 0 ? (
                  <p className="sa-muted">No deactivated assignments.</p>
                ) : (
                  <div className="sa-table-wrap">
                    <table className="sa-table">
                      <thead>
                        <tr>
                          <th>Teacher</th>
                          <th>Class</th>
                          <th>Subject</th>
                          <th>Academic Year</th>
                          <th>Updated</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historyData.inactiveAssignments.map((ia) => (
                          <tr key={ia.id}>
                            <td>{ia.teacher?.user?.fullName || ia.teacher?.user?.email || 'Teacher'}</td>
                            <td>{ia.className}{ia.section ? `-${ia.section}` : ''}</td>
                            <td>{ia.subject}</td>
                            <td>{ia.academicYear?.name ?? 'All Years'}</td>
                            <td>{ia.updatedAt ? formatDate(ia.updatedAt) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
