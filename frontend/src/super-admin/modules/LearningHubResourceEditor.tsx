import { useState, type FormEvent } from 'react';
import {
  LessonContentView,
  type LessonResourceData,
} from '../../components/learning/LessonContentView';
import { apiRequest } from '../../school-admin/api';
import { SaModal } from '../components/SuperAdminUi';
import type { NotifyFn } from '../types';

export interface EditableResource {
  id: string;
  title: string;
  description: string;
  resourceType: string;
  subjectName: string;
  topic: string | null;
  chapter?: string | null;
  targetClasses: string[];
  difficulty: string;
  durationMinutes: number | null;
  thumbnailUrl?: string | null;
  videoUrl: string | null;
  externalUrl: string | null;
  attachmentFileId: string | null;
  contentBody?: string | null;
  isFeatured: boolean;
  visibility?: string;
  status: string;
}

const QUICK_CLASSES = ['6', '7', '8', '9', '10', '11', '12'];

export function LearningHubResourceEditor({
  accessToken,
  editing,
  onClose,
  onSaved,
  onNotify,
}: {
  accessToken: string;
  editing: EditableResource | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onNotify: NotifyFn;
}) {
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    title: editing?.title ?? '',
    description: editing?.description ?? '',
    resourceType: editing?.resourceType ?? 'STUDY_MATERIAL',
    subjectName: editing?.subjectName ?? '',
    topic: editing?.topic ?? '',
    chapter: editing?.chapter ?? '',
    targetClasses: editing?.targetClasses ?? ([] as string[]),
    difficulty: editing?.difficulty ?? 'BEGINNER',
    durationMinutes: editing?.durationMinutes ? String(editing.durationMinutes) : '',
    thumbnailUrl: editing?.thumbnailUrl ?? '',
    videoUrl: editing?.videoUrl ?? '',
    externalUrl: editing?.externalUrl ?? '',
    contentBody: editing?.contentBody ?? '',
    isFeatured: editing?.isFeatured ?? false,
    visibility: editing?.visibility ?? 'PUBLIC',
    status: editing?.status ?? 'PUBLISHED',
  });

  const isVideo = form.resourceType === 'VIDEO';
  const isAudio = form.resourceType === 'AUDIO';
  const isImage = form.resourceType === 'IMAGE';
  const isLink = form.resourceType === 'REFERENCE_LINK';
  const isWorksheet = form.resourceType === 'WORKSHEET';
  const isPresentation = form.resourceType === 'PRESENTATION';
  const isPdfOrDoc = form.resourceType === 'PDF' || form.resourceType === 'DOCUMENT';
  const isNotesOrMaterial =
    form.resourceType === 'STUDY_MATERIAL' ||
    form.resourceType === 'NOTES' ||
    form.resourceType === 'STUDY_GUIDE';

  const hasAttachment = Boolean(file || editing?.attachmentFileId);
  const missingContentWarning =
    isVideo && !form.videoUrl.trim() && !hasAttachment
      ? 'Video resources require a valid Video URL or an uploaded MP4/WebM file.'
      : isAudio && !hasAttachment && !form.externalUrl.trim()
        ? 'Audio resources require an uploaded audio file (MP3/WAV/OGG/M4A) or an audio URL.'
        : isImage && !hasAttachment && !form.externalUrl.trim()
          ? 'Image resources require an uploaded image file (PNG/JPG/WEBP) or an image URL.'
          : isPdfOrDoc && !hasAttachment && !form.externalUrl.trim()
            ? 'PDF / Document resources require an uploaded file or a valid document URL.'
            : isPresentation && !hasAttachment && !form.externalUrl.trim()
              ? 'Presentation resources require an uploaded PPT/PPTX/PDF file or a valid presentation URL.'
              : isLink && !form.externalUrl.trim()
                ? 'Reference Link resources require an External URL.'
                : isWorksheet && !hasAttachment && !form.contentBody.trim()
                  ? 'Worksheets should include a worksheet file or clear instructions.'
                  : isNotesOrMaterial && !form.contentBody.trim() && !hasAttachment && !form.externalUrl.trim()
                    ? 'Add study notes, an attachment, or a reference link so students have real learning content.'
                    : null;

  function toggleClass(cls: string) {
    setForm((prev) => ({
      ...prev,
      targetClasses: prev.targetClasses.includes(cls)
        ? prev.targetClasses.filter((c) => c !== cls)
        : [...prev.targetClasses, cls],
    }));
  }

  function insertTemplate(snippet: string) {
    setForm((prev) => ({
      ...prev,
      contentBody: prev.contentBody.trim()
        ? `${prev.contentBody.trim()}\n\n${snippet}`
        : snippet,
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      let attachmentFileId = editing?.attachmentFileId ?? undefined;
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

      const payload = {
        title: form.title,
        description: form.description,
        resourceType: form.resourceType,
        subjectName: form.subjectName,
        topic: form.topic.trim() || undefined,
        chapter: form.chapter.trim() || undefined,
        targetClasses: form.targetClasses,
        difficulty: form.difficulty,
        durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : undefined,
        thumbnailUrl: isVideo ? form.thumbnailUrl.trim() || undefined : undefined,
        videoUrl: isVideo ? form.videoUrl.trim() || undefined : undefined,
        externalUrl: form.externalUrl.trim() || undefined,
        contentBody: form.contentBody.trim() || undefined,
        attachmentFileId,
        isFeatured: form.isFeatured,
        visibility: form.visibility,
        status: form.status,
      };

      if (editing) {
        await apiRequest(`/learning-hub/admin/resources/${editing.id}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('Learning resource updated', 'success');
      } else {
        await apiRequest('/learning-hub/admin/resources', accessToken, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Learning resource created', 'success');
      }
      await onSaved();
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save learning resource', 'error');
    } finally {
      setSaving(false);
    }
  }

  const previewResource: LessonResourceData = {
    id: editing?.id ?? 'preview',
    title: form.title || 'Untitled Learning Resource',
    description: form.description || 'Add a description to summarize what students will learn.',
    resourceType: form.resourceType,
    subjectName: form.subjectName || 'Subject',
    topic: form.topic || null,
    chapter: form.chapter || null,
    difficulty: form.difficulty,
    durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
    videoUrl: isVideo ? form.videoUrl || null : null,
    externalUrl: form.externalUrl || null,
    attachmentFileId: editing?.attachmentFileId ?? null,
    contentBody: form.contentBody || null,
    isFeatured: form.isFeatured,
    targetClasses: form.targetClasses,
    authorName: 'Super Admin',
  };

  return (
    <SaModal
      title={
        previewMode
          ? `Student Preview — ${form.title || 'Learning Resource'}`
          : editing
            ? `Edit Resource — ${editing.title}`
            : 'Create Learning Resource'
      }
      wide
      onClose={onClose}
    >
      {previewMode ? (
        <LessonContentView
          resource={previewResource}
          accessToken={accessToken}
          isPreview
          onBack={() => setPreviewMode(false)}
        />
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="lh-editor-sections">
          {/* A. Basic Information */}
          <div className="lh-editor-section">
            <div className="lh-editor-section-head">
              <h3 className="lh-editor-section-title">A. Basic Information</h3>
              <span className="lh-editor-section-sub">Core metadata shown in Student Learning Hub</span>
            </div>
            <div className="sap-grid-2">
              <div className="sap-field">
                <label>Resource Title *</label>
                <input
                  className="sap-input"
                  required
                  placeholder="e.g., Introduction to Photosynthesis"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div className="sap-field">
                <label>Content Type *</label>
                <select
                  className="sap-select"
                  value={form.resourceType}
                  onChange={(e) => setForm({ ...form, resourceType: e.target.value })}
                >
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
                  <option value="STUDY_GUIDE">Study Guide</option>
                </select>
              </div>
              <div className="sap-field">
                <label>Subject *</label>
                <input
                  className="sap-input"
                  required
                  placeholder="e.g., Biology"
                  value={form.subjectName}
                  onChange={(e) => setForm({ ...form, subjectName: e.target.value })}
                />
              </div>
              <div className="sap-field">
                <label>Topic</label>
                <input
                  className="sap-input"
                  placeholder="e.g., Plant Physiology & Photosynthesis"
                  value={form.topic}
                  onChange={(e) => setForm({ ...form, topic: e.target.value })}
                />
              </div>
              <div className="sap-field">
                <label>Chapter (optional)</label>
                <input
                  className="sap-input"
                  placeholder="e.g., Chapter 6"
                  value={form.chapter}
                  onChange={(e) => setForm({ ...form, chapter: e.target.value })}
                />
              </div>
              <div className="sap-field">
                <label>Difficulty Level</label>
                <select
                  className="sap-select"
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                >
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                </select>
              </div>
            </div>
            <div className="sap-field">
              <label>Description *</label>
              <textarea
                className="sap-textarea"
                required
                rows={3}
                placeholder="Summarize what students will learn from this resource…"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
          </div>

          {/* B. Learning Content (Conditionally Rendered by Content Type) */}
          <div className="lh-editor-section">
            <div className="lh-editor-section-head">
              <h3 className="lh-editor-section-title">B. Learning Content</h3>
              <span className="lh-editor-section-sub">
                Showing fields tailored for {form.resourceType.replace(/_/g, ' ')}
              </span>
            </div>

            {missingContentWarning && <div className="lh-editor-warn">{missingContentWarning}</div>}

            {isVideo && (
              <div className="sap-grid-2">
                <div className="sap-field">
                  <label>Video URL (YouTube, Vimeo, or direct MP4/WebM)</label>
                  <input
                    className="sap-input"
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={form.videoUrl}
                    onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  />
                </div>
                <div className="sap-field">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="1"
                    className="sap-input"
                    placeholder="e.g., 12"
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                  />
                </div>
                <div className="sap-field">
                  <label>Thumbnail URL (optional)</label>
                  <input
                    className="sap-input"
                    placeholder="https://..."
                    value={form.thumbnailUrl}
                    onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
                  />
                </div>
                <div className="sap-field">
                  <label>Or Upload Video File (MP4 / WebM, max 25 MB)</label>
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </div>
              </div>
            )}

            {isAudio && (
              <div className="sap-grid-2">
                <div className="sap-field">
                  <label>Upload Audio File (MP3, WAV, OGG, M4A)</label>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  {editing?.attachmentFileId && !file && (
                    <span style={{ fontSize: '0.74rem', color: '#66e3b9' }}>
                      Existing audio retained (upload a new file to replace)
                    </span>
                  )}
                </div>
                <div className="sap-field">
                  <label>Or External Audio URL (optional)</label>
                  <input
                    className="sap-input"
                    placeholder="https://..."
                    value={form.externalUrl}
                    onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                  />
                </div>
              </div>
            )}

            {isImage && (
              <div className="sap-grid-2">
                <div className="sap-field">
                  <label>Upload Image (PNG, JPG, WEBP)</label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  {editing?.attachmentFileId && !file && (
                    <span style={{ fontSize: '0.74rem', color: '#66e3b9' }}>
                      Existing image retained (upload a new file to replace)
                    </span>
                  )}
                </div>
                <div className="sap-field">
                  <label>Caption / Supporting Notes (optional)</label>
                  <input
                    className="sap-input"
                    placeholder="Diagram caption or explanation..."
                    value={form.contentBody}
                    onChange={(e) => setForm({ ...form, contentBody: e.target.value })}
                  />
                </div>
              </div>
            )}

            {isLink && (
              <div className="sap-field">
                <label>External Reference URL *</label>
                <input
                  className="sap-input"
                  required
                  placeholder="https://..."
                  value={form.externalUrl}
                  onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                />
              </div>
            )}

            {!isVideo && !isAudio && !isImage && !isLink && (
              <>
                <div className="sap-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <label>{isWorksheet ? 'Worksheet Instructions' : 'Lesson Notes & Key Concepts'}</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="sap-btn sap-btn-secondary sap-btn-sm"
                        onClick={() => insertTemplate('Learning Objectives:\n1. \n2. ')}
                      >
                        + Objectives
                      </button>
                      <button
                        type="button"
                        className="sap-btn sap-btn-secondary sap-btn-sm"
                        onClick={() => insertTemplate('Key Concepts:\n1. \n2. ')}
                      >
                        + Key Concepts
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="sap-textarea"
                    rows={6}
                    placeholder="Write structured notes, Learning Objectives:, Key Concepts:, or numbered points…"
                    value={form.contentBody}
                    onChange={(e) => setForm({ ...form, contentBody: e.target.value })}
                  />
                </div>

                <div className="sap-grid-2">
                  <div className="sap-field">
                    <label>
                      {isWorksheet
                        ? 'Worksheet File (PDF, DOC, DOCX)'
                        : isPresentation
                          ? 'Presentation File (PPT, PPTX, PDF)'
                          : isPdfOrDoc
                            ? 'PDF / Document File (PDF, DOC, DOCX)'
                            : 'Supporting PDF / Document / Diagram Image'}
                    </label>
                    <input
                      type="file"
                      accept={
                        isPresentation
                          ? '.ppt,.pptx,.pdf'
                          : isPdfOrDoc || isWorksheet
                            ? '.pdf,.doc,.docx'
                            : '.pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp'
                      }
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                    {editing?.attachmentFileId && !file && (
                      <span style={{ fontSize: '0.74rem', color: '#66e3b9' }}>
                        Existing attachment retained (upload a new file to replace)
                      </span>
                    )}
                  </div>
                  {!isWorksheet && (
                    <div className="sap-field">
                      <label>Supporting Reference Link (optional)</label>
                      <input
                        className="sap-input"
                        placeholder="https://..."
                        value={form.externalUrl}
                        onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                      />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* C. Student Access */}
          <div className="lh-editor-section">
            <div className="lh-editor-section-head">
              <h3 className="lh-editor-section-title">C. Student Access</h3>
              <span className="lh-editor-section-sub">Control eligible classes and publication status</span>
            </div>
            <div className="sap-field">
              <label>Eligible Classes (leave unselected for All Classes)</label>
              <div className="lh-class-chips">
                {QUICK_CLASSES.map((cls) => {
                  const active = form.targetClasses.includes(cls);
                  return (
                    <button
                      key={cls}
                      type="button"
                      className={`lh-class-chip ${active ? 'active' : ''}`}
                      onClick={() => toggleClass(cls)}
                    >
                      Class {cls}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="sap-grid-2">
              <div className="sap-field">
                <label>Visibility</label>
                <select
                  className="sap-select"
                  value={form.visibility}
                  onChange={(e) => setForm({ ...form, visibility: e.target.value })}
                >
                  <option value="PUBLIC">Public (All Eligible Schools)</option>
                  <option value="SCHOOL">School Scoped</option>
                </select>
              </div>
              <div className="sap-field">
                <label>Publication Status</label>
                <select
                  className="sap-select"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="PUBLISHED">Publish Now</option>
                  <option value="DRAFT">Save as Draft</option>
                  {editing && <option value="ARCHIVED">Archived</option>}
                </select>
              </div>
            </div>
          </div>

          {/* D. Featured Settings */}
          <div className="lh-editor-section">
            <div className="lh-editor-section-head">
              <h3 className="lh-editor-section-title">D. Featured Settings</h3>
              <span className="lh-editor-section-sub">Discovery &amp; recommendation priority</span>
            </div>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: '0.86rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                style={{ marginTop: 3 }}
              />
              <div>
                <strong>Feature in Learning Hub</strong>
                <div style={{ fontSize: '0.76rem', color: '#9bb4b7', marginTop: 2 }}>
                  Featured improves discovery in Recommended Learning and does not replace Published status.
                </div>
              </div>
            </label>
          </div>

          {/* E. Actions & Live Preview */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="sap-btn sap-btn-secondary"
              onClick={() => setPreviewMode(true)}
            >
              Preview Student View
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="sap-btn sap-btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="sap-btn sap-btn-primary" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Save Resource'}
              </button>
            </div>
          </div>
        </form>
      )}
    </SaModal>
  );
}
