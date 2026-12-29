import {
  AccountStatus,
  AdminPermissionAction,
  CompetitionParticipationType,
  CompetitionStatus,
  PaymentStatus,
  PlatformContentStatus,
  ReportStatus,
  SchoolStatus,
  SpecialExperienceStatus,
  SpecialExperienceType,
  SubscriptionStatus,
  SupportTicketStatus,
  UserRole,
  VisibilityScope,
} from '@prisma/client';
import {
  IsObject,
  IsArray,
  IsBoolean,
  IsDateString,
  IsDefined,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

// ---- Schools ----
export class CreateSchoolDto {
  @IsString() @MaxLength(200) name!: string;
  @IsOptional() @IsString() @MaxLength(80) schoolType?: string;
  @IsOptional() @IsString() @MaxLength(80) board?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @IsString() @MaxLength(40) contactNumber?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(100) state?: string;
  @IsOptional() @IsString() @MaxLength(150) principalName?: string;
  @IsEmail() adminEmail!: string;
  @IsString() @MaxLength(150) adminFullName!: string;
  @IsString() @MinLength(8) @MaxLength(128) adminPassword!: string;
  @IsOptional() @IsEnum(SchoolStatus) status?: SchoolStatus;
}

export class UpdateSchoolDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(80) schoolType?: string;
  @IsOptional() @IsString() @MaxLength(80) board?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @IsString() @MaxLength(40) contactNumber?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(100) state?: string;
  @IsOptional() @IsString() @MaxLength(150) principalName?: string;
  @IsOptional() @IsString() @MaxLength(255) website?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) platformRemarks?: string;
}

export class UpdateSchoolLifecycleDto {
  @IsEnum(SchoolStatus) status!: SchoolStatus;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}

// ---- Users & School Admins ----
export class CreateUserDto {
  @IsEmail() email!: string;
  @IsString() @MaxLength(150) fullName!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
  @IsEnum(UserRole) role!: UserRole;
  @IsOptional() @IsString() @MaxLength(40) mobileNumber?: string;
  @IsOptional() @IsEnum(AccountStatus) status?: AccountStatus;
  @IsOptional() @IsUUID() schoolId?: string;
}

