import {
  AchievementCategory,
  AchievementStatus,
  CertificateStatus,
  DisputeStatus,
  ProjectSourceType,
  ProjectStage,
  ProjectVerificationStatus,
  RecommendationStatus,
  RecommendationTargetType,
  SkillfolioCategoryKind,
  SkillfolioEntityType,
  VerificationAuthority,
  VisibilityScope,
} from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

// ---- Student DTOs ----

export class UpdateSkillfolioProfileDto {
  @IsOptional() @IsString() @MaxLength(150) fullName?: string;
  @IsOptional() @IsString() @MaxLength(60) username?: string;
  @IsOptional() @IsString() @MaxLength(1200) bio?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsUUID() profilePictureFileId?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(25) @IsString({ each: true }) interests?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) careerInterests?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsUUID('4', { each: true })
  featuredSkillIds?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsUUID('4', { each: true })
  featuredProjectIds?: string[];
  @IsOptional() @IsEnum(VisibilityScope) profileVisibility?: VisibilityScope;
  @IsOptional() @IsEnum(VisibilityScope) projectVisibility?: VisibilityScope;
  @IsOptional() @IsEnum(VisibilityScope) achievementVisibility?: VisibilityScope;
}

export class CreateSkillfolioSkillDto {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsString() @MinLength(2) @MaxLength(30) proficiencyLevel!: string;
  @IsOptional() @IsString() @MaxLength(800) description?: string;
  @IsOptional() @IsString() @MaxLength(80) experienceDuration?: string;
  @IsOptional() @IsString() @MaxLength(100) relatedSubject?: string;
  @IsOptional() @IsUUID() relatedProjectId?: string;
  @IsOptional() @IsString() @MaxLength(500) evidenceUrl?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
  @IsOptional() @IsBoolean() declarationAccepted?: boolean;
  @IsOptional() @IsBoolean() requestVerification?: boolean;
}

export class UpdateSkillfolioSkillDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(30) proficiencyLevel?: string;
  @IsOptional() @IsString() @MaxLength(800) description?: string;
  @IsOptional() @IsString() @MaxLength(80) experienceDuration?: string;
  @IsOptional() @IsString() @MaxLength(100) relatedSubject?: string;
  @IsOptional() @IsUUID() relatedProjectId?: string;
  @IsOptional() @IsString() @MaxLength(500) evidenceUrl?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
  @IsOptional() @IsBoolean() declarationAccepted?: boolean;
}

export class UpsertSkillfolioProjectDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(400) shortDescription?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsUUID() thumbnailFileId?: string;
  @IsOptional() @IsEnum(ProjectStage) projectStage?: ProjectStage;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() completedAt?: string;
  @IsOptional() @IsBoolean() isTeamProject?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) teamMembers?: string[];
  @IsOptional() @IsString() @MaxLength(120) roleInProject?: string;
  @IsOptional() @IsString() @MaxLength(2000) problemStatement?: string;
  @IsOptional() @IsString() @MaxLength(2000) objective?: string;
  @IsOptional() @IsString() @MaxLength(3000) methodology?: string;
  @IsOptional() @IsString() @MaxLength(2000) outcome?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(25) @IsString({ each: true }) skillsUsed?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(25) @IsString({ each: true }) toolsTechnologies?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(15) @IsString({ each: true }) relatedSubjects?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) learningOutcomes?: string[];
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) mediaFileIds?: string[];
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) demoFileIds?: string[];
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) docFileIds?: string[];
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) presentationFileIds?: string[];
  @IsOptional() @IsString() @MaxLength(500) videoUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) externalUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) githubUrl?: string;
  @IsOptional() @IsEnum(ProjectSourceType) projectSource?: ProjectSourceType;
  @IsOptional() @IsString() @MaxLength(200) relatedActivityName?: string;
  @IsOptional() @IsUUID() relatedEventId?: string;
  @IsOptional() @IsUUID() relatedCompetitionId?: string;
  @IsOptional() @IsUUID() sourceSocialPostId?: string;
  @IsOptional() @IsBoolean() declarationAccepted?: boolean;
  @IsOptional() @IsBoolean() isFeatured?: boolean;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
  @IsOptional() @IsBoolean() isDraft?: boolean;
}

export class SubmitSkillfolioProjectDto {
  @IsOptional() @IsEnum(['SUBMIT_FOR_REVIEW', 'PUBLISH_PORTFOLIO']) mode?:
    'SUBMIT_FOR_REVIEW' | 'PUBLISH_PORTFOLIO';
}

