export interface SchoolDetailRecord {
  id: string;
  name: string;
  code: string;
  registrationNumber: string | null;
  schoolType: string | null;
  board: string | null;
  establishedYear: number | null;
  website: string | null;
  description: string | null;
  address: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  pinCode: string | null;
  country: string | null;
  contactEmail: string | null;
  contactNumber: string | null;
  alternatePhone: string | null;
  contactPerson: string | null;
  principalName: string | null;
  principalEmail: string | null;
  principalPhone: string | null;
  status: string;
  approvedAt: string | null;
  platformRemarks: string | null;
  createdAt: string;
  updatedAt: string;
  admin: {
    id: string;
    email: string;
    fullName: string | null;
    mobileNumber: string | null;
    status: string;
    createdAt: string;
  };
  _count: {
    teachers: number;
    students: number;
    parentConsents: number;
    clubs: number;
    events: number;
    competitionEntries: number;
    learningActivities: number;
    subscriptions: number;
    auditLogs: number;
  };
  teachers: {
    id: string;
    employeeId: string | null;
    department: string | null;
    subject: string | null;
    designation: string | null;
    status: string;
    createdAt: string;
    user: { id: string; fullName: string | null; email: string; status: string };
    assignments: { id: string; className: string; section: string | null; subject: string }[];
  }[];
  students: {
    id: string;
    admissionNumber: string | null;
    studentId: string | null;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    status: string;
    createdAt: string;
    user: { id: string; fullName: string | null; email: string; status: string };
  }[];
  parentConsents: {
    id: string;
    parentName: string;
    parentContact: string | null;
    consentType: string;
    status: string;
    submittedAt: string | null;
    createdAt: string;
    student: {
      studentClass: string | null;
      section: string | null;
      user: { fullName: string | null; email: string };
    };
  }[];
  clubs: {
    id: string;
    name: string;
    category: string;
    description: string | null;
    status: string;
    createdAt: string;
    coordinator: { user: { fullName: string | null; email: string } } | null;
    _count: { memberships: number };
  }[];
  events: {
    id: string;
    name: string;
    category: string;
    startDate: string;
    endDate: string;
    registrationDeadline: string | null;
    visibility: string;
    status: string;
    _count: { registrations: number };
  }[];
  competitionEntries: {
    id: string;
    status: string;
    createdAt: string;
    competition: {
      id: string;
      name: string;
      category: string;
      organiserName: string;
      registrationDeadline: string;
      competitionDate: string;
      status: string;
      isResultPublished: boolean;
    };
    _count: { teams: number };
  }[];
  learningActivities: {
    id: string;
    title: string;
    activityType: string;
    subject: string;
    targetClass: string;
    targetSection: string | null;
    status: string;
    createdAt: string;
    teacher: { user: { fullName: string | null; email: string } };
  }[];
  subscriptions: {
    id: string;
    status: string;
    startedAt: string;
    expiresAt: string | null;
    autoRenew: boolean;
    plan: {
      name: string;
      code: string;
      priceAmount: string | number;
      currency: string;
      billingCycle: string;
      features: string[];
      maxStudents: number | null;
      maxTeachers: number | null;
    };
    transactions: {
      id: string;
      transactionRef: string;
      amount: string | number;
      currency: string;
      status: string;
      verifiedByGateway: boolean;
      paidAt: string | null;
      createdAt: string;
    }[];
  }[];
  activityHistory: {
    id: string;
    actorEmail: string;
    actorRole: string;
    action: string;
    summary: string;
    createdAt: string;
    source: 'SCHOOL' | 'PLATFORM';
  }[];
}

export type SchoolDetailTabKey =
  | 'overview'
  | 'info'
  | 'admins'
  | 'teachers'
  | 'students'
  | 'parents'
  | 'clubs'
  | 'events'
  | 'competitions'
  | 'learning'
  | 'subscription'
  | 'history';
