import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import './teacher-profile.css';

interface TeacherProfilePayload {
  profile: {
    id: string;
    fullName: string | null;
    email: string;
    mobileNumber: string | null;
    profilePictureFileId: string | null;
    city: string | null;
    bio: string | null;
    employeeId: string | null;
    department: string | null;
    subject: string | null;
    additionalSubjects: string[];
    designation: string | null;
    qualification: string | null;
    experience: string | null;
    skills: string[];
    certifications: string[];
    status: string;
    isActiveInSchool: boolean;
    createdAt: string;
    updatedAt: string;
  };
  school: {
    id: string;
    name: string;
    code: string;
    city: string | null;
    board: string | null;
    status: string;
  };
  assignments: {
    id: string;
    className: string;
    section: string | null;
    subject: string;
    roleLabel: string;
    academicYear: { id: string; name: string; isCurrent: boolean } | null;
  }[];
  documents: {
    id: string;
    fileId: string | null;
    name: string;
    mimeType: string | null;
    sizeBytes: number | null;
    createdAt: string;
    isDownloadable: boolean;
  }[];
  updateRequests: {
    id: string;
    summary: string;
    createdAt: string;
  }[];
}

export function TeacherMyProfileView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<TeacherProfilePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // Edit personal profile modal
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [certsText, setCertsText] = useState('');
  const [photoFileId, setPhotoFileId] = useState<string | null>(null);

  // Request official update modal
  const [reqOpen, setReqOpen] = useState(false);
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqField, setReqField] = useState('Department');
  const [reqValue, setReqValue] = useState('');
  const [reqReason, setReqReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<TeacherProfilePayload>('/teacher-portal/profile', accessToken);
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load profile';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  // Authenticated profile photo preview
  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    const fileId = data?.profile.profilePictureFileId;
    if (!fileId) {
      setAvatarUrl(null);
      return;
    }
    fetch(`/api/v1/files/${fileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        createdUrl = URL.createObjectURL(blob);
        setAvatarUrl(createdUrl);
      })
      .catch(() => {
        if (active) setAvatarUrl(null);
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [accessToken, data?.profile.profilePictureFileId]);

  const openEdit = () => {
    if (!data) return;
    setFullName(data.profile.fullName ?? '');
    setMobileNumber(data.profile.mobileNumber ?? '');
    setCity(data.profile.city ?? '');
    setBio(data.profile.bio ?? '');
    setSkillsText((data.profile.skills ?? []).join(', '));
    setCertsText((data.profile.certifications ?? []).join(', '));
    setPhotoFileId(data.profile.profilePictureFileId);
    setEditOpen(true);
  };

  async function handlePhotoUpload(file: File | undefined) {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'PROFILE_PICTURE');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, {
        method: 'POST',
        body: fd,
      });
      setPhotoFileId(saved.id);
      onNotify('Profile photo uploaded. Click Save Changes to apply.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Photo upload failed', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const certifications = certsText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const updated = await apiRequest<TeacherProfilePayload>('/teacher-portal/profile', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          mobileNumber: mobileNumber.trim(),
          city: city.trim(),
          bio: bio.trim(),
          skills,
          certifications,
          ...(photoFileId ? { profilePictureFileId: photoFileId } : {}),
        }),
      });
      setData(updated);
      setEditOpen(false);
      onNotify('Personal profile updated', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestUpdate(e: FormEvent) {
    e.preventDefault();
    setReqSubmitting(true);
    try {
      await apiRequest('/teacher-portal/profile/update-request', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          field: reqField,
          requestedValue: reqValue.trim(),
          reason: reqReason.trim(),
        }),
      });
      onNotify('Update request sent to School Admin for approval', 'success');
      setReqOpen(false);
      setReqValue('');
      setReqReason('');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit update request', 'error');
    } finally {
      setReqSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="sa-panel">
        <p className="sa-muted">Loading your teacher profile...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="sa-panel">
        <EmptyState
          title="Unable to load profile"
          description={error || 'Teacher profile could not be retrieved.'}
          action={
            <button type="button" className="tmp-btn tmp-btn-primary" onClick={() => void load()}>
              Retry
            </button>
          }
        />
      </div>
    );
  }

  const { profile, school, assignments, documents, updateRequests } = data;
  const initials = (profile.fullName || profile.email).slice(0, 2).toUpperCase();

  if (editOpen) {
    return (
      <div className="tmp-wrap" style={{ width: '100%' }}>
        <section className="tmp-card" style={{ width: '100%', padding: 28, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.45rem', color: '#F5F7F6' }}>Edit Profile</h2>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--muted)' }}>
                Update your personal details below. Official school identity and verified records are shown read-only.
              </p>
            </div>
            <button type="button" className="tmp-btn tmp-btn-secondary" onClick={() => setEditOpen(false)}>
              ← Back to My Profile
            </button>
          </div>

          <form onSubmit={(e) => void handleSaveProfile(e)} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            {/* Personal Information (Editable) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0, fontSize: '1rem', color: '#F5F7F6' }}>Personal Information</h3>
              <div className="sa-field">
                <label>Profile Photo</label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sa-input"
                  onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                  disabled={uploadingPhoto}
                />
                {uploadingPhoto && <span className="sa-muted">Uploading photo...</span>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                <div className="sa-field">
                  <label>Full Name</label>
                  <input className="sa-input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                </div>
                <div className="sa-field">
                  <label>Email (Read-only)</label>
                  <input className="sa-input" value={profile.email || '—'} readOnly disabled />
                </div>
                <div className="sa-field">
                  <label>Mobile Number</label>
                  <input className="sa-input" value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} />
                </div>
                <div className="sa-field">
                  <label>City</label>
                  <input className="sa-input" placeholder="e.g. Mangaluru" value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
              </div>
              <div className="sa-field">
                <label>Bio</label>
                <textarea className="sa-textarea" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
              </div>
            </div>

            {/* Skills & Certifications (Editable) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ margin: 0, fontSize: '1rem', color: '#F5F7F6' }}>Skills &amp; Certifications</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                <div className="sa-field">
                  <label>Skills &amp; Expertise (comma-separated)</label>
                  <input
                    className="sa-input"
                    placeholder="e.g. STEM Labs, Exam Prep, Robotics"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                  />
                </div>
                <div className="sa-field">
                  <label>Professional Certifications (comma-separated)</label>
                  <input
                    className="sa-input"
                    placeholder="e.g. B.Ed., Google Certified Educator"
                    value={certsText}
                    onChange={(e) => setCertsText(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Official School Identity (Read-only) */}
            <div style={{ padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.55)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', color: '#F5F7F6' }}>Official School Identity</h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>Read-only · Managed by School Admin</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <div className="sa-field"><label>School Name</label><input className="sa-input" value={school?.name || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>School Code</label><input className="sa-input" value={school?.schoolCode || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>Employee ID</label><input className="sa-input" value={profile.employeeId || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>Approval Status</label><input className="sa-input" value={profile.status || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>School Board / City</label><input className="sa-input" value={[school?.board, school?.city].filter(Boolean).join(' · ') || '—'} readOnly disabled /></div>
              </div>
            </div>

            {/* Professional Information (Read-only) */}
            <div style={{ padding: 16, borderRadius: 14, background: 'rgba(16,42,44,0.55)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', color: '#F5F7F6' }}>Professional Information</h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>School Verified</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <div className="sa-field"><label>Department</label><input className="sa-input" value={profile.department || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>Designation</label><input className="sa-input" value={profile.designation || 'Teacher'} readOnly disabled /></div>
                <div className="sa-field"><label>Primary Subject</label><input className="sa-input" value={profile.subject || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>Additional Subjects</label><input className="sa-input" value={(profile.additionalSubjects ?? []).join(', ') || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>Qualification</label><input className="sa-input" value={profile.qualification || '—'} readOnly disabled /></div>
                <div className="sa-field"><label>Teaching Experience</label><input className="sa-input" value={profile.experienceYears != null ? String(profile.experienceYears) : '—'} readOnly disabled /></div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="tmp-btn tmp-btn-secondary" onClick={() => setEditOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="tmp-btn tmp-btn-primary" disabled={saving || uploadingPhoto}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="tmp-wrap">
      {/* A. Profile Header */}
      <section className="tmp-hero" aria-label="Teacher Profile Header">
        <div className="tmp-hero-left">
          <div className="tmp-avatar">
            {avatarUrl ? <img src={avatarUrl} alt={profile.fullName || 'Teacher'} /> : initials}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="tmp-name-row">
              <h1 className="tmp-name">{profile.fullName || 'Teacher'}</h1>
              <StatusBadge status={profile.status} />
            </div>
            <p className="tmp-role-line">
              {profile.designation || 'Teacher'}
              {profile.department ? ` · ${profile.department}` : ''}
              {profile.subject ? ` · ${profile.subject}` : ''}
            </p>
            <div className="tmp-meta-pills">
              <span className="tmp-meta-pill">{school.name}</span>
              <span className="tmp-meta-pill">
                Employee ID: {profile.employeeId || 'Pending Assignment'}
              </span>
              {profile.city && <span className="tmp-meta-pill">{profile.city}</span>}
            </div>
          </div>
        </div>

        <div className="tmp-hero-actions">
          <button type="button" className="tmp-btn tmp-btn-secondary" onClick={() => setReqOpen(true)}>
            Request Official Update
          </button>
          <button type="button" className="tmp-btn tmp-btn-primary" onClick={openEdit}>
            Edit Profile
          </button>
        </div>
      </section>

      <div className="tmp-grid">
        {/* B. Official School Identity (Read-Only) */}
        <section className="tmp-card">
          <div className="tmp-card-head">
            <h2 className="tmp-card-title">Official School Identity</h2>
            <span className="tmp-readonly-tag">Read-Only</span>
          </div>
          <div className="tmp-dl">
            <div className="tmp-field-item">
              <span className="tmp-field-label">School Name</span>
              <span className="tmp-field-val">{school.name}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">School Code</span>
              <span className="tmp-field-val">{school.code}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Employee ID</span>
              <span className="tmp-field-val">{profile.employeeId || '—'}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Association Status</span>
              <span className="tmp-field-val">
                <StatusBadge status={profile.isActiveInSchool ? 'ACTIVE' : 'INACTIVE'} />
              </span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Approval Status</span>
              <span className="tmp-field-val">
                <StatusBadge status={profile.status} />
              </span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">School Board / City</span>
              <span className="tmp-field-val">
                {[school.board, school.city].filter(Boolean).join(' · ') || '—'}
              </span>
            </div>
          </div>
        </section>

        {/* C. Personal Information */}
        <section className="tmp-card">
          <div className="tmp-card-head">
            <h2 className="tmp-card-title">Personal Information</h2>
            <button type="button" className="tmp-btn tmp-btn-secondary" style={{ height: 30, fontSize: '0.78rem' }} onClick={openEdit}>
              Edit
            </button>
          </div>
          <div className="tmp-dl">
            <div className="tmp-field-item">
              <span className="tmp-field-label">Full Name</span>
              <span className="tmp-field-val">{profile.fullName || '—'}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Email</span>
              <span className="tmp-field-val">{profile.email}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Mobile Number</span>
              <span className="tmp-field-val">{profile.mobileNumber || '—'}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">City</span>
              <span className="tmp-field-val">{profile.city || 'Not specified'}</span>
            </div>
            <div className="tmp-field-item full">
              <span className="tmp-field-label">Bio</span>
              <span className="tmp-field-val">
                {profile.bio || 'No bio added yet. Click Edit Profile to introduce yourself.'}
              </span>
            </div>
          </div>
        </section>

        {/* D. Professional Information */}
        <section className="tmp-card">
          <div className="tmp-card-head">
            <h2 className="tmp-card-title">Professional Information</h2>
            <span className="tmp-readonly-tag">School Verified</span>
          </div>
          <div className="tmp-dl">
            <div className="tmp-field-item">
              <span className="tmp-field-label">Department</span>
              <span className="tmp-field-val">{profile.department || '—'}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Designation</span>
              <span className="tmp-field-val">{profile.designation || 'Teacher'}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Primary Subject</span>
              <span className="tmp-field-val">{profile.subject || '—'}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Additional Subjects</span>
              <span className="tmp-field-val">
                {profile.additionalSubjects.length > 0 ? profile.additionalSubjects.join(', ') : '—'}
              </span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Qualification</span>
              <span className="tmp-field-val">{profile.qualification || '—'}</span>
            </div>
            <div className="tmp-field-item">
              <span className="tmp-field-label">Teaching Experience</span>
              <span className="tmp-field-val">{profile.experience || '—'}</span>
            </div>
            {profile.certifications.length > 0 && (
              <div className="tmp-field-item full">
                <span className="tmp-field-label">Professional Certifications</span>
                <div className="tmp-tags" style={{ marginTop: 4 }}>
                  {profile.certifications.map((cert) => (
                    <span key={cert} className="tmp-tag teal">
                      {cert}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* F. Skills & Expertise */}
        <section className="tmp-card">
          <div className="tmp-card-head">
            <h2 className="tmp-card-title">Skills &amp; Expertise</h2>
            <button type="button" className="tmp-btn tmp-btn-secondary" style={{ height: 30, fontSize: '0.78rem' }} onClick={openEdit}>
              Update Skills
            </button>
          </div>
          {profile.skills.length === 0 ? (
            <EmptyState
              title="No skills listed yet"
              description="Add your teaching methodologies, lab specialties, or academic expertise using Edit Profile."
            />
          ) : (
            <div className="tmp-tags">
              {profile.skills.map((skill) => (
                <span key={skill} className="tmp-tag">
                  {skill}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* E. Teaching Responsibilities (Read-Only) */}
        <section className="tmp-card full">
          <div className="tmp-card-head">
            <h2 className="tmp-card-title">
              Teaching Responsibilities ({assignments.length})
            </h2>
            <span className="tmp-readonly-tag">Assigned by School Admin</span>
          </div>

          {assignments.length === 0 ? (
            <EmptyState
              title="No active teaching assignments"
              description="Your School Admin has not assigned classes or subjects to you yet."
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Academic Year</th>
                    <th>Class</th>
                    <th>Section</th>
                    <th>Subject</th>
                    <th>Responsibility</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((a) => (
                    <tr key={a.id}>
                      <td>{a.academicYear?.name ?? 'All Years'}</td>
                      <td>{a.className}</td>
                      <td>{a.section ? `Section ${a.section}` : 'All Sections'}</td>
                      <td>
                        <span className="tmp-tag" style={{ padding: '3px 10px' }}>
                          {a.subject}
                        </span>
                      </td>
                      <td>
                        <StatusBadge
                          status={a.roleLabel === 'CLASS_TEACHER' ? 'CLASS TEACHER' : a.roleLabel}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* G. Documents & Qualifications */}
        <section className="tmp-card">
          <div className="tmp-card-head">
            <h2 className="tmp-card-title">Documents &amp; Qualifications</h2>
            <span className="tmp-readonly-tag">Verified Records</span>
          </div>
          {documents.length === 0 ? (
            <EmptyState
              title="No qualification documents uploaded"
              description="Qualification documents submitted during onboarding will appear here once stored."
            />
          ) : (
            <div className="tmp-doc-list">
              {documents.map((doc) => (
                <div key={doc.id} className="tmp-doc-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', color: '#F4F8F8' }}>
                      {doc.name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#9BB6BA' }}>
                      {doc.mimeType || 'Qualification Record'} · {formatDate(doc.createdAt)}
                    </div>
                  </div>
                  {doc.isDownloadable && doc.fileId && (
                    <button
                      type="button"
                      className="tmp-btn tmp-btn-secondary"
                      style={{ height: 32, fontSize: '0.78rem' }}
                      onClick={() => void apiDownload(`/files/${doc.fileId}/download`, accessToken, doc.name)}
                    >
                      Download
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Official Update Requests History */}
        <section className="tmp-card">
          <div className="tmp-card-head">
            <h2 className="tmp-card-title">Official Update Requests</h2>
            <button type="button" className="tmp-btn tmp-btn-secondary" style={{ height: 30, fontSize: '0.78rem' }} onClick={() => setReqOpen(true)}>
              New Request
            </button>
          </div>
          {updateRequests.length === 0 ? (
            <EmptyState
              title="No update requests"
              description="Need to update your Employee ID, Department, Designation, or Qualification? Submit a request to your School Admin."
            />
          ) : (
            <div className="tmp-doc-list">
              {updateRequests.map((req) => (
                <div key={req.id} className="tmp-doc-row">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.85rem', color: '#E4F2F2' }}>{req.summary}</div>
                    <div style={{ fontSize: '0.74rem', color: '#9BB6BA' }}>{formatDate(req.createdAt)}</div>
                  </div>
                  <StatusBadge status="PENDING" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Request Official Update Modal */}
      {reqOpen && (
        <Modal title="Request Official Profile Update" onClose={() => setReqOpen(false)}>
          <form onSubmit={(e) => void handleRequestUpdate(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="sa-muted" style={{ margin: 0 }}>
              Official school records (Employee ID, Department, Designation, Qualification, Primary Subject) are controlled by your School Admin. Submit a change request below.
            </p>
            <div className="sa-field">
              <label>Field to Update</label>
              <select className="sa-select" value={reqField} onChange={(e) => setReqField(e.target.value)}>
                <option value="Department">Department</option>
                <option value="Primary Subject">Primary Subject</option>
                <option value="Designation">Designation</option>
                <option value="Qualification">Qualification</option>
                <option value="Teaching Experience">Teaching Experience</option>
                <option value="Employee ID">Employee ID</option>
              </select>
            </div>
            <div className="sa-field">
              <label>Requested Value *</label>
              <input
                className="sa-input"
                placeholder="Enter the updated value..."
                value={reqValue}
                onChange={(e) => setReqValue(e.target.value)}
                required
              />
            </div>
            <div className="sa-field">
              <label>Reason / Supporting Note *</label>
              <textarea
                className="sa-textarea"
                rows={3}
                placeholder="Explain why this official record should be updated..."
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button type="button" className="tmp-btn tmp-btn-secondary" onClick={() => setReqOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="tmp-btn tmp-btn-primary" disabled={reqSubmitting}>
                {reqSubmitting ? 'Submitting...' : 'Send Request to School Admin'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
