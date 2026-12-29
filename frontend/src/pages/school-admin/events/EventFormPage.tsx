import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSchoolAdminContext } from '../../../layouts/SchoolAdminLayout';
import { ApiError, apiFetchBlobUrl, apiRequest } from '../../../school-admin/api';
import { Modal, StatusBadge, formatDate } from '../../../school-admin/components/ui';
import './event-form.css';

interface EventCategoryItem {
  id: string;
  name: string;
  slug: string;
  schoolId: string | null;
  isDefault: boolean;
}

interface SchoolDirectoryItem {
  id: string;
  name: string;
  code: string;
  city: string | null;
}

interface FormConfigResponse {
  requireApproval: boolean;
  school: {
    id: string;
    name: string;
    code: string;
    city?: string | null;
    state?: string | null;
    country?: string | null;
  };
  categories: EventCategoryItem[];
}

interface EventFormState {
  name: string;
  category: string;
  description: string;
  bannerFileId: string | null;
  attachmentFileId: string | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  venueType: 'PHYSICAL' | 'ONLINE' | 'HYBRID';
  venue: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
  meetingPlatform: string;
  onlineLink: string;
  joiningInstructions: string;
  eligibleParticipants: string;
  gradeEligibility: string;
  maxParticipants: string;
  registrationRequired: boolean;
  approvalMode: 'MANUAL' | 'AUTOMATIC';
  allowWaitlist: boolean;
  instructions: string;
  visibility: 'SCHOOL_ONLY' | 'INTER_SCHOOL' | 'WIDER_AUDIENCE';
  invitedSchoolIds: string[];
  contactPerson: string;
  contactDesignation: string;
  contactEmail: string;
  contactPhone: string;
}

function createEmptyForm(): EventFormState {
  return {
    name: '',
    category: 'School Events',
    description: '',
    bannerFileId: null,
    attachmentFileId: null,
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    registrationDeadline: '',
    venueType: 'PHYSICAL',
    venue: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    pinCode: '',
    country: 'India',
    meetingPlatform: '',
    onlineLink: '',
    joiningInstructions: '',
    eligibleParticipants: 'Students',
    gradeEligibility: '',
    maxParticipants: '',
    registrationRequired: true,
    approvalMode: 'MANUAL',
    allowWaitlist: false,
    instructions: '',
    visibility: 'SCHOOL_ONLY',
    invitedSchoolIds: [],
    contactPerson: '',
    contactDesignation: '',
    contactEmail: '',
    contactPhone: '',
  };
}

const STEPS = [
  { key: 'basic', title: 'Basic Information', shortTitle: 'Basic Info', subtitle: 'Event title, category, description & banner' },
  { key: 'datetime', title: 'Date & Time', shortTitle: 'Date & Time', subtitle: 'Schedule dates, times & registration cutoff' },
  { key: 'venue', title: 'Venue & Mode', shortTitle: 'Venue & Mode', subtitle: 'Physical location, online link or hybrid setup' },
  { key: 'participants', title: 'Participants', shortTitle: 'Participants', subtitle: 'Eligibility, grades, capacity & registration' },
  { key: 'visibility', title: 'Visibility & Invitations', shortTitle: 'Visibility', subtitle: 'Audience scope & inter-school invitations' },
  { key: 'contact', title: 'Contact Information', shortTitle: 'Contact', subtitle: 'Coordinator details for participants' },
  { key: 'review', title: 'Attachments & Review', shortTitle: 'Review', subtitle: 'Supporting documents, summary & publish' },
] as const;

const FIELD_TO_STEP: Record<keyof EventFormState, number> = {
  name: 0,
  category: 0,
  description: 0,
  bannerFileId: 0,
  startDate: 1,
  endDate: 1,
  startTime: 1,
  endTime: 1,
  registrationDeadline: 1,
  venueType: 2,
  venue: 2,
  addressLine1: 2,
  addressLine2: 2,
  city: 2,
  state: 2,
  pinCode: 2,
  country: 2,
  meetingPlatform: 2,
  onlineLink: 2,
  joiningInstructions: 2,
  eligibleParticipants: 3,
  gradeEligibility: 3,
  maxParticipants: 3,
  registrationRequired: 3,
  approvalMode: 3,
  allowWaitlist: 3,
  instructions: 3,
  visibility: 4,
  invitedSchoolIds: 4,
  contactPerson: 5,
  contactDesignation: 5,
  contactEmail: 5,
  contactPhone: 5,
  attachmentFileId: 6,
};

function StepIcon({ stepIndex }: { stepIndex: number }) {
  const props = { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (stepIndex) {
    case 0:
      return <svg {...props}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>;
    case 1:
      return <svg {...props}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>;
    case 2:
      return <svg {...props}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>;
    case 3:
      return <svg {...props}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case 4:
      return <svg {...props}><circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>;
    case 5:
      return <svg {...props}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>;
    default:
      return <svg {...props}><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>;
  }
}

function validateStep(stepIndex: number, f: EventFormState): Record<string, string> {
  const errs: Record<string, string> = {};
  if (stepIndex === 0) {
    if (!f.name.trim()) errs.name = 'Event Name is required.';
    if (!f.category.trim()) errs.category = 'Event Category is required.';
    if (!f.description.trim()) errs.description = 'Description is required.';
  } else if (stepIndex === 1) {
    if (!f.startDate) errs.startDate = 'Start Date is required.';
    if (!f.endDate) errs.endDate = 'End Date is required.';
    if (f.startDate && f.endDate && new Date(f.endDate) < new Date(f.startDate)) {
      errs.endDate = 'End Date must not be before Start Date.';
    }
    if (
      f.startDate &&
      f.endDate &&
      f.startDate === f.endDate &&
      f.startTime &&
      f.endTime &&
      f.endTime <= f.startTime
    ) {
      errs.endTime = 'End Time must be after Start Time for a single-day event.';
    }
    if (f.registrationDeadline && f.startDate && f.registrationDeadline > f.startDate) {
      errs.registrationDeadline = 'Registration Deadline must not be after the event starts.';
    }
  } else if (stepIndex === 2) {
    if (f.venueType === 'PHYSICAL' || f.venueType === 'HYBRID') {
      if (!f.venue.trim()) errs.venue = 'Venue Name is required.';
      if (!f.addressLine1.trim()) errs.addressLine1 = 'Address Line 1 is required.';
      if (!f.city.trim()) errs.city = 'City is required.';
      if (!f.country.trim()) errs.country = 'Country is required.';
    }
    if (f.venueType === 'ONLINE' || f.venueType === 'HYBRID') {
      if (!f.onlineLink.trim()) {
        errs.onlineLink = 'Meeting URL is required.';
      } else {
        try {
          const u = new URL(f.onlineLink.trim());
          if (!['http:', 'https:'].includes(u.protocol)) throw new Error('protocol');
        } catch {
          errs.onlineLink = 'Enter a valid URL starting with http:// or https://';
        }
      }
    }
  } else if (stepIndex === 3) {
    if (!f.eligibleParticipants.trim()) {
      errs.eligibleParticipants = 'Select eligible participants.';
    }
    if (f.maxParticipants.trim()) {
      const n = Number(f.maxParticipants);
      if (!Number.isInteger(n) || n < 1) {
        errs.maxParticipants = 'Maximum participants must be a positive whole number.';
      }
    }
  } else if (stepIndex === 4) {
    if (f.visibility === 'INTER_SCHOOL' && f.invitedSchoolIds.length === 0) {
      errs.invitedSchoolIds = 'Select at least one school to invite for an Inter-School event.';
    }
  } else if (stepIndex === 5) {
    if (f.contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.contactEmail.trim())) {
      errs.contactEmail = 'Enter a valid email address.';
    }
    if (
      f.contactPhone.trim() &&
      !/^[+\d][\d\s\-()]{6,25}$/.test(f.contactPhone.trim())
    ) {
      errs.contactPhone = 'Enter a valid mobile number.';
    }
  }
  return errs;
}

