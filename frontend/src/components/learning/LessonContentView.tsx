import { useEffect, useMemo, useState } from 'react';
import { apiDownload, apiRequest } from '../../school-admin/api';
import './lesson-content.css';

export interface LessonResourceData {
  id: string;
  title: string;
  description: string;
  resourceType: string;
  subjectName: string;
  topic?: string | null;
  chapter?: string | null;
  difficulty: string;
  durationMinutes?: number | null;
  thumbnailUrl?: string | null;
  videoUrl?: string | null;
  externalUrl?: string | null;
  attachmentFileId?: string | null;
  contentBody?: string | null;
  isFeatured?: boolean;
  isBookmarked?: boolean;
  authorName?: string | null;
  targetClasses?: string[];
  progress?: {
    openCount: number;
    videoPositionSec: number;
    isCompleted: boolean;
    lastOpenedAt: string;
  } | null;
}

interface ParsedSection {
  heading: string | null;
  items: string[];
  paragraphs: string[];
}

function getSafeVideoEmbed(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      return v ? `https://www.youtube-nocookie.com/embed/${v}` : null;
    }
    if (u.hostname === 'youtu.be') {
      const id = u.pathname.replace('/', '').trim();
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (u.hostname.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

function formatResourceType(type: string): string {
  return type
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Parses actual `contentBody` entered by Super Admin / Teacher into readable sections
 * without inventing or fabricating any missing text.
 */
function parseStructuredContent(raw: string | null | undefined): ParsedSection[] {
  if (!raw || !raw.trim()) return [];
  const normalized = raw
    .replace(/(Key Concepts:|Learning Objectives:|Important Concepts:|Summary:|Instructions:)/gi, '\n$1\n')
    .replace(/\r\n/g, '\n');

  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sections: ParsedSection[] = [];
  let current: ParsedSection = { heading: null, items: [], paragraphs: [] };

  const headingPattern = /^(Key Concepts|Learning Objectives|Important Concepts|Summary|Instructions|Overview):?$/i;
  const listItemPattern = /^(?:\d+[.)]\s+|[-*•]\s+)(.+)$/;

  for (const line of lines) {
    const headingMatch = line.match(headingPattern);
    if (headingMatch) {
      if (current.heading || current.items.length || current.paragraphs.length) {
        sections.push(current);
      }
      current = { heading: headingMatch[1], items: [], paragraphs: [] };
      continue;
    }
    const listMatch = line.match(listItemPattern);
    if (listMatch) {
      current.items.push(listMatch[1].trim());
    } else {
      current.paragraphs.push(line);
    }
  }
  if (current.heading || current.items.length || current.paragraphs.length) {
    sections.push(current);
  }
  return sections;
}

export function LessonContentView({
  resource,
  accessToken,
  isPreview = false,
  relatedResources = [],
  onBack,
  onOpenRelated,
  onToggleBookmark,
  onMarkComplete,
}: {
  resource: LessonResourceData;
  accessToken: string;
  isPreview?: boolean;
  relatedResources?: LessonResourceData[];
  onBack?: () => void;
  onOpenRelated?: (r: LessonResourceData) => void;
  onToggleBookmark?: (r: LessonResourceData) => void;
  onMarkComplete?: (r: LessonResourceData) => Promise<void>;
}) {
  const [marking, setMarking] = useState(false);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState<string | null>(null);
  const [attachmentMime, setAttachmentMime] = useState<string | null>(null);
  const [attachmentLoading, setAttachmentLoading] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  const sections = useMemo(() => parseStructuredContent(resource.contentBody), [resource.contentBody]);

  // Only show video player for VIDEO resources (or when a real playable video attachment/embed exists AND type is VIDEO)
  const embedUrl = resource.resourceType === 'VIDEO' ? getSafeVideoEmbed(resource.videoUrl) : null;
  const isDirectVideoUrl = Boolean(
    resource.resourceType === 'VIDEO' &&
      resource.videoUrl &&
      /\.(mp4|webm)(\?|$)/i.test(resource.videoUrl),
  );

  // Load authenticated preview for attachment (PDF / Image / Video) when attachmentFileId exists
  useEffect(() => {
    if (!resource.attachmentFileId || !accessToken) {
      setAttachmentPreviewUrl(null);
      setAttachmentMime(null);
      setAttachmentLoading(false);
      setAttachmentError(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setAttachmentLoading(true);
    setAttachmentError(null);
    (async () => {
      try {
        const res = await fetch(`/api/v1/files/${resource.attachmentFileId}/view`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          credentials: 'include',
        });
        if (!res.ok) {
          if (!cancelled) {
            setAttachmentError(
              res.status === 403
                ? 'You do not have permission to view this attachment.'
                : 'Unable to load document preview. Try downloading the attachment.',
            );
          }
          return;
        }
        if (cancelled) return;
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setAttachmentMime(blob.type);
        setAttachmentPreviewUrl(objectUrl);
      } catch {
        if (!cancelled) {
          setAttachmentError('Unable to load document preview. Try downloading the attachment.');
        }
      } finally {
        if (!cancelled) setAttachmentLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accessToken, resource.attachmentFileId]);

  const isCompleted = Boolean(resource.progress?.isCompleted);

  async function handleComplete() {
    if (!onMarkComplete || isPreview) return;
    setMarking(true);
    try {
      await onMarkComplete(resource);
    } finally {
      setMarking(false);
    }
  }

  // Keep apiRequest imported cleanly if needed in future; currently apiDownload handles authenticated download
  void apiRequest;

  return (
    <div className="lh-lesson-shell">
      <div className="lh-lesson-topbar">
        {onBack && (
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={onBack}>
            ← {isPreview ? 'Back to Editor' : 'Back to Learning Hub'}
          </button>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {isPreview && <span className="lh-pill accent">Live Student Preview</span>}
          {!isPreview && onToggleBookmark && (
            <button
              type="button"
              className={`lh-bookmark-btn ${resource.isBookmarked ? 'saved' : ''}`}
              onClick={() => onToggleBookmark(resource)}
            >
              {resource.isBookmarked ? 'Saved' : 'Save Resource'}
            </button>
          )}
          {!isPreview && onMarkComplete && (
            <button
              type="button"
              className="btn btn-primary sa-btn-sm"
              disabled={marking || isCompleted}
              onClick={() => void handleComplete()}
            >
              {isCompleted ? 'Completed' : marking ? 'Saving…' : 'Mark Complete'}
            </button>
          )}
        </div>
      </div>

      <section className="lh-lesson-hero">
        <div className="lh-lesson-badges">
          <span className="lh-pill accent">{formatResourceType(resource.resourceType)}</span>
          <span className="lh-pill">{resource.subjectName}</span>
          {resource.topic && <span className="lh-pill">{resource.topic}</span>}
          {resource.chapter && <span className="lh-pill">Chapter: {resource.chapter}</span>}
          <span className="lh-pill">{resource.difficulty}</span>
          {resource.durationMinutes && <span className="lh-pill">{resource.durationMinutes} min</span>}
          {resource.isFeatured && <span className="lh-pill accent">Featured</span>}
          {isCompleted && <span className="lh-pill success">Completed</span>}
        </div>
        <h2 className="lh-lesson-title">{resource.title || 'Untitled Resource'}</h2>
        {resource.description && <p className="lh-lesson-desc">{resource.description}</p>}
      </section>

      <div className="lh-lesson-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Video Learning Experience (only for VIDEO type or uploaded video attachment) */}
          {embedUrl && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Video Lesson</h3>
              <div className="lh-media-frame">
                <iframe
                  title={resource.title}
                  src={embedUrl}
                  style={{ width: '100%', height: 360, border: 'none', display: 'block' }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          )}

          {isDirectVideoUrl && resource.videoUrl && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Video Lesson</h3>
              <video controls src={resource.videoUrl} className="lh-media-frame" style={{ maxHeight: 380 }} />
            </div>
          )}

          {resource.resourceType === 'VIDEO' && resource.videoUrl && !embedUrl && !isDirectVideoUrl && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">External Video Source</h3>
              <p className="lh-card-meta" style={{ margin: 0 }}>
                This video is hosted externally and cannot be embedded inline.
              </p>
              <div>
                <a href={resource.videoUrl} target="_blank" rel="noreferrer" className="btn btn-primary sa-btn-sm">
                  Open Video Lesson
                </a>
              </div>
            </div>
          )}

          {/* Uploaded Attachment Preview (Image / PDF / Video) */}
          {resource.attachmentFileId && attachmentLoading && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Document Viewer</h3>
              <p className="lh-card-meta" style={{ margin: 0 }}>Loading document preview…</p>
            </div>
          )}

          {resource.attachmentFileId && !attachmentLoading && attachmentError && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Document Viewer</h3>
              <p className="lh-card-meta" style={{ margin: 0, color: '#f4a5b9' }}>{attachmentError}</p>
            </div>
          )}

          {attachmentPreviewUrl && attachmentMime?.startsWith('image/') && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Visual Diagram / Attachment</h3>
              <img
                src={attachmentPreviewUrl}
                alt={resource.title}
                className="lh-media-frame"
                style={{ maxHeight: 460, objectFit: 'contain' }}
              />
            </div>
          )}

          {attachmentPreviewUrl && attachmentMime === 'application/pdf' && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Document Viewer</h3>
              <iframe
                title={`${resource.title} document`}
                src={attachmentPreviewUrl}
                className="lh-media-frame"
                style={{ height: 480, border: 'none' }}
              />
            </div>
          )}

          {attachmentPreviewUrl && attachmentMime?.startsWith('video/') && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Lesson Media</h3>
              <video controls src={attachmentPreviewUrl} className="lh-media-frame" style={{ maxHeight: 380 }} />
            </div>
          )}

          {attachmentPreviewUrl && attachmentMime?.startsWith('audio/') && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Audio Lesson</h3>
              <audio controls src={attachmentPreviewUrl} style={{ width: '100%' }} />
            </div>
          )}

          {resource.resourceType === 'AUDIO' && !attachmentPreviewUrl && resource.externalUrl && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Audio Lesson</h3>
              <audio controls src={resource.externalUrl} style={{ width: '100%' }} />
            </div>
          )}

          {/* Lesson Notes & Key Concepts */}
          {sections.length > 0 && (
            <div className="lh-lesson-card">
              {sections.map((sec, sIdx) => (
                <div key={sIdx} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <h3 className="lh-section-heading">
                    {sec.heading ?? (resource.resourceType === 'WORKSHEET' ? 'Worksheet Instructions' : 'Study Notes')}
                  </h3>
                  {sec.paragraphs.map((p, pIdx) => (
                    <p key={pIdx} className="lh-notes-body" style={{ margin: 0 }}>
                      {p}
                    </p>
                  ))}
                  {sec.items.length > 0 && (
                    <div className="lh-concept-list">
                      {sec.items.map((item, iIdx) => (
                        <div key={iIdx} className="lh-concept-item">
                          <strong>{iIdx + 1}.</strong> {item}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Sidebar: Lesson Actions & Metadata */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {(resource.attachmentFileId || resource.externalUrl) && (
            <div className="lh-lesson-card">
              <h3 className="lh-section-heading">Resources & Downloads</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {resource.attachmentFileId && !isPreview && (
                  <button
                    type="button"
                    className="btn btn-primary sa-btn-sm"
                    onClick={() => void apiDownload(`/files/${resource.attachmentFileId}/download`, accessToken, resource.title)}
                  >
                    Download Attachment
                  </button>
                )}
                {resource.attachmentFileId && isPreview && (
                  <span className="lh-card-meta">Attachment attached (download enabled for students)</span>
                )}
                {resource.externalUrl && (
                  <a href={resource.externalUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm" style={{ textAlign: 'center', textDecoration: 'none' }}>
                    Open Reference Link
                  </a>
                )}
              </div>
            </div>
          )}

          <div className="lh-lesson-card">
            <h3 className="lh-section-heading">Lesson Info</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.84rem', color: '#cde0e1' }}>
              <div><strong>Subject:</strong> {resource.subjectName}</div>
              {resource.topic && <div><strong>Topic:</strong> {resource.topic}</div>}
              <div><strong>Level:</strong> {resource.difficulty}</div>
              {resource.targetClasses && resource.targetClasses.length > 0 && (
                <div><strong>Eligible Classes:</strong> {resource.targetClasses.join(', ')}</div>
              )}
              {resource.authorName && <div><strong>Published By:</strong> {resource.authorName}</div>}
            </div>
          </div>
        </aside>
      </div>

      {relatedResources.length > 0 && onOpenRelated && (
        <section className="lh-lesson-card">
          <h3 className="lh-section-heading">Related Learning Materials</h3>
          <div className="lh-related-grid">
            {relatedResources.map((rel) => (
              <button key={rel.id} type="button" className="lh-related-card" onClick={() => onOpenRelated(rel)}>
                <div className="lh-card-meta">
                  {formatResourceType(rel.resourceType)} · {rel.subjectName}
                </div>
                <strong style={{ fontSize: '0.9rem', color: '#fff' }}>{rel.title}</strong>
                {rel.topic && <span className="lh-card-meta">{rel.topic}</span>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
