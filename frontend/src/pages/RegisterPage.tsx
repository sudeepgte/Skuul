import { useState, type FormEvent } from 'react';
import roleSchoolImg from '../assets/landing/role-school.jpg';
import roleStudentImg from '../assets/landing/role-student.jpg';
import roleTeacherImg from '../assets/landing/role-teacher.jpg';
import { AuthHeader } from '../auth/AuthHeader';
import '../auth/auth.css';
import { ArrowRightIcon, SparkleIcon } from '../landing/icons';

const API_BASE_URL = '/api/v1';

export type RegisterRole = 'SCHOOL_ADMIN' | 'TEACHER' | 'USER';

const ROLE_META: Record<
  RegisterRole,
  {
    label: string;
    heading: string;
    sub: string;
    cardTitle: string;
    cardSub: string;
    photo: string;
    tone: string;
    benefits: string[];
  }
> = {
  USER: {
    label: 'Student',
    heading: 'Start Your Journey with Skiilskuul',
    sub: 'Learn, connect, compete and showcase your talents with a community built for your growth.',
    cardTitle: 'Create Your Student Account',
    cardSub: 'Join Skiilskuul using your approved School Code and begin your learning journey.',
    photo: roleStudentImg,
    tone: '',
    benefits: [
      'Learn new skills & track assignments',
      'Participate in clubs & competitions',
      'Build your verified Talent Passport',
    ],
  },
  TEACHER: {
    label: 'Teacher',
    heading: 'Guide and Inspire Every Learner',
    sub: 'Mentor students, coordinate clubs, and power classroom learning inside your verified school.',
    cardTitle: 'Create Your Teacher Account',
    cardSub: 'Register with your approved School Code. Your School Admin will verify your profile.',
    photo: roleTeacherImg,
    tone: 'lavender',
    benefits: [
      'Manage classes & learning activities',
      'Coordinate clubs & competition teams',
      'Verify eligible student achievements',
    ],
  },
  SCHOOL_ADMIN: {
    label: 'School Admin',
    heading: 'Bring Your School onto Skiilskuul',
    sub: 'Manage teachers, students, clubs, events, competitions, consent records, and live reports in one place.',
    cardTitle: 'Register Your School',
    cardSub: 'Applications are reviewed by Super Admin before your School Admin Dashboard unlocks.',
    photo: roleSchoolImg,
    tone: 'pink',
    benefits: [
      'Auto-generated unique School Code',
      'Approve teachers & students securely',
      'Live multi-tenant analytics & reports',
    ],
  },
};

const STUDENT_STEPS = ['School', 'Student', 'Guardian', 'Account & Consent', 'Review'] as const;

interface RegisterResponse {
  success: boolean;
  data?: {
    user: {
      id: string;
      email: string;
      fullName: string | null;
      role: string;
      status: string;
    };
    school?: {
      id: string;
      name: string;
      code: string;
      status: string;
    };
  };
  error?: {
    message: string;
  };
}

interface RegisterPageProps {
  role: RegisterRole;
  onChangeRole?: (role: RegisterRole) => void;
  onBackHome: () => void;
  onNavigateSignIn: () => void;
}

