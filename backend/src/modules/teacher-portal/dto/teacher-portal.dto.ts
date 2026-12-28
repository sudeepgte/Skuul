import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AchievementVerificationAction,
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementStatus,
  AttendanceStatus,
  ClubActivityStatus,
  LateSubmissionPolicy,
  LearningActivityStatus,
  LearningSubmissionStatus,
  QuizQuestionType,
  QuizResultReleasePolicy,
  VisibilityScope,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

// ---- Announcements ----
export class CreateTeacherAnnouncementDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(5000) description!: string;
  @ApiProperty({ example: 'Assignment Reminder' }) @IsString() @MaxLength(80) category!: string;
  @ApiPropertyOptional({ enum: AnnouncementPriority })
  @IsOptional()
  @IsEnum(AnnouncementPriority)
  priority?: AnnouncementPriority;
  @ApiProperty({ enum: [AnnouncementAudience.CLASS, AnnouncementAudience.SECTION] })
  @IsIn([AnnouncementAudience.CLASS, AnnouncementAudience.SECTION])
  targetAudience!: AnnouncementAudience;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(50) targetClass!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) targetSection?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attachmentFileIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsDateString() publishAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string;
  @ApiPropertyOptional({
    enum: [AnnouncementStatus.DRAFT, AnnouncementStatus.SCHEDULED, AnnouncementStatus.PUBLISHED],
  })
  @IsOptional()
  @IsIn([AnnouncementStatus.DRAFT, AnnouncementStatus.SCHEDULED, AnnouncementStatus.PUBLISHED])
  status?: AnnouncementStatus;
}

export class UpdateTeacherAnnouncementDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) category?: string;
  @ApiPropertyOptional({ enum: AnnouncementPriority })
  @IsOptional()
  @IsEnum(AnnouncementPriority)
  priority?: AnnouncementPriority;
  @ApiPropertyOptional() @IsOptional() @IsDateString() publishAt?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsDateString() expiresAt?: string | null;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attachmentFileIds?: string[];
}

// ---- Learning Content ----
export class CreateLearningContentDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10000) instructions?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) subject!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiProperty({ example: 'PDF_NOTES' }) @IsString() @MaxLength(50) contentType!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) materialUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() attachmentFileId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(50) targetClass!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) targetSection?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) academicYear?: string;
  @ApiPropertyOptional({ enum: VisibilityScope })
  @IsOptional()
  @IsEnum(VisibilityScope)
  visibility?: VisibilityScope;
  @ApiPropertyOptional({
    enum: [
      LearningActivityStatus.DRAFT,
      LearningActivityStatus.PUBLISHED,
      LearningActivityStatus.ACTIVE,
    ],
  })
  @IsOptional()
  @IsIn([
    LearningActivityStatus.DRAFT,
    LearningActivityStatus.PUBLISHED,
    LearningActivityStatus.ACTIVE,
  ])
  status?: LearningActivityStatus;
}

export class UpdateLearningContentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50) contentType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) materialUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() attachmentFileId?: string;
  @ApiPropertyOptional({ enum: VisibilityScope })
  @IsOptional()
  @IsEnum(VisibilityScope)
  visibility?: VisibilityScope;
  @ApiPropertyOptional({ enum: LearningActivityStatus })
  @IsOptional()
  @IsEnum(LearningActivityStatus)
  status?: LearningActivityStatus;
}

// ---- Assignments ----
export class CreateAssignmentDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) instructions?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) subject!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(50) targetClass!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) targetSection?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) academicYear?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() attachmentFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) materialUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(1000) maxMarks?: number;
  @ApiProperty() @IsDateString() startDate!: string;
  @ApiProperty() @IsDateString() deadline!: string;
  @ApiPropertyOptional({ default: 'TEXT_AND_FILE' })
  @IsOptional()
  @IsIn(['TEXT', 'FILE', 'TEXT_AND_FILE'])
  submissionType?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedFileTypes?: string[];
  @ApiPropertyOptional({ enum: LateSubmissionPolicy })
  @IsOptional()
  @IsEnum(LateSubmissionPolicy)
  lateSubmissionPolicy?: LateSubmissionPolicy;
  @ApiPropertyOptional({
    enum: [
      LearningActivityStatus.DRAFT,
      LearningActivityStatus.PUBLISHED,
      LearningActivityStatus.ACTIVE,
    ],
  })
  @IsOptional()
  @IsIn([
    LearningActivityStatus.DRAFT,
    LearningActivityStatus.PUBLISHED,
    LearningActivityStatus.ACTIVE,
  ])
  status?: LearningActivityStatus;
}

export class UpdateAssignmentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) instructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() attachmentFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(1000) maxMarks?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deadline?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['TEXT', 'FILE', 'TEXT_AND_FILE'])
  submissionType?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedFileTypes?: string[];
  @ApiPropertyOptional({ enum: LateSubmissionPolicy })
  @IsOptional()
  @IsEnum(LateSubmissionPolicy)
  lateSubmissionPolicy?: LateSubmissionPolicy;
  @ApiPropertyOptional({ enum: LearningActivityStatus })
  @IsOptional()
  @IsEnum(LearningActivityStatus)
  status?: LearningActivityStatus;
}

export class EvaluateSubmissionDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) score?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(3000) feedback?: string;
  @ApiProperty({ enum: [LearningSubmissionStatus.GRADED, LearningSubmissionStatus.RETURNED] })
  @IsIn([LearningSubmissionStatus.GRADED, LearningSubmissionStatus.RETURNED])
  status!: LearningSubmissionStatus;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() releaseFeedback?: boolean;
}

