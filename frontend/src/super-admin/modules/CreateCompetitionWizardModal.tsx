import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../../school-admin/api';
import { SaModal } from '../components/SuperAdminUi';
import type { NotifyFn } from '../types';

const CATEGORIES = [
  'Dance',
  'Music',
  'Singing',
  'Robotics',
  'Science & Technology',
  'Quiz',
  'Hackathon',
  'Debate',
  'Sports',
  'Art & Drawing',
  'Writing',
  'Cultural Events',
  'Other',
];

const CLASSES = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];
const BOARDS = ['CBSE', 'ICSE', 'State Board', 'IB', 'IGCSE'];
const STATES = ['Andhra Pradesh', 'Delhi', 'Gujarat', 'Karnataka', 'Kerala', 'Maharashtra', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'West Bengal', 'Other'];

const SECTION_TITLES = [
  'Basic Competition Information',
  'Organiser Information',
  'Eligibility Criteria',
  'Competition Date & Time',
  'Venue & Event Details',
  'Registration & Participation',
  'Entry Fee & Payment',
  'Competition Schedule & Rounds',
  'Judging & Evaluation',
  'Prizes, Certificates & Publication',
];

interface RoundItem {
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  description: string;
}

interface CriteriaItem {
  name: string;
  weightage: string;
}

export interface CompetitionEditItem {
  id: string;
  name: string;
  organiserName: string;
  category: string;
  participationType?: 'INDIVIDUAL' | 'TEAM' | 'BOTH';
  description?: string | null;
  rules?: string | null;
  eligibility?: string | null;
  registrationDeadline: string;
  competitionDate: string;
  venueOrLink?: string | null;
  maxTeamSize?: number | null;
  prizes?: string | null;
  metadata?: Record<string, unknown> | null;
  status: string;
}

