import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../school-admin/components/ui';
import type { TeacherClassSummary } from '../types';

interface ContentItem {
  id: string;
  title: string;
  description: string | null;
  subject: string;
  topic: string | null;
  contentType: string | null;
  instructions?: string | null;
  materialUrl: string | null;
  attachmentFileId: string | null;
  targetClass: string;
  targetSection: string | null;
  status: string;
  createdAt: string;
}

interface ReviewSubmission {
  id: string;
  sourceActivityId: string | null;
  status: string;
  reviewNote: string | null;
}

type StatusTab = 'ALL' | 'PUBLISHED' | 'DRAFT' | 'ARCHIVED';

export function LearningContentView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [classes, setClasses] = useState<TeacherClassSummary[]>([]);
  const [classesError, setClassesError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reviewMap, setReviewMap] = useState<Map<string, ReviewSubmission>>(new Map());
  const [tab, setTab] = useState<StatusTab>('ALL');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ContentItem | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    title: '',
    description: '',
    subject: '',
    topic: '',
    contentType: 'STUDY_MATERIAL',
    instructions: '',
    materialUrl: '',
    targetClass: '',
    targetSection: '',
    status: 'PUBLISHED',
  });

  const load = useCallback(async () => {
    setLoadingClasses(true);
    setClassesError(null);
    setLoadError(null);
    try {
      const [contentResult, clsResult, subResult] = await Promise.allSettled([
        apiRequest<{ content: ContentItem[] }>('/teacher-portal/learning-content', accessToken),
        apiRequest<{ classes: TeacherClassSummary[] }>('/teacher-portal/classes', accessToken),
        apiRequest<{ submissions: ReviewSubmission[] }>('/learning-hub/teacher/submissions', accessToken),
      ]);

      if (contentResult.status === 'fulfilled') {
        setItems(contentResult.value.content);
      } else {
        const msg =
          contentResult.reason instanceof Error
            ? contentResult.reason.message
            : 'Failed to load learning content';
        setLoadError(msg);
        onNotify(msg, 'error');
      }

      if (clsResult.status === 'fulfilled') {
        setClasses(clsResult.value.classes);
      } else {
        const msg =
          clsResult.reason instanceof Error
            ? clsResult.reason.message
            : 'Failed to load assigned classes';
        setClassesError(msg);
      }

      if (subResult.status === 'fulfilled') {
        const map = new Map<string, ReviewSubmission>();
        for (const s of subResult.value.submissions) {
          if (s.sourceActivityId) map.set(s.sourceActivityId, s);
        }
        setReviewMap(map);
      }
    } finally {
      setLoadingClasses(false);
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab === 'PUBLISHED' && item.status !== 'PUBLISHED' && item.status !== 'ACTIVE') return false;
      if (tab === 'DRAFT' && item.status !== 'DRAFT') return false;
      if (tab === 'ARCHIVED' && item.status !== 'ARCHIVED') return false;
      if (q && !`${item.title} ${item.subject} ${item.topic ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, search, tab]);

  function validateForm(): boolean {
    const errors: Record<string, string> = {};
    if (form.title.trim().length < 2) {
      errors.title = 'Title must be at least 2 characters.';
    }
    if (!form.description.trim()) {
      errors.description = 'Description is required.';
    }
    if (!editTarget && (!form.targetClass.trim() || !form.subject.trim())) {
      errors.target = 'Please select an assigned class and subject.';
    }
    const urlTrimmed = form.materialUrl.trim();
    if (urlTrimmed && !/^https?:\/\/.+/i.test(urlTrimmed)) {
      errors.materialUrl = 'Enter a valid http:// or https:// URL.';
    }
    if (!editTarget && !file && !urlTrimmed && !form.instructions.trim()) {
      errors.source = 'Upload a file, provide an external URL, or write notes/instructions.';
    }
    if (file) {
      const isMedia =
        file.type.startsWith('video/') ||
        file.type.startsWith('audio/') ||
        /\.(mp4|webm|mp3|wav|ogg|m4a)$/i.test(file.name);
      const maxBytes = (isMedia ? 25 : 10) * 1024 * 1024;
      if (file.size > maxBytes) {
        errors.file = `File is too large. Max ${isMedia ? '25 MB' : '10 MB'} allowed.`;
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      let attachmentFileId: string | undefined;
      if (file) {
        setUploadPhase('uploading');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('category', 'LEARNING_CONTENT');
        const uploaded = await apiRequest<{ id: string }>('/files/upload', accessToken, {
          method: 'POST',
          body: fd,
        });
        attachmentFileId = uploaded.id;
      }

      setUploadPhase('saving');
      if (editTarget) {
        await apiRequest(`/teacher-portal/learning-content/${editTarget.id}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify({
            title: form.title.trim(),
            description: form.description.trim(),
            topic: form.topic.trim() || undefined,
            contentType: form.contentType,
            instructions: form.instructions.trim() || undefined,
            materialUrl: form.materialUrl.trim() || undefined,
            ...(attachmentFileId ? { attachmentFileId } : {}),
            status: form.status,
          }),
        });
        onNotify('Learning content updated', 'success');
      } else {
        await apiRequest('/teacher-portal/learning-content', accessToken, {
          method: 'POST',
          body: JSON.stringify({
            title: form.title.trim(),
            description: form.description.trim(),
            subject: form.subject.trim(),
            topic: form.topic.trim() || undefined,
            contentType: form.contentType,
            instructions: form.instructions.trim() || undefined,
            materialUrl: form.materialUrl.trim() || undefined,
            attachmentFileId,
            targetClass: form.targetClass.trim(),
            targetSection: form.targetSection.trim() || undefined,
            status: form.status,
          }),
        });
        onNotify(
          form.status === 'DRAFT' ? 'Draft saved' : 'Learning content published to students',
          'success',
        );
      }

      setOpen(false);
      setEditTarget(null);
      setFile(null);
      setFieldErrors({});
      setSubmitError(null);
      setForm({
        title: '', description: '', subject: '', topic: '', contentType: 'STUDY_MATERIAL',
        instructions: '', materialUrl: '', targetClass: '', targetSection: '', status: 'PUBLISHED',
      });
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save content';
      setSubmitError(msg);
      onNotify(msg, 'error');
    } finally {
      setSubmitting(false);
      setUploadPhase('idle');
    }
  }

  async function updateStatus(id: string, status: string, msg: string) {
    try {
      await apiRequest(`/teacher-portal/learning-content/${id}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(msg, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  }

  async function submitForPlatformReview(item: ContentItem) {
    try {
      await apiRequest('/learning-hub/teacher/submit-for-review', accessToken, {
        method: 'POST',
        body: JSON.stringify({ sourceActivityId: item.id }),
      });
      onNotify('Submitted to Super Admin for platform review', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit for review', 'error');
    }
  }

  async function remove(id: string) {
    try {
      await apiRequest(`/teacher-portal/learning-content/${id}`, accessToken, { method: 'DELETE' });
      onNotify('Learning content deleted', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  function openEdit(c: ContentItem) {
    setEditTarget(c);
    setFile(null);
    setForm({
      title: c.title,
      description: c.description ?? '',
      subject: c.subject,
      topic: c.topic ?? '',
      contentType: c.contentType ?? 'STUDY_MATERIAL',
      instructions: c.instructions ?? '',
      materialUrl: c.materialUrl ?? '',
      targetClass: c.targetClass,
      targetSection: c.targetSection ?? '',
      status: c.status,
    });
    setOpen(true);
  }

  return (
    <div className="sa-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
        <h3 className="sa-panel-title">Learning Content ({items.length})</h3>
        <button
          type="button"
          className="btn btn-primary sa-btn-sm"
          onClick={() => {
            setEditTarget(null);
            setFile(null);
            setFieldErrors({});
            setSubmitError(null);
            setForm({
              title: '', description: '', subject: '', topic: '', contentType: 'STUDY_MATERIAL',
              instructions: '', materialUrl: '', targetClass: '', targetSection: '', status: 'PUBLISHED',
            });
            setOpen(true);
          }}
        >
          Upload New Content
        </button>
      </div>

      {loadError && (
        <div
          role="alert"
          style={{
            marginBottom: 12,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'rgba(218, 123, 147, 0.14)',
            border: '1px solid rgba(218, 123, 147, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            fontSize: '0.85rem',
            color: '#f4a5b9',
          }}
        >
          <span>{loadError}</span>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
        {(['ALL', 'PUBLISHED', 'DRAFT', 'ARCHIVED'] as StatusTab[]).map((k) => (
          <button
            key={k}
            type="button"
            className={`sa-tab ${tab === k ? 'active' : ''}`}
            onClick={() => setTab(k)}
          >
            {k === 'ALL' ? 'All' : k === 'PUBLISHED' ? 'Published' : k === 'DRAFT' ? 'Drafts' : 'Archived'}
          </button>
        ))}
        <input
          className="sa-input"
          style={{ marginLeft: 'auto', maxWidth: 260 }}
          placeholder="Search title, subject, topic…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No learning content found"
          description="Upload PDF notes, slides, videos, or reference links for your assigned classes. Published items appear in Student Learning Hub."
        />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="sa-table">
            <thead>
              <tr><th>Title</th><th>Subject / Topic</th><th>Type</th><th>Class</th><th>Status</th><th>Platform Review</th><th>Date</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const review = reviewMap.get(c.id);
                return (
                  <tr key={c.id}>
                    <td><strong>{c.title}</strong></td>
                    <td>{c.subject}{c.topic ? ` · ${c.topic}` : ''}</td>
                    <td>{c.contentType ?? 'MATERIAL'}</td>
                    <td>{c.targetClass}{c.targetSection ? `-${c.targetSection}` : ''}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td>
                      {review ? (
                        <span title={review.reviewNote ?? ''}>
                          <StatusBadge status={review.status} />
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>Classroom only</span>
                      )}
                    </td>
                    <td>{formatDate(c.createdAt)}</td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {c.materialUrl && (
                        <a href={c.materialUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">Link</a>
                      )}
                      {c.attachmentFileId && (
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() => void apiDownload(`/files/${c.attachmentFileId}/download`, accessToken, c.title)}
                        >
                          Download
                        </button>
                      )}
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => openEdit(c)}>Edit</button>
                      {c.status === 'DRAFT' && (
                        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void updateStatus(c.id, 'PUBLISHED', 'Content published')}>Publish</button>
                      )}
                      {!review && (c.status === 'PUBLISHED' || c.status === 'ACTIVE') && (
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void submitForPlatformReview(c)}>Submit to Hub</button>
                      )}
                      {c.status !== 'ARCHIVED' && (
                        <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void updateStatus(c.id, 'ARCHIVED', 'Content archived')}>Archive</button>
                      )}
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void remove(c.id)}>Delete</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {open && (
        <Modal
          title={editTarget ? 'Edit Learning Content' : 'Upload Learning Content'}
          onClose={() => {
            if (submitting) return;
            setOpen(false);
            setEditTarget(null);
            setFieldErrors({});
            setSubmitError(null);
          }}
        >
          <form onSubmit={(e) => void submit(e)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {submitError && (
              <div
                role="alert"
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(218, 123, 147, 0.14)',
                  border: '1px solid rgba(218, 123, 147, 0.45)',
                  color: '#f4a5b9',
                  fontSize: '0.83rem',
                }}
              >
                {submitError}
              </div>
            )}
            <div className="sa-field">
              <label>Title</label>
              <input
                className="sa-input"
                required
                value={form.title}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value });
                  if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: '' }));
                }}
              />
              {fieldErrors.title && <span style={{ color: '#f4a5b9', fontSize: '0.78rem' }}>{fieldErrors.title}</span>}
            </div>
            <div className="sa-field">
              <label>Description</label>
              <textarea
                className="sa-textarea"
                required
                value={form.description}
                onChange={(e) => {
                  setForm({ ...form, description: e.target.value });
                  if (fieldErrors.description) setFieldErrors((p) => ({ ...p, description: '' }));
                }}
              />
              {fieldErrors.description && <span style={{ color: '#f4a5b9', fontSize: '0.78rem' }}>{fieldErrors.description}</span>}
            </div>
            {!editTarget && (
              <div className="sa-field">
                <label>Target Class &amp; Subject</label>
                {loadingClasses ? (
                  <div style={{ fontSize: '0.84rem', color: 'var(--muted)', padding: '8px 0' }}>
                    Loading assigned classes and subjects…
                  </div>
                ) : classesError ? (
                  <div style={{ padding: 10, borderRadius: 10, background: 'rgba(218, 123, 147, 0.14)', border: '1px solid rgba(218, 123, 147, 0.4)', fontSize: '0.82rem', color: '#f4a5b9' }}>
                    {classesError}{' '}
                    <button type="button" className="btn btn-secondary sa-btn-sm" style={{ marginLeft: 8 }} onClick={() => void load()}>
                      Retry
                    </button>
                  </div>
                ) : classes.length === 0 ? (
                  <div
                    role="status"
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'rgba(244, 182, 93, 0.12)',
                      border: '1px solid rgba(244, 182, 93, 0.35)',
                      fontSize: '0.84rem',
                      color: '#f7c97e',
                    }}
                  >
                    No classes or subjects have been assigned to you yet. Please contact your School Admin.
                  </div>
                ) : (
                  <select
                    className="sa-input"
                    required
                    value={form.targetClass && form.subject ? `${form.targetClass}|${form.targetSection}|${form.subject}` : ''}
                    onChange={(e) => {
                      if (!e.target.value) {
                        setForm({ ...form, targetClass: '', targetSection: '', subject: '' });
                        return;
                      }
                      const [cls, sec, sub] = e.target.value.split('|');
                      setForm({ ...form, targetClass: cls, targetSection: sec, subject: sub });
                      if (fieldErrors.target) setFieldErrors((p) => ({ ...p, target: '' }));
                    }}
                  >
                    <option value="">Select assigned class &amp; subject...</option>
                    {classes.map((c) => (
                      <option key={c.id} value={`${c.className}|${c.section ?? ''}|${c.subject}`}>
                        {c.className}{c.section ? `-${c.section}` : ''} · {c.subject}
                      </option>
                    ))}
                  </select>
                )}
                {fieldErrors.target && <span style={{ color: '#f4a5b9', fontSize: '0.78rem' }}>{fieldErrors.target}</span>}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>Topic</label><input className="sa-input" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} /></div>
              <div className="sa-field">
                <label>Content Type</label>
                <select className="sa-input" value={form.contentType} onChange={(e) => setForm({ ...form, contentType: e.target.value })}>
                  <option value="STUDY_MATERIAL">Study Material</option>
                  <option value="VIDEO">Video</option>
                  <option value="NOTES">Notes</option>
                  <option value="PDF">PDF</option>
                  <option value="DOCUMENT">Document</option>
                  <option value="PRESENTATION">Presentation</option>
                  <option value="WORKSHEET">Worksheet</option>
                  <option value="REFERENCE_LINK">Reference Link</option>
                  <option value="AUDIO">Audio</option>
                  <option value="IMAGE">Image</option>
                  <option value="PDF_NOTES">PDF Notes (Legacy)</option>
                  <option value="STUDY_GUIDE">Study Guide</option>
                </select>
              </div>
            </div>
            <div className="sa-field">
              <label>Status</label>
              <select className="sa-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Save as Draft</option>
                {editTarget && <option value="ARCHIVED">Archived</option>}
              </select>
            </div>
            {(form.contentType === 'NOTES' ||
              form.contentType === 'STUDY_MATERIAL' ||
              form.contentType === 'WORKSHEET' ||
              form.contentType === 'STUDY_GUIDE') && (
              <div className="sa-field">
                <label>{form.contentType === 'WORKSHEET' ? 'Worksheet Instructions' : 'Notes Body (optional)'}</label>
                <textarea
                  className="sa-textarea"
                  rows={4}
                  placeholder="Write lesson notes, key concepts, or instructions for students..."
                  value={form.instructions}
                  onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                />
              </div>
            )}
            <div className="sa-field">
              <label>
                {form.contentType === 'VIDEO'
                  ? 'Video URL (YouTube, Vimeo, or MP4)'
                  : form.contentType === 'REFERENCE_LINK' || form.contentType === 'EXTERNAL_LINK'
                    ? 'External Reference URL'
                    : 'External / Media URL (optional if uploading file)'}
              </label>
              <input
                className="sa-input"
                value={form.materialUrl}
                onChange={(e) => {
                  setForm({ ...form, materialUrl: e.target.value });
                  if (fieldErrors.materialUrl || fieldErrors.source) {
                    setFieldErrors((p) => ({ ...p, materialUrl: '', source: '' }));
                  }
                }}
                placeholder="https://..."
              />
              {fieldErrors.materialUrl && <span style={{ color: '#f4a5b9', fontSize: '0.78rem' }}>{fieldErrors.materialUrl}</span>}
            </div>
            <div className="sa-field">
              <label>Upload File (PDF, DOC, PPT, Image, Audio, Video — max 25 MB media / 10 MB docs)</label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mp3,.wav,.ogg,.m4a"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  if (fieldErrors.file || fieldErrors.source) {
                    setFieldErrors((p) => ({ ...p, file: '', source: '' }));
                  }
                }}
              />
              {fieldErrors.file && <span style={{ color: '#f4a5b9', fontSize: '0.78rem' }}>{fieldErrors.file}</span>}
              {fieldErrors.source && <span style={{ color: '#f4a5b9', fontSize: '0.78rem' }}>{fieldErrors.source}</span>}
            </div>
            {uploadPhase !== 'idle' && (
              <div style={{ fontSize: '0.82rem', color: '#8ED4CC' }}>
                {uploadPhase === 'uploading' ? 'Uploading attachment to secure storage…' : 'Saving and publishing learning content…'}
              </div>
            )}
            <button
              type="submit"
              className="btn btn-primary sa-btn-sm"
              disabled={submitting || (!editTarget && (loadingClasses || classes.length === 0))}
            >
              {submitting
                ? uploadPhase === 'uploading'
                  ? 'Uploading File...'
                  : 'Publishing...'
                : editTarget
                  ? 'Save Changes'
                  : form.status === 'DRAFT'
                    ? 'Save Draft'
                    : 'Publish Learning Content'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