// ---- Quizzes ----
export class QuizQuestionInputDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(2000) questionText!: string;
  @ApiProperty({ enum: QuizQuestionType })
  @IsEnum(QuizQuestionType)
  questionType!: QuizQuestionType;
  @ApiPropertyOptional() @IsOptional() options?: string[];
  @ApiPropertyOptional() @IsOptional() correctAnswer?: unknown;
  @ApiProperty({ default: 1 }) @IsNumber() @Min(0.5) @Max(100) marks!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) explanation?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class CreateQuizDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) instructions?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) subject!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(50) targetClass!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) targetSection?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) academicYear?: string;
  @ApiProperty() @IsDateString() startDate!: string;
  @ApiProperty() @IsDateString() deadline!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(300) durationMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(1000) maxMarks?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(1000) passingMarks?: number;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @IsInt() @Min(1) @Max(10) maxAttempts?: number;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() randomizeQuestions?: boolean;
  @ApiPropertyOptional({ enum: QuizResultReleasePolicy })
  @IsOptional()
  @IsEnum(QuizResultReleasePolicy)
  resultReleasePolicy?: QuizResultReleasePolicy;
  @ApiPropertyOptional({
    enum: [
      LearningActivityStatus.DRAFT,
      LearningActivityStatus.SCHEDULED,
      LearningActivityStatus.PUBLISHED,
      LearningActivityStatus.ACTIVE,
    ],
  })
  @IsOptional()
  @IsIn([
    LearningActivityStatus.DRAFT,
    LearningActivityStatus.SCHEDULED,
    LearningActivityStatus.PUBLISHED,
    LearningActivityStatus.ACTIVE,
  ])
  status?: LearningActivityStatus;
  @ApiPropertyOptional({ type: [QuizQuestionInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuizQuestionInputDto)
  questions?: QuizQuestionInputDto[];
}

export class UpdateQuizDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) instructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deadline?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(300) durationMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(1000) passingMarks?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10) maxAttempts?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() randomizeQuestions?: boolean;
  @ApiPropertyOptional({ enum: QuizResultReleasePolicy })
  @IsOptional()
  @IsEnum(QuizResultReleasePolicy)
  resultReleasePolicy?: QuizResultReleasePolicy;
  @ApiPropertyOptional({ enum: LearningActivityStatus })
  @IsOptional()
  @IsEnum(LearningActivityStatus)
  status?: LearningActivityStatus;
}

export class QuizQuestionReviewItemDto {
  @ApiProperty() @IsUUID() questionId!: string;
  @ApiProperty() @IsNumber() @Min(0) awardedMarks!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) feedback?: string;
}

export class ReviewQuizAttemptDto {
  @ApiPropertyOptional({ type: [QuizQuestionReviewItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuizQuestionReviewItemDto)
  questionReviews?: QuizQuestionReviewItemDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) feedback?: string;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() releaseResult?: boolean;
}

// ---- Clubs ----
export class CreateTeacherClubActivityDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(180) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @ApiProperty() @IsDateString() activityDate!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) startTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) endTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) location?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) targetParticipants?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  attachmentFileIds?: string[];
  @ApiPropertyOptional({ enum: ClubActivityStatus })
  @IsOptional()
  @IsEnum(ClubActivityStatus)
  status?: ClubActivityStatus;
}

export class AttendanceRecordDto {
  @ApiProperty() @IsUUID() studentId!: string;
  @ApiProperty({ enum: AttendanceStatus }) @IsEnum(AttendanceStatus) status!: AttendanceStatus;
}

export class RecordClubAttendanceDto {
  @ApiProperty({ type: [AttendanceRecordDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordDto)
  records!: AttendanceRecordDto[];
}

// ---- Competitions ----
export class RecommendStudentCompetitionDto {
  @ApiProperty() @IsUUID() studentId!: string;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(2000) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) supportingNotes?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relevantSkills?: string[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() evidenceFileId?: string;
}

// ---- Student Observations ----
export class CreateStudentObservationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) subject?: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(2000) observation!: string;
}

// ---- Achievement Verification ----
export class ReviewAchievementDto {
  @ApiProperty({
    enum: [
      AchievementVerificationAction.VERIFIED,
      AchievementVerificationAction.REJECTED,
      AchievementVerificationAction.INFO_REQUESTED,
    ],
  })
  @IsIn([
    AchievementVerificationAction.VERIFIED,
    AchievementVerificationAction.REJECTED,
    AchievementVerificationAction.INFO_REQUESTED,
  ])
  action!: AchievementVerificationAction;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1500) remarks?: string;
}

export class ReviewSkillDto {
  @ApiProperty({ enum: ['VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED'] })
  @IsIn(['VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED'])
  status!: 'VERIFIED' | 'REJECTED' | 'RESUBMISSION_REQUIRED';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}

// ---- Settings ----
export class UpdateTeacherSettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) mobileNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1500) bio?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifySubmissions?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifyQuizzes?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifyAchievements?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifyClubs?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifyAnnouncements?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() notifyAdminMessages?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showEmailToStudents?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showMobileToStudents?: boolean;
}

export class ChangeTeacherPasswordDto {
  @ApiProperty() @IsString() @MinLength(1) currentPassword!: string;
  @ApiProperty() @IsString() @MinLength(8) newPassword!: string;
}

// ---- My Profile ----
export class UpdateTeacherProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) fullName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) mobileNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1500) bio?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() profilePictureFileId?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skills?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  certifications?: string[];
}

export class RequestOfficialProfileUpdateDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) field!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(300) requestedValue!: string;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(1000) reason!: string;
}
