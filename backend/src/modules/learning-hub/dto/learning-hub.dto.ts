import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ContentReviewAction,
  LearningDifficulty,
  LearningResourceStatus,
  LearningResourceType,
  PathwayStepType,
  QuizQuestionType,
  VisibilityScope,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

// ---- Categories & Subjects ----
export class UpsertLearningCategoryDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) icon?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpsertLearningSubjectDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) code?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetClasses?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

// ---- Platform Learning Resources (Study Materials, Videos, Notes, Worksheets, Links) ----
export class CreateLearningResourceDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(220) title!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(5000) description!: string;
  @ApiProperty({ enum: LearningResourceType })
  @IsEnum(LearningResourceType)
  resourceType!: LearningResourceType;
  @ApiPropertyOptional() @IsOptional() @IsUUID() subjectId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) subjectName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) chapter?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetClasses?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(3) @Max(25) minAge?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(3) @Max(25) maxAge?: number;
  @ApiPropertyOptional({ enum: LearningDifficulty })
  @IsOptional()
  @IsEnum(LearningDifficulty)
  difficulty?: LearningDifficulty;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(1200) durationMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) thumbnailUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) videoUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) externalUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() attachmentFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30000) contentBody?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ enum: VisibilityScope })
  @IsOptional()
  @IsEnum(VisibilityScope)
  visibility?: VisibilityScope;
  @ApiPropertyOptional({ enum: LearningResourceStatus })
  @IsOptional()
  @IsEnum(LearningResourceStatus)
  status?: LearningResourceStatus;
}

export class UpdateLearningResourceDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(220) title?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(5000)
  description?: string;
  @ApiPropertyOptional({ enum: LearningResourceType })
  @IsOptional()
  @IsEnum(LearningResourceType)
  resourceType?: LearningResourceType;
  @ApiPropertyOptional() @IsOptional() @IsUUID() subjectId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) subjectName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) chapter?: string | null;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetClasses?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(3) @Max(25) minAge?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(3) @Max(25) maxAge?: number | null;
  @ApiPropertyOptional({ enum: LearningDifficulty })
  @IsOptional()
  @IsEnum(LearningDifficulty)
  difficulty?: LearningDifficulty;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1200)
  durationMinutes?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) thumbnailUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) videoUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) externalUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsUUID() attachmentFileId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30000) contentBody?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ enum: VisibilityScope })
  @IsOptional()
  @IsEnum(VisibilityScope)
  visibility?: VisibilityScope;
  @ApiPropertyOptional({ enum: LearningResourceStatus })
  @IsOptional()
  @IsEnum(LearningResourceStatus)
  status?: LearningResourceStatus;
}

export class ReviewLearningResourceDto {
  @ApiProperty({
    enum: [
      ContentReviewAction.APPROVED,
      ContentReviewAction.REJECTED,
      ContentReviewAction.INFO_REQUESTED,
    ],
  })
  @IsEnum(ContentReviewAction)
  action!: ContentReviewAction;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
}

export class UpdateResourceProgressDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) videoPositionSec?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isCompleted?: boolean;
}

// ---- Courses ----
export class CreateCourseDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(220) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) shortDescription?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(5000) description!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() subjectId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) subjectName!: string;
  @ApiPropertyOptional({ enum: LearningDifficulty })
  @IsOptional()
  @IsEnum(LearningDifficulty)
  difficulty?: LearningDifficulty;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetClasses?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) targetAudience?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  prerequisites?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10000) estimatedMinutes?: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  learningObjectives?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skillsGained?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) instructorName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) language?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) thumbnailUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ enum: VisibilityScope })
  @IsOptional()
  @IsEnum(VisibilityScope)
  visibility?: VisibilityScope;
  @ApiPropertyOptional({ enum: LearningResourceStatus })
  @IsOptional()
  @IsEnum(LearningResourceStatus)
  status?: LearningResourceStatus;
}

export class CreateCourseModuleDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class CreateCourseLessonDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) contentType?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() resourceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) videoUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) externalUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() attachmentFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20000) contentBody?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(600) durationMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