export class ImportSocialPostProjectDto {
  @IsUUID() postId!: string;
  @IsEnum(['CREATE_NEW', 'LINK_EXISTING']) mode!: 'CREATE_NEW' | 'LINK_EXISTING';
  @IsOptional() @IsUUID() existingProjectId?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(400) shortDescription?: string;
}

export class CreateCertificateDto {
  @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsString() @MinLength(2) @MaxLength(200) issuingOrganization!: string;
  @IsOptional() @IsString() @MaxLength(150) issuerName?: string;
  @IsOptional() @IsString() @MaxLength(120) credentialId?: string;
  @IsString() issueDate!: string;
  @IsOptional() @IsString() expiryDate?: string;
  @IsOptional() @IsString() @MaxLength(80) certificateLevel?: string;
  @IsOptional() @IsUUID() relatedSkillId?: string;
  @IsOptional() @IsUUID() relatedProjectId?: string;
  @IsOptional() @IsUUID() relatedEventId?: string;
  @IsOptional() @IsUUID() relatedCompetitionId?: string;
  @IsOptional() @IsUUID() certificateFileId?: string;
  @IsOptional() @IsString() @MaxLength(500) credentialUrl?: string;
  @IsOptional() @IsString() @MaxLength(1500) description?: string;
  @IsEnum(VisibilityScope) visibility!: VisibilityScope;
  @IsBoolean() declarationAccepted!: boolean;
  @IsOptional() @IsBoolean() isDraft?: boolean;
}

export class UpdateCertificateDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) issuingOrganization?: string;
  @IsOptional() @IsString() @MaxLength(150) issuerName?: string;
  @IsOptional() @IsString() @MaxLength(120) credentialId?: string;
  @IsOptional() @IsString() issueDate?: string;
  @IsOptional() @IsString() expiryDate?: string;
  @IsOptional() @IsString() @MaxLength(80) certificateLevel?: string;
  @IsOptional() @IsUUID() relatedSkillId?: string;
  @IsOptional() @IsUUID() relatedProjectId?: string;
  @IsOptional() @IsUUID() relatedEventId?: string;
  @IsOptional() @IsUUID() relatedCompetitionId?: string;
  @IsOptional() @IsUUID() certificateFileId?: string;
  @IsOptional() @IsString() @MaxLength(500) credentialUrl?: string;
  @IsOptional() @IsString() @MaxLength(1500) description?: string;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
  @IsOptional() @IsBoolean() declarationAccepted?: boolean;
  @IsOptional() @IsBoolean() submitForVerification?: boolean;
}

export class CreateSkillfolioAchievementDto {
  @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @IsEnum(AchievementCategory) category!: AchievementCategory;
  @IsOptional() @IsString() @MaxLength(100) categoryName?: string;
  @IsString() achievementDate!: string;
  @IsOptional() @IsString() @MaxLength(200) issuingOrganization?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsUUID() relatedEventId?: string;
  @IsOptional() @IsUUID() relatedCompetitionId?: string;
  @IsOptional() @IsUUID() relatedClubId?: string;
  @IsOptional() @IsString() @MaxLength(120) awardPosition?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
  @IsOptional() @IsString() @MaxLength(500) evidenceUrl?: string;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
  @IsOptional() @IsBoolean() declarationAccepted?: boolean;
  @IsOptional() @IsBoolean() isDraft?: boolean;
}

export class OpenDisputeDto {
  @IsEnum(SkillfolioEntityType) entityType!: SkillfolioEntityType;
  @IsUUID() entityId!: string;
  @IsString() @MinLength(5) @MaxLength(1500) reason!: string;
  @IsOptional() @IsString() @MaxLength(1000) evidenceNote?: string;
}

// ---- Teacher / School Review DTOs ----

export class ReviewProjectDto {
  @IsEnum(['VERIFIED', 'REJECTED', 'ADDITIONAL_EVIDENCE_REQUIRED']) action!:
    'VERIFIED' | 'REJECTED' | 'ADDITIONAL_EVIDENCE_REQUIRED';
  @IsOptional() @IsString() @MaxLength(80) evidenceQuality?: string;
  @IsOptional() @IsString() @MaxLength(1200) learningOutcomesNote?: string;
  @IsOptional() @IsString() @MaxLength(120) verificationScope?: string;
  @IsOptional() @IsString() @MaxLength(1500) remarks?: string;
}