export function RegisterPage({
  role,
  onChangeRole,
  onBackHome,
  onNavigateSignIn,
}: RegisterPageProps) {
  const meta = ROLE_META[role];
  const [step, setStep] = useState(0);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // School Admin fields
  const [schoolName, setSchoolName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [schoolType, setSchoolType] = useState('Private');
  const [board, setBoard] = useState('CBSE');
  const [address, setAddress] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [documents, setDocuments] = useState<string[]>([]);

  // Shared School Code lookup
  const [schoolCode, setSchoolCode] = useState('');
  const [schoolLookingUp, setSchoolLookingUp] = useState(false);
  const [matchedSchoolName, setMatchedSchoolName] = useState<string | null>(null);
  const [schoolLookupError, setSchoolLookupError] = useState<string | null>(null);

  // Teacher fields
  const [mobileNumber, setMobileNumber] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [department, setDepartment] = useState('');
  const [subject, setSubject] = useState('');
  const [qualification, setQualification] = useState('');
  const [designation, setDesignation] = useState('Teacher');
  const [experience, setExperience] = useState('');
  const [supportingDocuments, setSupportingDocuments] = useState<string[]>([]);

  // Student (USER) fields
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [studentId, setStudentId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [section, setSection] = useState('');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [parentName, setParentName] = useState('');
  const [parentContact, setParentContact] = useState('');
  const [privacyRead, setPrivacyRead] = useState(false);
  const [parentConsent, setParentConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registeredInfo, setRegisteredInfo] = useState<{
    email: string;
    role: string;
    schoolName?: string;
    schoolCode?: string;
    schoolStatus?: string;
  } | null>(null);

  async function handleSchoolCodeChange(value: string) {
    const formatted = value.toUpperCase();
    setSchoolCode(formatted);
    setMatchedSchoolName(null);
    setSchoolLookupError(null);
    if (formatted.trim().length >= 5) {
      setSchoolLookingUp(true);
      try {
        const res = await fetch(
          `${API_BASE_URL}/schools/by-code/${encodeURIComponent(formatted.trim())}`,
        );
        const json = (await res.json()) as { success?: boolean; data?: { name: string } };
        if (res.ok && json.success && json.data) {
          setMatchedSchoolName(json.data.name);
        } else {
          setSchoolLookupError('No matching approved school found for this School Code.');
        }
      } catch {
        setSchoolLookupError('Unable to verify School Code right now.');
      } finally {
        setSchoolLookingUp(false);
      }
    }
  }

  function validateStudentStep(targetStep: number): string | null {
    if (targetStep === 0) {
      if (!schoolCode.trim()) return 'Please enter your School Code.';
      if (!matchedSchoolName) return 'Please enter a valid School Code and wait for school verification.';
      if (!admissionNumber.trim()) return 'Admission Number is required.';
    }
    if (targetStep === 1) {
      if (!fullName.trim()) return 'Full Name is required.';
      if (!dateOfBirth.trim()) return 'Date of Birth is required.';
      if (!studentClass.trim()) return 'Class is required.';
      if (!section.trim()) return 'Section is required.';
      if (!academicYear.trim()) return 'Academic Year is required.';
    }
    if (targetStep === 2) {
      if (!parentName.trim()) return 'Parent/Guardian Name is required.';
      if (!parentContact.trim()) return 'Parent/Guardian Contact is required.';
    }
    if (targetStep === 3) {
      if (!email.trim() || !email.includes('@')) return 'Please enter a valid email address.';
      if (password.length < 8) return 'Password must be at least 8 characters.';
      if (!privacyRead || !parentConsent) {
        return 'Please accept both Privacy Policy and Parent/Guardian Consent acknowledgements.';
      }
    }
    return null;
  }

  function nextStep() {
    const err = validateStudentStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((s) => Math.min(STUDENT_STEPS.length - 1, s + 1));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (role === 'USER') {
      for (let i = 0; i <= 3; i++) {
        const stepErr = validateStudentStep(i);
        if (stepErr) {
          setStep(i);
          setError(stepErr);
          return;
        }
      }
    }

    if (role === 'TEACHER' && !matchedSchoolName) {
      setError('Please enter a valid School Code before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        email: email.trim(),
        password,
        role,
      };
      if (fullName.trim()) body.fullName = fullName.trim();

      if (role === 'SCHOOL_ADMIN') {
        body.schoolName = schoolName.trim();
        if (registrationNumber.trim()) body.registrationNumber = registrationNumber.trim();
        if (schoolType.trim()) body.schoolType = schoolType.trim();
        if (board.trim()) body.board = board.trim();
        if (address.trim()) body.address = address.trim();
        if (contactEmail.trim()) body.contactEmail = contactEmail.trim();
        if (contactNumber.trim()) body.contactNumber = contactNumber.trim();
        if (principalName.trim()) body.principalName = principalName.trim();
        if (documents.length > 0) body.documents = documents;
      }

      if (role === 'TEACHER') {
        body.schoolCode = schoolCode.trim().toUpperCase();
        if (mobileNumber.trim()) body.mobileNumber = mobileNumber.trim();
        if (employeeId.trim()) body.employeeId = employeeId.trim();
        if (department.trim()) body.department = department.trim();
        if (subject.trim()) body.subject = subject.trim();
        if (qualification.trim()) body.qualification = qualification.trim();
        if (designation.trim()) body.designation = designation.trim();
        if (experience.trim()) body.experience = experience.trim();
        if (supportingDocuments.length > 0) body.supportingDocuments = supportingDocuments;
      }

      if (role === 'USER') {
        body.consentAccepted = true;
        body.schoolCode = schoolCode.trim().toUpperCase();
        body.admissionNumber = admissionNumber.trim();
        if (studentId.trim()) body.studentId = studentId.trim();
        body.dateOfBirth = dateOfBirth.trim();
        if (mobileNumber.trim()) body.mobileNumber = mobileNumber.trim();
        body.studentClass = studentClass.trim();
        body.section = section.trim();
        body.academicYear = academicYear.trim();
        body.parentName = parentName.trim();
        body.parentContact = parentContact.trim();
      }

      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as RegisterResponse;
      if (!response.ok || !payload.success || !payload.data) {
        setError(payload.error?.message ?? 'Registration failed.');
        return;
      }

      setRegisteredInfo({
        email: payload.data.user.email,
        role: payload.data.user.role,
        schoolName: payload.data.school?.name,
        schoolCode: payload.data.school?.code,
        schoolStatus: payload.data.school?.status,
      });
      setPassword('');
    } catch {
      setError('Unable to reach the registration API. Verify the backend is running.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sk-auth-page">
      <AuthHeader
        activePage="register"
        onNavigateHome={onBackHome}
        onNavigateSignIn={onNavigateSignIn}
        onNavigateRegister={(nextRole) => {
          setError(null);
          setRegisteredInfo(null);
          setStep(0);
          onChangeRole?.(nextRole);
        }}
      />

      <main className="sk-auth-main">
        <section className="sk-auth-visual">
          <div className="sk-auth-eyebrow">
            <span className="sk-auth-dot" />
            <span>{meta.label} Registration</span>
          </div>
          <h2>
            Your Journey. <span className="sk-auth-accent">Your Talent.</span> Your Opportunities.
          </h2>
          <p>{meta.sub}</p>
          <div className="sk-auth-visual-wrap">
            <div className="sk-auth-orb-pink" aria-hidden="true" />
            <div className="sk-auth-orb-teal" aria-hidden="true" />
            <div className={`skl-photo-blend sk-auth-photo-card ${meta.tone}`}>
              <img src={meta.photo} alt={`${meta.label} joining Skiilskuul`} />
            </div>
          </div>
          <div className="sk-auth-benefits">
            {meta.benefits.map((b) => (
              <div key={b} className="sk-auth-benefit">
                <span className="sk-auth-benefit-dot">
                  <SparkleIcon color="#BFE5E2" />
                </span>
                <span>{b}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="sk-auth-card">
          <h1>{meta.cardTitle}</h1>
          <p className="sk-auth-subtitle">{meta.cardSub}</p>

          {error && (
            <div className="sk-alert sk-alert-err" role="alert">
              {error}
            </div>
          )}

          {registeredInfo ? (
            <div>
              <div className="sk-alert sk-alert-ok" role="status">
                <strong>Registration submitted successfully</strong>
                <div style={{ marginTop: 8 }}>
                  Account <span className="mono">{registeredInfo.email}</span> (
                  {registeredInfo.role === 'USER' ? 'STUDENT' : registeredInfo.role})
                  {registeredInfo.role === 'USER' || registeredInfo.role === 'TEACHER'
                    ? ' is pending verification by your School Admin. You will be able to sign in once approved.'
                    : ' is active and ready to sign in.'}
                </div>
                {registeredInfo.schoolName && (
                  <div style={{ marginTop: 8 }}>
                    School: <strong>{registeredInfo.schoolName}</strong> (Code:{' '}
                    <span className="mono">{registeredInfo.schoolCode}</span>)
                    {registeredInfo.role === 'SCHOOL_ADMIN' && (
                      <>
                        {' '}
                        — status <strong className="mono">{registeredInfo.schoolStatus}</strong> (pending Super Admin approval)
                      </>
                    )}
                  </div>
                )}
              </div>
              <div className="sk-form-actions">
                <button type="button" className="sk-btn-ghost" onClick={onBackHome}>
                  Back to Home
                </button>
                <button type="button" className="sk-btn-purple" onClick={onNavigateSignIn}>
                  <span>Go to Sign In</span>
                  <ArrowRightIcon size={16} />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)}>
              {/* ---- STUDENT MULTI-STEP WIZARD ---- */}
              {role === 'USER' && (
                <>
                  <div className="sk-stepper" aria-label="Registration progress">
                    {STUDENT_STEPS.map((label, idx) => (
                      <button
                        key={label}
                        type="button"
                        className={`sk-step-pill ${step === idx ? 'active' : step > idx ? 'done' : ''}`}
                        onClick={() => {
                          if (idx < step) {
                            setError(null);
                            setStep(idx);
                          }
                        }}
                      >
                        {idx + 1}. {label}
                      </button>
                    ))}
                  </div>

                  {step === 0 && (
                    <div>
                      <h3 className="sk-form-section-title">Section A · School Information</h3>
                      <div className="sk-form-grid">
                        <div className="sk-field">
                          <label htmlFor="student-school-code">
                            School Code <span className="sk-req">*</span>
                          </label>
                          <input
                            id="student-school-code"
                            className="sk-input"
                            type="text"
                            required
                            placeholder="e.g. SKL-AC9CC1"
                            value={schoolCode}
                            onChange={(e) => void handleSchoolCodeChange(e.target.value)}
                          />
                          {schoolLookingUp && <span className="sk-field-hint">Checking school code…</span>}
                          {schoolLookupError && <span className="sk-field-err">{schoolLookupError}</span>}
                        </div>
                        <div className="sk-field">
                          <label htmlFor="student-school-name">School Name (Auto-Identified)</label>
                          <input
                            id="student-school-name"
                            className="sk-input"
                            type="text"
                            disabled
                            value={matchedSchoolName ?? ''}
                            placeholder="Enter valid School Code"
                          />
                          {matchedSchoolName && (
                            <span className="sk-field-ok">Verified: {matchedSchoolName}</span>
                          )}
                        </div>
                        <div className="sk-field">
                          <label htmlFor="admission-number">
                            Admission Number <span className="sk-req">*</span>
                          </label>
                          <input
                            id="admission-number"
                            className="sk-input"
                            type="text"
                            required
                            placeholder="Used to match school records"
                            value={admissionNumber}
                            onChange={(e) => setAdmissionNumber(e.target.value)}
                          />
                        </div>
                        <div className="sk-field">
                          <label htmlFor="student-id">
                            Student ID <span className="sk-opt">(optional)</span>
                          </label>
                          <input
                            id="student-id"
                            className="sk-input"
                            type="text"
                            placeholder="School identifier"
                            value={studentId}
                            onChange={(e) => setStudentId(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 1 && (
                    <div>
                      <h3 className="sk-form-section-title">Section B · Student Information</h3>
                      <div className="sk-form-grid">
                        <div className="sk-field full">
                          <label htmlFor="full-name">
                            Full Name <span className="sk-req">*</span>
                          </label>
                          <input
                            id="full-name"
                            className="sk-input"
                            type="text"
                            required
                            placeholder="Your full name"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                          />
                        </div>
                        <div className="sk-field">
                          <label htmlFor="dob">
                            Date of Birth <span className="sk-req">*</span>
                          </label>
                          <input
                            id="dob"
                            className="sk-input"
                            type="date"
                            required
                            value={dateOfBirth}
                            onChange={(e) => setDateOfBirth(e.target.value)}
                          />
                        </div>
                        <div className="sk-field">
                          <label htmlFor="student-mobile">
                            Mobile Number <span className="sk-opt">(optional)</span>
                          </label>
                          <input
                            id="student-mobile"
                            className="sk-input"
                            type="tel"
                            placeholder="Contact number"
                            value={mobileNumber}
                            onChange={(e) => setMobileNumber(e.target.value)}
                          />
                        </div>
                        <div className="sk-field">
                          <label htmlFor="student-class">
                            Class <span className="sk-req">*</span>
                          </label>
                          <input
                            id="student-class"
                            className="sk-input"
                            type="text"
                            required
                            placeholder="e.g. Grade 10"
                            value={studentClass}
                            onChange={(e) => setStudentClass(e.target.value)}
                          />
                        </div>
                        <div className="sk-field">
                          <label htmlFor="student-section">
                            Section <span className="sk-req">*</span>
                          </label>
                          <input
                            id="student-section"
                            className="sk-input"
                            type="text"
                            required
                            placeholder="e.g. A"
                            value={section}
                            onChange={(e) => setSection(e.target.value)}
                          />
                        </div>
                        <div className="sk-field full">
                          <label htmlFor="academic-year">
                            Academic Year <span className="sk-req">*</span>
                          </label>
                          <input
                            id="academic-year"
                            className="sk-input"
                            type="text"
                            required
                            placeholder="2026-2027"
                            value={academicYear}
                            onChange={(e) => setAcademicYear(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div>
                      <h3 className="sk-form-section-title">Section C · Parent / Guardian Information</h3>
                      <p className="sk-field-hint" style={{ marginTop: 0, marginBottom: 14 }}>
                        Parent/guardian contact information is stored privately and only used for
                        authorised school verification and consent communication.
                      </p>
                      <div className="sk-form-grid">
                        <div className="sk-field">
                          <label htmlFor="parent-name">
                            Parent/Guardian Name <span className="sk-req">*</span>
                          </label>
                          <input
                            id="parent-name"
                            className="sk-input"
                            type="text"
                            required
                            placeholder="Guardian full name"
                            value={parentName}
                            onChange={(e) => setParentName(e.target.value)}
                          />
                        </div>
                        <div className="sk-field">
                          <label htmlFor="parent-contact">
                            Parent/Guardian Contact <span className="sk-req">*</span>
                          </label>
                          <input
                            id="parent-contact"
                            className="sk-input"
                            type="tel"
                            required
                            placeholder="Phone or email"
                            value={parentContact}
                            onChange={(e) => setParentContact(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div>
                      <h3 className="sk-form-section-title">Section D · Account &amp; Consent</h3>
                      <div className="sk-form-grid" style={{ marginBottom: 18 }}>
                        <div className="sk-field full">
                          <label htmlFor="register-email">
                            Email Address <span className="sk-req">*</span>
                          </label>
                          <input
                            id="register-email"
                            className="sk-input"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="student@school.edu"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                          />
                        </div>
                        <div className="sk-field full">
                          <label htmlFor="register-password">
                            Password <span className="sk-req">*</span>
                          </label>
                          <div className="sk-pw-wrap">
                            <input
                              id="register-password"
                              className="sk-input"
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              autoComplete="new-password"
                              placeholder="Minimum 8 characters"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                              type="button"
                              className="sk-pw-toggle"
                              onClick={() => setShowPassword((v) => !v)}
                            >
                              {showPassword ? 'Hide' : 'Show'}
                            </button>
                          </div>
                          <span className="sk-field-hint">Use at least 8 characters with letters and numbers.</span>
                        </div>
                      </div>

                      <div className="sk-consent-card">
                        <h4>Privacy and Data Consent</h4>
                        <p>
                          Skiilskuul collects and processes your student information only to manage
                          your verified school account, learning services, competitions, and
                          extracurricular activities.
                        </p>
                        <label className="sk-check-row">
                          <input
                            type="checkbox"
                            checked={privacyRead}
                            onChange={(e) => setPrivacyRead(e.target.checked)}
                          />
                          <span>I have read and understood the Privacy Policy.</span>
                        </label>
                        <label className="sk-check-row">
                          <input
                            type="checkbox"
                            checked={parentConsent}
                            onChange={(e) => setParentConsent(e.target.checked)}
                          />
                          <span>Parent/guardian consent has been provided, where required.</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {step === 4 && (
                    <div>
                      <h3 className="sk-form-section-title">Section E · Review &amp; Submit</h3>
                      <div className="sk-review-box">
                        <div><strong>School:</strong> {matchedSchoolName ?? '-'}</div>
                        <div><strong>School Code:</strong> <span className="mono">{schoolCode}</span></div>
                        <div><strong>Admission No.:</strong> <span className="mono">{admissionNumber}</span></div>
                        <div><strong>Full Name:</strong> {fullName}</div>
                        <div><strong>Class / Section:</strong> {studentClass} - {section}</div>
                        <div><strong>Academic Year:</strong> {academicYear}</div>
                        <div><strong>Guardian:</strong> {parentName}</div>
                        <div><strong>Email:</strong> {email}</div>
                      </div>
                      <p className="sk-field-hint" style={{ marginTop: 12 }}>
                        After submission, your account status will remain <strong>PENDING</strong>{' '}
                        until approved by your School Admin.
                      </p>
                    </div>
                  )}

                  <div className="sk-form-actions">
                    <button
                      type="button"
                      className="sk-btn-ghost"
                      disabled={step === 0}
                      onClick={() => {
                        setError(null);
                        setStep((s) => Math.max(0, s - 1));
                      }}
                    >
                      Back
                    </button>
                    {step < STUDENT_STEPS.length - 1 ? (
                      <button
                        key="student-step-continue"
                        type="button"
                        className="sk-btn-purple"
                        onClick={(e) => {
                          e.preventDefault();
                          nextStep();
                        }}
                      >
                        <span>Continue</span>
                        <ArrowRightIcon size={16} />
                      </button>
                    ) : (
                      <button
                        key="student-step-submit"
                        type="submit"
                        className="sk-btn-purple"
                        disabled={submitting}
                      >
                        <span>{submitting ? 'Creating account...' : 'Create Student Account'}</span>
                        <ArrowRightIcon size={16} />
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* ---- SCHOOL ADMIN FORM ---- */}
              {role === 'SCHOOL_ADMIN' && (
                <>
                  <div className="sk-form-grid">
                    <div className="sk-field">
                      <label htmlFor="school-name">School Name <span className="sk-req">*</span></label>
                      <input id="school-name" className="sk-input" required minLength={2} value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="school-code">School Code</label>
                      <input id="school-code" className="sk-input" disabled value="Auto-generated by platform" />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="registration-number">Registration Number <span className="sk-req">*</span></label>
                      <input id="registration-number" className="sk-input" required value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="school-type">School Type</label>
                      <select id="school-type" className="sk-select" value={schoolType} onChange={(e) => setSchoolType(e.target.value)}>
                        <option value="Private">Private</option>
                        <option value="Government">Government</option>
                        <option value="Aided">Aided</option>
                        <option value="International">International</option>
                      </select>
                    </div>
                    <div className="sk-field">
                      <label htmlFor="board">Board</label>
                      <select id="board" className="sk-select" value={board} onChange={(e) => setBoard(e.target.value)}>
                        <option value="CBSE">CBSE</option>
                        <option value="ICSE">ICSE</option>
                        <option value="State Board">State Board</option>
                        <option value="IB">IB</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div className="sk-field">
                      <label htmlFor="principal-name">Principal Name <span className="sk-req">*</span></label>
                      <input id="principal-name" className="sk-input" required value={principalName} onChange={(e) => setPrincipalName(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="contact-email">Official Email <span className="sk-req">*</span></label>
                      <input id="contact-email" className="sk-input" type="email" required value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="contact-number">Contact Number <span className="sk-req">*</span></label>
                      <input id="contact-number" className="sk-input" type="tel" required value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
                    </div>
                    <div className="sk-field full">
                      <label htmlFor="address">Address <span className="sk-req">*</span></label>
                      <input id="address" className="sk-input" required value={address} onChange={(e) => setAddress(e.target.value)} />
                    </div>
                    <div className="sk-field full">
                      <label htmlFor="documents">Verification Documents <span className="sk-opt">(optional)</span></label>
                      <input
                        id="documents"
                        type="file"
                        multiple
                        onChange={(e) => setDocuments(Array.from(e.target.files ?? []).map((f) => f.name))}
                      />
                      {documents.length > 0 && <span className="sk-field-hint">Selected: {documents.join(', ')}</span>}
                    </div>
                    <div className="sk-field">
                      <label htmlFor="full-name">Admin Full Name <span className="sk-req">*</span></label>
                      <input id="full-name" className="sk-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="register-email">Admin Login Email <span className="sk-req">*</span></label>
                      <input id="register-email" className="sk-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="sk-field full">
                      <label htmlFor="register-password">Password <span className="sk-req">*</span></label>
                      <div className="sk-pw-wrap">
                        <input id="register-password" className="sk-input" type={showPassword ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                        <button type="button" className="sk-pw-toggle" onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Hide' : 'Show'}</button>
                      </div>
                    </div>
                  </div>
                  <div className="sk-form-actions">
                    <span />
                    <button type="submit" className="sk-btn-purple" disabled={submitting}>
                      <span>{submitting ? 'Submitting...' : 'Register School'}</span>
                      <ArrowRightIcon size={16} />
                    </button>
                  </div>
                </>
              )}

              {/* ---- TEACHER FORM ---- */}
              {role === 'TEACHER' && (
                <>
                  <div className="sk-form-grid">
                    <div className="sk-field">
                      <label htmlFor="teacher-school-code">School Code <span className="sk-req">*</span></label>
                      <input id="teacher-school-code" className="sk-input" required placeholder="e.g. SKL-A1B2C3" value={schoolCode} onChange={(e) => void handleSchoolCodeChange(e.target.value)} />
                      {matchedSchoolName && <span className="sk-field-ok">Verified: {matchedSchoolName}</span>}
                      {schoolLookupError && <span className="sk-field-err">{schoolLookupError}</span>}
                    </div>
                    <div className="sk-field">
                      <label htmlFor="teacher-employee-id">Employee ID <span className="sk-req">*</span></label>
                      <input id="teacher-employee-id" className="sk-input" required value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="teacher-mobile">Mobile Number <span className="sk-req">*</span></label>
                      <input id="teacher-mobile" className="sk-input" type="tel" required value={mobileNumber} onChange={(e) => setMobileNumber(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="teacher-department">Department <span className="sk-req">*</span></label>
                      <input id="teacher-department" className="sk-input" required value={department} onChange={(e) => setDepartment(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="teacher-subject">Subject <span className="sk-req">*</span></label>
                      <input id="teacher-subject" className="sk-input" required value={subject} onChange={(e) => setSubject(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="teacher-qualification">Qualification <span className="sk-req">*</span></label>
                      <input id="teacher-qualification" className="sk-input" required value={qualification} onChange={(e) => setQualification(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="teacher-designation">Designation</label>
                      <select id="teacher-designation" className="sk-select" value={designation} onChange={(e) => setDesignation(e.target.value)}>
                        <option value="Teacher">Teacher</option>
                        <option value="HOD">HOD</option>
                        <option value="Coordinator">Coordinator</option>
                        <option value="Assistant Teacher">Assistant Teacher</option>
                      </select>
                    </div>
                    <div className="sk-field">
                      <label htmlFor="teacher-experience">Experience <span className="sk-req">*</span></label>
                      <input id="teacher-experience" className="sk-input" required value={experience} onChange={(e) => setExperience(e.target.value)} />
                    </div>
                    <div className="sk-field full">
                      <label htmlFor="teacher-docs">Supporting Documents <span className="sk-opt">(optional)</span></label>
                      <input id="teacher-docs" type="file" multiple onChange={(e) => setSupportingDocuments(Array.from(e.target.files ?? []).map((f) => f.name))} />
                      {supportingDocuments.length > 0 && <span className="sk-field-hint">Selected: {supportingDocuments.join(', ')}</span>}
                    </div>
                    <div className="sk-field">
                      <label htmlFor="full-name">Full Name <span className="sk-req">*</span></label>
                      <input id="full-name" className="sk-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
                    </div>
                    <div className="sk-field">
                      <label htmlFor="register-email">Email <span className="sk-req">*</span></label>
                      <input id="register-email" className="sk-input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="sk-field full">
                      <label htmlFor="register-password">Password <span className="sk-req">*</span></label>
                      <div className="sk-pw-wrap">
                        <input id="register-password" className="sk-input" type={showPassword ? 'text' : 'password'} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                        <button type="button" className="sk-pw-toggle" onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Hide' : 'Show'}</button>
                      </div>
                    </div>
                  </div>
                  <div className="sk-form-actions">
                    <span />
                    <button type="submit" className="sk-btn-purple" disabled={submitting}>
                      <span>{submitting ? 'Submitting...' : 'Create Teacher Account'}</span>
                      <ArrowRightIcon size={16} />
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          <p className="sk-auth-footer-note">
            Already have an account?{' '}
            <button type="button" className="sk-auth-link" onClick={onNavigateSignIn}>
              Sign In
            </button>
          </p>
        </section>
      </main>

      <footer className="sk-auth-bottom-footer">
        © 2026 Skiilskuul. All rights reserved. · Learn. Compete. Grow.
      </footer>
    </div>
  );
}
