import {
  AchievementCategory,
  ConversationType,
  ProjectStatus,
  SpecialExperienceType,
  VisibilityScope,
} from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateStudentProfileDto {
  @IsOptional() @IsString() @MaxLength(150) fullName?: string;
  @IsOptional() @IsString() @MaxLength(60) username?: string;
  @IsOptional() @IsString() @MaxLength(1000) bio?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(40) mobileNumber?: string;
  @IsOptional() @IsUUID() profilePictureFileId?: string;
  @IsOptional() @IsEnum(VisibilityScope) profileVisibility?: VisibilityScope;
  @IsOptional() @IsEnum(VisibilityScope) projectVisibility?: VisibilityScope;
  @IsOptional() @IsEnum(VisibilityScope) achievementVisibility?: VisibilityScope;
}

export class UpdateStudentInterestsDto {
  @IsArray() @ArrayMaxSize(25) @IsString({ each: true }) interests!: string[];
}

export class AddStudentSkillDto {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsString() @MaxLength(30) proficiencyLevel?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
}

export class UpdateStudentSkillDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsString() @MaxLength(30) proficiencyLevel?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
}

export class RequestSkillVerificationDto {
  @IsOptional() @IsUUID() evidenceFileId?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class CreateStudentProjectDto {
  @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsOptional() @IsArray() @IsString({ each: true }) skillsUsed?: string[];
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) mediaFileIds?: string[];
  @IsOptional() @IsString() @MaxLength(500) externalUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) githubUrl?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) teamMembers?: string[];
  @IsOptional() @IsString() completedAt?: string;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
}

export class UpdateStudentProjectDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) category?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) skillsUsed?: string[];
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) mediaFileIds?: string[];
  @IsOptional() @IsString() @MaxLength(500) externalUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) githubUrl?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) teamMembers?: string[];
  @IsOptional() @IsString() completedAt?: string;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
}

export class SubmitStudentAchievementDto {
  @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @IsEnum(AchievementCategory) category!: AchievementCategory;
  @IsString() achievementDate!: string;
  @IsOptional() @IsString() @MaxLength(200) issuingOrganization?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsUUID() relatedEventId?: string;
  @IsOptional() @IsUUID() relatedCompetitionId?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
}

export class ResubmitAchievementDto {
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(200) issuingOrganization?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
}

export class CreateSocialPostDto {
  @IsString() @MinLength(1) @MaxLength(3000) content!: string;
  @IsOptional() @IsString() @MaxLength(40) postType?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) mediaFileIds?: string[];
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
}

export class UpdateSocialPostDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(3000) content?: string;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
}

export class CreateSocialCommentDto {
  @IsString() @MinLength(1) @MaxLength(1500) content!: string;
  @IsOptional() @IsUUID() parentId?: string;
}

export class CreateContentReportDto {
  @IsString() @MaxLength(40) entityType!: string;
  @IsUUID() entityId!: string;
  @IsString() @MinLength(3) @MaxLength(1000) reason!: string;
}

export class CreateConversationDto {
  @IsEnum(ConversationType) type!: ConversationType;
  @IsOptional() @IsString() @MaxLength(180) title?: string;
  @IsArray() @IsUUID('4', { each: true }) memberUserIds!: string[];
  @IsOptional() @IsUUID() clubId?: string;
  @IsOptional() @IsUUID() teamId?: string;
}

export class SendMessageDto {
  @IsString() @MinLength(1) @MaxLength(3000) content!: string;
  @IsOptional() @IsUUID() attachmentFileId?: string;
}

export class SubmitAssignmentDto {
  @IsOptional() @IsString() @MaxLength(5000) submissionText?: string;
  @IsOptional() @IsUUID() attachmentFileId?: string;
}

export class SubmitQuizAttemptDto {
  @IsOptional() @IsUUID() attemptId?: string;
  @IsObject() answers!: Record<string, unknown>;
}

export class JoinCompetitionTeamDto {
  @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) memberStudentIds?: string[];
}

export class ParticipateSpecialExperienceDto {
  @IsOptional() @IsString() @MaxLength(120) teamName?: string;
  @IsOptional() @IsString() @MaxLength(5000) responseText?: string;
  @IsOptional() @IsObject() responseData?: Record<string, unknown>;
  @IsOptional() @IsBoolean() submit?: boolean;
}

export class SpecialExperienceFilterDto {
  @IsOptional() @IsEnum(SpecialExperienceType) type?: SpecialExperienceType;
}

export class UpdateStudentSettingsDto {
  @IsOptional() @IsEnum(VisibilityScope) profileVisibility?: VisibilityScope;
  @IsOptional() @IsEnum(VisibilityScope) projectVisibility?: VisibilityScope;
  @IsOptional() @IsEnum(VisibilityScope) achievementVisibility?: VisibilityScope;
  @IsOptional() @IsBoolean() notifyAssignments?: boolean;
  @IsOptional() @IsBoolean() notifyQuizzes?: boolean;
  @IsOptional() @IsBoolean() notifyClubs?: boolean;
  @IsOptional() @IsBoolean() notifyCompetitions?: boolean;
  @IsOptional() @IsBoolean() notifyEvents?: boolean;
  @IsOptional() @IsBoolean() notifyAchievements?: boolean;
  @IsOptional() @IsBoolean() notifyMessages?: boolean;
  @IsOptional() @IsBoolean() notifyAnnouncements?: boolean;
}

export class ChangeStudentPasswordDto {
  @IsString() @MinLength(1) currentPassword!: string;
  @IsString() @MinLength(8) newPassword!: string;
}
