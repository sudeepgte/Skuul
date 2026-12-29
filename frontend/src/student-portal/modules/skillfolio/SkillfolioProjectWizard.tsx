import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../../../school-admin/api';
import { StatusBadge, formatDate } from '../../../school-admin/components/ui';
import {
  PROJECT_SOURCES,
  PROJECT_STAGES,
  VISIBILITY_OPTIONS,
  type ProjectRow,
  type SkillfolioOverviewPayload,
} from './skillfolio.types';

const WIZARD_STEPS = [
  { key: 'BASIC', num: 1, title: 'Basic Information', desc: 'Title, category, descriptions & thumbnail' },
  { key: 'DETAILS', num: 2, title: 'Project Details', desc: 'Timeline, team, problem, objective & outcome' },
  { key: 'SKILLS', num: 3, title: 'Skills & Technologies', desc: 'Skills used, tools & learning outcomes' },
  { key: 'MEDIA', num: 4, title: 'Evidence & Media', desc: 'Images, demo video, docs & repo links' },
  { key: 'ATTRIBUTION', num: 5, title: 'Attribution & Visibility', desc: 'Source activity, visibility & declaration' },
  { key: 'REVIEW', num: 6, title: 'Review & Submit', desc: 'Inspect complete summary and submit' },
] as const;

interface ProjectFormState {
  title: string;
  category: string;
  shortDescription: string;
  description: string;
  thumbnailFileId: string | null;
  projectStage: 'IDEA' | 'IN_PROGRESS' | 'COMPLETED' | 'PUBLISHED';
  startDate: string;
  completedAt: string;
  isTeamProject: boolean;
  teamMembersText: string;
  roleInProject: string;
  problemStatement: string;
  objective: string;
  methodology: string;
  outcome: string;
  skillsSelected: string[];
  customSkillsText: string;
  toolsText: string;
  relatedSubjectsText: string;
  learningOutcomesText: string;
  mediaFileIds: string[];
  demoFileIds: string[];
  docFileIds: string[];
  presentationFileIds: string[];
  videoUrl: string;
  externalUrl: string;
  githubUrl: string;
  projectSource: string;
  relatedActivityName: string;
  relatedEventId: string;
  relatedCompetitionId: string;
  sourceSocialPostId: string;
  visibility: string;
  declarationAccepted: boolean;
  isFeatured: boolean;
}

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function initialFormFromProject(
  project: ProjectRow | null,
  defaultCategory: string,
  defaultVisibility: string,
  knownSkillNames: Set<string>,
): ProjectFormState {
  if (!project) {
    return {
      title: '',
      category: defaultCategory,
      shortDescription: '',
      description: '',
      thumbnailFileId: null,
      projectStage: 'IN_PROGRESS',
      startDate: '',
      completedAt: '',
      isTeamProject: false,
      teamMembersText: '',
      roleInProject: '',
      problemStatement: '',
      objective: '',
      methodology: '',
      outcome: '',
      skillsSelected: [],
      customSkillsText: '',
      toolsText: '',
      relatedSubjectsText: '',
      learningOutcomesText: '',
      mediaFileIds: [],
      demoFileIds: [],
      docFileIds: [],
      presentationFileIds: [],
      videoUrl: '',
      externalUrl: '',
      githubUrl: '',
      projectSource: 'PERSONAL',
      relatedActivityName: '',
      relatedEventId: '',
      relatedCompetitionId: '',
      sourceSocialPostId: '',
      visibility: defaultVisibility,
      declarationAccepted: false,
      isFeatured: false,
    };
  }

  const selected = project.skillsUsed.filter((s) => knownSkillNames.has(s));
  const custom = project.skillsUsed.filter((s) => !knownSkillNames.has(s));

  return {
    title: project.title === 'Untitled Project Draft' ? '' : project.title,
    category: project.category || defaultCategory,
    shortDescription: project.shortDescription ?? '',
    description: project.description ?? '',
    thumbnailFileId: project.thumbnailFileId ?? null,
    projectStage: project.projectStage ?? 'COMPLETED',
    startDate: toDateInput(project.startDate),
    completedAt: toDateInput(project.completedAt),
    isTeamProject: Boolean(project.isTeamProject),
    teamMembersText: project.teamMembers.join(', '),
    roleInProject: project.roleInProject ?? '',
    problemStatement: project.problemStatement ?? '',
    objective: project.objective ?? '',
    methodology: project.methodology ?? '',
    outcome: project.outcome ?? '',
    skillsSelected: selected,
    customSkillsText: custom.join(', '),
    toolsText: project.toolsTechnologies.join(', '),
    relatedSubjectsText: project.relatedSubjects.join(', '),
    learningOutcomesText: project.learningOutcomes.join('\n'),
    mediaFileIds: project.mediaFileIds ?? [],
    demoFileIds: project.demoFileIds ?? [],
    docFileIds: project.docFileIds ?? [],
    presentationFileIds: project.presentationFileIds ?? [],
    videoUrl: project.videoUrl ?? '',
    externalUrl: project.externalUrl ?? '',
    githubUrl: project.githubUrl ?? '',
    projectSource: project.projectSource || 'PERSONAL',
    relatedActivityName: project.relatedActivityName ?? '',
    relatedEventId: project.relatedEventId ?? '',
    relatedCompetitionId: project.relatedCompetitionId ?? '',
    sourceSocialPostId: project.sourceSocialPostId ?? '',
    visibility: project.visibility || defaultVisibility,
    declarationAccepted: Boolean(project.declarationAccepted),
    isFeatured: Boolean(project.isFeatured),
  };
}