export function CreateCompetitionWizardModal({
  accessToken,
  competitionId,
  initialCompetition,
  onClose,
  onCreated,
  onNotify,
}: {
  accessToken: string;
  competitionId?: string | null;
  initialCompetition?: CompetitionEditItem | null;
  onClose: () => void;
  onCreated: () => Promise<void> | void;
  onNotify: NotifyFn;
}) {
  const editId = competitionId ?? initialCompetition?.id ?? null;
  const isEditing = Boolean(editId);
  const [loadingDetails, setLoadingDetails] = useState(Boolean(editId));
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // 1. Basic Competition Information
  const [name, setName] = useState(initialCompetition?.name ?? '');
  const [category, setCategory] = useState(initialCompetition?.category ?? 'Science & Technology');
  const [participationType, setParticipationType] = useState<'INDIVIDUAL' | 'TEAM' | 'BOTH'>(initialCompetition?.participationType ?? 'BOTH');
  const [description, setDescription] = useState(initialCompetition?.description ?? '');
  const [bannerUrl, setBannerUrl] = useState('');
  const [rules, setRules] = useState(initialCompetition?.rules ?? '');
  const [status, setStatus] = useState<'PUBLISHED' | 'DRAFT'>(initialCompetition?.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');

  // 2. Organiser Information
  const [organiserName, setOrganiserName] = useState(initialCompetition?.organiserName ?? 'Skiilskuul Platform');
  const [contactPerson, setContactPerson] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [organisationAddress, setOrganisationAddress] = useState('');
  const [organiserWebsite, setOrganiserWebsite] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<'Verified' | 'Pending'>('Verified');

  // 3. Eligibility Criteria
  const [eligibleParticipants, setEligibleParticipants] = useState<'Students' | 'Schools' | 'Both'>('Students');
  const [minClass, setMinClass] = useState('');
  const [maxClass, setMaxClass] = useState('');
  const [eligibleBoards, setEligibleBoards] = useState<string[]>([]);
  const [eligibleGender, setEligibleGender] = useState<'All' | 'Male' | 'Female'>('All');
  const [minAge, setMinAge] = useState('');
  const [maxAge, setMaxAge] = useState('');
  const [eligibleSchools, setEligibleSchools] = useState<'All Schools' | 'Selected Schools'>('All Schools');
  const [eligibilityInstructions, setEligibilityInstructions] = useState(initialCompetition?.eligibility ?? '');

  // 4. Competition Date & Time
  const [registrationStartDate, setRegistrationStartDate] = useState('');
  const [registrationDeadline, setRegistrationDeadline] = useState(initialCompetition?.registrationDeadline ? initialCompetition.registrationDeadline.slice(0, 10) : '2027-02-01');
  const [competitionDate, setCompetitionDate] = useState(initialCompetition?.competitionDate ? initialCompetition.competitionDate.slice(0, 10) : '2027-02-20');
  const [competitionEndDate, setCompetitionEndDate] = useState('');
  const [reportingTime, setReportingTime] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');

  // 5. Venue & Event Details
  const [venueName, setVenueName] = useState(initialCompetition?.venueOrLink ?? '');
  const [venueAddress, setVenueAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [mapsLink, setMapsLink] = useState('');
  const [venueInstructions, setVenueInstructions] = useState('');

  // 6. Registration & Participation
  const [maxIndividual, setMaxIndividual] = useState('');
  const [minTeamSize, setMinTeamSize] = useState('2');
  const [maxTeamSize, setMaxTeamSize] = useState(initialCompetition?.maxTeamSize ? String(initialCompetition.maxTeamSize) : '4');
  const [maxTeamsPerSchool, setMaxTeamsPerSchool] = useState('');
  const [maxParticipantsPerSchool, setMaxParticipantsPerSchool] = useState('');
  const [schoolConfirmationRequired, setSchoolConfirmationRequired] = useState<'Yes' | 'No'>('Yes');
  const [studentApprovalRequired, setStudentApprovalRequired] = useState<'Yes' | 'No'>('Yes');
  const [registrationApproval, setRegistrationApproval] = useState<'Manual' | 'Automatic'>('Manual');

  // 7. Entry Fee & Payment
  const [feeMode, setFeeMode] = useState<'Free' | 'Paid'>('Free');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeType, setFeeType] = useState<'Per Student' | 'Per Team'>('Per Student');
  const [paymentMethod, setPaymentMethod] = useState<'Online' | 'Offline' | 'Both'>('Online');
  const [paymentInstructions, setPaymentInstructions] = useState('');
  const [refundPolicy, setRefundPolicy] = useState('');

  // 8. Competition Schedule & Rounds
  const [rounds, setRounds] = useState<RoundItem[]>([
    { name: 'Round 1: Preliminary Round', date: '', startTime: '', endTime: '', description: '' },
  ]);
  const [reportingInstructions, setReportingInstructions] = useState('');

  // 9. Judging & Evaluation
  const [judgeAssignment, setJudgeAssignment] = useState('');
  const [criteria, setCriteria] = useState<CriteriaItem[]>([
    { name: 'Creativity & Innovation', weightage: '50' },
    { name: 'Execution & Presentation', weightage: '50' },
  ]);
  const [maxMarks, setMaxMarks] = useState('100');
  const [tieBreakingRules, setTieBreakingRules] = useState('');
  const [evaluationInstructions, setEvaluationInstructions] = useState('');

  // 10. Prizes, Certificates & Publication
  const [firstPrize, setFirstPrize] = useState(initialCompetition?.prizes ?? '');
  const [secondPrize, setSecondPrize] = useState('');
  const [thirdPrize, setThirdPrize] = useState('');
  const [participationCert, setParticipationCert] = useState<'Yes' | 'No'>('Yes');
  const [winnerCert, setWinnerCert] = useState<'Yes' | 'No'>('Yes');
  const [specialAwards, setSpecialAwards] = useState<string[]>(['Best Performer']);
  const [certTemplate, setCertTemplate] = useState('Standard Platform Template');
  const [contactInfo, setContactInfo] = useState('');
  const [terms, setTerms] = useState('');

  const isIndividualOnly = participationType === 'INDIVIDUAL';

  useEffect(() => {
    if (!editId) {
      setLoadingDetails(false);
      return;
    }
    let cancelled = false;
    setLoadingDetails(true);
    apiRequest<CompetitionEditItem>(`/super-admin/competitions/${editId}`, accessToken)
      .then((c) => {
        if (cancelled) return;
        const meta = (c.metadata ?? {}) as Record<string, unknown>;
        setName(c.name ?? '');
        setCategory(c.category ?? 'Science & Technology');
        setParticipationType(c.participationType ?? 'BOTH');
        setDescription(c.description ?? '');
        setBannerUrl((meta.bannerUrl as string) ?? '');
        setRules(c.rules ?? '');
        setStatus(c.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');
        setOrganiserName(c.organiserName ?? 'Skiilskuul Platform');
        setContactPerson((meta.contactPerson as string) ?? '');
        setMobileNumber((meta.mobileNumber as string) ?? '');
        setEmailAddress((meta.emailAddress as string) ?? '');
        setOrganisationAddress((meta.organisationAddress as string) ?? '');
        setOrganiserWebsite((meta.organiserWebsite as string) ?? '');
        setVerificationStatus((meta.verificationStatus as 'Verified' | 'Pending') ?? 'Verified');
        setEligibleParticipants((meta.eligibleParticipants as 'Students' | 'Schools' | 'Both') ?? 'Students');
        setMinClass((meta.minClass as string) ?? '');
        setMaxClass((meta.maxClass as string) ?? '');
        setEligibleBoards(Array.isArray(meta.eligibleBoards) ? (meta.eligibleBoards as string[]) : []);
        setEligibleGender((meta.eligibleGender as 'All' | 'Male' | 'Female') ?? 'All');
        setMinAge((meta.minAge as string) ?? '');
        setMaxAge((meta.maxAge as string) ?? '');
        setEligibleSchools((meta.eligibleSchools as 'All Schools' | 'Selected Schools') ?? 'All Schools');
        setEligibilityInstructions((meta.eligibilityInstructions as string) ?? c.eligibility ?? '');
        setRegistrationStartDate((meta.registrationStartDate as string) ?? '');
        setRegistrationDeadline(c.registrationDeadline ? c.registrationDeadline.slice(0, 10) : '2027-02-01');
        setCompetitionDate(c.competitionDate ? c.competitionDate.slice(0, 10) : '2027-02-20');
        setCompetitionEndDate((meta.competitionEndDate as string) ?? '');
        setReportingTime((meta.reportingTime as string) ?? '');
        setStartTime((meta.startTime as string) ?? '');
        setEndTime((meta.endTime as string) ?? '');
        setVenueName((meta.venueName as string) ?? c.venueOrLink ?? '');
        setVenueAddress((meta.venueAddress as string) ?? '');
        setCity((meta.city as string) ?? '');
        setStateName((meta.stateName as string) ?? '');
        setPinCode((meta.pinCode as string) ?? '');
        setMapsLink((meta.mapsLink as string) ?? '');
        setVenueInstructions((meta.venueInstructions as string) ?? '');
        setMaxIndividual((meta.maxIndividual as string) ?? '');
        setMinTeamSize((meta.minTeamSize as string) ?? '2');
        setMaxTeamSize(c.maxTeamSize ? String(c.maxTeamSize) : '4');
        setMaxTeamsPerSchool((meta.maxTeamsPerSchool as string) ?? '');
        setMaxParticipantsPerSchool((meta.maxParticipantsPerSchool as string) ?? '');
        setSchoolConfirmationRequired((meta.schoolConfirmationRequired as 'Yes' | 'No') ?? 'Yes');
        setStudentApprovalRequired((meta.studentApprovalRequired as 'Yes' | 'No') ?? 'Yes');
        setRegistrationApproval((meta.registrationApproval as 'Manual' | 'Automatic') ?? 'Manual');
        setFeeMode((meta.feeMode as 'Free' | 'Paid') ?? 'Free');
        setFeeAmount((meta.feeAmount as string) ?? '');
        setFeeType((meta.feeType as 'Per Student' | 'Per Team') ?? 'Per Student');
        setPaymentMethod((meta.paymentMethod as 'Online' | 'Offline' | 'Both') ?? 'Online');
        setPaymentInstructions((meta.paymentInstructions as string) ?? '');
        setRefundPolicy((meta.refundPolicy as string) ?? '');
        if (Array.isArray(meta.rounds) && meta.rounds.length > 0) {
          setRounds(meta.rounds as RoundItem[]);
        }
        setReportingInstructions((meta.reportingInstructions as string) ?? '');
        setJudgeAssignment((meta.judgeAssignment as string) ?? '');
        if (Array.isArray(meta.criteria) && meta.criteria.length > 0) {
          setCriteria(meta.criteria as CriteriaItem[]);
        }
        setMaxMarks((meta.maxMarks as string) ?? '100');
        setTieBreakingRules((meta.tieBreakingRules as string) ?? '');
        setEvaluationInstructions((meta.evaluationInstructions as string) ?? '');
        setFirstPrize((meta.firstPrize as string) ?? c.prizes ?? '');
        setSecondPrize((meta.secondPrize as string) ?? '');
        setThirdPrize((meta.thirdPrize as string) ?? '');
        setParticipationCert((meta.participationCert as 'Yes' | 'No') ?? 'Yes');
        setWinnerCert((meta.winnerCert as 'Yes' | 'No') ?? 'Yes');
        if (Array.isArray(meta.specialAwards)) {
          setSpecialAwards(meta.specialAwards as string[]);
        }
        setCertTemplate((meta.certTemplate as string) ?? 'Standard Platform Template');
        setContactInfo((meta.contactInfo as string) ?? '');
        setTerms((meta.terms as string) ?? '');
      })
      .catch((err) => {
        if (!cancelled) onNotify(err instanceof Error ? err.message : 'Failed to load competition details', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editId, accessToken, onNotify]);

  function toggleBoard(board: string) {
    setEligibleBoards((prev) => (prev.includes(board) ? prev.filter((b) => b !== board) : [...prev, board]));
  }

  function validateAll(): boolean {
    if (!name.trim() || !category.trim()) {
      onNotify('Please enter Competition Name and Category (Step 1)', 'error');
      setStep(1);
      return false;
    }
    if (!organiserName.trim()) {
      onNotify('Please enter Organiser / Organisation Name (Step 2)', 'error');
      setStep(2);
      return false;
    }
    if (!registrationDeadline || !competitionDate) {
      onNotify('Please provide Registration Deadline and Competition Start Date (Step 4)', 'error');
      setStep(4);
      return false;
    }
    if (participationType === 'TEAM' && (!minTeamSize || !maxTeamSize)) {
      onNotify('Team size is mandatory when Participation Type is Team (Step 6)', 'error');
      setStep(6);
      return false;
    }
    return true;
  }

  function handleNext() {
    setStep((s) => Math.min(10, s + 1));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validateAll()) return;
    setSubmitting(true);
    try {
      const eligibilitySummary = [
        `Participants: ${eligibleParticipants}`,
        minClass || maxClass ? `Classes: ${minClass || 'Any'} to ${maxClass || 'Any'}` : null,
        eligibleBoards.length ? `Boards: ${eligibleBoards.join(', ')}` : null,
        eligibleGender !== 'All' ? `Gender: ${eligibleGender}` : null,
        minAge || maxAge ? `Age: ${minAge || 'Any'}-${maxAge || 'Any'}` : null,
        eligibilityInstructions.trim() || null,
      ]
        .filter(Boolean)
        .join(' | ');

      const venueSummary = [venueName, venueAddress, city, stateName, pinCode, mapsLink]
        .filter((v) => v.trim())
        .join(', ');

      const prizesSummary = [
        firstPrize ? `1st: ${firstPrize}` : null,
        secondPrize ? `2nd: ${secondPrize}` : null,
        thirdPrize ? `3rd: ${thirdPrize}` : null,
        specialAwards.filter(Boolean).length ? `Special: ${specialAwards.filter(Boolean).join(', ')}` : null,
      ]
        .filter(Boolean)
        .join(' | ');

      const endpoint = isEditing && editId ? `/super-admin/competitions/${editId}` : '/super-admin/competitions';
      await apiRequest(endpoint, accessToken, {
        method: isEditing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name: name.trim(),
          organiserName: organiserName.trim(),
          category,
          participationType,
          description: description.trim() || undefined,
          rules: rules.trim() || undefined,
          eligibility: eligibilitySummary || undefined,
          registrationDeadline,
          competitionDate,
          venueOrLink: venueSummary ? venueSummary.slice(0, 255) : undefined,
          maxTeamSize: isIndividualOnly ? undefined : Number(maxTeamSize) || undefined,
          prizes: prizesSummary || undefined,
          metadata: {
            bannerUrl,
            contactPerson,
            mobileNumber,
            emailAddress,
            organisationAddress,
            organiserWebsite,
            verificationStatus,
            eligibleParticipants,
            minClass,
            maxClass,
            eligibleBoards,
            eligibleGender,
            minAge,
            maxAge,
            eligibleSchools,
            eligibilityInstructions,
            registrationStartDate,
            competitionEndDate,
            reportingTime,
            startTime,
            endTime,
            venueName,
            venueAddress,
            city,
            stateName,
            pinCode,
            mapsLink,
            venueInstructions,
            maxIndividual,
            minTeamSize,
            maxTeamsPerSchool,
            maxParticipantsPerSchool,
            schoolConfirmationRequired,
            studentApprovalRequired,
            registrationApproval,
            feeMode,
            feeAmount,
            feeType,
            paymentMethod,
            paymentInstructions,
            refundPolicy,
            rounds,
            reportingInstructions,
            judgeAssignment,
            criteria,
            maxMarks,
            tieBreakingRules,
            evaluationInstructions,
            firstPrize,
            secondPrize,
            thirdPrize,
            participationCert,
            winnerCert,
            specialAwards,
            certTemplate,
            contactInfo,
            terms,
          },
          status: status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
        }),
      });
      onNotify(isEditing ? 'Competition updated successfully' : 'Competition created successfully', 'success');
      await onCreated();
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create competition', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SaModal title={isEditing ? 'Edit Competition' : 'Create Competition'} closeOnBackdrop={false} onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
          Competition setup · {SECTION_TITLES[step - 1]}
        </span>
        <span className="sap-pill" style={{ fontSize: '0.72rem' }}>
          Step {step} of 10
        </span>
      </div>
      <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.08)', marginBottom: 16, overflow: 'hidden' }}>
        <div style={{ width: `${(step / 10) * 100}%`, height: '100%', background: 'var(--accent, #ec6a8e)', transition: 'width 0.2s ease' }} />
      </div>

      <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 700 }}>{SECTION_TITLES[step - 1]}</h3>

      {loadingDetails ? (
        <div style={{ padding: '32px 0', textAlign: 'center', color: 'var(--muted)' }}>Loading competition details...</div>
      ) : (
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div>
        {step === 1 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>Competition Name *</label><input className="sap-input" required value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="sap-field"><label>Competition Category *</label><select className="sap-select" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div className="sap-field"><label>Competition Type</label><select className="sap-select" value={participationType} onChange={(e) => setParticipationType(e.target.value as 'INDIVIDUAL' | 'TEAM' | 'BOTH')}><option value="INDIVIDUAL">Individual</option><option value="TEAM">Team</option><option value="BOTH">Both</option></select></div>
            <div className="sap-field"><label>Competition Status</label><select className="sap-select" value={status} onChange={(e) => setStatus(e.target.value as 'PUBLISHED' | 'DRAFT')}><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option></select></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Competition Banner (URL)</label><input className="sap-input" placeholder="https://..." value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} /></div>
            <div className="sap-field"><label>Competition Description</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 48 }} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="sap-field"><label>Competition Rules</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 48 }} value={rules} onChange={(e) => setRules(e.target.value)} /></div>
          </div>
        )}

        {step === 2 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>Organiser / Organisation Name *</label><input className="sap-input" required value={organiserName} onChange={(e) => setOrganiserName(e.target.value)} /></div>
            <div className="sap-field"><label>Contact Person Name</label><input className="sap-input" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} /></div>
            <div className="sap-field"><label>Mobile Number</label><input type="tel" className="sap-input" value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} /></div>
            <div className="sap-field"><label>Email Address</label><input type="email" className="sap-input" value={emailAddress} onChange={(e) => setEmailAddress(e.target.value)} /></div>
            <div className="sap-field"><label>Organiser Website (optional)</label><input type="url" className="sap-input" value={organiserWebsite} onChange={(e) => setOrganiserWebsite(e.target.value)} /></div>
            <div className="sap-field"><label>Verification Status</label><select className="sap-select" value={verificationStatus} onChange={(e) => setVerificationStatus(e.target.value as 'Verified' | 'Pending')}><option value="Verified">Verified</option><option value="Pending">Pending</option></select></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Organisation Address</label><input className="sap-input" value={organisationAddress} onChange={(e) => setOrganisationAddress(e.target.value)} /></div>
          </div>
        )}

        {step === 3 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>Eligible Participants</label><select className="sap-select" value={eligibleParticipants} onChange={(e) => setEligibleParticipants(e.target.value as 'Students' | 'Schools' | 'Both')}><option value="Students">Students</option><option value="Schools">Schools</option><option value="Both">Both</option></select></div>
            <div className="sap-field"><label>Eligible Gender</label><select className="sap-select" value={eligibleGender} onChange={(e) => setEligibleGender(e.target.value as 'All' | 'Male' | 'Female')}><option value="All">All</option><option value="Male">Male</option><option value="Female">Female</option></select></div>
            <div className="sap-field"><label>Minimum Class</label><select className="sap-select" value={minClass} onChange={(e) => setMinClass(e.target.value)}><option value="">Select...</option>{CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div className="sap-field"><label>Maximum Class</label><select className="sap-select" value={maxClass} onChange={(e) => setMaxClass(e.target.value)}><option value="">Select...</option>{CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
            <div className="sap-field"><label>Minimum Age</label><input type="number" className="sap-input" placeholder="Minimum age" value={minAge} onChange={(e) => setMinAge(e.target.value)} /></div>
            <div className="sap-field"><label>Maximum Age</label><input type="number" className="sap-input" placeholder="Maximum age" value={maxAge} onChange={(e) => setMaxAge(e.target.value)} /></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}>
              <label>Eligible Boards</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {BOARDS.map((b) => (
                  <button key={b} type="button" className={`sap-btn ${eligibleBoards.includes(b) ? 'sap-btn-primary' : ''}`} style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={() => toggleBoard(b)}>
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <div className="sap-field"><label>Eligible Schools</label><select className="sap-select" value={eligibleSchools} onChange={(e) => setEligibleSchools(e.target.value as 'All Schools' | 'Selected Schools')}><option value="All Schools">All Schools</option><option value="Selected Schools">Selected Schools</option></select></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Eligibility Instructions</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 56 }} placeholder="e.g. Students studying in Classes 6-12 can participate." value={eligibilityInstructions} onChange={(e) => setEligibilityInstructions(e.target.value)} /></div>
          </div>
        )}

        {step === 4 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>Registration Start Date</label><input type="date" className="sap-input" value={registrationStartDate} onChange={(e) => setRegistrationStartDate(e.target.value)} /></div>
            <div className="sap-field"><label>Registration Deadline *</label><input type="date" className="sap-input" required value={registrationDeadline} onChange={(e) => setRegistrationDeadline(e.target.value)} /></div>
            <div className="sap-field"><label>Competition Start Date *</label><input type="date" className="sap-input" required value={competitionDate} onChange={(e) => setCompetitionDate(e.target.value)} /></div>
            <div className="sap-field"><label>Competition End Date</label><input type="date" className="sap-input" value={competitionEndDate} onChange={(e) => setCompetitionEndDate(e.target.value)} /></div>
            <div className="sap-field"><label>Reporting Time</label><input type="time" className="sap-input" value={reportingTime} onChange={(e) => setReportingTime(e.target.value)} /></div>
            <div className="sap-field"><label>Competition Start Time</label><input type="time" className="sap-input" value={startTime} onChange={(e) => setStartTime(e.target.value)} /></div>
            <div className="sap-field"><label>Competition End Time</label><input type="time" className="sap-input" value={endTime} onChange={(e) => setEndTime(e.target.value)} /></div>
          </div>
        )}

        {step === 5 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>Competition Mode</label><input className="sap-input" readOnly value="Offline" /></div>
            <div className="sap-field"><label>Venue Name</label><input className="sap-input" placeholder="e.g. Palace Grounds" value={venueName} onChange={(e) => setVenueName(e.target.value)} /></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Venue Address</label><input className="sap-input" value={venueAddress} onChange={(e) => setVenueAddress(e.target.value)} /></div>
            <div className="sap-field"><label>City</label><input className="sap-input" value={city} onChange={(e) => setCity(e.target.value)} /></div>
            <div className="sap-field"><label>State</label><select className="sap-select" value={stateName} onChange={(e) => setStateName(e.target.value)}><option value="">Select...</option>{STATES.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
            <div className="sap-field"><label>PIN Code</label><input className="sap-input" value={pinCode} onChange={(e) => setPinCode(e.target.value)} /></div>
            <div className="sap-field"><label>Google Maps Link</label><input type="url" className="sap-input" value={mapsLink} onChange={(e) => setMapsLink(e.target.value)} /></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Venue Instructions</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 56 }} value={venueInstructions} onChange={(e) => setVenueInstructions(e.target.value)} /></div>
          </div>
        )}

        {step === 6 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>Participation Type</label><select className="sap-select" value={participationType} onChange={(e) => setParticipationType(e.target.value as 'INDIVIDUAL' | 'TEAM' | 'BOTH')}><option value="INDIVIDUAL">Individual</option><option value="TEAM">Team</option><option value="BOTH">Both</option></select></div>
            <div className="sap-field"><label>Max Individual Participants</label><input type="number" className="sap-input" value={maxIndividual} onChange={(e) => setMaxIndividual(e.target.value)} /></div>
            <div className="sap-field"><label>Minimum Team Size {participationType === 'TEAM' ? '*' : ''}</label><input type="number" className="sap-input" disabled={isIndividualOnly} value={minTeamSize} onChange={(e) => setMinTeamSize(e.target.value)} /></div>
            <div className="sap-field"><label>Maximum Team Size {participationType === 'TEAM' ? '*' : ''}</label><input type="number" className="sap-input" disabled={isIndividualOnly} value={maxTeamSize} onChange={(e) => setMaxTeamSize(e.target.value)} /></div>
            <div className="sap-field"><label>Max Teams Per School</label><input type="number" className="sap-input" disabled={isIndividualOnly} value={maxTeamsPerSchool} onChange={(e) => setMaxTeamsPerSchool(e.target.value)} /></div>
            <div className="sap-field"><label>Max Participants Per School</label><input type="number" className="sap-input" value={maxParticipantsPerSchool} onChange={(e) => setMaxParticipantsPerSchool(e.target.value)} /></div>
            <div className="sap-field"><label>School Confirmation Required</label><select className="sap-select" value={schoolConfirmationRequired} onChange={(e) => setSchoolConfirmationRequired(e.target.value as 'Yes' | 'No')}><option value="Yes">Yes</option><option value="No">No</option></select></div>
            <div className="sap-field"><label>Student Approval Required</label><select className="sap-select" value={studentApprovalRequired} onChange={(e) => setStudentApprovalRequired(e.target.value as 'Yes' | 'No')}><option value="Yes">Yes</option><option value="No">No</option></select></div>
            <div className="sap-field"><label>Registration Approval</label><select className="sap-select" value={registrationApproval} onChange={(e) => setRegistrationApproval(e.target.value as 'Manual' | 'Automatic')}><option value="Manual">Manual</option><option value="Automatic">Automatic</option></select></div>
          </div>
        )}

        {step === 7 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>Participation Fee</label><select className="sap-select" value={feeMode} onChange={(e) => setFeeMode(e.target.value as 'Free' | 'Paid')}><option value="Free">Free</option><option value="Paid">Paid</option></select></div>
            <div className="sap-field"><label>Fee Amount (INR)</label><input type="number" className="sap-input" disabled={feeMode === 'Free'} value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} /></div>
            <div className="sap-field"><label>Fee Type</label><select className="sap-select" disabled={feeMode === 'Free'} value={feeType} onChange={(e) => setFeeType(e.target.value as 'Per Student' | 'Per Team')}><option value="Per Student">Per Student</option><option value="Per Team">Per Team</option></select></div>
            <div className="sap-field"><label>Payment Method</label><select className="sap-select" disabled={feeMode === 'Free'} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'Online' | 'Offline' | 'Both')}><option value="Online">Online</option><option value="Offline">Offline</option><option value="Both">Both</option></select></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Payment Instructions</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 56 }} value={paymentInstructions} onChange={(e) => setPaymentInstructions(e.target.value)} /></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Refund Policy</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 56 }} value={refundPolicy} onChange={(e) => setRefundPolicy(e.target.value)} /></div>
          </div>
        )}

        {step === 8 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rounds.map((r, idx) => (
              <div key={idx} className="sap-grid-2" style={{ padding: 10, borderRadius: 8, background: 'rgba(255,255,255,0.03)' }}>
                <div className="sap-field"><label>Round {idx + 1} Name</label><input className="sap-input" value={r.name} onChange={(e) => setRounds(rounds.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))} /></div>
                <div className="sap-field"><label>Round Date</label><input type="date" className="sap-input" value={r.date} onChange={(e) => setRounds(rounds.map((x, i) => (i === idx ? { ...x, date: e.target.value } : x)))} /></div>
                <div className="sap-field"><label>Start Time</label><input type="time" className="sap-input" value={r.startTime} onChange={(e) => setRounds(rounds.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x)))} /></div>
                <div className="sap-field"><label>End Time</label><input type="time" className="sap-input" value={r.endTime} onChange={(e) => setRounds(rounds.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x)))} /></div>
                <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Round Description</label><input className="sap-input" value={r.description} onChange={(e) => setRounds(rounds.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))} /></div>
              </div>
            ))}
            <button type="button" className="sap-btn" onClick={() => setRounds([...rounds, { name: `Round ${rounds.length + 1}`, date: '', startTime: '', endTime: '', description: '' }])}>+ Add Round</button>
            <div className="sap-field"><label>Reporting Instructions</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 56 }} value={reportingInstructions} onChange={(e) => setReportingInstructions(e.target.value)} /></div>
          </div>
        )}

        {step === 9 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="sap-grid-2">
              <div className="sap-field"><label>Judge Assignment</label><input className="sap-input" placeholder="Registered judge emails or IDs" value={judgeAssignment} onChange={(e) => setJudgeAssignment(e.target.value)} /></div>
              <div className="sap-field"><label>Maximum Marks</label><input type="number" className="sap-input" value={maxMarks} onChange={(e) => setMaxMarks(e.target.value)} /></div>
            </div>
            {criteria.map((c, idx) => (
              <div key={idx} className="sap-grid-2">
                <div className="sap-field"><label>Criteria {idx + 1}</label><input className="sap-input" value={c.name} onChange={(e) => setCriteria(criteria.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))} /></div>
                <div className="sap-field"><label>Weightage (%)</label><input type="number" className="sap-input" value={c.weightage} onChange={(e) => setCriteria(criteria.map((x, i) => (i === idx ? { ...x, weightage: e.target.value } : x)))} /></div>
              </div>
            ))}
            <button type="button" className="sap-btn" onClick={() => setCriteria([...criteria, { name: '', weightage: '0' }])}>+ Add Criteria</button>
            <div className="sap-field"><label>Tie-Breaking Rules</label><input className="sap-input" value={tieBreakingRules} onChange={(e) => setTieBreakingRules(e.target.value)} /></div>
            <div className="sap-field"><label>Evaluation Instructions</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 56 }} value={evaluationInstructions} onChange={(e) => setEvaluationInstructions(e.target.value)} /></div>
          </div>
        )}

        {step === 10 && (
          <div className="sap-grid-2">
            <div className="sap-field"><label>First Prize</label><input className="sap-input" value={firstPrize} onChange={(e) => setFirstPrize(e.target.value)} /></div>
            <div className="sap-field"><label>Second Prize</label><input className="sap-input" value={secondPrize} onChange={(e) => setSecondPrize(e.target.value)} /></div>
            <div className="sap-field"><label>Third Prize</label><input className="sap-input" value={thirdPrize} onChange={(e) => setThirdPrize(e.target.value)} /></div>
            <div className="sap-field"><label>Certificate Template</label><input className="sap-input" value={certTemplate} onChange={(e) => setCertTemplate(e.target.value)} /></div>
            <div className="sap-field"><label>Participation Certificate</label><select className="sap-select" value={participationCert} onChange={(e) => setParticipationCert(e.target.value as 'Yes' | 'No')}><option value="Yes">Yes</option><option value="No">No</option></select></div>
            <div className="sap-field"><label>Winner Certificate</label><select className="sap-select" value={winnerCert} onChange={(e) => setWinnerCert(e.target.value as 'Yes' | 'No')}><option value="Yes">Yes</option><option value="No">No</option></select></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}>
              <label>Special Awards</label>
              <input className="sap-input" value={specialAwards.join(', ')} onChange={(e) => setSpecialAwards(e.target.value.split(',').map((s) => s.trim()))} />
            </div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Competition Contact Information</label><input className="sap-input" value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} /></div>
            <div className="sap-field" style={{ gridColumn: '1 / -1' }}><label>Terms & Conditions</label><textarea rows={2} className="sap-textarea" style={{ minHeight: 56 }} value={terms} onChange={(e) => setTerms(e.target.value)} /></div>
            <div className="sap-field"><label>Publication Approval</label><select className="sap-select" value={status} onChange={(e) => setStatus(e.target.value as 'PUBLISHED' | 'DRAFT')}><option value="PUBLISHED">Publish</option><option value="DRAFT">Save Draft</option></select></div>
          </div>
        )}

        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <button type="button" className="sap-btn" disabled={step === 1 || submitting} onClick={() => setStep((s) => Math.max(1, s - 1))}>
            Back
          </button>
          {step < 10 ? (
            <button key="next-btn" type="button" className="sap-btn sap-btn-primary" onClick={handleNext}>
              Next →
            </button>
          ) : (
            <button key="submit-btn" type="submit" className="sap-btn sap-btn-primary" disabled={submitting}>
              {submitting ? (isEditing ? 'Saving...' : 'Creating...') : isEditing ? 'Save Changes' : 'Create Competition'}
            </button>
          )}
        </div>
      </form>
      )}
    </SaModal>
  );
}
