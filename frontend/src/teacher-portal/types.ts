export type TeacherSection =
  | 'dashboard'
  | 'my-profile'
  | 'classes'
  | 'students'
  | 'announcements'
  | 'messages'
  | 'inbox'
  | 'content'
  | 'assignments'
  | 'quizzes'
  | 'clubs'
  | 'events'
  | 'competitions'
  | 'progress'
  | 'achievements'
  | 'skillfolio'
  | 'reports'
  | 'settings';

export interface TeacherClassSummary {
  assignmentId?: string;
  id?: string;
  className: string;
  section: string | null;
  subject: string;
  roleLabel: string;
  academicYear: string | null;
  studentCount: number;
  classTeacherName?: string | null;
  activeActivitiesCount?: number;
  status?: string;
  nextActivity?: {
    id: string;
    title: string;
    activityType: string;
    deadline: string;
  } | null;
}

export interface TeacherDashboardData {
  teacher: {
    id: string;
    fullName: string;
    email: string;
    employeeId: string | null;
    department: string | null;
    subject: string | null;
    designation: string | null;
    schoolName: string;
    schoolCode: string;
  };
  metrics: {
    assignedClasses: number;
    totalStudents: number;
    activeAssignments: number;
    pendingSubmissions: number;
    activeQuizzes: number;
    clubActivities: number;
    pendingAchievements: number;
  };
  myClasses: TeacherClassSummary[];
  pendingWork: {
    id: string;
    title: string;
    className: string;
    section: string | null;
    subject: string;
    deadline: string;
    totalEligible: number;
    submittedCount: number;
    pendingReviewCount: number;
  }[];
  upcomingActivities: {
    id: string;
    title: string;
    clubName: string;
    date: string;
    startTime: string | null;
    endTime: string | null;
    location: string | null;
    status: string;
  }[];
  recentActivity: {
    id: string;
    type: 'SUBMISSION' | 'QUIZ' | 'ACHIEVEMENT' | 'CLUB';
    studentName: string;
    summary: string;
    occurredAt: string;
    entityId: string;
  }[];
}
