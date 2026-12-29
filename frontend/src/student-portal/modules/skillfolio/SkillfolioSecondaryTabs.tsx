import { useState, type FormEvent } from 'react';
import { apiDownload, apiRequest } from '../../../school-admin/api';
import { EmptyState, Modal, StatusBadge, formatDate } from '../../../school-admin/components/ui';
import {
  VISIBILITY_OPTIONS,
  type AchievementRow,
  type CertificateRow,
  type DisputeRow,
  type SkillfolioOverviewPayload,
} from './skillfolio.types';

export interface HistoryEntry {
  id: string;
  recordType: 'SKILL' | 'PROJECT' | 'CERTIFICATE' | 'ACHIEVEMENT';
  title: string;
  submittedAt: string;
  reviewerName: string | null;
  reviewerRole: string | null;
  status: string;
  reviewedAt: string | null;
  remarks: string | null;
  canResubmit: boolean;
}

const ACHIEVEMENT_CATEGORIES = [
  { value: 'ACADEMIC', label: 'Academic Achievement' },
  { value: 'COMPETITION', label: 'Competition Award' },
  { value: 'SPORTS', label: 'Sports Achievement' },
  { value: 'CULTURAL', label: 'Cultural Achievement' },
  { value: 'PROJECT', label: 'Project Achievement' },
  { value: 'CLUB', label: 'Club Achievement' },
  { value: 'EXTERNAL_CERTIFICATE', label: 'External Achievement' },
];

