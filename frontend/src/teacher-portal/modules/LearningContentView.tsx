import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
  materialUrl: string | null;
  attachmentFileId: string | null;
  targetClass: string;
  targetSection: string | null;
  status: string;
  createdAt: string;
}

export function LearningContentView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [classes, setClasses] = useState<TeacherClassSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    subject: '',
    topic: '',
    contentType: 'PDF_NOTES',
    materialUrl: '',
    targetClass: '',
    targetSection: '',
    status: 'PUBLISHED',
  });

  const load = useCallback(async () => {
    try {
      const [contentRes, clsRes] = await Promise.all([
        apiRequest<{ content: ContentItem[] }>('/teacher-portal/learning-content', accessToken),
        apiRequest<{ classes: TeacherClassSummary[] }>('/teacher-portal/classes', accessToken),
      ]);
      setItems(contentRes.content);
      setClasses(clsRes.classes);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load learning content', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      let attachmentFileId: string | undefined;
      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('category', 'LEARNING_CONTENT');
        const uploaded = await apiRequest<{ id: string }>('/files/upload', accessToken, {
          method: 'POST',
          body: fd,
        });
        attachmentFileId = uploaded.id;
      }

      await apiRequest('/teacher-portal/learning-content', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          materialUrl: form.materialUrl.trim() || undefined,
          attachmentFileId,
          targetSection: form.targetSection || undefined,
        }),
      });
      setOpen(false);
      setFile(null);
      setForm({
        title: '',
        description: '',
        subject: '',
        topic: '',
        contentType: 'PDF_NOTES',
        materialUrl: '',
        targetClass: '',
        targetSection: '',
        status: 'PUBLISHED',
      });
      onNotify('Learning content shared with students', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to upload content', 'error');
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

  return (
    <div className="sa-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 className="sa-panel-title">Learning Content ({items.length})</h3>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => setOpen(true)}>
          Upload Learning Content
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No learning content uploaded"
          description="Share PDF notes, slides, videos, or reference links with your assigned classes. Published items appear in Student Learning Hub."
        />
      ) : (
        <table className="sa-table">
          <thead>
            <tr><th>Title</th><th>Subject / Topic</th><th>Type</th><th>Class</th><th>Status</th><th>Date</th><th>Resource</th></tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id}>
                <td><strong>{c.title}</strong></td>
                <td>{c.subject}{c.topic ? ` · ${c.topic}` : ''}</td>
                <td>{c.contentType ?? 'MATERIAL'}</td>
                <td>{c.targetClass}{c.targetSection ? `-${c.targetSection}` : ''}</td>
                <td><StatusBadge status={c.status} /></td>
                <td>{formatDate(c.createdAt)}</td>
                <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {c.materialUrl && (
                    <a href={c.materialUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">Link</a>
                  )}
                  {c.attachmentFileId && (
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      onClick={() => void apiDownload(`/files/${c.attachmentFileId}/download`, accessToken, `${c.title}.pdf`)}
                    >
                      Download
                    </button>
                  )}
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void remove(c.id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {open && (
        <Modal title="Upload Learning Content" onClose={() => setOpen(false)}>
          <form onSubmit={(e) => void submit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field"><label>Title</label><input className="sa-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="sa-field"><label>Description</label><textarea className="sa-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="sa-field">
              <label>Target Class & Subject</label>
              <select
                className="sa-input"
                required
                value={`${form.targetClass}|${form.targetSection}|${form.subject}`}
                onChange={(e) => {
                  const [cls, sec, sub] = e.target.value.split('|');
                  setForm({ ...form, targetClass: cls, targetSection: sec, subject: sub });
                }}
              >
                <option value="||">Select assigned class & subject...</option>
                {classes.map((c) => (
                  <option key={c.id} value={`${c.className}|${c.section ?? ''}|${c.subject}`}>
                    {c.className}{c.section ? `-${c.section}` : ''} · {c.subject}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="sa-field"><label>Topic</label><input className="sa-input" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} /></div>
              <div className="sa-field">
                <label>Content Type</label>
                <select className="sa-input" value={form.contentType} onChange={(e) => setForm({ ...form, contentType: e.target.value })}>
                  <option value="PDF_NOTES">PDF Notes</option>
                  <option value="DOCUMENT">Document</option>
                  <option value="PRESENTATION">Presentation</option>
                  <option value="VIDEO">Video Link</option>
                  <option value="EXTERNAL_LINK">External Link</option>
                  <option value="STUDY_GUIDE">Study Guide</option>
                </select>
              </div>
            </div>
            <div className="sa-field"><label>External URL (optional if uploading file)</label><input className="sa-input" value={form.materialUrl} onChange={(e) => setForm({ ...form, materialUrl: e.target.value })} placeholder="https://..." /></div>
            <div className="sa-field"><label>Upload File (PDF, DOC, PPT, Image, MP4 — max 10 MB)</label><input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Publish Learning Content</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
