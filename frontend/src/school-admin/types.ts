export type SchoolAdminSection =
  | 'dashboard'
  | 'profile'
  | 'teachers'
  | 'students'
  | 'clubs'
  | 'events'
  | 'competitions'
  | 'announcements'
  | 'learning'
  | 'achievements'
  | 'skillfolio'
  | 'reports'
  | 'consents'
  | 'settings';

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SchoolSummary {
  id: string;
  name: string;
  code: string;
  status: string;
}

export interface TeacherRecord {
  id: string;
  userId: string;
  employeeId: string | null;
  mobileNumber: string | null;
  department: string | null;
  subject: string | null;
  qualification: string | null;
  designation: string | null;
  experience: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  infoRequestNote: string | null;
  isActiveInSchool: boolean;
  createdAt: string;
  user: { id: string; email: string; fullName: string | null; status: string };
  assignments?: TeacherAssignment[];
}

export interface TeacherAssignment {
  id: string;
  teacherId: string;
  className: string;
  section: string | null;
  subject: string;
  roleLabel: string;
  isActive: boolean;
  updatedAt?: string;
  teacher?: { user: { fullName: string | null; email: string } };
  academicYear?: { id: string; name: string } | null;
}

export interface StudentRecord {
  id: string;
  userId: string;
  admissionNumber: string | null;
  studentId: string | null;
  dateOfBirth: string | null;
  mobileNumber: string | null;
  studentClass: string | null;
  section: string | null;
  academicYear: string | null;
  parentName: string | null;
  parentContact: string | null;
  consentAccepted: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  infoRequestNote: string | null;
  isActiveInSchool: boolean;
  createdAt: string;
  user: { id: string; email: string; fullName: string | null; status: string };
  consents?: { id: string; consentType: string; status: string; submittedAt: string | null }[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
  actionUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  summary: string;
  createdAt: string;
}

export interface BulkImportJob {
  id: string;
  entityType: 'TEACHER' | 'STUDENT';
  fileName: string;
  status: 'PREVIEW' | 'COMPLETED' | 'FAILED';
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  matchedRows: number;
  importedRows: number;
  createdAt: string;
  rows?: {
    id: string;
    rowNumber: number;
    status: string;
    errors: string[];
    matchNote: string | null;
    rawData: Record<string, string>;
  }[];
}