export function CertificatesTab({
  accessToken,
  overview,
  onNotify,
  onReload,
}: {
  accessToken: string;
  overview: SkillfolioOverviewPayload;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onReload: () => Promise<void>;
}) {
  const defaultCategory = overview.taxonomy.certificateCategories[0]?.name || 'Academic';
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<CertificateRow | null>(null);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: defaultCategory,
    issuingOrganization: '',
    issuerName: '',
    credentialId: '',
    issueDate: '',
    expiryDate: '',
    certificateLevel: '',
    relatedSkillId: '',
    relatedProjectId: '',
    relatedEventId: '',
    relatedCompetitionId: '',
    certificateFileId: '',
    credentialUrl: '',
    description: '',
    visibility: overview.profile.achievementVisibility || 'SCHOOL',
    declarationAccepted: false,
  });

  function openCreate() {
    setEditing(null);
    setForm({
      title: '',
      category: defaultCategory,
      issuingOrganization: '',
      issuerName: '',
      credentialId: '',
      issueDate: '',
      expiryDate: '',
      certificateLevel: '',
      relatedSkillId: '',
      relatedProjectId: '',
      relatedEventId: '',
      relatedCompetitionId: '',
      certificateFileId: '',
      credentialUrl: '',
      description: '',
      visibility: overview.profile.achievementVisibility || 'SCHOOL',
      declarationAccepted: false,
    });
    setShowModal(true);
  }

  function openEdit(c: CertificateRow) {
    setEditing(c);
    setForm({
      title: c.title,
      category: c.category,
      issuingOrganization: c.issuingOrganization,
      issuerName: c.issuerName ?? '',
      credentialId: c.credentialId ?? '',
      issueDate: c.issueDate ? c.issueDate.slice(0, 10) : '',
      expiryDate: c.expiryDate ? c.expiryDate.slice(0, 10) : '',
      certificateLevel: c.certificateLevel ?? '',
      relatedSkillId: c.relatedSkillId ?? '',
      relatedProjectId: c.relatedProjectId ?? '',
      relatedEventId: c.relatedEventId ?? '',
      relatedCompetitionId: c.relatedCompetitionId ?? '',
      certificateFileId: c.certificateFileId ?? '',
      credentialUrl: c.credentialUrl ?? '',
      description: c.description ?? '',
      visibility: c.visibility || 'SCHOOL',
      declarationAccepted: Boolean(c.declarationAccepted),
    });
    setShowModal(true);
  }

  async function uploadCertFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'CERTIFICATE_FILE');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      setForm((f) => ({ ...f, certificateFileId: saved.id }));
      onNotify('Certificate file uploaded securely', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: FormEvent, asDraft = false) {
    e.preventDefault();
    try {
      const body = {
        title: form.title.trim(),
        category: form.category,
        issuingOrganization: form.issuingOrganization.trim(),
        issuerName: form.issuerName.trim() || undefined,
        credentialId: form.credentialId.trim() || undefined,
        issueDate: form.issueDate,
        expiryDate: form.expiryDate || undefined,
        certificateLevel: form.certificateLevel.trim() || undefined,
        relatedSkillId: form.relatedSkillId || undefined,
        relatedProjectId: form.relatedProjectId || undefined,
        relatedEventId: form.relatedEventId || undefined,
        relatedCompetitionId: form.relatedCompetitionId || undefined,
        certificateFileId: form.certificateFileId || undefined,
        credentialUrl: form.credentialUrl.trim() || undefined,
        description: form.description.trim() || undefined,
        visibility: form.visibility,
        declarationAccepted: form.declarationAccepted,
        ...(editing ? { submitForVerification: !asDraft } : { isDraft: asDraft }),
      };

      if (editing) {
        await apiRequest(`/skillfolio/student/certificates/${editing.id}`, accessToken, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        onNotify(asDraft ? 'Certificate updated' : 'Certificate submitted for verification', 'success');
      } else {
        await apiRequest('/skillfolio/student/certificates', accessToken, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        onNotify(asDraft ? 'Certificate saved as draft' : 'Certificate submitted for verification', 'success');
      }
      setShowModal(false);
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save certificate', 'error');
    }
  }

  async function withdrawCert(id: string) {
    try {
      await apiRequest(`/skillfolio/student/certificates/${id}/withdraw`, accessToken, { method: 'POST' });
      onNotify('Certificate withdrawn', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Withdraw failed', 'error');
    }
  }

  const recognisedSet = new Set(
    overview.taxonomy.recognisedSources.filter((s) => s.isRecognised).map((s) => s.name.toLowerCase()),
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="sa-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h3 className="sa-panel-title" style={{ margin: 0 }}>My Certificates ({overview.certificates.length})</h3>
          <div style={{ fontSize: '0.8rem', color: '#B2C6C5' }}>
            Upload external or school certificates, or view official verified competition and club awards. Uploading alone does not mark a certificate verified.
          </div>
        </div>
        <button type="button" className="btn btn-primary sa-btn-sm" onClick={openCreate}>
          + Add Certificate
        </button>
      </div>

      {overview.certificates.length === 0 ? (
        <div className="sa-panel">
          <EmptyState
            title="No certificates recorded yet"
            description="Add a certificate with supporting document or verification URL, or earn official certificates through competitions and school clubs."
          />
        </div>
      ) : (
        <div className="tp-card-grid">
          {overview.certificates.map((c) => {
            const isRecognisedOrg = recognisedSet.has(c.issuingOrganization.toLowerCase());
            return (
              <div key={c.id} className="tp-card">
                <div className="tp-card-head">
                  <strong>{c.title}</strong>
                  <StatusBadge status={c.isVerified ? 'VERIFIED' : c.status} />
                </div>
                <div style={{ fontSize: '0.8rem', color: '#B2C6C5' }}>
                  {c.category} · {c.issuingOrganization}
                  {isRecognisedOrg && (
                    <span className="tp-tag" style={{ marginLeft: 6 }}>Recognised Source</span>
                  )}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#9CB6BA' }}>
                  Issued {formatDate(c.issueDate)}
                  {c.credentialId ? ` · Credential ID: ${c.credentialId}` : ''}
                </div>
                {c.reviewerRemarks && <div className="tp-remarks">Reviewer: {c.reviewerRemarks}</div>}
                <div className="tp-card-actions">
                  {c.certificateFileId && (
                    <button
                      type="button"
                      className="btn btn-secondary sa-btn-sm"
                      onClick={() => void apiDownload(`/files/${c.certificateFileId}/download`, accessToken, `certificate-${c.id}.pdf`)}
                    >
                      Download File
                    </button>
                  )}
                  {c.credentialUrl && (
                    <a href={c.credentialUrl} target="_blank" rel="noreferrer" className="btn btn-secondary sa-btn-sm">
                      Verify URL
                    </a>
                  )}
                  {c.source === 'STUDENT_CERTIFICATE' && !c.isVerified && c.status !== 'WITHDRAWN' && (
                    <>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => openEdit(c)}>
                        Edit / Resubmit
                      </button>
                      <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void withdrawCert(c.id)}>
                        Withdraw
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <Modal title={editing ? `Edit Certificate: ${editing.title}` : 'Add Certificate'} onClose={() => setShowModal(false)}>
          <form onSubmit={(e) => void handleSave(e, false)} className="sa-form-grid">
            <div className="sa-field">
              <label>Certificate Title *</label>
              <input className="sa-input" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Certificate Category *</label>
              <select className="sa-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                {overview.taxonomy.certificateCategories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="sa-field">
              <label>Issuing Organisation *</label>
              <input
                className="sa-input"
                list="recognised-issuers"
                required
                value={form.issuingOrganization}
                onChange={(e) => setForm((f) => ({ ...f, issuingOrganization: e.target.value }))}
                placeholder="Select or type issuing organisation"
              />
              <datalist id="recognised-issuers">
                {overview.taxonomy.recognisedSources.map((src) => (
                  <option key={src.id} value={src.name} />
                ))}
              </datalist>
            </div>
            <div className="sa-field">
              <label>Issuer Name / Signatory (Optional)</label>
              <input className="sa-input" value={form.issuerName} onChange={(e) => setForm((f) => ({ ...f, issuerName: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Credential / Certificate ID</label>
              <input className="sa-input" value={form.credentialId} onChange={(e) => setForm((f) => ({ ...f, credentialId: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Certificate Level (Optional)</label>
              <input className="sa-input" value={form.certificateLevel} onChange={(e) => setForm((f) => ({ ...f, certificateLevel: e.target.value }))} placeholder="e.g. National, Distinction" />
            </div>
            <div className="sa-field">
              <label>Issue Date *</label>
              <input type="date" className="sa-input" required value={form.issueDate} onChange={(e) => setForm((f) => ({ ...f, issueDate: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Expiry Date (Optional)</label>
              <input type="date" className="sa-input" value={form.expiryDate} onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))} />
            </div>
            <div className="sa-field">
              <label>Related Skill</label>
              <select className="sa-select" value={form.relatedSkillId} onChange={(e) => setForm((f) => ({ ...f, relatedSkillId: e.target.value }))}>
                <option value="">None</option>
                {overview.skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Related Project</label>
              <select className="sa-select" value={form.relatedProjectId} onChange={(e) => setForm((f) => ({ ...f, relatedProjectId: e.target.value }))}>
                <option value="">None</option>
                {overview.projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Related Event</label>
              <select className="sa-select" value={form.relatedEventId} onChange={(e) => setForm((f) => ({ ...f, relatedEventId: e.target.value }))}>
                <option value="">None</option>
                {overview.linkableSources.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Related Competition</label>
              <select className="sa-select" value={form.relatedCompetitionId} onChange={(e) => setForm((f) => ({ ...f, relatedCompetitionId: e.target.value }))}>
                <option value="">None</option>
                {overview.linkableSources.competitions.map((cp) => <option key={cp.id} value={cp.id}>{cp.name}</option>)}
              </select>
            </div>
            <div className="sa-field">
              <label>Certificate File {form.credentialUrl.trim() ? '(Optional when URL given)' : '*'}</label>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => void uploadCertFile(e.target.files?.[0])} />
              {uploading && <span style={{ fontSize: '0.74rem', color: '#DA7B93' }}>Uploading...</span>}
              {form.certificateFileId && <span style={{ fontSize: '0.74rem', color: '#35C99A' }}>File uploaded ✓</span>}
            </div>
            <div className="sa-field">
              <label>Credential Verification URL</label>
              <input className="sa-input" value={form.credentialUrl} onChange={(e) => setForm((f) => ({ ...f, credentialUrl: e.target.value }))} placeholder="https://verify.issuer.org/..." />
            </div>
            <div className="sa-field">
              <label>Visibility *</label>
              <select className="sa-select" value={form.visibility} onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value }))}>
                {VISIBILITY_OPTIONS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label>Description</label>
              <textarea className="sa-textarea" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
              <label className="skf-declaration-box">
                <input
                  type="checkbox"
                  checked={form.declarationAccepted}
                  onChange={(e) => setForm((f) => ({ ...f, declarationAccepted: e.target.checked }))}
                />
                <span><strong>Declaration *:</strong> I confirm this certificate was genuinely earned by me and has not been altered.</span>
              </label>
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary sa-btn-sm" onClick={(e) => void handleSave(e, true)}>
                Save Draft
              </button>
              <button type="submit" className="btn btn-primary sa-btn-sm">
                Submit for Verification
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function AchievementsTab({
  accessToken,
  overview,
  onNotify,
  onReload,
}: {
  accessToken: string;
  overview: SkillfolioOverviewPayload;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onReload: () => Promise<void>;
}) {
  const [form, setForm] = useState({
    title: '',
    category: 'ACADEMIC',
    categoryName: overview.taxonomy.achievementCategories[0]?.name || 'Academic Achievement',
    issuingOrganization: '',
    awardPosition: '',
    achievementDate: '',
    relatedEventId: '',
    relatedCompetitionId: '',
    relatedClubId: '',
    evidenceFileId: '',
    evidenceUrl: '',
    visibility: overview.profile.achievementVisibility || 'SCHOOL',
    description: '',
    declarationAccepted: false,
  });
  const [resubmitTarget, setResubmitTarget] = useState<AchievementRow | null>(null);
  const [resubmitDesc, setResubmitDesc] = useState('');
  const [resubmitFileId, setResubmitFileId] = useState<string | null>(null);

  async function uploadEvidence(file: File | undefined, onDone: (id: string) => void) {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'ACHIEVEMENT_EVIDENCE');
      const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, { method: 'POST', body: fd });
      onDone(saved.id);
      onNotify('Evidence uploaded securely', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  }

  async function handleSubmit(e: FormEvent, asDraft = false) {
    e.preventDefault();
    if (!asDraft && !form.declarationAccepted) {
      onNotify('Please confirm the student declaration before submitting', 'error');
      return;
    }
    try {
      await apiRequest('/skillfolio/student/achievements', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          title: form.title.trim(),
          category: form.category,
          categoryName: form.categoryName,
          achievementDate: form.achievementDate,
          issuingOrganization: form.issuingOrganization.trim() || undefined,
          awardPosition: form.awardPosition.trim() || undefined,
          description: form.description.trim() || undefined,
          relatedEventId: form.relatedEventId || undefined,
          relatedCompetitionId: form.relatedCompetitionId || undefined,
          relatedClubId: form.relatedClubId || undefined,
          evidenceFileId: form.evidenceFileId || undefined,
          evidenceUrl: form.evidenceUrl.trim() || undefined,
          visibility: form.visibility,
          declarationAccepted: form.declarationAccepted,
          isDraft: asDraft,
        }),
      });
      setForm({
        title: '',
        category: 'ACADEMIC',
        categoryName: overview.taxonomy.achievementCategories[0]?.name || 'Academic Achievement',
        issuingOrganization: '',
        awardPosition: '',
        achievementDate: '',
        relatedEventId: '',
        relatedCompetitionId: '',
        relatedClubId: '',
        evidenceFileId: '',
        evidenceUrl: '',
        visibility: overview.profile.achievementVisibility || 'SCHOOL',
        description: '',
        declarationAccepted: false,
      });
      onNotify(asDraft ? 'Achievement saved as draft' : 'Achievement submitted for verification', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit achievement', 'error');
    }
  }

  async function handleWithdraw(id: string) {
    try {
      await apiRequest(`/skillfolio/student/achievements/${id}/withdraw`, accessToken, { method: 'POST' });
      onNotify('Achievement withdrawn', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Withdraw failed', 'error');
    }
  }

  async function handleResubmit(e: FormEvent) {
    e.preventDefault();
    if (!resubmitTarget) return;
    try {
      await apiRequest(`/skillfolio/student/achievements/${resubmitTarget.id}/resubmit`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          description: resubmitDesc.trim() || undefined,
          evidenceFileId: resubmitFileId ?? undefined,
        }),
      });
      setResubmitTarget(null);
      setResubmitDesc('');
      setResubmitFileId(null);
      onNotify('Achievement resubmitted for verification', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Resubmission failed', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form className="sa-panel sa-form-grid" onSubmit={(e) => void handleSubmit(e, false)}>
        <div style={{ gridColumn: '1 / -1' }}>
          <h3 className="sa-panel-title" style={{ margin: 0 }}>Submit Achievement for Verification</h3>
          <div style={{ fontSize: '0.79rem', color: '#B2C6C5', marginTop: 2 }}>
            Classroom milestones go to your assigned Teacher; school awards go to School Admin; competition results from approved organisers remain locked and verified.
          </div>
        </div>
        <div className="sa-field">
          <label>Achievement Title *</label>
          <input className="sa-input" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        </div>
        <div className="sa-field">
          <label>Achievement Type *</label>
          <select className="sa-select" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
            {ACHIEVEMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div className="sa-field">
          <label>Skillfolio Category Label</label>
          <select className="sa-select" value={form.categoryName} onChange={(e) => setForm((f) => ({ ...f, categoryName: e.target.value }))}>
            {overview.taxonomy.achievementCategories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
          </select>
        </div>
        <div className="sa-field">
          <label>Achievement Date *</label>
          <input type="date" className="sa-input" required value={form.achievementDate} onChange={(e) => setForm((f) => ({ ...f, achievementDate: e.target.value }))} />
        </div>
        <div className="sa-field">
          <label>Awarding Organisation</label>
          <input className="sa-input" value={form.issuingOrganization} onChange={(e) => setForm((f) => ({ ...f, issuingOrganization: e.target.value }))} />
        </div>
        <div className="sa-field">
          <label>Award Position / Level (Optional)</label>
          <input className="sa-input" value={form.awardPosition} onChange={(e) => setForm((f) => ({ ...f, awardPosition: e.target.value }))} placeholder="e.g. 1st Prize, Finalist" />
        </div>
        <div className="sa-field">
          <label>Related Event</label>
          <select className="sa-select" value={form.relatedEventId} onChange={(e) => setForm((f) => ({ ...f, relatedEventId: e.target.value }))}>
            <option value="">None</option>
            {overview.linkableSources.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
          </select>
        </div>
        <div className="sa-field">
          <label>Related Club</label>
          <select className="sa-select" value={form.relatedClubId} onChange={(e) => setForm((f) => ({ ...f, relatedClubId: e.target.value }))}>
            <option value="">None</option>
            {overview.linkableSources.clubs.map((cl) => <option key={cl.id} value={cl.id}>{cl.name}</option>)}
          </select>
        </div>
        <div className="sa-field">
          <label>Related Competition</label>
          <select className="sa-select" value={form.relatedCompetitionId} onChange={(e) => setForm((f) => ({ ...f, relatedCompetitionId: e.target.value }))}>
            <option value="">None</option>
            {overview.linkableSources.competitions.map((cp) => <option key={cp.id} value={cp.id}>{cp.name}</option>)}
          </select>
        </div>
        <div className="sa-field">
          <label>Visibility</label>
          <select className="sa-select" value={form.visibility} onChange={(e) => setForm((f) => ({ ...f, visibility: e.target.value }))}>
            {VISIBILITY_OPTIONS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </div>
        <div className="sa-field">
          <label>Evidence Upload (PDF/Image)</label>
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => void uploadEvidence(e.target.files?.[0], (id) => setForm((f) => ({ ...f, evidenceFileId: id })))} />
          {form.evidenceFileId && <span style={{ fontSize: '0.74rem', color: '#35C99A' }}>Evidence uploaded ✓</span>}
        </div>
        <div className="sa-field">
          <label>Evidence URL (Optional)</label>
          <input className="sa-input" value={form.evidenceUrl} onChange={(e) => setForm((f) => ({ ...f, evidenceUrl: e.target.value }))} placeholder="https://..." />
        </div>
        <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
          <label>Description</label>
          <textarea className="sa-textarea" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        </div>
        <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
          <label className="skf-declaration-box">
            <input type="checkbox" checked={form.declarationAccepted} onChange={(e) => setForm((f) => ({ ...f, declarationAccepted: e.target.checked }))} />
            <span><strong>Student Declaration:</strong> This achievement and attached evidence accurately reflect my participation.</span>
          </label>
        </div>
        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
          <button type="submit" className="btn btn-primary sa-btn-sm">Submit for Verification</button>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={(e) => void handleSubmit(e, true)}>Save Draft</button>
        </div>
      </form>

      {overview.achievements.length === 0 ? (
        <div className="sa-panel">
          <EmptyState title="No achievements yet" description="Submit your academic, sports, club, or competition achievements above." />
        </div>
      ) : (
        <div className="tp-card-grid">
          {overview.achievements.map((a) => (
            <div key={a.id} className="tp-card">
              <div className="tp-card-head">
                <strong>{a.title}</strong>
                <StatusBadge status={a.status} />
              </div>
              <div style={{ fontSize: '0.78rem', color: '#B2C6C5' }}>
                {a.categoryName || a.category}
                {a.awardPosition ? ` · ${a.awardPosition}` : ''}
                {a.issuingOrganization ? ` · ${a.issuingOrganization}` : ''} · {formatDate(a.achievementDate)}
              </div>
              {a.description && <p style={{ margin: 0, fontSize: '0.84rem', color: '#DCE9EC' }}>{a.description}</p>}
              {a.reviewerRemarks && <div className="tp-remarks">Reviewer remarks: {a.reviewerRemarks}</div>}
              <div className="tp-card-actions">
                {a.evidenceFileId && (
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void apiDownload(`/files/${a.evidenceFileId}/download`, accessToken, `evidence-${a.id}`)}>
                    Evidence
                  </button>
                )}
                {(a.status === 'REJECTED' || a.status === 'ADDITIONAL_EVIDENCE_REQUIRED') && (
                  <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => { setResubmitTarget(a); setResubmitDesc(a.description ?? ''); setResubmitFileId(null); }}>
                    Resubmit
                  </button>
                )}
                {a.status !== 'VERIFIED' && a.status !== 'WITHDRAWN' && (
                  <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void handleWithdraw(a.id)}>
                    Withdraw
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {resubmitTarget && (
        <Modal title={`Resubmit Achievement: ${resubmitTarget.title}`} onClose={() => setResubmitTarget(null)}>
          <form onSubmit={(e) => void handleResubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sa-field">
              <label>Updated Description</label>
              <textarea className="sa-textarea" value={resubmitDesc} onChange={(e) => setResubmitDesc(e.target.value)} />
            </div>
            <div className="sa-field">
              <label>Upload Updated Evidence (optional)</label>
              <input className="sa-input" type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(e) => void uploadEvidence(e.target.files?.[0], (id) => setResubmitFileId(id))} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Resubmit for Verification</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function BadgesTab({ overview }: { overview: SkillfolioOverviewPayload }) {
  const earnedByBadgeId = new Map(overview.badges.map((b) => [b.badgeId, b]));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ margin: '0 0 4px' }}>My Badges ({overview.badges.length} Earned)</h3>
        <p style={{ margin: 0, fontSize: '0.82rem', color: '#B2C6C5' }}>
          Badges are earned strictly from verified academic milestones, projects, certificates, and official competitions — never from Social Feed likes or followers.
        </p>
      </div>

      <div className="tp-card-grid">
        {overview.allBadgeDefinitions.map((def) => {
          const earned = earnedByBadgeId.get(def.id);
          return (
            <div key={def.id} className="tp-card" style={earned ? { borderColor: 'rgba(218, 123, 147, 0.5)' } : { opacity: 0.78 }}>
              <div className="tp-card-head">
                <div>
                  <span style={{ fontSize: '0.72rem', color: '#DA7B93', fontWeight: 700, textTransform: 'uppercase' }}>{def.category}</span>
                  <div style={{ fontWeight: 800, fontSize: '1rem', color: '#F5F7F6' }}>{def.name}</div>
                </div>
                <StatusBadge status={earned ? 'EARNED' : 'LOCKED'} />
              </div>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#DCE9EC' }}>{def.description}</p>
              <div style={{ fontSize: '0.76rem', color: '#9CB6BA' }}>
                <strong>Criteria:</strong> {def.criteriaSummary}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#8FAAB0' }}>
                Authority: {def.issuingAuthority}
                {earned ? ` · Issued ${formatDate(earned.issuedAt)}` : ''}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PortfolioPreviewTab({
  accessToken,
  overview,
  onNotify,
  onReload,
}: {
  accessToken: string;
  overview: SkillfolioOverviewPayload;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onReload: () => Promise<void>;
}) {
  const [featuredSkills, setFeaturedSkills] = useState<string[]>(overview.profile.featuredSkillIds);
  const [featuredProjects, setFeaturedProjects] = useState<string[]>(overview.profile.featuredProjectIds);
  const [vis, setVis] = useState({
    profileVisibility: overview.profile.profileVisibility,
    projectVisibility: overview.profile.projectVisibility,
    achievementVisibility: overview.profile.achievementVisibility,
  });

  const shareUrl = overview.share ? `${window.location.origin}/passport/${overview.share.token}` : null;

  async function savePortfolioSettings(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/skillfolio/student/portfolio/settings', accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          featuredSkillIds: featuredSkills,
          featuredProjectIds: featuredProjects,
          ...vis,
        }),
      });
      onNotify('Portfolio showcase & visibility saved', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save portfolio settings', 'error');
    }
  }

  async function generateShare() {
    try {
      await apiRequest('/student-portal/passport/share', accessToken, { method: 'POST' });
      onNotify('Shareable Skillfolio link generated', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot generate share link', 'error');
    }
  }

  async function revokeShare() {
    try {
      await apiRequest('/student-portal/passport/share', accessToken, { method: 'DELETE' });
      onNotify('Shareable link disabled', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Revoke failed', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {!overview.consent.canPublishPublicPortfolio && (
        <div className="skf-consent-banner">
          <strong>Minor & Guardian Consent Protection Active:</strong> {overview.consent.reason}
        </div>
      )}

      <div className="sa-grid-2">
        <form className="sa-panel" onSubmit={(e) => void savePortfolioSettings(e)} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 className="sa-panel-title" style={{ margin: 0 }}>Portfolio Visibility & Featured Selection</h3>
          <div className="sa-field">
            <label>Portfolio Visibility</label>
            <select
              className="sa-select"
              value={vis.profileVisibility}
              onChange={(e) => setVis((v) => ({ ...v, profileVisibility: e.target.value }))}
            >
              {VISIBILITY_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.value === 'PUBLIC' && !overview.consent.canPublishPublicPortfolio}
                >
                  {opt.label}{opt.value === 'PUBLIC' && !overview.consent.canPublishPublicPortfolio ? ' (Guardian Consent Required)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="sa-field">
            <label>Default Project Visibility</label>
            <select className="sa-select" value={vis.projectVisibility} onChange={(e) => setVis((v) => ({ ...v, projectVisibility: e.target.value }))}>
              {VISIBILITY_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </div>
          <div className="sa-field">
            <label>Achievement Visibility</label>
            <select className="sa-select" value={vis.achievementVisibility} onChange={(e) => setVis((v) => ({ ...v, achievementVisibility: e.target.value }))}>
              {VISIBILITY_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: 6 }}>Featured Skills ({featuredSkills.length})</label>
            <div className="tp-tag-row">
              {overview.skills.map((s) => {
                const active = featuredSkills.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`skf-chip-btn ${active ? 'active' : ''}`}
                    onClick={() => setFeaturedSkills((prev) => active ? prev.filter((x) => x !== s.id) : [...prev, s.id].slice(0, 12))}
                  >
                    {active ? '★ ' : ''}{s.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 700, display: 'block', marginBottom: 6 }}>Featured Projects ({featuredProjects.length})</label>
            <div className="tp-tag-row">
              {overview.projects.filter((p) => p.verificationStatus !== 'DRAFT').map((p) => {
                const active = featuredProjects.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`skf-chip-btn ${active ? 'active' : ''}`}
                    onClick={() => setFeaturedProjects((prev) => active ? prev.filter((x) => x !== p.id) : [...prev, p.id].slice(0, 12))}
                  >
                    {active ? '★ ' : ''}{p.title}
                  </button>
                );
              })}
            </div>
          </div>
          <div><button type="submit" className="btn btn-primary sa-btn-sm">Save Showcase & Visibility</button></div>
        </form>

        <div className="sa-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 className="sa-panel-title" style={{ margin: 0 }}>Safe Shareable Skillfolio</h3>
          <p style={{ fontSize: '0.83rem', color: '#B2C6C5', margin: 0 }}>
            Public links never expose private contact details, date of birth, admission number, guardian information, or private evidence files.
          </p>
          {shareUrl ? (
            <div className="tp-share-box">
              <code style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>{shareUrl}</code>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary sa-btn-sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(shareUrl);
                    onNotify('Skillfolio link copied', 'success');
                  }}
                >
                  Copy Link
                </button>
                <a href={shareUrl} target="_blank" rel="noreferrer" className="btn btn-primary sa-btn-sm">
                  Open Public View
                </a>
                <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void revokeShare()}>
                  Disable Sharing
                </button>
              </div>
            </div>
          ) : (
            <div>
              <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void generateShare()}>
                Generate Shareable Link
              </button>
            </div>
          )}

          <hr style={{ borderColor: 'rgba(55,110,111,0.35)', width: '100%' }} />
          <h4 style={{ margin: 0, fontSize: '0.96rem', color: '#F5F7F6' }}>Live Safe Portfolio Preview</h4>
          <div style={{ fontSize: '0.85rem', color: '#D7E5E5' }}>
            <strong>{overview.user.fullName || 'Student'}</strong> · {overview.school.name}
            {overview.profile.studentClass ? ` · Class ${overview.profile.studentClass}${overview.profile.section ? `-${overview.profile.section}` : ''}` : ''}
          </div>
          {overview.profile.bio && <p style={{ margin: 0, fontSize: '0.82rem', color: '#B2C6C5' }}>{overview.profile.bio}</p>}
          <div className="tp-tag-row">
            {overview.featuredSkills.map((s) => <span key={s.id} className="tp-tag">{s.name}</span>)}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#9CB6BA' }}>
            {overview.featuredProjects.length} featured project(s) · {overview.stats.verifiedAchievements} verified achievements · {overview.badges.length} badges
          </div>
        </div>
      </div>
    </div>
  );
}

export function VerificationHistoryTab({
  accessToken,
  entries,
  disputes,
  onNotify,
  onReload,
}: {
  accessToken: string;
  entries: HistoryEntry[];
  disputes: DisputeRow[];
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onReload: () => Promise<void>;
}) {
  const [disputeTarget, setDisputeTarget] = useState<HistoryEntry | null>(null);
  const [reason, setReason] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');

  async function submitDispute(e: FormEvent) {
    e.preventDefault();
    if (!disputeTarget) return;
    try {
      await apiRequest('/skillfolio/student/disputes', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          entityType: disputeTarget.recordType,
          entityId: disputeTarget.id,
          reason: reason.trim(),
          evidenceNote: evidenceNote.trim() || undefined,
        }),
      });
      setDisputeTarget(null);
      setReason('');
      setEvidenceNote('');
      onNotify('Verification dispute escalated to review authority', 'success');
      await onReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to submit dispute', 'error');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="sa-panel">
        <h3 className="sa-panel-title" style={{ margin: '0 0 10px' }}>Verification History ({entries.length})</h3>
        {entries.length === 0 ? (
          <EmptyState title="No verification history yet" description="When you submit skills, projects, certificates, or achievements for review, every reviewer decision appears here." />
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Record Title</th>
                  <th>Type</th>
                  <th>Submitted</th>
                  <th>Reviewer</th>
                  <th>Status</th>
                  <th>Review Date</th>
                  <th>Remarks</th>
                  <th>Dispute</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((row) => (
                  <tr key={`${row.recordType}-${row.id}`}>
                    <td><strong>{row.title}</strong></td>
                    <td>{row.recordType}</td>
                    <td>{formatDate(row.submittedAt)}</td>
                    <td>{row.reviewerName ? `${row.reviewerName} (${row.reviewerRole})` : row.reviewerRole || 'Pending Assignment'}</td>
                    <td><StatusBadge status={row.status} /></td>
                    <td>{row.reviewedAt ? formatDate(row.reviewedAt) : '—'}</td>
                    <td style={{ maxWidth: 260 }}>{row.remarks || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary sa-btn-sm"
                        onClick={() => { setDisputeTarget(row); setReason(''); setEvidenceNote(''); }}
                      >
                        Report / Dispute
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {disputes.length > 0 && (
        <div className="sa-panel">
          <h3 className="sa-panel-title" style={{ margin: '0 0 10px' }}>Raised Disputes ({disputes.length})</h3>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead><tr><th>Record</th><th>Type</th><th>Original Status</th><th>Dispute Status</th><th>Resolution Note</th></tr></thead>
              <tbody>
                {disputes.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.recordTitle}</strong><div style={{ fontSize: '0.74rem', color: '#9CB6BA' }}>{d.reason}</div></td>
                    <td>{d.entityType}</td>
                    <td><StatusBadge status={d.originalStatus} /></td>
                    <td><StatusBadge status={d.status} /></td>
                    <td>{d.resolutionNote || 'Awaiting review'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {disputeTarget && (
        <Modal title={`Report Verification Issue: ${disputeTarget.title}`} onClose={() => setDisputeTarget(null)}>
          <form onSubmit={(e) => void submitDispute(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#B2C6C5' }}>
              Record Type: {disputeTarget.recordType} · Current Status: {disputeTarget.status}
            </p>
            <div className="sa-field">
              <label>Reason for Dispute / Incorrect Information *</label>
              <textarea className="sa-textarea" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain clearly what is inaccurate or needs escalation..." />
            </div>
            <div className="sa-field">
              <label>Additional Evidence Notes (Optional)</label>
              <textarea className="sa-textarea" value={evidenceNote} onChange={(e) => setEvidenceNote(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary sa-btn-sm">Submit Escalation</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