export class ReviewCertificateDto {
  @IsEnum(['VERIFIED', 'REJECTED', 'ADDITIONAL_EVIDENCE_REQUIRED']) action!:
    'VERIFIED' | 'REJECTED' | 'ADDITIONAL_EVIDENCE_REQUIRED';
  @IsOptional() @IsString() @MaxLength(1500) remarks?: string;
}

export class CreateStudentRecommendationDto {
  @IsUUID() studentId!: string;
  @IsEnum(RecommendationTargetType) targetType!: RecommendationTargetType;
  @IsOptional() @IsUUID() targetId?: string;
  @IsString() @MinLength(2) @MaxLength(200) opportunityName!: string;
  @IsString() @MinLength(3) @MaxLength(1200) reason!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(12) @IsString({ each: true }) relevantSkills?: string[];
  @IsOptional() @IsUUID() relatedProjectId?: string;
}

export class RespondRecommendationDto {
  @IsEnum(RecommendationStatus) status!: RecommendationStatus;
  @IsOptional() @IsString() @MaxLength(500) studentNote?: string;
}

// ---- Super Admin DTOs ----

export class UpsertSkillfolioCategoryDto {
  @IsEnum(SkillfolioCategoryKind) kind!: SkillfolioCategoryKind;
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsOptional() @IsString() @MaxLength(600) description?: string;
  @IsOptional() @IsString() @MaxLength(60) icon?: string;
  @IsOptional() @IsString() @MaxLength(100) parentCategory?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) allowedEvidenceTypes?: string[];
  @IsOptional() @IsEnum(VerificationAuthority) defaultAuthority?: VerificationAuthority;
  @IsOptional() @IsBoolean() evidenceRequired?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpsertSkillCatalogItemDto {
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsString() @MinLength(2) @MaxLength(100) categoryName!: string;
  @IsOptional() @IsString() @MaxLength(100) parentCategory?: string;
  @IsOptional() @IsString() @MaxLength(600) description?: string;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpsertRecognisedSourceDto {
  @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(300) website?: string;
  @IsOptional() @IsString() @MaxLength(400) verificationUrlPattern?: string;
  @IsOptional() @IsString() @MaxLength(60) verificationMethod?: string;
  @IsOptional() @IsBoolean() isRecognised?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpsertBadgeDefinitionDto {
  @IsString() @MinLength(2) @MaxLength(80) code!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsString() @MinLength(4) @MaxLength(800) description!: string;
  @IsOptional() @IsString() @MaxLength(60) icon?: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsString() @MinLength(4) @MaxLength(500) criteriaSummary!: string;
  @IsString() @MinLength(2) @MaxLength(80) ruleType!: string;
  @IsOptional() ruleConfig?: Record<string, unknown>;
  @IsOptional() @IsString() @MaxLength(120) eligibleActivity?: string;
  @IsOptional() @IsBoolean() requiredVerification?: boolean;
  @IsOptional() @IsString() @MaxLength(140) issuingAuthority?: string;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateVerificationRuleDto {
  @IsEnum(VerificationAuthority) normalAuthority!: VerificationAuthority;
  @IsBoolean() allowTeacher!: boolean;
  @IsBoolean() allowSchoolAdmin!: boolean;
  @IsBoolean() allowExternal!: boolean;
  @IsBoolean() allowSuperAdmin!: boolean;
  @IsBoolean() requireEvidence!: boolean;
  @IsOptional() @IsString() @MaxLength(600) notes?: string;
}

export class ResolveDisputeDto {
  @IsEnum(DisputeStatus) status!: DisputeStatus;
  @IsString() @MinLength(4) @MaxLength(1500) resolutionNote!: string;
  @IsOptional() @IsBoolean() isSuspectedFraud?: boolean;
  @IsOptional() @IsBoolean() applyVerifiedOverride?: boolean;
  @IsOptional() @IsBoolean() suspendRecord?: boolean;
}

export class PublishCompetitionAwardDto {
  @IsUUID() competitionId!: string;
  @IsUUID() studentId!: string;
  @IsString() @MinLength(2) @MaxLength(150) rankOrAward!: string;
  @IsOptional() score?: number;
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
  @IsOptional() @IsUUID() certificateFileId?: string;
  @IsOptional() @IsString() @MaxLength(500) credentialUrl?: string;
}

export type SkillfolioExportFormat = 'csv' | 'xlsx' | 'pdf';
export type SkillfolioReviewStatusFilter =
  ProjectVerificationStatus | CertificateStatus | AchievementStatus;
