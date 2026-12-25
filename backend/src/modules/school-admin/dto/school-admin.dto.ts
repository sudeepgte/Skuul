import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AchievementCategory,
  AchievementStatus,
  AchievementVerificationLevel,
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementStatus,
  AttendanceStatus,
  ClubActivityStatus,
  ClubMembershipStatus,
  ClubMembershipType,
  ClubStatus,
  CompetitionParticipationStatus,
  EventInvitationStatus,
  EventRegistrationStatus,
  EventStatus,
  EventVisibility,
  ParticipantType,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class UpdateSchoolProfileDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1800) establishedYear?: number;
  @IsOptional() @IsString() @MaxLength(255) website?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @IsString() @MaxLength(40) contactNumber?: string;
  @IsOptional() @IsString() @MaxLength(40) alternatePhone?: string;
  @IsOptional() @IsString() @MaxLength(150) contactPerson?: string;
  @IsOptional() @IsString() @MaxLength(200) addressLine1?: string;
  @IsOptional() @IsString() @MaxLength(200) addressLine2?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(100) state?: string;
  @IsOptional() @IsString() @MaxLength(20) pinCode?: string;
  @IsOptional() @IsString() @MaxLength(100) country?: string;
  @IsOptional() @IsString() @MaxLength(150) principalName?: string;
  @IsOptional() @IsEmail() principalEmail?: string;
  @IsOptional() @IsString() @MaxLength(40) principalPhone?: string;
  @IsOptional() @IsUUID() logoFileId?: string;
}

export class CreateProfileChangeRequestDto {
  @IsObject()
  requestedChanges!: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class CreateClubDto {
  @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsUUID() coordinatorId?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) eligibleClasses?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxMembers?: number;
  @IsOptional() @IsString() @MaxLength(150) meetingSchedule?: string;
  @IsOptional() @IsString() @MaxLength(150) meetingLocation?: string;
  @IsOptional() @IsEnum(ClubMembershipType) membershipType?: ClubMembershipType;
  @IsOptional() @IsUUID() logoFileId?: string;
}

export class UpdateClubDto {
  @IsOptional() @IsString() @MaxLength(150) name?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsUUID() coordinatorId?: string | null;
  @IsOptional() @IsArray() @IsString({ each: true }) eligibleClasses?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxMembers?: number | null;
  @IsOptional() @IsString() @MaxLength(150) meetingSchedule?: string;
  @IsOptional() @IsString() @MaxLength(150) meetingLocation?: string;
  @IsOptional() @IsEnum(ClubMembershipType) membershipType?: ClubMembershipType;
  @IsOptional() @IsEnum(ClubStatus) status?: ClubStatus;
}

export class AddClubMembershipDto {
  @IsUUID() studentId!: string;
}

export class UpdateClubMembershipStatusDto {
  @IsEnum(ClubMembershipStatus) status!: ClubMembershipStatus;
  @IsOptional() @IsString() @MaxLength(500) remarks?: string;
}

export class CreateClubActivityDto {
  @IsString() @MinLength(2) @MaxLength(180) title!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsString() activityDate!: string;
  @IsOptional() @IsString() @MaxLength(150) location?: string;
  @IsOptional() @IsEnum(ClubActivityStatus) status?: ClubActivityStatus;
}

export class AttendanceEntryDto {
  @IsUUID() studentId!: string;
  @IsEnum(AttendanceStatus) status!: AttendanceStatus;
}

export class RecordClubAttendanceDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AttendanceEntryDto)
  entries!: AttendanceEntryDto[];
}

export class CreateEventDto {
  @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsString() startDate!: string;
  @IsString() endDate!: string;
  @IsOptional() @IsString() @MaxLength(20) startTime?: string;
  @IsOptional() @IsString() @MaxLength(20) endTime?: string;
  @IsOptional() @IsString() @MaxLength(200) venue?: string;
  @IsOptional() @IsString() @MaxLength(200) eligibleParticipants?: string;
  @IsOptional() @IsString() registrationDeadline?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxParticipants?: number;
  @IsOptional() @IsEnum(EventVisibility) visibility?: EventVisibility;
  @IsOptional() @IsString() @MaxLength(150) contactPerson?: string;
  @IsOptional() @IsEnum(EventStatus) status?: EventStatus;
}

export class UpdateEventDto {
  @IsOptional() @IsString() @MaxLength(200) name?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @IsString() startDate?: string;
  @IsOptional() @IsString() endDate?: string;
  @IsOptional() @IsString() @MaxLength(20) startTime?: string;
  @IsOptional() @IsString() @MaxLength(20) endTime?: string;
  @IsOptional() @IsString() @MaxLength(200) venue?: string;
  @IsOptional() @IsString() @MaxLength(200) eligibleParticipants?: string;
  @IsOptional() @IsString() registrationDeadline?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) maxParticipants?: number | null;
  @IsOptional() @IsEnum(EventVisibility) visibility?: EventVisibility;
  @IsOptional() @IsString() @MaxLength(150) contactPerson?: string;
  @IsOptional() @IsEnum(EventStatus) status?: EventStatus;
}

