export type SkillfolioTab =
  | 'OVERVIEW'
  | 'SKILLS'
  | 'PROJECTS'
  | 'CERTIFICATES'
  | 'ACHIEVEMENTS'
  | 'BADGES'
  | 'PORTFOLIO'
  | 'HISTORY'
  | 'SETTINGS';

export interface TaxonomyCategory {
  id: string;
  kind: 'SKILL' | 'PROJECT' | 'CERTIFICATE' | 'ACHIEVEMENT';
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  parentCategory: string | null;
  allowedEvidenceTypes: string[];
  defaultAuthority: string;
  evidenceRequired: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface ControlledSkillItem {
  id: string;
  name: string;
  categoryName: string;
  parentCategory: string | null;
  description: string | null;
  isActive: boolean;
}

export interface RecognisedSourceItem {
  id: string;
  name: string;
  category: string;
  website: string | null;
  verificationUrlPattern: string | null;
  verificationMethod: string;
  isRecognised: boolean;
  isActive: boolean;
}

export interface VerificationRuleItem {
  id: string;
  recordType: string;
  label: string;
  normalAuthority: string;
  allowTeacher: boolean;
  allowSchoolAdmin: boolean;
  allowExternal: boolean;
  allowSuperAdmin: boolean;
  requireEvidence: boolean;
  notes: string | null;
}

export interface BadgeDefinitionItem {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  criteriaSummary: string;
  ruleType: string;
  eligibleActivity: string | null;
  requiredVerification: boolean;
  issuingAuthority: string;
  isActive?: boolean;
}

export interface BadgeAwardItem {
  id: string;
  badgeId: string;
  issuedAt: string;
  awardedReason: string | null;
  verificationStatus: string;
  badge: BadgeDefinitionItem;
}

export interface SkillRow {
  id: string;
  name: string;
  category: string;
  proficiencyLevel: string;
  description: string | null;
  experienceDuration: string | null;
  relatedSubject: string | null;
  relatedProjectId: string | null;
  evidenceUrl: string | null;
  evidenceFileId: string | null;
  visibility: string;
  declarationAccepted: boolean;
  status: string;
  reviewerRemarks: string | null;
  isVerified: boolean;
  verifiedAt: string | null;
  verifiedBy: { id: string; fullName: string | null; role: string } | null;
}

export interface ProjectReviewRow {
  id: string;
  reviewerId: string;
  reviewerRole: string;
  action: string;
  evidenceQuality: string | null;
  learningOutcomesNote: string | null;
  verificationScope: string | null;
  remarks: string | null;
  createdAt: string;
}

export interface ProjectRow {
  id: string;
  title: string;
  shortDescription: string | null;
  description: string | null;
  category: string;
  thumbnailFileId: string | null;
  projectStage: 'IDEA' | 'IN_PROGRESS' | 'COMPLETED' | 'PUBLISHED';
  verificationStatus:
    | 'DRAFT'
    | 'SUBMITTED'
    | 'PENDING_REVIEW'
    | 'ADDITIONAL_EVIDENCE_REQUIRED'
    | 'VERIFIED'
    | 'REJECTED'
    | 'PUBLISHED'
    | 'ARCHIVED';
  startDate: string | null;
  completedAt: string | null;
  isTeamProject: boolean;
  teamMembers: string[];
  roleInProject: string | null;
  problemStatement: string | null;
  objective: string | null;
  methodology: string | null;
  outcome: string | null;
  skillsUsed: string[];
  toolsTechnologies: string[];
  relatedSubjects: string[];
  learningOutcomes: string[];
  mediaFileIds: string[];
  demoFileIds: string[];
  docFileIds: string[];
  presentationFileIds: string[];
  videoUrl: string | null;
  externalUrl: string | null;
  githubUrl: string | null;
  projectSource: string;
  relatedActivityName: string | null;
  relatedEventId: string | null;
  relatedCompetitionId: string | null;
  sourceSocialPostId: string | null;
  declarationAccepted: boolean;
  verifiedAt: string | null;
  verifiedByRole: string | null;
  reviewerRemarks: string | null;
  verificationScope: string | null;
  isFeatured: boolean;
  lastAutosavedAt: string | null;
  status: 'DRAFT' | 'PUBLISHED';
  visibility: string;
  verifiedBy?: { id: string; fullName: string | null; role: string } | null;
  reviews?: ProjectReviewRow[];
}

export interface CertificateRow {
  id: string;
  title: string;
  category: string;
  issuingOrganization: string;
  issuerName: string | null;
  credentialId: string | null;
  issueDate: string;
  expiryDate: string | null;
  certificateLevel: string | null;
  relatedSkillId?: string | null;
  relatedProjectId?: string | null;
  relatedEventId?: string | null;
  relatedCompetitionId?: string | null;
  competitionResultId?: string | null;
  certificateFileId: string | null;
  credentialUrl: string | null;
  description: string | null;
  visibility: string;
  declarationAccepted?: boolean;
  status: string;
  isVerified: boolean;
  verifiedAt: string | null;
  verifiedByRole?: string | null;
  reviewerRemarks?: string | null;
  source?: string;
  verifiedBy?: { id: string; fullName: string | null; role: string } | null;
  reviews?: { id: string; action: string; reviewerRole: string; remarks: string | null; createdAt: string }[];
}

export interface AchievementRow {
  id: string;
  title: string;
  category: string;
  categoryName: string | null;
  issuingOrganization: string | null;
  awardPosition: string | null;
  description: string | null;
  status: string;
  verificationLevel: 'SCHOOL_LEVEL' | 'EXTERNAL_ORGANISER';
  achievementDate: string;
  relatedEventId: string | null;
  relatedCompetitionId: string | null;
  relatedClubId: string | null;
  evidenceFileId: string | null;
  evidenceUrl: string | null;
  visibility: string;
  reviewerRemarks: string | null;
  verifiedAt: string | null;
  verifications: {
    id: string;
    action: string;
    remarks: string | null;
    createdAt: string;
    reviewer?: { id: string; fullName: string | null; role: string };
  }[];
}

export interface RecommendationRow {
  id: string;
  targetType: string;
  targetId: string | null;
  opportunityName: string;
  reason: string;
  relatedSkills: string[];
  relatedProjectId: string | null;
  status: string;
  studentNote: string | null;
  createdAt: string;
  teacher: { subject: string | null; user: { fullName: string | null } };
}

export interface DisputeRow {
  id: string;
  entityType: 'SKILL' | 'PROJECT' | 'CERTIFICATE' | 'ACHIEVEMENT';
  entityId: string;
  recordTitle: string;
  originalStatus: string;
  reason: string;
  evidenceNote: string | null;
  isSuspectedFraud: boolean;
  status: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface CompletionSection {
  key: string;
  label: string;
  completed: boolean;
  hint: string;
}

export interface SkillfolioOverviewPayload {
  user: { id: string; email: string; fullName: string | null; profilePictureFileId: string | null };
  school: { id: string; name: string; code: string; city: string | null; board: string | null };
  profile: {
    id: string;
    username: string | null;
    bio: string | null;
    city: string | null;
    studentClass: string | null;
    section: string | null;
    academicYear: string | null;
    interests: string[];
    careerInterests: string[];
    featuredSkillIds: string[];
    featuredProjectIds: string[];
    profileVisibility: string;
    projectVisibility: string;
    achievementVisibility: string;
    portfolioUpdatedAt: string | null;
  };
  consent: {
    canPublishPublicPortfolio: boolean;
    canSharePublicMedia: boolean;
    reason: string | null;
  };
  stats: {
    completionPercent: number;
    totalSkills: number;
    verifiedSkills: number;
    totalProjects: number;
    verifiedProjects: number;
    certificatesEarned: number;
    verifiedCertificates: number;
    totalAchievements: number;
    verifiedAchievements: number;
    badgesEarned: number;
  };
  completionSections: CompletionSection[];
  featuredSkills: SkillRow[];
  featuredProjects: ProjectRow[];
  skills: SkillRow[];
  projects: ProjectRow[];
  certificates: CertificateRow[];
  achievements: AchievementRow[];
  badges: BadgeAwardItem[];
  allBadgeDefinitions: BadgeDefinitionItem[];
  taxonomy: {
    skillCategories: TaxonomyCategory[];
    projectCategories: TaxonomyCategory[];
    certificateCategories: TaxonomyCategory[];
    achievementCategories: TaxonomyCategory[];
    controlledSkills: ControlledSkillItem[];
    recognisedSources: RecognisedSourceItem[];
    verificationRules: VerificationRuleItem[];
  };
  recommendations: RecommendationRow[];
  disputes: DisputeRow[];
  share: { id: string; token: string; createdAt: string; isActive: boolean } | null;
  linkableSources: {
    clubs: { id: string; name: string; category: string }[];
    events: { id: string; name: string; category: string; startDate: string }[];
    competitions: { id: string; name: string; category: string; organiserName: string }[];
    socialPosts: {
      id: string;
      content: string;
      postType: string;
      mediaFileIds: string[];
      createdAt: string;
      linkedProject: { id: string; title: string; verificationStatus: string } | null;
    }[];
  };
}

export const PROFICIENCY_LEVELS = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'DEVELOPING', label: 'Developing' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
  { value: 'EXPERT', label: 'Expert' },
];

export const PROJECT_STAGES = [
  { value: 'IDEA', label: 'Idea' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'PUBLISHED', label: 'Published' },
];

export const PROJECT_SOURCES = [
  { value: 'PERSONAL', label: 'Personal Work' },
  { value: 'LEARNING_HUB', label: 'Learning Hub' },
  { value: 'CLASSROOM', label: 'Classroom Assignment' },
  { value: 'CLUB', label: 'School Club Activity' },
  { value: 'EVENT', label: 'School Event' },
  { value: 'COMPETITION', label: 'Competition' },
  { value: 'SOCIAL_FEED', label: 'Social Feed Import' },
  { value: 'EXTERNAL', label: 'External Activity' },
];

export const VISIBILITY_OPTIONS = [
  { value: 'PRIVATE', label: 'Private (Only You)' },
  { value: 'SCHOOL', label: 'School Only' },
  { value: 'COMMUNITY', label: 'Approved Community' },
  { value: 'PUBLIC', label: 'Public Portfolio' },
];
