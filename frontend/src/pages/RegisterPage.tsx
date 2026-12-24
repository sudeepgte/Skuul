import { useState, type FormEvent } from 'react';

const API_BASE_URL = '/api/v1';

export type RegisterRole = 'SCHOOL_ADMIN' | 'TEACHER' | 'USER';

const ROLE_LABELS: Record<RegisterRole, string> = {
  SCHOOL_ADMIN: 'School Admin',
  TEACHER: 'Teacher',
  USER: 'User',
};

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
  onBackHome: () => void;
  onNavigateSignIn: () => void;
}

export function RegisterPage({ role, onBackHome, onNavigateSignIn }: RegisterPageProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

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

  // Teacher fields
  const [mobileNumber, setMobileNumber] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [schoolCode, setSchoolCode] = useState('');
  const [matchedSchoolName, setMatchedSchoolName] = useState<string | null>(null);
  const [schoolLookupError, setSchoolLookupError] = useState<string | null>(null);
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
      try {
        const res = await fetch(
          `${API_BASE_URL}/schools/by-code/${encodeURIComponent(formatted.trim())}`,
        );
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setMatchedSchoolName(json.data.name);
        } else {
          setSchoolLookupError('No school found for this code');
        }
      } catch {
        setSchoolLookupError('Unable to verify school code');
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const body: Record<string, unknown> = {
        email: email.trim(),
        password,
        role,
      };
      if (fullName.trim()) {
        body.fullName = fullName.trim();
      }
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
        if (!privacyRead || !parentConsent) {
          setError('Please accept the Privacy and Data Consent checkboxes to continue.');
          setSubmitting(false);
          return;
        }
        body.consentAccepted = true;
        if (schoolCode.trim()) body.schoolCode = schoolCode.trim().toUpperCase();
        if (admissionNumber.trim()) body.admissionNumber = admissionNumber.trim();
        if (studentId.trim()) body.studentId = studentId.trim();
        if (dateOfBirth.trim()) body.dateOfBirth = dateOfBirth.trim();
        if (mobileNumber.trim()) body.mobileNumber = mobileNumber.trim();
        if (studentClass.trim()) body.studentClass = studentClass.trim();
        if (section.trim()) body.section = section.trim();
        if (academicYear.trim()) body.academicYear = academicYear.trim();
        if (parentName.trim()) body.parentName = parentName.trim();
        if (parentContact.trim()) body.parentContact = parentContact.trim();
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
    <div className="auth-wrapper">
      <div
        className="auth-card"
        style={{ maxWidth: 720, width: '100%' }}
      >
        <h1>Register as {ROLE_LABELS[role]}</h1>
        <p className="subtitle">Create your {ROLE_LABELS[role]} account.</p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {registeredInfo ? (
          <div>
            <div className="alert alert-success" role="status">
              <strong>Registration successful</strong>
              <div style={{ marginTop: 6 }}>
                Account <span className="mono">{registeredInfo.email}</span> ({registeredInfo.role})
                {registeredInfo.role === 'TEACHER'
                  ? ' is pending approval by your School Admin. You can log in once approved.'
                  : ' is active.'}
              </div>
              {registeredInfo.schoolName && (
                <div style={{ marginTop: 6 }}>
                  School: <strong>{registeredInfo.schoolName}</strong> (Code:{' '}
                  <span className="mono">{registeredInfo.schoolCode}</span>)
                  {registeredInfo.role === 'SCHOOL_ADMIN' && (
                    <>
                      {' '}
                      — status <span className="mono">{registeredInfo.schoolStatus}</span>
                    </>
                  )}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={onNavigateSignIn}
              >
                Go to Login
              </button>
              <button type="button" className="btn btn-secondary" onClick={onBackHome}>
                Home
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {role === 'SCHOOL_ADMIN' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <div className="form-group">
                  <label htmlFor="school-name">School Name</label>
                  <input
                    id="school-name"
                    type="text"
                    required
                    minLength={2}
                    placeholder="Official school name"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="school-code">School Code</label>
                  <input id="school-code" type="text" disabled value="Auto-generated by platform" />
                </div>

                <div className="form-group">
                  <label htmlFor="registration-number">Registration Number</label>
                  <input
                    id="registration-number"
                    type="text"
                    required
                    placeholder="School registration details"
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="school-type">School Type</label>
                  <select
                    id="school-type"
                    value={schoolType}
                    onChange={(e) => setSchoolType(e.target.value)}
                  >
                    <option value="Private">Private</option>
                    <option value="Government">Government</option>
                    <option value="Aided">Aided</option>
                    <option value="International">International</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="board">Board</label>
                  <select id="board" value={board} onChange={(e) => setBoard(e.target.value)}>
                    <option value="CBSE">CBSE</option>
                    <option value="ICSE">ICSE</option>
                    <option value="State Board">State Board</option>
                    <option value="IB">IB</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="principal-name">Principal Name</label>
                  <input
                    id="principal-name"
                    type="text"
                    required
                    placeholder="School leadership"
                    value={principalName}
                    onChange={(e) => setPrincipalName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="contact-email">Contact Email</label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    placeholder="Official email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="contact-number">Contact Number</label>
                  <input
                    id="contact-number"
                    type="tel"
                    required
                    placeholder="School contact"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="address">Address</label>
                  <input
                    id="address"
                    type="text"
                    required
                    placeholder="School location"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="documents">Documents (Verification documents)</label>
                  <input
                    id="documents"
                    type="file"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []).map((f) => f.name);
                      setDocuments(files);
                    }}
                  />
                  {documents.length > 0 && (
                    <div style={{ fontSize: 12, opacity: 0.75, marginTop: 4 }}>
                      Selected: {documents.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            )}

            {role === 'TEACHER' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <div className="form-group">
                  <label htmlFor="teacher-school-code">School Code</label>
                  <input
                    id="teacher-school-code"
                    type="text"
                    required
                    placeholder="e.g. SKL-A1B2C3"
                    value={schoolCode}
                    onChange={(e) => void handleSchoolCodeChange(e.target.value)}
                  />
                  {matchedSchoolName && (
                    <div style={{ fontSize: 12, color: '#34d399', marginTop: 4 }}>
                      School: <strong>{matchedSchoolName}</strong>
                    </div>
                  )}
                  {schoolLookupError && (
                    <div style={{ fontSize: 12, color: '#f87171', marginTop: 4 }}>
                      {schoolLookupError}
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="teacher-employee-id">Employee ID</label>
                  <input
                    id="teacher-employee-id"
                    type="text"
                    required
                    placeholder="Match with school records"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="teacher-mobile">Mobile Number</label>
                  <input
                    id="teacher-mobile"
                    type="tel"
                    required
                    placeholder="Contact"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="teacher-department">Department</label>
                  <input
                    id="teacher-department"
                    type="text"
                    required
                    placeholder="Academic department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="teacher-subject">Subject</label>
                  <input
                    id="teacher-subject"
                    type="text"
                    required
                    placeholder="Teaching subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="teacher-qualification">Qualification</label>
                  <input
                    id="teacher-qualification"
                    type="text"
                    required
                    placeholder="Professional qualification"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="teacher-designation">Designation</label>
                  <select
                    id="teacher-designation"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                  >
                    <option value="Teacher">Teacher</option>
                    <option value="HOD">HOD</option>
                    <option value="Coordinator">Coordinator</option>
                    <option value="Assistant Teacher">Assistant Teacher</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="teacher-experience">Experience</label>
                  <input
                    id="teacher-experience"
                    type="text"
                    required
                    placeholder="Teaching experience"
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="teacher-docs">Supporting Documents</label>
                  <input
                    id="teacher-docs"
                    type="file"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []).map((f) => f.name);
                      setSupportingDocuments(files);
                    }}
                  />
                  {supportingDocuments.length > 0 && (
                    <div style={{ fontSize: 12, opacity: 0.75, marginTop: 4 }}>
                      Selected: {supportingDocuments.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            )}

            {role === 'USER' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: 12,
                  marginBottom: 12,
                }}
              >
                <div className="form-group">
                  <label htmlFor="student-school-code">School Code</label>
                  <input
                    id="student-school-code"
                    type="text"
                    required
                    placeholder="e.g. SKL-AC9CC1"
                    value={schoolCode}
                    onChange={(e) => void handleSchoolCodeChange(e.target.value)}
                  />
                  {matchedSchoolName && (
                    <div style={{ fontSize: 12, color: '#34d399', marginTop: 4 }}>
                      School: <strong>{matchedSchoolName}</strong>
                    </div>
                  )}
                  {schoolLookupError && (
                    <div style={{ fontSize: 12, color: '#f87171', marginTop: 4 }}>
                      {schoolLookupError}
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="admission-number">Admission Number</label>
                  <input
                    id="admission-number"
                    type="text"
                    required
                    placeholder="School record matching"
                    value={admissionNumber}
                    onChange={(e) => setAdmissionNumber(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="student-id">Student ID (optional)</label>
                  <input
                    id="student-id"
                    type="text"
                    placeholder="School student identifier"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="dob">Date of Birth</label>
                  <input
                    id="dob"
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="student-mobile">Mobile Number (optional)</label>
                  <input
                    id="student-mobile"
                    type="tel"
                    placeholder="Contact, if applicable"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="student-class">Class</label>
                  <input
                    id="student-class"
                    type="text"
                    required
                    placeholder="Current class"
                    value={studentClass}
                    onChange={(e) => setStudentClass(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="student-section">Section</label>
                  <input
                    id="student-section"
                    type="text"
                    required
                    placeholder="Current section"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="academic-year">Academic Year</label>
                  <input
                    id="academic-year"
                    type="text"
                    required
                    placeholder="e.g. 2026-2027"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="parent-name">Parent/Guardian Name</label>
                  <input
                    id="parent-name"
                    type="text"
                    required
                    placeholder="Guardian details"
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="parent-contact">Parent/Guardian Contact</label>
                  <input
                    id="parent-contact"
                    type="tel"
                    required
                    placeholder="Guardian communication"
                    value={parentContact}
                    onChange={(e) => setParentContact(e.target.value)}
                  />
                </div>

                <div
                  style={{
                    gridColumn: '1 / -1',
                    padding: 14,
                    borderRadius: 10,
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
                    Privacy and Data Consent
                  </div>
                  <p style={{ fontSize: 12, opacity: 0.8, marginTop: 0, marginBottom: 10, lineHeight: 1.5 }}>
                    I understand that Skiilskuul will collect and use my personal information to
                    create and manage my student account, provide learning services, enable
                    competitions and support student activities, as explained in the Privacy Policy.
                  </p>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 13,
                      marginBottom: 8,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={privacyRead}
                      onChange={(e) => setPrivacyRead(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    I have read and understood the Privacy Policy.
                  </label>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={parentConsent}
                      onChange={(e) => setParentConsent(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    Parent/guardian consent has been provided, where required.
                  </label>
                </div>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="full-name">
                {role === 'SCHOOL_ADMIN' ? 'School Admin (Assigned administrator)' : 'Full Name'}
              </label>
              <input
                id="full-name"
                type="text"
                required={role === 'SCHOOL_ADMIN' || role === 'TEACHER'}
                placeholder="Jane Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="register-email">
                {role === 'SCHOOL_ADMIN' ? 'School Admin Login Email' : 'Email'}
              </label>
              <input
                id="register-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="register-password">Password</label>
              <input
                id="register-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 8 }}
              disabled={submitting}
            >
              {submitting ? 'Creating account...' : 'Register'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