export class InviteSchoolsToEventDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  schoolIds!: string[];
}

export class RespondEventInvitationDto {
  @IsEnum(EventInvitationStatus) status!: EventInvitationStatus;
  @IsOptional() @IsString() @MaxLength(1000) responseNote?: string;
}

export class AddEventRegistrationDto {
  @IsOptional() @IsUUID() studentId?: string;
  @IsString() @MinLength(2) @MaxLength(180) participantName!: string;
  @IsOptional() @IsEnum(ParticipantType) participantType?: ParticipantType;
  @IsOptional() @IsString() @MaxLength(150) teamName?: string;
}

export class UpdateEventRegistrationDto {
  @IsOptional() @IsEnum(EventRegistrationStatus) status?: EventRegistrationStatus;
  @IsOptional() @IsEnum(AttendanceStatus) attendanceStatus?: AttendanceStatus;
}

export class ParticipateCompetitionDto {
  @IsOptional() @IsUUID() coordinatorTeacherId?: string;
  @IsOptional() @IsEnum(CompetitionParticipationStatus) status?: CompetitionParticipationStatus;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class CreateCompetitionTeamDto {
  @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsArray() @ArrayMinSize(1) @IsUUID('4', { each: true }) studentIds!: string[];
}

export class CreateAnnouncementDto {
  @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @IsString() @MinLength(2) @MaxLength(5000) description!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsOptional() @IsEnum(AnnouncementAudience) targetAudience?: AnnouncementAudience;
  @IsOptional() @IsString() @MaxLength(50) targetClass?: string;
  @IsOptional() @IsString() @MaxLength(40) targetSection?: string;
  @IsOptional() @IsArray() @IsUUID('4', { each: true }) attachmentFileIds?: string[];
  @IsOptional() @IsEnum(AnnouncementPriority) priority?: AnnouncementPriority;
  @IsOptional() @IsEnum(AnnouncementStatus) status?: AnnouncementStatus;
  @IsOptional() @IsString() publishAt?: string;
  @IsOptional() @IsString() expiresAt?: string;
}

export class UpdateAnnouncementDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsEnum(AnnouncementAudience) targetAudience?: AnnouncementAudience;
  @IsOptional() @IsString() @MaxLength(50) targetClass?: string | null;
  @IsOptional() @IsString() @MaxLength(40) targetSection?: string | null;
  @IsOptional() @IsEnum(AnnouncementPriority) priority?: AnnouncementPriority;
  @IsOptional() @IsString() publishAt?: string | null;
  @IsOptional() @IsString() expiresAt?: string | null;
}

export class ContactTeacherDto {
  @IsString() @MinLength(3) @MaxLength(1500) message!: string;
}

export class CreateAchievementDto {
  @IsUUID() studentId!: string;
  @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @IsEnum(AchievementCategory) category!: AchievementCategory;
  @IsString() achievementDate!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsUUID() relatedEventId?: string;
  @IsOptional() @IsUUID() relatedCompetitionId?: string;
  @IsOptional() @IsUUID() evidenceFileId?: string;
  @IsOptional()
  @IsEnum(AchievementVerificationLevel)
  verificationLevel?: AchievementVerificationLevel;
}

export class VerifyAchievementDto {
  @IsEnum(AchievementStatus) status!: AchievementStatus;
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}

export class UpdateSchoolSettingsDto {
  @IsOptional() @IsUUID() defaultAcademicYearId?: string | null;
  @IsOptional() @IsString() @MaxLength(80) timezone?: string;
  @IsOptional() @IsEmail() defaultContactEmail?: string | null;
  @IsOptional() @IsString() @MaxLength(40) defaultContactPhone?: string | null;
  @IsOptional() @IsObject() communicationPreferences?: Record<string, unknown>;
  @IsOptional() @IsBoolean() notifyRegistrations?: boolean;
  @IsOptional() @IsBoolean() notifyEvents?: boolean;
  @IsOptional() @IsBoolean() notifyCompetitions?: boolean;
  @IsOptional() @IsBoolean() notifyAchievements?: boolean;
  @IsOptional() @IsBoolean() notifyAnnouncements?: boolean;
}

export class UpdateAdminAccountDto {
  @IsOptional() @IsString() @MaxLength(150) fullName?: string;
  @IsOptional() @IsString() @MaxLength(40) mobileNumber?: string;
}

export class ChangeAdminPasswordDto {
  @ApiProperty() @IsString() @MinLength(1) currentPassword!: string;
  @ApiProperty({ minLength: 8 }) @IsString() @MinLength(8) newPassword!: string;
}

export class CreateAcademicYearDto {
  @ApiProperty({ example: '2026-2027' }) @IsString() @MinLength(4) @MaxLength(40) name!: string;
  @ApiProperty({ example: '2026-04-01' }) @IsString() startDate!: string;
  @ApiProperty({ example: '2027-03-31' }) @IsString() endDate!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isCurrent?: boolean;
}