export class UpdateUserDto {
  @IsOptional() @IsString() @MaxLength(150) fullName?: string;
  @IsOptional() @IsString() @MaxLength(40) mobileNumber?: string;
  @IsOptional() @IsEnum(AccountStatus) status?: AccountStatus;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class UpdateUserStatusDto {
  @IsEnum(AccountStatus) status!: AccountStatus;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class CreateSchoolAdminDto {
  @IsEmail() email!: string;
  @IsString() @MaxLength(150) fullName!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
  @IsUUID() schoolId!: string;
  @IsOptional() @IsString() @MaxLength(40) mobileNumber?: string;
}

// ---- RBAC & Delegated Platform Admins ----
export class CreateAdminRoleDto {
  @IsString() @MaxLength(60) code!: string;
  @IsString() @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsArray() permissionIds?: string[];
}

export class UpdateRolePermissionsDto {
  @IsArray() permissionIds!: string[];
}

export class CreateDelegatedAdminDto {
  @IsEmail() email!: string;
  @IsString() @MaxLength(150) fullName!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
  @IsUUID() roleId!: string;
  @IsOptional() @IsArray() @IsString({ each: true }) allowedModules?: string[];
}

export class UpdateAdminAssignmentDto {
  @IsOptional() @IsUUID() roleId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) allowedModules?: string[];
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

// ---- Platform Content ----
export class UpsertPlatformContentDto {
  @IsString() @MaxLength(220) title!: string;
  @IsString() @MaxLength(60) contentType!: string;
  @IsString() @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(500) summary?: string;
  @IsString() body!: string;
  @IsOptional() @IsString() @MaxLength(500) mediaUrl?: string;
  @IsOptional() @IsEnum(VisibilityScope) visibility?: VisibilityScope;
  @IsOptional() @IsEnum(PlatformContentStatus) status?: PlatformContentStatus;
}

// ---- Moderation ----
export class ModeratePostDto {
  @IsString() status!: 'ACTIVE' | 'UNDER_REVIEW' | 'HIDDEN' | 'REMOVED';
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class UpdateReportDto {
  @IsOptional() @IsEnum(ReportStatus) status?: ReportStatus;
  @IsOptional() @IsString() @MaxLength(20) priority?: string;
  @IsOptional() @IsUUID() assignedToId?: string;
  @IsOptional() @IsString() @MaxLength(80) actionTaken?: string;
  @IsOptional() @IsString() @MaxLength(1000) resolutionNote?: string;
}

export class AddModerationNoteDto {
  @IsString() @MaxLength(1500) note!: string;
  @IsOptional() @IsBoolean() isInternal?: boolean;
}

// ---- Competitions & Events ----
export class CreatePlatformCompetitionDto {
  @IsString() @MaxLength(180) organiserName!: string;
  @IsString() @MaxLength(200) name!: string;
  @IsString() @MaxLength(80) category!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() rules?: string;
  @IsOptional() @IsString() eligibility?: string;
  @IsOptional()
  @IsEnum(CompetitionParticipationType)
  participationType?: CompetitionParticipationType;
  @IsDateString() registrationDeadline!: string;
  @IsDateString() competitionDate!: string;
  @IsOptional() @IsString() @MaxLength(255) venueOrLink?: string;
  @IsOptional() @IsInt() @Min(1) maxTeamSize?: number;
  @IsOptional() @IsString() prizes?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
  @IsOptional() @IsEnum(CompetitionStatus) status?: CompetitionStatus;
}

export class UpdatePlatformCompetitionDto {
  @IsOptional() @IsString() @MaxLength(180) organiserName?: string;
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() rules?: string;
  @IsOptional() @IsString() eligibility?: string;
  @IsOptional()
  @IsEnum(CompetitionParticipationType)
  participationType?: CompetitionParticipationType;
  @IsOptional() @IsDateString() registrationDeadline?: string;
  @IsOptional() @IsDateString() competitionDate?: string;
  @IsOptional() @IsString() @MaxLength(255) venueOrLink?: string;
  @IsOptional() @IsInt() @Min(1) maxTeamSize?: number;
  @IsOptional() @IsString() prizes?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
  @IsOptional() @IsEnum(CompetitionStatus) status?: CompetitionStatus;
  @IsOptional() @IsBoolean() isResultPublished?: boolean;
}

// ---- Special Experiences ----
export class UpsertSpecialExperienceDto {
  @IsEnum(SpecialExperienceType) experienceType!: SpecialExperienceType;
  @IsString() @MaxLength(200) title!: string;
  @IsString() @MaxLength(80) category!: string;
  @IsString() summary!: string;
  @IsOptional() @IsString() rules?: string;
  @IsOptional() @IsString() participationType?: string;
  @IsOptional() @IsInt() @Min(1) timeLimitMinutes?: number;
  @IsOptional() @IsDateString() submissionDeadline?: string;
  @IsOptional() @IsEnum(SpecialExperienceStatus) status?: SpecialExperienceStatus;
}

// ---- Leaderboard Points Adjustment ----
export class AdjustLeaderboardPointsDto {
  @IsUUID() studentId!: string;
  @IsInt() points!: number;
  @IsString() @MaxLength(255) reason!: string;
}

// ---- Notification Campaigns ----
export class CreateCampaignDto {
  @IsString() @MaxLength(180) title!: string;
  @IsString() @MaxLength(2000) message!: string;
  @IsOptional() @IsString() @MaxLength(60) type?: string;
  @IsOptional() @IsString() @MaxLength(40) audienceRole?: string;
  @IsOptional() @IsUUID() targetSchoolId?: string;
  @IsOptional() @IsDateString() scheduledAt?: string;
  @IsOptional() @IsBoolean() sendNow?: boolean;
}

// ---- Support Tickets ----
export class CreateSupportTicketDto {
  @IsString() @MaxLength(200) subject!: string;
  @IsString() @MaxLength(60) category!: string;
  @IsString() description!: string;
  @IsOptional() @IsString() @MaxLength(20) priority?: string;
  @IsOptional() @IsUUID() schoolId?: string;
  @IsOptional() @IsUUID() userId?: string;
}

export class UpdateSupportTicketDto {
  @IsOptional() @IsEnum(SupportTicketStatus) status?: SupportTicketStatus;
  @IsOptional() @IsString() @MaxLength(20) priority?: string;
  @IsOptional() @IsUUID() assignedToId?: string;
}

export class AddSupportMessageDto {
  @IsString() @MaxLength(2000) message!: string;
  @IsOptional() @IsBoolean() isInternal?: boolean;
}

// ---- Subscriptions & Payments ----
export class CreateSubscriptionPlanDto {
  @IsString() @MaxLength(60) code!: string;
  @IsString() @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsNumber() @Min(0) priceAmount!: number;
  @IsOptional() @IsString() @MaxLength(10) currency?: string;
  @IsOptional() @IsString() @MaxLength(30) billingCycle?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) features?: string[];
  @IsOptional() @IsInt() @Min(1) maxStudents?: number;
  @IsOptional() @IsInt() @Min(1) maxTeachers?: number;
}

export class AssignSchoolSubscriptionDto {
  @IsUUID() schoolId!: string;
  @IsUUID() planId!: string;
  @IsOptional() @IsEnum(SubscriptionStatus) status?: SubscriptionStatus;
  @IsOptional() @IsDateString() expiresAt?: string;
  @IsOptional() @IsBoolean() autoRenew?: boolean;
}

export class UpdateSubscriptionStatusDto {
  @IsEnum(SubscriptionStatus) status!: SubscriptionStatus;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class UpdatePaymentNoteDto {
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsEnum(PaymentStatus) status?: PaymentStatus;
}

// ---- Settings ----
export class UpsertPlatformSettingDto {
  @IsString() @MaxLength(60) category!: string;
  @IsString() @MaxLength(120) key!: string;
  @IsDefined() value!: unknown;
  @IsOptional() @IsString() @MaxLength(255) description?: string;
  @IsOptional() @IsBoolean() isSensitive?: boolean;
}

// Re-export enum helper for convenience
export { AdminPermissionAction };