export function EventFormPage() {
  const { eventId: routeEventId } = useParams<{ eventId?: string }>();
  const { accessToken, notify } = useSchoolAdminContext();
  const navigate = useNavigate();

  const [activeEventId, setActiveEventId] = useState<string | null>(routeEventId ?? null);
  const activeEventIdRef = useRef<string | null>(routeEventId ?? null);

  const [form, setForm] = useState<EventFormState>(() => createEmptyForm());
  const formRef = useRef<EventFormState>(form);
  formRef.current = form;

  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => new Set());
  const [stepErrors, setStepErrors] = useState<Record<number, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const [eventStatus, setEventStatus] = useState<string>('DRAFT');
  const [approvalRemarks, setApprovalRemarks] = useState<string | null>(null);
  const [config, setConfig] = useState<FormConfigResponse | null>(null);
  const [schoolsDir, setSchoolsDir] = useState<SchoolDirectoryItem[]>([]);
  const [invitedStatuses, setInvitedStatuses] = useState<Record<string, string>>({});
  const [schoolSearch, setSchoolSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Custom category inline state
  const [showCustomCat, setShowCustomCat] = useState(false);
  const [customCatName, setCustomCatName] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Banner & attachment state
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);

  // Autosave state with sequence protection against stale responses
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const dirtyRef = useRef(false);
  const savingInFlightRef = useRef(false);
  const pendingAutosaveRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const autosaveSeqRef = useRef(0);
  const initializedRef = useRef(false);

  // Modals & submit
  const [submitting, setSubmitting] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Reset cleanly when route switches between /create and /:eventId/edit
  useEffect(() => {
    if (routeEventId && activeEventIdRef.current === routeEventId && initializedRef.current) {
      return;
    }
    initializedRef.current = false;
    dirtyRef.current = false;
    setHasUnsavedChanges(false);
    setCurrentStep(0);
    setCompletedSteps(new Set());
    setStepErrors({});
    setFieldErrors({});
    setFormError(null);
    setSaveState('idle');
    setLastSavedAt(null);
    setShowCustomCat(false);
    setCustomCatName('');
    setAttachmentName(null);

    if (!routeEventId) {
      activeEventIdRef.current = null;
      setActiveEventId(null);
      setEventStatus('DRAFT');
      setApprovalRemarks(null);
      setInvitedStatuses({});
      setForm(createEmptyForm());
    } else {
      activeEventIdRef.current = routeEventId;
      setActiveEventId(routeEventId);
    }
  }, [routeEventId]);

  // Warn on browser tab close / refresh if unsaved edits exist
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current || savingInFlightRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Load config, schools directory, and existing event if editing
  useEffect(() => {
    if (routeEventId && activeEventIdRef.current === routeEventId && initializedRef.current) {
      return;
    }
    let cancelled = false;
    async function loadAll() {
      try {
        setLoading(true);
        const [cfgRes, dirRes] = await Promise.all([
          apiRequest<FormConfigResponse>('/school-admin/events/form-config', accessToken),
          apiRequest<{ schools: SchoolDirectoryItem[] }>(
            '/school-admin/events/schools-directory',
            accessToken,
          ),
        ]);
        if (cancelled) return;
        setConfig(cfgRes);
        setSchoolsDir(dirRes.schools);

        if (routeEventId) {
          const ev = await apiRequest<
            Record<string, unknown> & {
              invitations?: { invitedSchoolId: string; status: string }[];
            }
          >(`/school-admin/events/${routeEventId}`, accessToken);
          if (cancelled) return;

          const invIds = (ev.invitations ?? []).map((i) => i.invitedSchoolId);
          const invMap: Record<string, string> = {};
          for (const i of ev.invitations ?? []) {
            invMap[i.invitedSchoolId] = i.status;
          }
          const evStatus = String(ev.status ?? 'DRAFT');
          const createdDay = ev.createdAt ? String(ev.createdAt).slice(0, 10) : '';
          const rawStart = ev.startDate ? String(ev.startDate).slice(0, 10) : '';
          const rawEnd = ev.endDate ? String(ev.endDate).slice(0, 10) : '';

          // Recover which steps the user had actually completed for this draft (if stored)
          let savedSteps: number[] | null = null;
          try {
            const raw = sessionStorage.getItem(`ef_completed_${routeEventId}`);
            if (raw) savedSteps = JSON.parse(raw) as number[];
          } catch {
            savedSteps = null;
          }

          const step2WasCompleted =
            evStatus !== 'DRAFT' || (savedSteps ? savedSteps.includes(1) : false);
          const isPlaceholderDate =
            evStatus === 'DRAFT' &&
            !step2WasCompleted &&
            rawStart === createdDay &&
            rawEnd === createdDay;

          setInvitedStatuses(invMap);
          setEventStatus(evStatus);
          setApprovalRemarks((ev.approvalRemarks as string) ?? null);
          const loadedForm: EventFormState = {
            name: String(ev.name ?? '') === 'Untitled Event' ? '' : String(ev.name ?? ''),
            category: String(ev.category ?? 'School Events'),
            description: String(ev.description ?? ''),
            bannerFileId: (ev.bannerFileId as string) ?? null,
            attachmentFileId: (ev.attachmentFileId as string) ?? null,
            startDate: isPlaceholderDate ? '' : rawStart,
            endDate: isPlaceholderDate ? '' : rawEnd,
            startTime: String(ev.startTime ?? ''),
            endTime: String(ev.endTime ?? ''),
            registrationDeadline: ev.registrationDeadline
              ? String(ev.registrationDeadline).slice(0, 10)
              : '',
            venueType: (ev.venueType as 'PHYSICAL' | 'ONLINE' | 'HYBRID') ?? 'PHYSICAL',
            venue: String(ev.venue ?? ''),
            addressLine1: String(ev.addressLine1 ?? ''),
            addressLine2: String(ev.addressLine2 ?? ''),
            city: String(ev.city ?? ''),
            state: String(ev.state ?? ''),
            pinCode: String(ev.pinCode ?? ''),
            country: String(ev.country ?? 'India'),
            meetingPlatform: String(ev.meetingPlatform ?? ''),
            onlineLink: String(ev.onlineLink ?? ''),
            joiningInstructions: String(ev.joiningInstructions ?? ''),
            eligibleParticipants: String(ev.eligibleParticipants ?? 'Students'),
            gradeEligibility: String(ev.gradeEligibility ?? ''),
            maxParticipants: ev.maxParticipants != null ? String(ev.maxParticipants) : '',
            registrationRequired:
              typeof ev.registrationRequired === 'boolean' ? ev.registrationRequired : true,
            approvalMode: (ev.approvalMode as 'MANUAL' | 'AUTOMATIC') ?? 'MANUAL',
            allowWaitlist: Boolean(ev.allowWaitlist),
            instructions: String(ev.instructions ?? ''),
            visibility:
              (ev.visibility as 'SCHOOL_ONLY' | 'INTER_SCHOOL' | 'WIDER_AUDIENCE') ?? 'SCHOOL_ONLY',
            invitedSchoolIds: invIds,
            contactPerson: String(ev.contactPerson ?? ''),
            contactDesignation: String(ev.contactDesignation ?? ''),
            contactEmail: String(ev.contactEmail ?? ''),
            contactPhone: String(ev.contactPhone ?? ''),
          };
          setForm(loadedForm);

          // Mark only steps that are actually valid AND were completed (or non-draft)
          const initialCompleted = new Set<number>();
          for (let s = 0; s <= 5; s++) {
            if (evStatus === 'DRAFT' && savedSteps && !savedSteps.includes(s)) continue;
            if (evStatus === 'DRAFT' && !savedSteps && s !== 0) continue;
            const errs = validateStep(s, loadedForm);
            if (Object.keys(errs).length === 0) {
              initialCompleted.add(s);
            }
          }
          setCompletedSteps(initialCompleted);

          if (ev.attachmentFileId) {
            setAttachmentName('Supporting Attachment Uploaded');
          }
        }
        initializedRef.current = true;
      } catch (err) {
        if (!cancelled) {
          notify(err instanceof Error ? err.message : 'Failed to load event form', 'error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [accessToken, notify, routeEventId]);

  // Load banner preview when bannerFileId changes
  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    if (!form.bannerFileId) {
      setBannerPreviewUrl(null);
      return;
    }
    apiFetchBlobUrl(`/files/${form.bannerFileId}/view`, accessToken)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setBannerPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) setBannerPreviewUrl(null);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accessToken, form.bannerFileId]);

  const buildPayload = useCallback((f: EventFormState) => {
    return {
      name: f.name.trim() || undefined,
      category: f.category.trim() || undefined,
      description: f.description.trim() || undefined,
      bannerFileId: f.bannerFileId,
      attachmentFileId: f.attachmentFileId,
      startDate: f.startDate || undefined,
      endDate: f.endDate || undefined,
      startTime: f.startTime || undefined,
      endTime: f.endTime || undefined,
      registrationDeadline: f.registrationDeadline || null,
      venueType: f.venueType,
      venue: f.venue.trim() || undefined,
      addressLine1: f.addressLine1.trim() || undefined,
      addressLine2: f.addressLine2.trim() || undefined,
      city: f.city.trim() || undefined,
      state: f.state.trim() || undefined,
      pinCode: f.pinCode.trim() || undefined,
      country: f.country.trim() || undefined,
      meetingPlatform: f.meetingPlatform.trim() || undefined,
      onlineLink: f.venueType !== 'PHYSICAL' ? f.onlineLink.trim() || undefined : undefined,
      joiningInstructions: f.joiningInstructions.trim() || undefined,
      eligibleParticipants: f.eligibleParticipants || undefined,
      gradeEligibility: f.gradeEligibility.trim() || undefined,
      maxParticipants: f.maxParticipants ? Number(f.maxParticipants) : null,
      registrationRequired: f.registrationRequired,
      approvalMode: f.approvalMode,
      allowWaitlist: f.allowWaitlist,
      instructions: f.instructions.trim() || undefined,
      visibility: f.visibility,
      invitedSchoolIds: f.visibility === 'INTER_SCHOOL' ? f.invitedSchoolIds : undefined,
      contactPerson: f.contactPerson.trim() || undefined,
      contactDesignation: f.contactDesignation.trim() || undefined,
      contactEmail: f.contactEmail.trim() || undefined,
      contactPhone: f.contactPhone.trim() || undefined,
    };
  }, []);

  const performAutosave = useCallback(async (): Promise<boolean> => {
    if (!initializedRef.current) return false;
    if (eventStatus !== 'DRAFT' && eventStatus !== 'REJECTED') return true;
    if (savingInFlightRef.current) {
      pendingAutosaveRef.current = true;
      return true;
    }

    savingInFlightRef.current = true;
    const mySeq = autosaveSeqRef.current;
    dirtyRef.current = false;
    setSaveState('saving');

    try {
      const payload = buildPayload(formRef.current);
      const currentId = activeEventIdRef.current;
      const saved = currentId
        ? await apiRequest<{ id: string }>(`/school-admin/events/${currentId}/draft`, accessToken, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ id: string }>('/school-admin/events/draft', accessToken, {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (!currentId && saved.id) {
        activeEventIdRef.current = saved.id;
        setActiveEventId(saved.id);
        // Update browser URL without unmounting/remounting the wizard component
        window.history.replaceState(null, '', `/school-admin/events/${saved.id}/edit`);
      }

      // Only mark clean if no newer edits occurred while request was in flight
      if (mySeq === autosaveSeqRef.current) {
        setSaveState('saved');
        setLastSavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        );
        setHasUnsavedChanges(false);
      }
      return true;
    } catch {
      dirtyRef.current = true;
      setSaveState('error');
      return false;
    } finally {
      savingInFlightRef.current = false;
      if (pendingAutosaveRef.current) {
        pendingAutosaveRef.current = false;
        void performAutosave();
      }
    }
  }, [accessToken, buildPayload, eventStatus, navigate]);

  const scheduleAutosave = useCallback(() => {
    if (!initializedRef.current) return;
    if (eventStatus !== 'DRAFT' && eventStatus !== 'REJECTED') return;
    autosaveSeqRef.current += 1;
    dirtyRef.current = true;
    setHasUnsavedChanges(true);
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      void performAutosave();
    }, 1100);
  }, [eventStatus, performAutosave]);

  // Persist completedSteps for current draft so refresh preserves accurate progress
  useEffect(() => {
    if (!activeEventId || !initializedRef.current) return;
    try {
      sessionStorage.setItem(
        `ef_completed_${activeEventId}`,
        JSON.stringify(Array.from(completedSteps)),
      );
    } catch {
      // ignore storage errors
    }
  }, [activeEventId, completedSteps]);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  function updateField<K extends keyof EventFormState>(key: K, value: EventFormState[K]) {
    const nextForm = { ...form, [key]: value };
    setForm(nextForm);

    // Clear inline error for this field and re-evaluate step status if needed
    const stepIdx = FIELD_TO_STEP[key];
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

    // If switching venueMode, clear stale hidden-field errors from the other mode
    if (key === 'venueType') {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy.venue;
        delete copy.addressLine1;
        delete copy.city;
        delete copy.country;
        delete copy.onlineLink;
        return copy;
      });
    }
    if (key === 'visibility' && value !== 'INTER_SCHOOL') {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy.invitedSchoolIds;
        return copy;
      });
    }

    const stepErrs = validateStep(stepIdx, nextForm);
    const hasStepErr = Object.keys(stepErrs).length > 0;
    if (hasStepErr) {
      setCompletedSteps((prev) => {
        if (!prev.has(stepIdx)) return prev;
        const next = new Set(prev);
        next.delete(stepIdx);
        return next;
      });
      setStepErrors((prev) => ({ ...prev, [stepIdx]: true }));
    } else {
      setStepErrors((prev) => {
        if (!prev[stepIdx]) return prev;
        const next = { ...prev };
        delete next[stepIdx];
        return next;
      });
    }

    scheduleAutosave();
  }

  async function goToStep(targetStep: number) {
    setMobileNavOpen(false);
    if (targetStep === currentStep) return;
    setFormError(null);
    if (dirtyRef.current) {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      await performAutosave();
    }
    setCurrentStep(targetStep);
  }

  async function handleNext() {
    const errs = validateStep(currentStep, form);
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      setStepErrors((prev) => ({ ...prev, [currentStep]: true }));
      setCompletedSteps((prev) => {
        const next = new Set(prev);
        next.delete(currentStep);
        return next;
      });
      setFormError('Please fix the highlighted fields before continuing.');
      return;
    }

    setFormError(null);
    setStepErrors((prev) => {
      const next = { ...prev };
      delete next[currentStep];
      return next;
    });

    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    const savedOk = await performAutosave();
    if (!savedOk) {
      setFormError('Could not save this step to the server. Please check your connection and retry.');
      return;
    }

    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.add(currentStep);
      return next;
    });
    setCurrentStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function handlePrevious() {
    setFormError(null);
    if (dirtyRef.current) {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      void performAutosave();
    }
    setCurrentStep((s) => Math.max(0, s - 1));
  }

  async function handleBannerUpload(file: File | undefined) {
    if (!file) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      notify('Banner must be a JPG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify('Banner image must be 10 MB or smaller.', 'error');
      return;
    }
    try {
      setUploadingBanner(true);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'EVENT_BANNER');
      const uploaded = await apiRequest<{ id: string }>('/files/upload', accessToken, {
        method: 'POST',
        body: fd,
      });
      updateField('bannerFileId', uploaded.id);
      notify('Event banner uploaded', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to upload banner', 'error');
    } finally {
      setUploadingBanner(false);
    }
  }

  async function handleAttachmentUpload(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify('Attachment must be 10 MB or smaller.', 'error');
      return;
    }
    try {
      setUploadingAttachment(true);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', 'EVENT_ATTACHMENT');
      const uploaded = await apiRequest<{ id: string; originalName: string }>(
        '/files/upload',
        accessToken,
        { method: 'POST', body: fd },
      );
      updateField('attachmentFileId', uploaded.id);
      setAttachmentName(uploaded.originalName || file.name);
      notify('Supporting attachment uploaded', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to upload attachment', 'error');
    } finally {
      setUploadingAttachment(false);
    }
  }

  async function saveCustomCategory() {
    const trimmed = customCatName.trim();
    if (trimmed.length < 2) {
      notify('Category name must be at least 2 characters.', 'error');
      return;
    }
    const duplicate = config?.categories.find(
      (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      notify(`Category "${duplicate.name}" already exists. Selected it for you.`, 'error');
      updateField('category', duplicate.name);
      setShowCustomCat(false);
      setCustomCatName('');
      return;
    }
    try {
      setSavingCat(true);
      const res = await apiRequest<{ category: EventCategoryItem }>(
        '/school-admin/events/categories',
        accessToken,
        { method: 'POST', body: JSON.stringify({ name: trimmed }) },
      );
      setConfig((prev) =>
        prev ? { ...prev, categories: [...prev.categories, res.category] } : prev,
      );
      updateField('category', res.category.name);
      setShowCustomCat(false);
      setCustomCatName('');
      notify(`Category "${res.category.name}" saved`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save category', 'error');
    } finally {
      setSavingCat(false);
    }
  }

  async function handleSaveDraftManual() {
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    const ok = await performAutosave();
    if (ok) {
      // If current step is valid, mark it completed
      const errs = validateStep(currentStep, form);
      if (Object.keys(errs).length === 0) {
        setCompletedSteps((prev) => {
          const next = new Set(prev);
          next.add(currentStep);
          return next;
        });
      }
      notify('Event saved as draft', 'success');
    } else {
      notify('Failed to save draft', 'error');
    }
    setSubmitting(false);
  }

  async function handleFinalPublish(targetStatus: 'PUBLISHED' | 'PENDING_APPROVAL') {
    if (submitting) return;

    // Validate ALL steps 0..5 before publishing
    let firstInvalidStep: number | null = null;
    const allErrors: Record<string, string> = {};
    const nextStepErrors: Record<number, boolean> = {};
    const nextCompleted = new Set<number>(completedSteps);

    for (let s = 0; s <= 5; s++) {
      const sErrs = validateStep(s, form);
      if (Object.keys(sErrs).length > 0) {
        Object.assign(allErrors, sErrs);
        nextStepErrors[s] = true;
        nextCompleted.delete(s);
        if (firstInvalidStep === null) firstInvalidStep = s;
      } else {
        nextCompleted.add(s);
      }
    }

    setFieldErrors(allErrors);
    setStepErrors(nextStepErrors);
    setCompletedSteps(nextCompleted);

    if (firstInvalidStep !== null) {
      setCurrentStep(firstInvalidStep);
      setFormError(
        `Step ${firstInvalidStep + 1} (${STEPS[firstInvalidStep].title}) has missing or invalid fields. Please complete it before publishing.`,
      );
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);

      const payload = buildPayload(form);
      const currentId = activeEventIdRef.current;
      const endpoint = currentId ? `/school-admin/events/${currentId}` : '/school-admin/events';
      const method = currentId ? 'PATCH' : 'POST';

      await apiRequest(endpoint, accessToken, {
        method,
        body: JSON.stringify({ ...payload, status: targetStatus }),
      });

      dirtyRef.current = false;
      setHasUnsavedChanges(false);
      notify(
        targetStatus === 'PENDING_APPROVAL'
          ? 'Event submitted for Super Admin approval'
          : 'Event published successfully',
        'success',
      );
      navigate('/school-admin/events');
    } catch (err) {
      const msg =
        err instanceof ApiError && err.details?.length
          ? `${err.message}: ${err.details.join(', ')}`
          : err instanceof Error
            ? err.message
            : 'Failed to publish event';
      setFormError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDiscardDraft() {
    if (!activeEventIdRef.current) {
      navigate('/school-admin/events');
      return;
    }
    try {
      await apiRequest(`/school-admin/events/${activeEventIdRef.current}`, accessToken, {
        method: 'DELETE',
      });
      dirtyRef.current = false;
      notify('Draft discarded', 'success');
      navigate('/school-admin/events');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to discard draft', 'error');
    }
  }

  const filteredSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return schoolsDir;
    return schoolsDir.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        (s.city ?? '').toLowerCase().includes(q),
    );
  }, [schoolSearch, schoolsDir]);

  const completedCount = useMemo(() => {
    let count = 0;
    for (let s = 0; s <= 5; s++) {
      if (completedSteps.has(s)) count++;
    }
    return count;
  }, [completedSteps]);

  const progressPercent = Math.round((completedCount / 6) * 100);

  if (loading) {
    return (
      <div className="ef-wizard">
        <div style={{ padding: '2rem', textAlign: 'center', color: 'rgba(226, 232, 240, 0.75)' }}>
          Loading Event Creation Wizard...
        </div>
      </div>
    );
  }

  const requireApproval = config?.requireApproval ?? false;
  const stepMeta = STEPS[currentStep];

  return (
    <div className="ef-wizard">
      {/* Top Bar */}
      <header className="ef-topbar">
        <div className="ef-topbar-left">
          <button
            type="button"
            className="ef-back-btn"
            onClick={() => {
              if (hasUnsavedChanges || saveState === 'saving') setConfirmCancel(true);
              else navigate('/school-admin/events');
            }}
          >
            ← Back to Events
          </button>
          <div>
            <h1 className="ef-title">{activeEventId ? 'Edit Event' : 'Create New Event'}</h1>
            <div className="ef-subtitle">
              <span>{config?.school.name ?? 'Your School'}</span>
              <span>·</span>
              <StatusBadge status={eventStatus} />
            </div>
          </div>
        </div>

        <div className="ef-topbar-right">
          {(eventStatus === 'DRAFT' || eventStatus === 'REJECTED') && (
            <span className={`ef-save-pill ${saveState}`} role="status" aria-live="polite">
              {saveState === 'saving' && 'Saving...'}
              {saveState === 'saved' && `Saved${lastSavedAt ? ` · ${lastSavedAt}` : ''}`}
              {saveState === 'error' && (
                <>
                  Save failed
                  <button
                    type="button"
                    className="ef-btn ef-btn-ghost"
                    style={{ padding: '2px 8px', fontSize: '0.73rem' }}
                    onClick={() => void performAutosave()}
                  >
                    Retry
                  </button>
                </>
              )}
              {saveState === 'idle' && (activeEventId ? 'Draft loaded' : 'Autosave ready')}
            </span>
          )}
          {activeEventId && (eventStatus === 'DRAFT' || eventStatus === 'REJECTED') && (
            <button
              type="button"
              className="ef-btn ef-btn-danger"
              style={{ padding: '0.4rem 0.8rem', fontSize: '0.78rem' }}
              disabled={submitting}
              onClick={() => setConfirmDiscard(true)}
            >
              Discard Draft
            </button>
          )}
        </div>
      </header>

      {/* Two-Column Workspace: Sticky Left Navigator + Wide Right Form */}
      <div className="ef-workspace-grid">
        <aside className="ef-sidebar" aria-label="Event sections navigation">
          <div className="ef-progress-box">
            <span className="ef-progress-title">Event Creation Progress</span>
            <div className="ef-progress-meta">
              <span>{completedCount} of 6 completed</span>
              <span className="ef-progress-pct">{progressPercent}%</span>
            </div>
            <div
              className="ef-progress-track"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="ef-progress-fill" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>

          <button
            type="button"
            className="ef-mobile-nav-toggle"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((o) => !o)}
          >
            <span>
              Step {currentStep + 1} of {STEPS.length}: {stepMeta.title}
            </span>
            <span>{mobileNavOpen ? '▲' : '▼'}</span>
          </button>

          <nav
            className={`ef-nav-list ${mobileNavOpen ? '' : 'collapsed-mobile'}`}
            role="tablist"
            aria-label="Wizard steps"
          >
            {STEPS.map((step, idx) => {
              const isCurrent = idx === currentStep;
              const isCompleted = completedSteps.has(idx);
              const hasErr = Boolean(stepErrors[idx]);
              const stateClass = isCurrent
                ? 'current'
                : hasErr
                  ? 'error'
                  : isCompleted
                    ? 'completed'
                    : '';
              const stateLabel = isCurrent
                ? 'Current'
                : hasErr
                  ? 'Needs Fix'
                  : isCompleted
                    ? 'Completed'
                    : 'Incomplete';

              return (
                <button
                  key={step.key}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  className={`ef-nav-item ${stateClass}`}
                  onClick={() => void goToStep(idx)}
                >
                  <span className="ef-nav-badge">
                    {isCompleted && !isCurrent && !hasErr ? '✓' : hasErr && !isCurrent ? '!' : idx + 1}
                  </span>
                  <span className="ef-nav-text">
                    <span className="ef-nav-title">{step.title}</span>
                    <span className="ef-nav-status">{stateLabel}</span>
                  </span>
                  <span className="ef-nav-icon">
                    <StepIcon stepIndex={idx} />
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="ef-main-col">
          {approvalRemarks && eventStatus === 'REJECTED' && (
            <div
              style={{
                padding: '0.85rem 1rem',
                borderRadius: 12,
                background: 'rgba(248, 113, 113, 0.14)',
                border: '1px solid rgba(248, 113, 113, 0.45)',
                color: '#fecaca',
                fontSize: '0.88rem',
              }}
            >
              <strong>Super Admin Review Remarks:</strong> {approvalRemarks}
            </div>
          )}

          {formError && (
            <div
              role="alert"
              style={{
                padding: '0.85rem 1rem',
                borderRadius: 12,
                background: 'rgba(239, 68, 68, 0.16)',
                border: '1px solid rgba(239, 68, 68, 0.5)',
                color: '#fecaca',
                fontSize: '0.88rem',
              }}
            >
              {formError}
            </div>
          )}

          {/* Active Step Content (Only 1 Step Shown At A Time) */}
          <main className="ef-step-panel" key={stepMeta.key}>
        <div className="ef-panel-head">
          <div className="ef-panel-title-wrap">
            <span className="ef-panel-icon">
              <StepIcon stepIndex={currentStep} />
            </span>
            <div>
              <h2 className="ef-panel-title">
                Step {currentStep + 1}: {stepMeta.title}
              </h2>
              <div className="ef-panel-sub">{stepMeta.subtitle}</div>
            </div>
          </div>
        </div>

        {/* STEP 1: Basic Information */}
        {currentStep === 0 && (
          <div className="ef-grid">
            <div className="ef-field ef-full">
              <div className="ef-info-card">
                <div>
                  <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#99f6e4', fontWeight: 700 }}>
                    Organising School
                  </div>
                  <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#ffffff', marginTop: 2 }}>
                    {config?.school.name ?? 'Your School'}
                    {config?.school.city ? ` · ${config.school.city}` : ''}
                  </div>
                </div>
                <span style={{ fontSize: '0.78rem', color: 'rgba(226, 232, 240, 0.7)' }}>
                  Code: {config?.school.code}
                </span>
              </div>
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-name">
                Event Name<span className="ef-req">*</span>
              </label>
              <input
                id="ef-name"
                className="ef-input"
                aria-invalid={Boolean(fieldErrors.name)}
                placeholder="e.g., Annual Science & Innovation Fair"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
              />
              {fieldErrors.name && <div className="ef-field-err">{fieldErrors.name}</div>}
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-category">
                Event Category<span className="ef-req">*</span>
              </label>
              <select
                id="ef-category"
                className="ef-select"
                aria-invalid={Boolean(fieldErrors.category)}
                value={showCustomCat ? '__CUSTOM__' : form.category}
                onChange={(e) => {
                  if (e.target.value === '__CUSTOM__') {
                    setShowCustomCat(true);
                  } else {
                    setShowCustomCat(false);
                    updateField('category', e.target.value);
                  }
                }}
              >
                {(config?.categories ?? []).map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                    {cat.schoolId ? ' (Custom)' : ''}
                  </option>
                ))}
                <option value="__CUSTOM__">+ Other / Add Custom Category...</option>
              </select>
              {showCustomCat && (
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <input
                    className="ef-input"
                    placeholder="Enter custom category name"
                    value={customCatName}
                    onChange={(e) => setCustomCatName(e.target.value)}
                  />
                  <button
                    type="button"
                    className="ef-btn ef-btn-teal"
                    disabled={savingCat}
                    onClick={() => void saveCustomCategory()}
                  >
                    {savingCat ? 'Saving...' : 'Save'}
                  </button>
                </div>
              )}
              {fieldErrors.category && <div className="ef-field-err">{fieldErrors.category}</div>}
            </div>

            <div className="ef-field ef-full">
              <label className="ef-label" htmlFor="ef-description">
                Description<span className="ef-req">*</span>
              </label>
              <textarea
                id="ef-description"
                className="ef-textarea"
                rows={4}
                aria-invalid={Boolean(fieldErrors.description)}
                placeholder="Describe the purpose, highlights, and key agenda of the event..."
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
              />
              {fieldErrors.description && (
                <div className="ef-field-err">{fieldErrors.description}</div>
              )}
            </div>

            <div className="ef-field ef-full">
              <label className="ef-label">Event Banner (JPG, PNG, WebP · Max 10 MB)</label>
              <div className="ef-banner-box">
                {bannerPreviewUrl ? (
                  <>
                    <img
                      src={bannerPreviewUrl}
                      alt="Event banner preview"
                      className="ef-banner-preview"
                    />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <label className="ef-btn ef-btn-ghost" style={{ cursor: 'pointer' }}>
                        {uploadingBanner ? 'Uploading...' : 'Replace Banner'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          hidden
                          onChange={(e) => void handleBannerUpload(e.target.files?.[0])}
                        />
                      </label>
                      <button
                        type="button"
                        className="ef-btn ef-btn-danger"
                        onClick={() => updateField('bannerFileId', null)}
                      >
                        Remove Banner
                      </button>
                    </div>
                  </>
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <span className="ef-hint">
                      Upload a cover image to showcase your event in Student Events and Event Details.
                    </span>
                    <label className="ef-btn ef-btn-teal" style={{ cursor: 'pointer' }}>
                      {uploadingBanner ? 'Uploading...' : 'Upload Banner'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        onChange={(e) => void handleBannerUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Date & Time */}
        {currentStep === 1 && (
          <div className="ef-grid">
            <div className="ef-subcard">
              <h3 className="ef-subcard-title">Event Start</h3>
              <div className="ef-field">
                <label className="ef-label" htmlFor="ef-start-date">
                  Start Date<span className="ef-req">*</span>
                </label>
                <input
                  id="ef-start-date"
                  className="ef-input"
                  type="date"
                  aria-invalid={Boolean(fieldErrors.startDate)}
                  value={form.startDate}
                  onChange={(e) => updateField('startDate', e.target.value)}
                />
                {fieldErrors.startDate && (
                  <div className="ef-field-err">{fieldErrors.startDate}</div>
                )}
              </div>
              <div className="ef-field">
                <label className="ef-label" htmlFor="ef-start-time">
                  Start Time (Optional)
                </label>
                <input
                  id="ef-start-time"
                  className="ef-input"
                  type="time"
                  value={form.startTime}
                  onChange={(e) => updateField('startTime', e.target.value)}
                />
              </div>
            </div>

            <div className="ef-subcard">
              <h3 className="ef-subcard-title">Event End</h3>
              <div className="ef-field">
                <label className="ef-label" htmlFor="ef-end-date">
                  End Date<span className="ef-req">*</span>
                </label>
                <input
                  id="ef-end-date"
                  className="ef-input"
                  type="date"
                  min={form.startDate || undefined}
                  aria-invalid={Boolean(fieldErrors.endDate)}
                  value={form.endDate}
                  onChange={(e) => updateField('endDate', e.target.value)}
                />
                {fieldErrors.endDate && <div className="ef-field-err">{fieldErrors.endDate}</div>}
              </div>
              <div className="ef-field">
                <label className="ef-label" htmlFor="ef-end-time">
                  End Time (Optional)
                </label>
                <input
                  id="ef-end-time"
                  className="ef-input"
                  type="time"
                  aria-invalid={Boolean(fieldErrors.endTime)}
                  value={form.endTime}
                  onChange={(e) => updateField('endTime', e.target.value)}
                />
                {fieldErrors.endTime && <div className="ef-field-err">{fieldErrors.endTime}</div>}
              </div>
            </div>

            <div className="ef-subcard ef-full">
              <h3 className="ef-subcard-title">Registration Cutoff</h3>
              <div className="ef-field" style={{ maxWidth: 340 }}>
                <label className="ef-label" htmlFor="ef-reg-deadline">
                  Registration Deadline
                </label>
                <input
                  id="ef-reg-deadline"
                  className="ef-input"
                  type="date"
                  max={form.startDate || undefined}
                  aria-invalid={Boolean(fieldErrors.registrationDeadline)}
                  value={form.registrationDeadline}
                  onChange={(e) => updateField('registrationDeadline', e.target.value)}
                />
                <span className="ef-hint">
                  Must be on or before the event start date. Leave blank to accept registrations until start.
                </span>
                {fieldErrors.registrationDeadline && (
                  <div className="ef-field-err">{fieldErrors.registrationDeadline}</div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Venue & Mode */}
        {currentStep === 2 && (
          <div className="ef-grid">
            <div className="ef-field ef-full">
              <label className="ef-label">Select Event Mode</label>
              <div className="ef-choice-grid">
                {[
                  {
                    value: 'PHYSICAL' as const,
                    title: 'Physical',
                    desc: 'In-person gathering at a school campus or external venue.',
                  },
                  {
                    value: 'ONLINE' as const,
                    title: 'Online',
                    desc: 'Virtual session hosted via Google Meet, Zoom, or Teams.',
                  },
                  {
                    value: 'HYBRID' as const,
                    title: 'Hybrid',
                    desc: 'Simultaneous in-person venue and live online stream.',
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`ef-choice-card ${form.venueType === opt.value ? 'selected' : ''}`}
                    onClick={() => updateField('venueType', opt.value)}
                  >
                    <span className="ef-choice-title">{opt.title}</span>
                    <span className="ef-choice-desc">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {(form.venueType === 'PHYSICAL' || form.venueType === 'HYBRID') && (
              <div className="ef-subcard ef-full">
                <h3 className="ef-subcard-title">Physical Venue Address</h3>
                <div className="ef-grid">
                  <div className="ef-field ef-full">
                    <label className="ef-label" htmlFor="ef-venue">
                      Venue Name<span className="ef-req">*</span>
                    </label>
                    <input
                      id="ef-venue"
                      className="ef-input"
                      aria-invalid={Boolean(fieldErrors.venue)}
                      placeholder="e.g., Main School Auditorium"
                      value={form.venue}
                      onChange={(e) => updateField('venue', e.target.value)}
                    />
                    {fieldErrors.venue && <div className="ef-field-err">{fieldErrors.venue}</div>}
                  </div>
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-addr1">
                      Address Line 1<span className="ef-req">*</span>
                    </label>
                    <input
                      id="ef-addr1"
                      className="ef-input"
                      aria-invalid={Boolean(fieldErrors.addressLine1)}
                      placeholder="Street / Campus block"
                      value={form.addressLine1}
                      onChange={(e) => updateField('addressLine1', e.target.value)}
                    />
                    {fieldErrors.addressLine1 && (
                      <div className="ef-field-err">{fieldErrors.addressLine1}</div>
                    )}
                  </div>
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-addr2">
                      Address Line 2 (Optional)
                    </label>
                    <input
                      id="ef-addr2"
                      className="ef-input"
                      placeholder="Landmark / Floor"
                      value={form.addressLine2}
                      onChange={(e) => updateField('addressLine2', e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-city">
                      City<span className="ef-req">*</span>
                    </label>
                    <input
                      id="ef-city"
                      className="ef-input"
                      aria-invalid={Boolean(fieldErrors.city)}
                      value={form.city}
                      onChange={(e) => updateField('city', e.target.value)}
                    />
                    {fieldErrors.city && <div className="ef-field-err">{fieldErrors.city}</div>}
                  </div>
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-state">
                      State
                    </label>
                    <input
                      id="ef-state"
                      className="ef-input"
                      value={form.state}
                      onChange={(e) => updateField('state', e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-pin">
                      PIN Code
                    </label>
                    <input
                      id="ef-pin"
                      className="ef-input"
                      value={form.pinCode}
                      onChange={(e) => updateField('pinCode', e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-country">
                      Country<span className="ef-req">*</span>
                    </label>
                    <input
                      id="ef-country"
                      className="ef-input"
                      aria-invalid={Boolean(fieldErrors.country)}
                      value={form.country}
                      onChange={(e) => updateField('country', e.target.value)}
                    />
                    {fieldErrors.country && (
                      <div className="ef-field-err">{fieldErrors.country}</div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {(form.venueType === 'ONLINE' || form.venueType === 'HYBRID') && (
              <div className="ef-subcard ef-full">
                <h3 className="ef-subcard-title">Online Meeting Details</h3>
                <div className="ef-grid">
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-platform">
                      Meeting Platform
                    </label>
                    <input
                      id="ef-platform"
                      className="ef-input"
                      placeholder="e.g., Google Meet, Zoom, MS Teams"
                      value={form.meetingPlatform}
                      onChange={(e) => updateField('meetingPlatform', e.target.value)}
                    />
                  </div>
                  <div className="ef-field">
                    <label className="ef-label" htmlFor="ef-online-link">
                      Meeting URL<span className="ef-req">*</span>
                    </label>
                    <input
                      id="ef-online-link"
                      className="ef-input"
                      type="url"
                      aria-invalid={Boolean(fieldErrors.onlineLink)}
                      placeholder="https://meet.google.com/..."
                      value={form.onlineLink}
                      onChange={(e) => updateField('onlineLink', e.target.value)}
                    />
                    {fieldErrors.onlineLink && (
                      <div className="ef-field-err">{fieldErrors.onlineLink}</div>
                    )}
                  </div>
                  <div className="ef-field ef-full">
                    <label className="ef-label" htmlFor="ef-joining">
                      Joining Instructions
                    </label>
                    <textarea
                      id="ef-joining"
                      className="ef-textarea"
                      rows={2}
                      placeholder="Passcode, waiting room instructions, or audio/video guidelines..."
                      value={form.joiningInstructions}
                      onChange={(e) => updateField('joiningInstructions', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: Participants */}
        {currentStep === 3 && (
          <div className="ef-grid">
            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-eligible">
                Eligible Participants<span className="ef-req">*</span>
              </label>
              <select
                id="ef-eligible"
                className="ef-select"
                aria-invalid={Boolean(fieldErrors.eligibleParticipants)}
                value={form.eligibleParticipants}
                onChange={(e) => updateField('eligibleParticipants', e.target.value)}
              >
                <option value="Students">Students</option>
                <option value="Teachers">Teachers</option>
                <option value="Both">Both Students &amp; Teachers</option>
                <option value="Students & Invited Schools">Students &amp; Invited Schools</option>
              </select>
              {fieldErrors.eligibleParticipants && (
                <div className="ef-field-err">{fieldErrors.eligibleParticipants}</div>
              )}
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-grades">
                Eligible Classes / Grades
              </label>
              <input
                id="ef-grades"
                className="ef-input"
                placeholder="e.g., Grades 8-12 or All Grades"
                value={form.gradeEligibility}
                onChange={(e) => updateField('gradeEligibility', e.target.value)}
              />
              <span className="ef-hint">Leave blank to allow all classes/grades.</span>
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-max-part">
                Maximum Participants
              </label>
              <input
                id="ef-max-part"
                className="ef-input"
                type="number"
                min={1}
                aria-invalid={Boolean(fieldErrors.maxParticipants)}
                placeholder="Unlimited if empty"
                value={form.maxParticipants}
                onChange={(e) => updateField('maxParticipants', e.target.value)}
              />
              {fieldErrors.maxParticipants && (
                <div className="ef-field-err">{fieldErrors.maxParticipants}</div>
              )}
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-reg-mode">
                Registration Approval Mode
              </label>
              <select
                id="ef-reg-mode"
                className="ef-select"
                value={form.approvalMode}
                onChange={(e) =>
                  updateField('approvalMode', e.target.value as 'MANUAL' | 'AUTOMATIC')
                }
              >
                <option value="MANUAL">Manual Approval (School Admin reviews)</option>
                <option value="AUTOMATIC">Automatic Approval (Instant confirmation)</option>
              </select>
            </div>

            <div className="ef-subcard ef-full">
              <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={form.registrationRequired}
                    onChange={(e) => updateField('registrationRequired', e.target.checked)}
                  />
                  <span>Registration Required</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={form.allowWaitlist}
                    onChange={(e) => updateField('allowWaitlist', e.target.checked)}
                  />
                  <span>Allow Waitlist when maximum capacity is reached</span>
                </label>
              </div>
            </div>

            <div className="ef-field ef-full">
              <label className="ef-label" htmlFor="ef-instructions">
                Participation Instructions
              </label>
              <textarea
                id="ef-instructions"
                className="ef-textarea"
                rows={3}
                placeholder="Dress code, reporting time, required materials, or rules..."
                value={form.instructions}
                onChange={(e) => updateField('instructions', e.target.value)}
              />
            </div>
          </div>
        )}

        {/* STEP 5: Visibility & Invitations */}
        {currentStep === 4 && (
          <div className="ef-grid">
            <div className="ef-field ef-full">
              <label className="ef-label">Event Visibility</label>
              <div className="ef-choice-grid">
                {[
                  {
                    value: 'SCHOOL_ONLY' as const,
                    title: 'School Only',
                    desc: 'Private to your school students and staff.',
                  },
                  {
                    value: 'INTER_SCHOOL' as const,
                    title: 'Invited Schools',
                    desc: 'Invite selected approved schools to nominate & join.',
                  },
                  {
                    value: 'WIDER_AUDIENCE' as const,
                    title: 'Approved Wider Audience',
                    desc: 'Discoverable by eligible students across approved schools.',
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`ef-choice-card ${form.visibility === opt.value ? 'selected' : ''}`}
                    onClick={() => updateField('visibility', opt.value)}
                  >
                    <span className="ef-choice-title">{opt.title}</span>
                    <span className="ef-choice-desc">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {form.visibility === 'INTER_SCHOOL' && (
              <div className="ef-subcard ef-full">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <h3 className="ef-subcard-title">
                    Select Schools to Invite ({form.invitedSchoolIds.length} selected)
                  </h3>
                </div>
                <input
                  className="ef-input"
                  placeholder="Search approved schools by name, code, or city..."
                  value={schoolSearch}
                  onChange={(e) => setSchoolSearch(e.target.value)}
                />
                <div className="ef-school-list">
                  {filteredSchools.length === 0 ? (
                    <div className="ef-hint" style={{ padding: '0.5rem' }}>
                      No matching approved schools found.
                    </div>
                  ) : (
                    filteredSchools.map((s) => {
                      const checked = form.invitedSchoolIds.includes(s.id);
                      const invStatus = invitedStatuses[s.id];
                      return (
                        <label key={s.id} className="ef-school-row">
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={Boolean(invStatus)}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...form.invitedSchoolIds, s.id]
                                  : form.invitedSchoolIds.filter((id) => id !== s.id);
                                updateField('invitedSchoolIds', next);
                              }}
                            />
                            <span>
                              <strong>{s.name}</strong> ({s.code})
                              {s.city ? ` · ${s.city}` : ''}
                            </span>
                          </span>
                          {invStatus && <StatusBadge status={invStatus} />}
                        </label>
                      );
                    })
                  )}
                </div>
                {fieldErrors.invitedSchoolIds && (
                  <div className="ef-field-err">{fieldErrors.invitedSchoolIds}</div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 6: Contact Information */}
        {currentStep === 5 && (
          <div className="ef-grid">
            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-contact-person">
                Contact Person Name
              </label>
              <input
                id="ef-contact-person"
                className="ef-input"
                placeholder="Coordinator full name"
                value={form.contactPerson}
                onChange={(e) => updateField('contactPerson', e.target.value)}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-contact-desig">
                Designation
              </label>
              <input
                id="ef-contact-desig"
                className="ef-input"
                placeholder="e.g., Activity Coordinator / HOD"
                value={form.contactDesignation}
                onChange={(e) => updateField('contactDesignation', e.target.value)}
              />
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-contact-email">
                Email
              </label>
              <input
                id="ef-contact-email"
                className="ef-input"
                type="email"
                aria-invalid={Boolean(fieldErrors.contactEmail)}
                placeholder="coordinator@school.edu"
                value={form.contactEmail}
                onChange={(e) => updateField('contactEmail', e.target.value)}
              />
              {fieldErrors.contactEmail && (
                <div className="ef-field-err">{fieldErrors.contactEmail}</div>
              )}
            </div>

            <div className="ef-field">
              <label className="ef-label" htmlFor="ef-contact-phone">
                Mobile Number
              </label>
              <input
                id="ef-contact-phone"
                className="ef-input"
                type="tel"
                aria-invalid={Boolean(fieldErrors.contactPhone)}
                placeholder="+91 98765 43210"
                value={form.contactPhone}
                onChange={(e) => updateField('contactPhone', e.target.value)}
              />
              {fieldErrors.contactPhone && (
                <div className="ef-field-err">{fieldErrors.contactPhone}</div>
              )}
            </div>
          </div>
        )}

        {/* STEP 7: Attachments & Review */}
        {currentStep === 6 && (
          <div style={{ display: 'grid', gap: '1.25rem' }}>
            <div className="ef-subcard">
              <h3 className="ef-subcard-title">Supporting Attachment (Optional)</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label className="ef-btn ef-btn-teal" style={{ cursor: 'pointer' }}>
                  {uploadingAttachment
                    ? 'Uploading...'
                    : form.attachmentFileId
                      ? 'Replace Attachment'
                      : 'Upload Attachment'}
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp"
                    hidden
                    onChange={(e) => void handleAttachmentUpload(e.target.files?.[0])}
                  />
                </label>
                {form.attachmentFileId && (
                  <>
                    <span style={{ fontSize: '0.84rem', color: '#5eead4' }}>
                      {attachmentName || 'Attachment uploaded'}
                    </span>
                    <button
                      type="button"
                      className="ef-btn ef-btn-danger"
                      style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
                      onClick={() => {
                        updateField('attachmentFileId', null);
                        setAttachmentName(null);
                      }}
                    >
                      Remove
                    </button>
                  </>
                )}
                <span className="ef-hint">PDF, DOCX, PPTX, or Image · Max 10 MB</span>
              </div>
            </div>

            <div className="ef-review-grid">
              {[
                {
                  step: 0,
                  title: '1. Basic Information',
                  rows: [
                    `Name: ${form.name || '—'}`,
                    `Category: ${form.category || '—'}`,
                    `Description: ${form.description ? `${form.description.slice(0, 90)}${form.description.length > 90 ? '...' : ''}` : '—'}`,
                    `Banner: ${form.bannerFileId ? 'Uploaded' : 'None'}`,
                  ],
                },
                {
                  step: 1,
                  title: '2. Date & Time',
                  rows: [
                    `Dates: ${form.startDate ? formatDate(form.startDate) : '—'} to ${form.endDate ? formatDate(form.endDate) : '—'}`,
                    `Time: ${form.startTime || '—'} to ${form.endTime || '—'}`,
                    `Reg. Deadline: ${form.registrationDeadline ? formatDate(form.registrationDeadline) : 'Until start'}`,
                  ],
                },
                {
                  step: 2,
                  title: '3. Venue & Mode',
                  rows: [
                    `Mode: ${form.venueType}`,
                    ...(form.venueType !== 'ONLINE'
                      ? [`Venue: ${[form.venue, form.addressLine1, form.city, form.country].filter(Boolean).join(', ') || '—'}`]
                      : []),
                    ...(form.venueType !== 'PHYSICAL'
                      ? [`Online: ${form.meetingPlatform ? `${form.meetingPlatform} · ` : ''}${form.onlineLink || '—'}`]
                      : []),
                  ],
                },
                {
                  step: 3,
                  title: '4. Participants',
                  rows: [
                    `Eligible: ${form.eligibleParticipants || '—'}${form.gradeEligibility ? ` (${form.gradeEligibility})` : ''}`,
                    `Max Capacity: ${form.maxParticipants || 'Unlimited'}`,
                    `Registration: ${form.registrationRequired ? `Required (${form.approvalMode})` : 'Not Required'}`,
                  ],
                },
                {
                  step: 4,
                  title: '5. Visibility & Invitations',
                  rows: [
                    `Visibility: ${form.visibility.replace(/_/g, ' ')}`,
                    ...(form.visibility === 'INTER_SCHOOL'
                      ? [`Invited Schools: ${form.invitedSchoolIds.length} selected`]
                      : []),
                  ],
                },
                {
                  step: 5,
                  title: '6. Contact Information',
                  rows: [
                    `Coordinator: ${form.contactPerson || '—'}${form.contactDesignation ? ` (${form.contactDesignation})` : ''}`,
                    `Email: ${form.contactEmail || '—'}`,
                    `Phone: ${form.contactPhone || '—'}`,
                  ],
                },
              ].map((card) => {
                const sErrs = validateStep(card.step, form);
                const missingCount = Object.keys(sErrs).length;
                return (
                  <div
                    key={card.step}
                    className={`ef-review-card ${missingCount > 0 ? 'has-error' : ''}`}
                  >
                    <div className="ef-review-head">
                      <strong style={{ fontSize: '0.92rem', color: '#ffffff' }}>{card.title}</strong>
                      <button
                        type="button"
                        className="ef-btn ef-btn-ghost"
                        style={{ padding: '0.28rem 0.65rem', fontSize: '0.75rem' }}
                        onClick={() => void goToStep(card.step)}
                      >
                        Edit
                      </button>
                    </div>
                    {card.rows.map((r, i) => (
                      <div key={i} className="ef-review-row">
                        {r}
                      </div>
                    ))}
                    {missingCount > 0 && (
                      <div className="ef-field-err">
                        {Object.values(sErrs)[0]}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Wizard Footer Controls */}
      <footer className="ef-footer">
        <div className="ef-footer-group">
          <button
            type="button"
            className="ef-btn ef-btn-ghost"
            disabled={submitting}
            onClick={() => {
              if (hasUnsavedChanges || saveState === 'saving') setConfirmCancel(true);
              else navigate('/school-admin/events');
            }}
          >
            Cancel
          </button>
          {currentStep > 0 && (
            <button
              type="button"
              className="ef-btn ef-btn-ghost"
              disabled={submitting}
              onClick={() => void handlePrevious()}
            >
              ← Previous
            </button>
          )}
        </div>

        <div className="ef-footer-group">
          {(eventStatus === 'DRAFT' || eventStatus === 'REJECTED') && (
            <button
              type="button"
              className="ef-btn ef-btn-teal"
              disabled={submitting}
              onClick={() => void handleSaveDraftManual()}
            >
              {submitting ? 'Saving...' : 'Save Draft'}
            </button>
          )}

          {currentStep < STEPS.length - 1 ? (
            <button
              type="button"
              className="ef-btn ef-btn-primary"
              disabled={submitting}
              onClick={() => void handleNext()}
            >
              Next →
            </button>
          ) : (
            <>
              <button
                type="button"
                className="ef-btn ef-btn-ghost"
                disabled={submitting}
                onClick={() => setShowPreview(true)}
              >
                Preview Event
              </button>
              {requireApproval ? (
                <button
                  type="button"
                  className="ef-btn ef-btn-primary"
                  disabled={submitting}
                  onClick={() => void handleFinalPublish('PENDING_APPROVAL')}
                >
                  {submitting ? 'Submitting...' : 'Submit for Approval'}
                </button>
              ) : (
                <button
                  type="button"
                  className="ef-btn ef-btn-primary"
                  disabled={submitting}
                  onClick={() => void handleFinalPublish('PUBLISHED')}
                >
                  {submitting
                    ? 'Publishing...'
                    : eventStatus === 'PUBLISHED'
                      ? 'Save Changes'
                      : 'Publish Event'}
                </button>
              )}
            </>
          )}
        </div>
      </footer>
        </div>
      </div>

      {/* Preview Modal */}
      {showPreview && (
        <Modal title={`Event Preview: ${form.name || 'Untitled Event'}`} onClose={() => setShowPreview(false)}>
          <div style={{ display: 'grid', gap: '0.85rem', maxHeight: '72vh', overflowY: 'auto', overflowX: 'hidden', wordBreak: 'break-word' }}>
            {bannerPreviewUrl && (
              <img
                src={bannerPreviewUrl}
                alt="Event banner"
                style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 10 }}
              />
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <StatusBadge status={form.visibility} />
              <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>{form.category}</span>
              <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                · Organised by {config?.school.name}
              </span>
            </div>
            <p style={{ margin: 0, lineHeight: 1.5, fontSize: '0.92rem' }}>
              {form.description || 'No description provided yet.'}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem', fontSize: '0.86rem' }}>
              <div>
                <strong>Dates:</strong>{' '}
                {form.startDate ? formatDate(form.startDate) : 'TBA'} –{' '}
                {form.endDate ? formatDate(form.endDate) : 'TBA'}
              </div>
              {(form.startTime || form.endTime) && (
                <div>
                  <strong>Time:</strong> {form.startTime || '—'} – {form.endTime || '—'}
                </div>
              )}
              <div>
                <strong>Mode:</strong> {form.venueType}
              </div>
              {form.venue && (
                <div>
                  <strong>Venue:</strong> {form.venue}
                  {form.city ? `, ${form.city}` : ''}
                </div>
              )}
              {form.onlineLink && (
                <div style={{ wordBreak: 'break-all' }}>
                  <strong>Online Link:</strong> {form.onlineLink}
                </div>
              )}
              <div>
                <strong>Eligible:</strong> {form.eligibleParticipants}
                {form.gradeEligibility ? ` (${form.gradeEligibility})` : ''}
              </div>
              {form.registrationDeadline && (
                <div>
                  <strong>Registration Deadline:</strong> {formatDate(form.registrationDeadline)}
                </div>
              )}
              {form.contactPerson && (
                <div>
                  <strong>Contact:</strong> {form.contactPerson}
                  {form.contactEmail ? ` · ${form.contactEmail}` : ''}
                </div>
              )}
            </div>
            {form.instructions && (
              <div style={{ padding: '0.75rem', borderRadius: 10, background: 'rgba(242,139,156,0.08)', border: '1px solid rgba(242,139,156,0.25)', fontSize: '0.86rem' }}>
                <strong>Participation Instructions</strong>
                <div style={{ marginTop: 4 }}>{form.instructions}</div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Discard Draft Confirmation */}
      {confirmDiscard && (
        <Modal title="Discard Draft?" onClose={() => setConfirmDiscard(false)}>
          <p style={{ marginTop: 0 }}>
            Are you sure you want to permanently delete this draft event? This cannot be undone.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="ef-btn ef-btn-ghost" onClick={() => setConfirmDiscard(false)}>
              Keep Editing
            </button>
            <button
              type="button"
              className="ef-btn ef-btn-danger"
              onClick={() => void handleDiscardDraft()}
            >
              Yes, Discard Draft
            </button>
          </div>
        </Modal>
      )}

      {/* Cancel Confirmation */}
      {confirmCancel && (
        <Modal title="Unsaved Changes" onClose={() => setConfirmCancel(false)}>
          <p style={{ marginTop: 0 }}>
            Some changes have not finished saving yet. Leave without waiting for autosave?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="ef-btn ef-btn-ghost" onClick={() => setConfirmCancel(false)}>
              Stay on Page
            </button>
            <button
              type="button"
              className="ef-btn ef-btn-primary"
              onClick={() => {
                dirtyRef.current = false;
                navigate('/school-admin/events');
              }}
            >
              Leave Page
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default EventFormPage;