export function SkillfolioProjectWizard({
  accessToken,
  overview,
  initialProject,
  onNotify,
  onClose,
  onSaved,
}: {
  accessToken: string;
  overview: SkillfolioOverviewPayload;
  initialProject: ProjectRow | null;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const defaultCategory = overview.taxonomy.projectCategories[0]?.name || 'Technology';
  const knownSkillNames = useMemo(
    () => new Set(overview.skills.map((s) => s.name)),
    [overview.skills],
  );

  const [projectId, setProjectId] = useState<string | null>(initialProject?.id ?? null);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => {
    if (!initialProject) return new Set<number>();
    const done = new Set<number>();
    if (initialProject.title && initialProject.category && (initialProject.shortDescription || initialProject.description)) {
      done.add(0);
    }
    if (initialProject.objective || initialProject.outcome || initialProject.problemStatement) done.add(1);
    if (initialProject.skillsUsed.length > 0 || initialProject.toolsTechnologies.length > 0) done.add(2);
    if (initialProject.mediaFileIds.length > 0 || initialProject.docFileIds.length > 0 || initialProject.externalUrl || initialProject.githubUrl) done.add(3);
    if (initialProject.declarationAccepted) done.add(4);
    return done;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<'IDLE' | 'SAVING' | 'SAVED' | 'FAILED'>(
    initialProject ? 'SAVED' : 'IDLE',
  );
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(
    initialProject?.lastAutosavedAt ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const [form, setForm] = useState<ProjectFormState>(() =>
    initialFormFromProject(
      initialProject,
      defaultCategory,
      overview.profile.projectVisibility || 'SCHOOL',
      knownSkillNames,
    ),
  );

  const dirtyRef = useRef(false);
  const saveSeqRef = useRef(0);
  const inFlightCreateRef = useRef<Promise<string> | null>(null);
  const projectIdRef = useRef<string | null>(projectId);
  useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    if (!form.thumbnailFileId) {
      setThumbPreviewUrl(null);
      return;
    }
    fetch(`/api/v1/files/${form.thumbnailFileId}/view`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objUrl = URL.createObjectURL(blob);
        setThumbPreviewUrl(objUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [accessToken, form.thumbnailFileId]);

  const buildPayload = useCallback(
    (isDraft: boolean) => {
      const mergedSkills = Array.from(
        new Set([
          ...form.skillsSelected,
          ...form.customSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
        ]),
      );
      return {
        title: form.title.trim() || undefined,
        category: form.category,
        shortDescription: form.shortDescription.trim() || undefined,
        description: form.description.trim() || undefined,
        thumbnailFileId: form.thumbnailFileId || undefined,
        projectStage: form.projectStage,
        startDate: form.startDate || undefined,
        completedAt: form.completedAt || undefined,
        isTeamProject: form.isTeamProject,
        teamMembers: form.teamMembersText.split(',').map((x) => x.trim()).filter(Boolean),
        roleInProject: form.roleInProject.trim() || undefined,
        problemStatement: form.problemStatement.trim() || undefined,
        objective: form.objective.trim() || undefined,
        methodology: form.methodology.trim() || undefined,
        outcome: form.outcome.trim() || undefined,
        skillsUsed: mergedSkills,
        toolsTechnologies: form.toolsText.split(',').map((x) => x.trim()).filter(Boolean),
        relatedSubjects: form.relatedSubjectsText.split(',').map((x) => x.trim()).filter(Boolean),
        learningOutcomes: form.learningOutcomesText.split('\n').map((x) => x.trim()).filter(Boolean),
        mediaFileIds: form.mediaFileIds,
        demoFileIds: form.demoFileIds,
        docFileIds: form.docFileIds,
        presentationFileIds: form.presentationFileIds,
        videoUrl: form.videoUrl.trim() || undefined,
        externalUrl: form.externalUrl.trim() || undefined,
        githubUrl: form.githubUrl.trim() || undefined,
        projectSource: form.projectSource,
        relatedActivityName: form.relatedActivityName.trim() || undefined,
        relatedEventId: form.relatedEventId || undefined,
        relatedCompetitionId: form.relatedCompetitionId || undefined,
        sourceSocialPostId: form.sourceSocialPostId || undefined,
        visibility: form.visibility,
        declarationAccepted: form.declarationAccepted,
        isFeatured: form.isFeatured,
        isDraft,
      };
    },
    [form],
  );

  const persistDraft = useCallback(
    async (force = false): Promise<string | null> => {
      if (!force && !dirtyRef.current) return projectIdRef.current;
      // Avoid creating an empty draft until the user enters at least title or description or files
      const hasMeaningfulInput = Boolean(
        form.title.trim() ||
          form.shortDescription.trim() ||
          form.description.trim() ||
          form.thumbnailFileId ||
          form.mediaFileIds.length > 0 ||
          form.docFileIds.length > 0,
      );
      if (!projectIdRef.current && !hasMeaningfulInput && !force) {
        return null;
      }

      const seq = ++saveSeqRef.current;
      setSaveState('SAVING');
      try {
        let activeId = projectIdRef.current;
        if (!activeId) {
          if (inFlightCreateRef.current) {
            activeId = await inFlightCreateRef.current;
          } else {
            inFlightCreateRef.current = apiRequest<ProjectRow>(
              '/skillfolio/student/projects',
              accessToken,
              {
                method: 'POST',
                body: JSON.stringify(buildPayload(true)),
              },
            ).then((created) => {
              projectIdRef.current = created.id;
              setProjectId(created.id);
              const url = new URL(window.location.href);
              url.searchParams.set('projectDraftId', created.id);
              window.history.replaceState({}, '', url.toString());
              return created.id;
            });
            try {
              activeId = await inFlightCreateRef.current;
            } finally {
              inFlightCreateRef.current = null;
            }
          }
        } else {
          await apiRequest<ProjectRow>(`/skillfolio/student/projects/${activeId}`, accessToken, {
            method: 'PATCH',
            body: JSON.stringify(buildPayload(true)),
          });
        }

        if (seq === saveSeqRef.current) {
          dirtyRef.current = false;
          setSaveState('SAVED');
          setLastSavedTime(new Date().toISOString());
        }
        return activeId;
      } catch {
        if (seq === saveSeqRef.current) {
          setSaveState('FAILED');
        }
        return null;
      }
    },
    [accessToken, buildPayload, form],
  );

  // Debounced autosave every 1200ms after edits
  useEffect(() => {
    if (!dirtyRef.current) return;
    const timer = window.setTimeout(() => {
      void persistDraft(false);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [form, persistDraft]);

  function updateField<K extends keyof ProjectFormState>(key: K, value: ProjectFormState[K]) {
    dirtyRef.current = true;
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key as string]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as string];
        return next;
      });
    }
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.delete(stepIndex);
      return next;
    });
  }

  function validateStep(idx: number): Record<string, string> {
    const nextErrs: Record<string, string> = {};
    if (idx === 0) {
      if (!form.title.trim() || form.title.trim().length < 2) {
        nextErrs.title = 'Project title is required (minimum 2 characters).';
      }
      if (!form.category.trim()) {
        nextErrs.category = 'Please select a project category.';
      }
      if (!form.shortDescription.trim()) {
        nextErrs.shortDescription = 'Short description is required.';
      }
      if (!form.description.trim()) {
        nextErrs.description = 'Detailed project description is required.';
      }
    } else if (idx === 1) {
      if (form.startDate && form.completedAt && form.completedAt < form.startDate) {
        nextErrs.completedAt = 'Completion date cannot be before start date.';
      }
      if (form.isTeamProject && !form.teamMembersText.trim()) {
        nextErrs.teamMembersText = 'List team members for a team project.';
      }
    } else if (idx === 2) {
      const mergedSkills = [
        ...form.skillsSelected,
        ...form.customSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
      ];
      if (mergedSkills.length === 0 && !form.toolsText.trim()) {
        nextErrs.skillsSelected = 'Add at least one skill used or tool/technology.';
      }
    } else if (idx === 3) {
      const urlFields: (keyof ProjectFormState)[] = ['videoUrl', 'externalUrl', 'githubUrl'];
      for (const uf of urlFields) {
        const v = String(form[uf] ?? '').trim();
        if (v && !/^https?:\/\/.+/i.test(v)) {
          nextErrs[uf] = 'Enter a valid http:// or https:// URL.';
        }
      }
    } else if (idx === 4) {
      if (!form.declarationAccepted) {
        nextErrs.declarationAccepted = 'Confirm that this project represents your authentic work.';
      }
    }
    return nextErrs;
  }

  async function goNext() {
    const stepErrors = validateStep(stepIndex);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;

    const savedId = await persistDraft(true);
    if (!savedId) {
      onNotify('Unable to save current step. Please check your connection and try again.', 'error');
      return;
    }
    setCompletedSteps((prev) => new Set(prev).add(stepIndex));
    setStepIndex((s) => Math.min(WIZARD_STEPS.length - 1, s + 1));
  }

  async function jumpToStep(targetIdx: number) {
    if (dirtyRef.current) {
      await persistDraft(false);
    }
    setErrors({});
    setStepIndex(targetIdx);
  }

  async function handleFileUpload(
    files: FileList | null,
    fileCategory: string,
    targetKey: 'thumbnailFileId' | 'mediaFileIds' | 'demoFileIds' | 'docFileIds' | 'presentationFileIds',
  ) {
    if (!files || files.length === 0) return;
    setUploading(targetKey);
    try {
      const uploadedIds: string[] = [];
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('category', fileCategory);
        const saved = await apiRequest<{ id: string }>('/files/upload', accessToken, {
          method: 'POST',
          body: fd,
        });
        uploadedIds.push(saved.id);
      }
      if (targetKey === 'thumbnailFileId') {
        updateField('thumbnailFileId', uploadedIds[0] ?? null);
      } else {
        updateField(targetKey, [...(form[targetKey] as string[]), ...uploadedIds]);
      }
      onNotify('File uploaded securely to Skillfolio', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(null);
    }
  }

  async function handleManualDraftSave() {
    const id = await persistDraft(true);
    if (id) {
      onNotify('Project draft saved safely', 'success');
      await onSaved();
    } else {
      onNotify('Failed to save project draft', 'error');
    }
  }

  async function handleFinalAction(mode: 'SUBMIT_FOR_REVIEW' | 'PUBLISH_PORTFOLIO') {
    for (let i = 0; i < 5; i++) {
      const errs = validateStep(i);
      if (Object.keys(errs).length > 0) {
        setStepIndex(i);
        setErrors(errs);
        onNotify(`Please complete Step ${i + 1}: ${WIZARD_STEPS[i].title} before submitting.`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const id = await persistDraft(true);
      if (!id) throw new Error('Could not persist project before submission');
      await apiRequest(`/skillfolio/student/projects/${id}/submit`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      const url = new URL(window.location.href);
      url.searchParams.delete('projectDraftId');
      window.history.replaceState({}, '', url.toString());
      onNotify(
        mode === 'SUBMIT_FOR_REVIEW'
          ? 'Project submitted for verification review'
          : 'Project published to your Skillfolio',
        'success',
      );
      await onSaved();
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (dirtyRef.current) {
      await persistDraft(true);
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('projectDraftId');
    window.history.replaceState({}, '', url.toString());
    await onSaved();
    onClose();
  }

  const progressPct = Math.round((completedSteps.size / WIZARD_STEPS.length) * 100);
  const currentStep = WIZARD_STEPS[stepIndex];
  const mergedSkillsList = Array.from(
    new Set([
      ...form.skillsSelected,
      ...form.customSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
    ]),
  );

  return (
    <div className="skf-wizard-shell">
      <div className="skf-wizard-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => void handleCancel()}>
            ← Back to My Projects
          </button>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.22rem', color: '#F5F7F6' }}>
              {initialProject ? `Edit Project: ${initialProject.title}` : 'Create Structured Skillfolio Project'}
            </h2>
            <div style={{ fontSize: '0.78rem', color: '#B2C6C5' }}>
              Multi-step project workspace · Autosave enabled
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {initialProject && <StatusBadge status={initialProject.verificationStatus} />}
          <span className={`skf-save-pill ${saveState.toLowerCase()}`}>
            {saveState === 'SAVING'
              ? 'Saving...'
              : saveState === 'SAVED'
                ? `Saved${lastSavedTime ? ` · ${new Date(lastSavedTime).toLocaleTimeString()}` : ''}`
                : saveState === 'FAILED'
                  ? 'Save failed'
                  : 'New Draft'}
          </span>
        </div>
      </div>

      <div className="skf-wizard-grid">
        {/* LEFT STICKY NAVIGATION */}
        <aside className="skf-wizard-nav">
          <div className="skf-progress-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#D7E5E5' }}>
              <span>Wizard Progress</span>
              <strong>{progressPct}%</strong>
            </div>
            <div className="tp-bar-track">
              <div className="tp-bar-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <div style={{ fontSize: '0.72rem', color: '#9CB6BA', marginTop: 6 }}>
              {completedSteps.size} of {WIZARD_STEPS.length} sections validated
            </div>
          </div>

          <div className="skf-step-list">
            {WIZARD_STEPS.map((st, idx) => {
              const isCurrent = idx === stepIndex;
              const isDone = completedSteps.has(idx);
              const hasErr = isCurrent && Object.keys(errors).length > 0;
              return (
                <button
                  key={st.key}
                  type="button"
                  className={`skf-step-item ${isCurrent ? 'current' : ''} ${isDone ? 'completed' : ''} ${hasErr ? 'error' : ''}`}
                  onClick={() => void jumpToStep(idx)}
                >
                  <span className="skf-step-badge">{isDone ? '✓' : st.num}</span>
                  <span style={{ textAlign: 'left', minWidth: 0 }}>
                    <span className="skf-step-title">{st.title}</span>
                    <span className="skf-step-sub">{st.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* RIGHT FORM WORKSPACE */}
        <div className="skf-wizard-main">
          <div className="skf-wizard-head">
            <div style={{ fontSize: '0.76rem', color: '#DA7B93', fontWeight: 700, textTransform: 'uppercase' }}>
              Step {currentStep.num} of {WIZARD_STEPS.length}
            </div>
            <h3 style={{ margin: '2px 0 4px', fontSize: '1.18rem', color: '#F5F7F6' }}>{currentStep.title}</h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#B2C6C5' }}>{currentStep.desc}</p>
          </div>

          {stepIndex === 0 && (
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Project Title *</label>
                <input
                  className="sa-input"
                  value={form.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="e.g. Autonomous Solar Weather Rover"
                />
                {errors.title && <span className="skf-field-err">{errors.title}</span>}
              </div>
              <div className="sa-field">
                <label>Project Category *</label>
                <select
                  className="sa-select"
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                >
                  {overview.taxonomy.projectCategories.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
                {errors.category && <span className="skf-field-err">{errors.category}</span>}
              </div>
              <div className="sa-field">
                <label>Project Stage *</label>
                <select
                  className="sa-select"
                  value={form.projectStage}
                  onChange={(e) => updateField('projectStage', e.target.value as ProjectFormState['projectStage'])}
                >
                  {PROJECT_STAGES.map((st) => (
                    <option key={st.value} value={st.value}>{st.label}</option>
                  ))}
                </select>
              </div>
              <div className="sa-field">
                <label>Project Thumbnail (Optional)</label>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    onChange={(e) => void handleFileUpload(e.target.files, 'PROJECT_IMAGE', 'thumbnailFileId')}
                  />
                  {uploading === 'thumbnailFileId' && <span style={{ fontSize: '0.78rem', color: '#DA7B93' }}>Uploading...</span>}
                  {form.thumbnailFileId && (
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => updateField('thumbnailFileId', null)}>
                      Remove
                    </button>
                  )}
                </div>
                {thumbPreviewUrl && (
                  <img
                    src={thumbPreviewUrl}
                    alt="Thumbnail preview"
                    style={{ marginTop: 8, maxHeight: 140, borderRadius: 12, objectFit: 'cover', border: '1px solid rgba(218,123,147,0.3)' }}
                  />
                )}
              </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Short Summary * (max 400 characters)</label>
                <input
                  className="sa-input"
                  maxLength={400}
                  value={form.shortDescription}
                  onChange={(e) => updateField('shortDescription', e.target.value)}
                  placeholder="A concise two-line overview shown on your portfolio cards"
                />
                {errors.shortDescription && <span className="skf-field-err">{errors.shortDescription}</span>}
              </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Detailed Description *</label>
                <textarea
                  className="sa-textarea"
                  rows={4}
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder="Describe how the project works, what you built, and what makes it meaningful."
                />
                {errors.description && <span className="skf-field-err">{errors.description}</span>}
              </div>
            </div>
          )}

          {stepIndex === 1 && (
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Start Date</label>
                <input type="date" className="sa-input" value={form.startDate} onChange={(e) => updateField('startDate', e.target.value)} />
              </div>
              <div className="sa-field">
                <label>Completion Date</label>
                <input type="date" className="sa-input" value={form.completedAt} onChange={(e) => updateField('completedAt', e.target.value)} />
                {errors.completedAt && <span className="skf-field-err">{errors.completedAt}</span>}
              </div>
              <div className="sa-field">
                <label>Collaboration Format</label>
                <select
                  className="sa-select"
                  value={form.isTeamProject ? 'TEAM' : 'INDIVIDUAL'}
                  onChange={(e) => updateField('isTeamProject', e.target.value === 'TEAM')}
                >
                  <option value="INDIVIDUAL">Individual Project</option>
                  <option value="TEAM">Team / Collaborative Project</option>
                </select>
              </div>
              <div className="sa-field">
                <label>Your Role in the Project</label>
                <input
                  className="sa-input"
                  value={form.roleInProject}
                  onChange={(e) => updateField('roleInProject', e.target.value)}
                  placeholder="e.g. Lead Embedded Developer"
                />
              </div>
              {form.isTeamProject && (
                <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Team Members * (comma-separated)</label>
                  <input
                    className="sa-input"
                    value={form.teamMembersText}
                    onChange={(e) => updateField('teamMembersText', e.target.value)}
                    placeholder="e.g. Riya Patel, Arjun Nair"
                  />
                  {errors.teamMembersText && <span className="skf-field-err">{errors.teamMembersText}</span>}
                </div>
              )}
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Problem Statement</label>
                <textarea className="sa-textarea" rows={2} value={form.problemStatement} onChange={(e) => updateField('problemStatement', e.target.value)} />
              </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Project Objective</label>
                <textarea className="sa-textarea" rows={2} value={form.objective} onChange={(e) => updateField('objective', e.target.value)} />
              </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Methodology / Approach</label>
                <textarea className="sa-textarea" rows={2} value={form.methodology} onChange={(e) => updateField('methodology', e.target.value)} />
              </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Outcome / Result</label>
                <textarea className="sa-textarea" rows={2} value={form.outcome} onChange={(e) => updateField('outcome', e.target.value)} />
              </div>
            </div>
          )}

          {stepIndex === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ fontSize: '0.84rem', fontWeight: 700, display: 'block', marginBottom: 8 }}>
                  Select Existing Skillfolio Skills
                </label>
                <div className="tp-tag-row">
                  {overview.skills.map((s) => {
                    const selected = form.skillsSelected.includes(s.name);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={`skf-chip-btn ${selected ? 'active' : ''}`}
                        onClick={() =>
                          updateField(
                            'skillsSelected',
                            selected
                              ? form.skillsSelected.filter((x) => x !== s.name)
                              : [...form.skillsSelected, s.name],
                          )
                        }
                      >
                        {selected ? '✓ ' : '+ '}
                        {s.name}
                      </button>
                    );
                  })}
                </div>
                {errors.skillsSelected && <span className="skf-field-err">{errors.skillsSelected}</span>}
              </div>

              <div className="sa-form-grid">
                <div className="sa-field">
                  <label>Additional Skills Used (comma-separated)</label>
                  <input
                    className="sa-input"
                    value={form.customSkillsText}
                    onChange={(e) => updateField('customSkillsText', e.target.value)}
                    placeholder="e.g. Circuit Design, Data Visualization"
                  />
                </div>
                <div className="sa-field">
                  <label>Tools & Technologies (comma-separated)</label>
                  <input
                    className="sa-input"
                    value={form.toolsText}
                    onChange={(e) => updateField('toolsText', e.target.value)}
                    placeholder="e.g. Arduino, React, Python, CAD"
                  />
                </div>
                <div className="sa-field">
                  <label>Related Subjects (comma-separated)</label>
                  <input
                    className="sa-input"
                    value={form.relatedSubjectsText}
                    onChange={(e) => updateField('relatedSubjectsText', e.target.value)}
                    placeholder="e.g. Physics, Computer Science"
                  />
                </div>
                <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Learning Outcomes (one per line)</label>
                  <textarea
                    className="sa-textarea"
                    rows={3}
                    value={form.learningOutcomesText}
                    onChange={(e) => updateField('learningOutcomesText', e.target.value)}
                    placeholder="What new concepts or capabilities did this project build?"
                  />
                </div>
              </div>
            </div>
          )}

          {stepIndex === 3 && (
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Project Images ({form.mediaFileIds.length} uploaded)</label>
                <input
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) => void handleFileUpload(e.target.files, 'PROJECT_IMAGE', 'mediaFileIds')}
                />
              </div>
              <div className="sa-field">
                <label>Demonstration Video File ({form.demoFileIds.length} uploaded)</label>
                <input
                  type="file"
                  accept=".mp4,.webm"
                  onChange={(e) => void handleFileUpload(e.target.files, 'PROJECT_VIDEO', 'demoFileIds')}
                />
              </div>
              <div className="sa-field">
                <label>Project Report / PDF Document ({form.docFileIds.length} uploaded)</label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.txt"
                  onChange={(e) => void handleFileUpload(e.target.files, 'PROJECT_DOCUMENT', 'docFileIds')}
                />
              </div>
              <div className="sa-field">
                <label>Presentation Deck ({form.presentationFileIds.length} uploaded)</label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.ppt,.pptx"
                  onChange={(e) => void handleFileUpload(e.target.files, 'PROJECT_DOCUMENT', 'presentationFileIds')}
                />
              </div>
              <div className="sa-field">
                <label>Source Code Repository URL</label>
                <input
                  className="sa-input"
                  value={form.githubUrl}
                  onChange={(e) => updateField('githubUrl', e.target.value)}
                  placeholder="https://github.com/..."
                />
                {errors.githubUrl && <span className="skf-field-err">{errors.githubUrl}</span>}
              </div>
              <div className="sa-field">
                <label>Live Project URL</label>
                <input
                  className="sa-input"
                  value={form.externalUrl}
                  onChange={(e) => updateField('externalUrl', e.target.value)}
                  placeholder="https://..."
                />
                {errors.externalUrl && <span className="skf-field-err">{errors.externalUrl}</span>}
              </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label>Demo Video Link (Optional external video URL)</label>
                <input
                  className="sa-input"
                  value={form.videoUrl}
                  onChange={(e) => updateField('videoUrl', e.target.value)}
                  placeholder="https://..."
                />
                {errors.videoUrl && <span className="skf-field-err">{errors.videoUrl}</span>}
              </div>
            </div>
          )}

          {stepIndex === 4 && (
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>Project Origin / Source *</label>
                <select
                  className="sa-select"
                  value={form.projectSource}
                  onChange={(e) => updateField('projectSource', e.target.value)}
                >
                  {PROJECT_SOURCES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div className="sa-field">
                <label>Related Activity Name</label>
                <input
                  className="sa-input"
                  value={form.relatedActivityName}
                  onChange={(e) => updateField('relatedActivityName', e.target.value)}
                  placeholder="e.g. Grade 10 Robotics Unit or Science Club"
                />
              </div>
              <div className="sa-field">
                <label>Related School Event (Optional)</label>
                <select
                  className="sa-select"
                  value={form.relatedEventId}
                  onChange={(e) => updateField('relatedEventId', e.target.value)}
                >
                  <option value="">None</option>
                  {overview.linkableSources.events.map((ev) => (
                    <option key={ev.id} value={ev.id}>{ev.name}</option>
                  ))}
                </select>
              </div>
              <div className="sa-field">
                <label>Related Competition (Optional)</label>
                <select
                  className="sa-select"
                  value={form.relatedCompetitionId}
                  onChange={(e) => updateField('relatedCompetitionId', e.target.value)}
                >
                  <option value="">None</option>
                  {overview.linkableSources.competitions.map((comp) => (
                    <option key={comp.id} value={comp.id}>{comp.name}</option>
                  ))}
                </select>
              </div>
              <div className="sa-field">
                <label>Portfolio Visibility *</label>
                <select
                  className="sa-select"
                  value={form.visibility}
                  onChange={(e) => updateField('visibility', e.target.value)}
                >
                  {VISIBILITY_OPTIONS.map((v) => (
                    <option key={v.value} value={v.value}>{v.label}</option>
                  ))}
                </select>
              </div>
              <div className="sa-field">
                <label>Featured Project</label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.84rem', marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => updateField('isFeatured', e.target.checked)}
                  />
                  Highlight in Overview Featured Projects
                </label>
              </div>
              <div className="sa-field" style={{ gridColumn: '1 / -1' }}>
                <label className="skf-declaration-box">
                  <input
                    type="checkbox"
                    checked={form.declarationAccepted}
                    onChange={(e) => updateField('declarationAccepted', e.target.checked)}
                  />
                  <span>
                    <strong>Student Declaration *:</strong> I confirm that this project is my genuine work (or my stated role in the team) and that attached evidence accurately reflects what was built.
                  </span>
                </label>
                {errors.declarationAccepted && <span className="skf-field-err">{errors.declarationAccepted}</span>}
              </div>
            </div>
          )}

          {stepIndex === 5 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="skf-review-grid">
                <div className="tp-card">
                  <div className="tp-card-head">
                    <strong>1. Basic Information</strong>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setStepIndex(0)}>Edit</button>
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#F5F7F6' }}>{form.title || 'Missing title'}</div>
                  <div style={{ fontSize: '0.8rem', color: '#B2C6C5' }}>{form.category} · Stage: {form.projectStage}</div>
                  <div style={{ fontSize: '0.83rem', color: '#D7E5E5' }}>{form.shortDescription || form.description || '—'}</div>
                </div>
                <div className="tp-card">
                  <div className="tp-card-head">
                    <strong>2. Details & Timeline</strong>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setStepIndex(1)}>Edit</button>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#D7E5E5' }}>
                    {form.startDate ? formatDate(form.startDate) : 'No start'} → {form.completedAt ? formatDate(form.completedAt) : 'Ongoing'}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#B2C6C5' }}>
                    {form.isTeamProject ? `Team (${form.teamMembersText || 'unspecified'})` : 'Individual Project'}
                    {form.roleInProject ? ` · Role: ${form.roleInProject}` : ''}
                  </div>
                  {form.outcome && <div style={{ fontSize: '0.8rem', color: '#D7E5E5' }}>Outcome: {form.outcome}</div>}
                </div>
                <div className="tp-card">
                  <div className="tp-card-head">
                    <strong>3. Skills & Tools</strong>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setStepIndex(2)}>Edit</button>
                  </div>
                  <div className="tp-tag-row">
                    {mergedSkillsList.map((s) => <span key={s} className="tp-tag">{s}</span>)}
                    {form.toolsText.split(',').map((t) => t.trim()).filter(Boolean).map((t) => <span key={t} className="tp-tag">{t}</span>)}
                  </div>
                </div>
                <div className="tp-card">
                  <div className="tp-card-head">
                    <strong>4 & 5. Evidence, Source & Visibility</strong>
                    <button type="button" className="btn btn-secondary sa-btn-sm" onClick={() => setStepIndex(3)}>Edit</button>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#D7E5E5' }}>
                    Source: {form.projectSource} · Visibility: {form.visibility}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#B2C6C5' }}>
                    Attachments: {form.mediaFileIds.length} images, {form.demoFileIds.length} demos, {form.docFileIds.length + form.presentationFileIds.length} docs
                  </div>
                </div>
              </div>

              {showPreview && (
                <div className="tp-hero" style={{ borderStyle: 'dashed' }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#DA7B93', textTransform: 'uppercase', fontWeight: 700 }}>Portfolio Preview</div>
                    <h4 style={{ margin: '4px 0', fontSize: '1.1rem' }}>{form.title || 'Project Preview'}</h4>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#D7E5E5' }}>{form.description || form.shortDescription}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="skf-wizard-footer">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {stepIndex > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary sa-btn-sm"
                  onClick={() => void jumpToStep(stepIndex - 1)}
                >
                  ← Previous
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary sa-btn-sm"
                onClick={() => void handleManualDraftSave()}
              >
                Save Draft
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {stepIndex < WIZARD_STEPS.length - 1 ? (
                <button type="button" className="btn btn-primary sa-btn-sm" onClick={() => void goNext()}>
                  Next →
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    onClick={() => setShowPreview((v) => !v)}
                  >
                    {showPreview ? 'Hide Preview' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary sa-btn-sm"
                    disabled={submitting}
                    onClick={() => void handleFinalAction('PUBLISH_PORTFOLIO')}
                  >
                    Publish to Portfolio
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary sa-btn-sm"
                    disabled={submitting}
                    onClick={() => void handleFinalAction('SUBMIT_FOR_REVIEW')}
                  >
                    {submitting ? 'Submitting...' : 'Submit for Review'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