// ---- Practice Quizzes ----
export class PracticeQuestionDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(2000) questionText!: string;
  @ApiPropertyOptional({ enum: QuizQuestionType })
  @IsOptional()
  @IsEnum(QuizQuestionType)
  questionType?: QuizQuestionType;
  @ApiPropertyOptional() @IsOptional() @IsUUID() imageFileId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) imageUrl?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];
  @ApiPropertyOptional() @IsOptional() correctAnswer?: unknown;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) explanation?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.5) @Max(100) marks?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class CreatePracticeQuizDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(220) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) instructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() subjectId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) subjectName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) topic?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetClasses?: string[];
  @ApiPropertyOptional({ enum: LearningDifficulty })
  @IsOptional()
  @IsEnum(LearningDifficulty)
  difficulty?: LearningDifficulty;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(300) durationMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(50) maxAttempts?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100) passPercent?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(1000) totalMarks?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() randomizeQuestions?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() showExplanations?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ enum: VisibilityScope })
  @IsOptional()
  @IsEnum(VisibilityScope)
  visibility?: VisibilityScope;
  @ApiPropertyOptional({ enum: LearningResourceStatus })
  @IsOptional()
  @IsEnum(LearningResourceStatus)
  status?: LearningResourceStatus;
  @ApiPropertyOptional({ type: [PracticeQuestionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PracticeQuestionDto)
  questions?: PracticeQuestionDto[];
}

export class SubmitPracticeQuizDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() attemptId?: string;
  @ApiProperty() @IsObject() answers!: Record<string, unknown>;
}

// ---- Skill Pathways ----
export class PathwayStepInputDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) learningObjective?: string;
  @ApiPropertyOptional({ enum: PathwayStepType })
  @IsOptional()
  @IsEnum(PathwayStepType)
  stepType?: PathwayStepType;
  @ApiPropertyOptional() @IsOptional() @IsUUID() resourceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() courseId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() practiceQuizId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) externalUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) completionRule?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresQuizPass?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRequired?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class CreatePathwayDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(220) title!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(5000) description!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10000) detailedOverview?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) categoryName!: string;
  @ApiPropertyOptional({ enum: LearningDifficulty })
  @IsOptional()
  @IsEnum(LearningDifficulty)
  difficulty?: LearningDifficulty;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targetClasses?: string[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10000) estimatedMinutes?: number;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  prerequisites?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  learningObjectives?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  skillsGained?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) thumbnailUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ enum: VisibilityScope })
  @IsOptional()
  @IsEnum(VisibilityScope)
  visibility?: VisibilityScope;
  @ApiPropertyOptional({ enum: LearningResourceStatus })
  @IsOptional()
  @IsEnum(LearningResourceStatus)
  status?: LearningResourceStatus;
}

export class CompletePathwayStepDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) reflectionNote?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() linkedProjectId?: string;
}

// ---- Career Discovery ----
export class UpsertCareerCategoryDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) slug?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateCareerDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) categoryName!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) title!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(1000) summary!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(8000) description!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) imageUrl?: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  responsibilities?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedSubjects?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  educationPathways?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  relatedActivities?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  relatedCourseIds?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  relatedPathwayIds?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  suggestedProjects?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  certifications?: string[];
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  careerOpportunities?: string[];
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isFeatured?: boolean;
  @ApiPropertyOptional({ enum: LearningResourceStatus })
  @IsOptional()
  @IsEnum(LearningResourceStatus)
  status?: LearningResourceStatus;
}

export class SubmitTeacherResourceForReviewDto {
  @ApiProperty() @IsUUID() sourceActivityId!: string;
  @ApiPropertyOptional({ enum: LearningResourceType })
  @IsOptional()
  @IsEnum(LearningResourceType)
  resourceType?: LearningResourceType;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) chapter?: string;
  @ApiPropertyOptional({ enum: LearningDifficulty })
  @IsOptional()
  @IsEnum(LearningDifficulty)
  difficulty?: LearningDifficulty;
}
