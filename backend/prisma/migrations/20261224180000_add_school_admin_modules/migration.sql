-- CreateEnum
CREATE TYPE "file_category" AS ENUM ('SCHOOL_LOGO', 'SCHOOL_DOCUMENT', 'TEACHER_DOCUMENT', 'CLUB_LOGO', 'EVENT_BANNER', 'ANNOUNCEMENT_ATTACHMENT', 'ACHIEVEMENT_EVIDENCE', 'COMPETITION_CERTIFICATE', 'BULK_IMPORT', 'PROFILE_PICTURE');

-- CreateEnum
CREATE TYPE "change_request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "invitation_status" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "bulk_import_entity_type" AS ENUM ('TEACHER', 'STUDENT');

-- CreateEnum
CREATE TYPE "bulk_import_status" AS ENUM ('PREVIEW', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "bulk_import_row_status" AS ENUM ('VALID', 'INVALID', 'DUPLICATE', 'IMPORTED', 'FAILED');

-- CreateEnum
CREATE TYPE "reference_match_status" AS ENUM ('UNMATCHED', 'MATCHED', 'APPROVED');

-- CreateEnum
CREATE TYPE "club_membership_type" AS ENUM ('OPEN', 'APPROVAL_REQUIRED');

-- CreateEnum
CREATE TYPE "club_status" AS ENUM ('ACTIVE', 'INACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "club_membership_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REMOVED');

-- CreateEnum
CREATE TYPE "club_activity_status" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "attendance_status" AS ENUM ('UNKNOWN', 'PRESENT', 'ABSENT', 'EXCUSED');

-- CreateEnum
CREATE TYPE "event_visibility" AS ENUM ('SCHOOL_ONLY', 'INTER_SCHOOL');

-- CreateEnum
CREATE TYPE "event_status" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "event_invitation_status" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "event_registration_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "participant_type" AS ENUM ('STUDENT', 'TEAM');

-- CreateEnum
CREATE TYPE "competition_participation_type" AS ENUM ('INDIVIDUAL', 'TEAM', 'BOTH');

-- CreateEnum
CREATE TYPE "competition_status" AS ENUM ('PUBLISHED', 'CLOSED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "competition_participation_status" AS ENUM ('INTERESTED', 'CONFIRMED', 'SUBMITTED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "announcement_audience" AS ENUM ('ALL', 'TEACHERS', 'STUDENTS', 'CLASS', 'SECTION');

-- CreateEnum
CREATE TYPE "announcement_priority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "announcement_status" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "learning_activity_type" AS ENUM ('ASSIGNMENT', 'QUIZ', 'PROJECT', 'WORKSHEET');

-- CreateEnum
CREATE TYPE "learning_activity_status" AS ENUM ('ACTIVE', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "learning_submission_status" AS ENUM ('PENDING', 'SUBMITTED', 'GRADED');

-- CreateEnum
CREATE TYPE "achievement_category" AS ENUM ('ACADEMIC', 'SPORTS', 'CULTURAL', 'COMPETITION', 'PROJECT', 'CLUB', 'EXTERNAL_CERTIFICATE');

-- CreateEnum
CREATE TYPE "achievement_verification_level" AS ENUM ('SCHOOL_LEVEL', 'EXTERNAL_ORGANISER');

-- CreateEnum
CREATE TYPE "achievement_status" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "achievement_verification_action" AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED', 'INFO_REQUESTED');

-- CreateEnum
CREATE TYPE "consent_type" AS ENUM ('ACCOUNT_REGISTRATION', 'DATA_PROCESSING', 'PROFILE_VISIBILITY', 'MEDIA_SHARING', 'ACTIVITY_PARTICIPATION');

-- CreateEnum
CREATE TYPE "consent_status" AS ENUM ('PENDING', 'GRANTED', 'DENIED', 'WITHDRAWN');

-- DropIndex
DROP INDEX "student_profiles_school_id_idx";

-- AlterTable
ALTER TABLE "schools" ADD COLUMN     "address_line_1" VARCHAR(200),
ADD COLUMN     "address_line_2" VARCHAR(200),
ADD COLUMN     "alternate_phone" VARCHAR(40),
ADD COLUMN     "approved_at" TIMESTAMPTZ(6),
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "contact_person" VARCHAR(150),
ADD COLUMN     "country" VARCHAR(100) DEFAULT 'India',
ADD COLUMN     "description" TEXT,
ADD COLUMN     "established_year" INTEGER,
ADD COLUMN     "logo_file_id" UUID,
ADD COLUMN     "pin_code" VARCHAR(20),
ADD COLUMN     "platform_remarks" TEXT,
ADD COLUMN     "principal_email" VARCHAR(255),
ADD COLUMN     "principal_phone" VARCHAR(40),
ADD COLUMN     "state" VARCHAR(100),
ADD COLUMN     "website" VARCHAR(255);

-- AlterTable
ALTER TABLE "student_profiles" ADD COLUMN     "deactivated_at" TIMESTAMPTZ(6),
ADD COLUMN     "info_request_note" TEXT,
ADD COLUMN     "is_active_in_school" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "rejection_reason" TEXT,
ADD COLUMN     "reviewed_at" TIMESTAMPTZ(6),
ADD COLUMN     "reviewed_by_id" UUID;

-- AlterTable
ALTER TABLE "teacher_profiles" ADD COLUMN     "deactivated_at" TIMESTAMPTZ(6),
ADD COLUMN     "info_request_note" TEXT,
ADD COLUMN     "is_active_in_school" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "rejection_reason" TEXT,
ADD COLUMN     "reviewed_at" TIMESTAMPTZ(6),
ADD COLUMN     "reviewed_by_id" UUID;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "mobile_number" VARCHAR(40),
ADD COLUMN     "profile_picture_file_id" UUID;

-- CreateTable
CREATE TABLE "stored_files" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "uploaded_by_id" UUID NOT NULL,
    "category" "file_category" NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "stored_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "is_private" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stored_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_profile_change_requests" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "requested_changes" JSONB NOT NULL,
    "reason" TEXT,
    "status" "change_request_status" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" UUID,
    "reviewer_remarks" TEXT,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_profile_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_school_assignments" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "academic_year_id" UUID,
    "class_name" VARCHAR(50) NOT NULL,
    "section" VARCHAR(40),
    "subject" VARCHAR(100) NOT NULL,
    "role_label" VARCHAR(60) NOT NULL DEFAULT 'SUBJECT_TEACHER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "teacher_school_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_invitations" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "role" "user_role" NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(150),
    "employee_id" VARCHAR(80),
    "admission_number" VARCHAR(80),
    "department" VARCHAR(100),
    "subject" VARCHAR(100),
    "student_class" VARCHAR(40),
    "section" VARCHAR(40),
    "token_hash" CHAR(64) NOT NULL,
    "status" "invitation_status" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bulk_import_jobs" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "entity_type" "bulk_import_entity_type" NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "file_id" UUID,
    "status" "bulk_import_status" NOT NULL DEFAULT 'PREVIEW',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_rows" INTEGER NOT NULL DEFAULT 0,
    "invalid_rows" INTEGER NOT NULL DEFAULT 0,
    "duplicate_rows" INTEGER NOT NULL DEFAULT 0,
    "matched_rows" INTEGER NOT NULL DEFAULT 0,
    "imported_rows" INTEGER NOT NULL DEFAULT 0,
    "confirmed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bulk_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bulk_import_rows" (
    "id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "raw_data" JSONB NOT NULL,
    "normalized_data" JSONB,
    "status" "bulk_import_row_status" NOT NULL,
    "errors" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "match_note" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bulk_import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_reference_teachers" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "import_job_id" UUID,
    "employee_id" VARCHAR(80) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "mobile_number" VARCHAR(40),
    "department" VARCHAR(100),
    "subject" VARCHAR(100),
    "qualification" VARCHAR(150),
    "designation" VARCHAR(100),
    "experience" VARCHAR(80),
    "matched_teacher_id" UUID,
    "match_status" "reference_match_status" NOT NULL DEFAULT 'UNMATCHED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_reference_teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_reference_students" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "import_job_id" UUID,
    "admission_number" VARCHAR(80) NOT NULL,
    "academic_year" VARCHAR(30) NOT NULL,
    "email" VARCHAR(255),
    "full_name" VARCHAR(150) NOT NULL,
    "mobile_number" VARCHAR(40),
    "date_of_birth" VARCHAR(30),
    "student_class" VARCHAR(40),
    "section" VARCHAR(40),
    "parent_name" VARCHAR(150),
    "parent_contact" VARCHAR(40),
    "matched_student_id" UUID,
    "match_status" "reference_match_status" NOT NULL DEFAULT 'UNMATCHED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_reference_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_clubs" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "description" TEXT,
    "logo_file_id" UUID,
    "coordinator_id" UUID,
    "eligible_classes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "max_members" INTEGER,
    "meeting_schedule" VARCHAR(150),
    "meeting_location" VARCHAR(150),
    "membership_type" "club_membership_type" NOT NULL DEFAULT 'APPROVAL_REQUIRED',
    "status" "club_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_clubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_memberships" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "club_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "club_membership_status" NOT NULL DEFAULT 'PENDING',
    "remarks" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "club_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_activities" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "club_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "activity_date" TIMESTAMPTZ(6) NOT NULL,
    "location" VARCHAR(150),
    "status" "club_activity_status" NOT NULL DEFAULT 'SCHEDULED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "club_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_attendances" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "attendance_status" NOT NULL DEFAULT 'PRESENT',
    "marked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "club_attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_events" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "description" TEXT,
    "banner_file_id" UUID,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "start_time" VARCHAR(20),
    "end_time" VARCHAR(20),
    "venue" VARCHAR(200),
    "eligible_participants" VARCHAR(200),
    "registration_deadline" TIMESTAMPTZ(6),
    "max_participants" INTEGER,
    "visibility" "event_visibility" NOT NULL DEFAULT 'SCHOOL_ONLY',
    "contact_person" VARCHAR(150),
    "status" "event_status" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_invitations" (
    "id" UUID NOT NULL,
    "host_event_id" UUID NOT NULL,
    "host_school_id" UUID NOT NULL,
    "invited_school_id" UUID NOT NULL,
    "status" "event_invitation_status" NOT NULL DEFAULT 'PENDING',
    "response_note" TEXT,
    "responded_by_id" UUID,
    "responded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "event_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_registrations" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID,
    "participant_name" VARCHAR(180) NOT NULL,
    "participant_type" "participant_type" NOT NULL DEFAULT 'STUDENT',
    "team_name" VARCHAR(150),
    "status" "event_registration_status" NOT NULL DEFAULT 'PENDING',
    "attendance_status" "attendance_status" NOT NULL DEFAULT 'UNKNOWN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "event_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competitions" (
    "id" UUID NOT NULL,
    "organiser_name" VARCHAR(180) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "description" TEXT,
    "rules" TEXT,
    "eligibility" TEXT,
    "participation_type" "competition_participation_type" NOT NULL DEFAULT 'BOTH',
    "registration_deadline" TIMESTAMPTZ(6) NOT NULL,
    "competition_date" DATE NOT NULL,
    "venue_or_link" VARCHAR(255),
    "max_team_size" INTEGER,
    "submission_requirements" TEXT,
    "judging_criteria" TEXT,
    "prizes" TEXT,
    "certificates_info" TEXT,
    "status" "competition_status" NOT NULL DEFAULT 'PUBLISHED',
    "is_result_published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_participations" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "coordinator_teacher_id" UUID,
    "status" "competition_participation_status" NOT NULL DEFAULT 'INTERESTED',
    "notes" TEXT,
    "submitted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competition_participations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_teams" (
    "id" UUID NOT NULL,
    "participation_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competition_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_team_members" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "role_in_team" VARCHAR(80),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "competition_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_results" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID,
    "team_id" UUID,
    "rank_or_award" VARCHAR(150) NOT NULL,
    "score" DOUBLE PRECISION,
    "remarks" TEXT,
    "certificate_file_id" UUID,
    "published_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "competition_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_announcements" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "target_audience" "announcement_audience" NOT NULL DEFAULT 'ALL',
    "target_class" VARCHAR(50),
    "target_section" VARCHAR(40),
    "attachment_file_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "priority" "announcement_priority" NOT NULL DEFAULT 'NORMAL',
    "status" "announcement_status" NOT NULL DEFAULT 'DRAFT',
    "publish_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_reads" (
    "id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "read_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_reads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "recipient_id" UUID NOT NULL,
    "type" VARCHAR(80) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "message" TEXT NOT NULL,
    "entity_type" VARCHAR(80),
    "entity_id" UUID,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_activities" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "activity_type" "learning_activity_type" NOT NULL,
    "subject" VARCHAR(100) NOT NULL,
    "target_class" VARCHAR(50) NOT NULL,
    "target_section" VARCHAR(40),
    "start_date" TIMESTAMPTZ(6) NOT NULL,
    "deadline" TIMESTAMPTZ(6) NOT NULL,
    "total_eligible" INTEGER NOT NULL DEFAULT 0,
    "status" "learning_activity_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_submissions" (
    "id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "learning_submission_status" NOT NULL DEFAULT 'PENDING',
    "submitted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "achievements" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" "achievement_category" NOT NULL,
    "related_event_id" UUID,
    "related_competition_id" UUID,
    "achievement_date" DATE NOT NULL,
    "description" TEXT,
    "evidence_file_id" UUID,
    "submitted_by_id" UUID NOT NULL,
    "verification_level" "achievement_verification_level" NOT NULL DEFAULT 'SCHOOL_LEVEL',
    "status" "achievement_status" NOT NULL DEFAULT 'PENDING',
    "reviewer_remarks" TEXT,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "achievements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "achievement_verifications" (
    "id" UUID NOT NULL,
    "achievement_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "action" "achievement_verification_action" NOT NULL,
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "achievement_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_consents" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "parent_name" VARCHAR(150) NOT NULL,
    "parent_contact" VARCHAR(100),
    "consent_type" "consent_type" NOT NULL,
    "status" "consent_status" NOT NULL DEFAULT 'PENDING',
    "consent_version" VARCHAR(20) NOT NULL DEFAULT '1.0',
    "consent_source" VARCHAR(80) NOT NULL DEFAULT 'SELF_REGISTRATION',
    "submitted_at" TIMESTAMPTZ(6),
    "withdrawn_at" TIMESTAMPTZ(6),
    "reminder_sent_at" TIMESTAMPTZ(6),
    "reminder_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "parent_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_history" (
    "id" UUID NOT NULL,
    "consent_id" UUID NOT NULL,
    "previous_status" "consent_status",
    "new_status" "consent_status" NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "actor_role" VARCHAR(40) NOT NULL,
    "actor_id" UUID,
    "notes" TEXT,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_admin_settings" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "default_academic_year_id" UUID,
    "timezone" VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
    "default_contact_email" VARCHAR(255),
    "default_contact_phone" VARCHAR(40),
    "communication_preferences" JSONB NOT NULL DEFAULT '{}',
    "notify_registrations" BOOLEAN NOT NULL DEFAULT true,
    "notify_events" BOOLEAN NOT NULL DEFAULT true,
    "notify_competitions" BOOLEAN NOT NULL DEFAULT true,
    "notify_achievements" BOOLEAN NOT NULL DEFAULT true,
    "notify_announcements" BOOLEAN NOT NULL DEFAULT true,
    "allow_additional_admins" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "school_admin_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_audit_logs" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "actor_email" VARCHAR(255) NOT NULL,
    "actor_role" VARCHAR(40) NOT NULL,
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(120),
    "summary" VARCHAR(500) NOT NULL,
    "metadata" JSONB,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(512),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stored_files_stored_name_key" ON "stored_files"("stored_name");

-- CreateIndex
CREATE INDEX "stored_files_school_id_category_idx" ON "stored_files"("school_id", "category");

-- CreateIndex
CREATE INDEX "school_profile_change_requests_school_id_status_idx" ON "school_profile_change_requests"("school_id", "status");

-- CreateIndex
CREATE INDEX "academic_years_school_id_is_current_idx" ON "academic_years"("school_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_school_id_name_key" ON "academic_years"("school_id", "name");

-- CreateIndex
CREATE INDEX "teacher_school_assignments_school_id_teacher_id_idx" ON "teacher_school_assignments"("school_id", "teacher_id");

-- CreateIndex
CREATE INDEX "teacher_school_assignments_school_id_class_name_section_idx" ON "teacher_school_assignments"("school_id", "class_name", "section");

-- CreateIndex
CREATE UNIQUE INDEX "school_invitations_token_hash_key" ON "school_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "school_invitations_school_id_role_status_idx" ON "school_invitations"("school_id", "role", "status");

-- CreateIndex
CREATE INDEX "school_invitations_email_idx" ON "school_invitations"("email");

-- CreateIndex
CREATE INDEX "bulk_import_jobs_school_id_entity_type_created_at_idx" ON "bulk_import_jobs"("school_id", "entity_type", "created_at");

-- CreateIndex
CREATE INDEX "bulk_import_rows_job_id_status_idx" ON "bulk_import_rows"("job_id", "status");

-- CreateIndex
CREATE INDEX "school_reference_teachers_school_id_match_status_idx" ON "school_reference_teachers"("school_id", "match_status");

-- CreateIndex
CREATE UNIQUE INDEX "school_reference_teachers_school_id_employee_id_key" ON "school_reference_teachers"("school_id", "employee_id");

-- CreateIndex
CREATE INDEX "school_reference_students_school_id_match_status_idx" ON "school_reference_students"("school_id", "match_status");

-- CreateIndex
CREATE UNIQUE INDEX "school_reference_students_school_id_admission_number_academ_key" ON "school_reference_students"("school_id", "admission_number", "academic_year");

-- CreateIndex
CREATE INDEX "school_clubs_school_id_status_idx" ON "school_clubs"("school_id", "status");

-- CreateIndex
CREATE INDEX "club_memberships_school_id_status_idx" ON "club_memberships"("school_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "club_memberships_club_id_student_id_key" ON "club_memberships"("club_id", "student_id");

-- CreateIndex
CREATE INDEX "club_activities_school_id_club_id_activity_date_idx" ON "club_activities"("school_id", "club_id", "activity_date");

-- CreateIndex
CREATE INDEX "club_attendances_school_id_student_id_idx" ON "club_attendances"("school_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "club_attendances_activity_id_student_id_key" ON "club_attendances"("activity_id", "student_id");

-- CreateIndex
CREATE INDEX "school_events_school_id_status_start_date_idx" ON "school_events"("school_id", "status", "start_date");

-- CreateIndex
CREATE INDEX "event_invitations_invited_school_id_status_idx" ON "event_invitations"("invited_school_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "event_invitations_host_event_id_invited_school_id_key" ON "event_invitations"("host_event_id", "invited_school_id");

-- CreateIndex
CREATE INDEX "event_registrations_event_id_status_idx" ON "event_registrations"("event_id", "status");

-- CreateIndex
CREATE INDEX "event_registrations_school_id_event_id_idx" ON "event_registrations"("school_id", "event_id");

-- CreateIndex
CREATE INDEX "competitions_status_registration_deadline_idx" ON "competitions"("status", "registration_deadline");

-- CreateIndex
CREATE INDEX "competition_participations_school_id_status_idx" ON "competition_participations"("school_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "competition_participations_competition_id_school_id_key" ON "competition_participations"("competition_id", "school_id");

-- CreateIndex
CREATE INDEX "competition_teams_school_id_participation_id_idx" ON "competition_teams"("school_id", "participation_id");

-- CreateIndex
CREATE UNIQUE INDEX "competition_team_members_team_id_student_id_key" ON "competition_team_members"("team_id", "student_id");

-- CreateIndex
CREATE INDEX "competition_results_school_id_competition_id_idx" ON "competition_results"("school_id", "competition_id");

-- CreateIndex
CREATE INDEX "school_announcements_school_id_status_target_audience_idx" ON "school_announcements"("school_id", "status", "target_audience");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_reads_announcement_id_user_id_key" ON "announcement_reads"("announcement_id", "user_id");

-- CreateIndex
CREATE INDEX "notifications_recipient_id_is_read_created_at_idx" ON "notifications"("recipient_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "notifications_school_id_idx" ON "notifications"("school_id");

-- CreateIndex
CREATE INDEX "learning_activities_school_id_teacher_id_status_idx" ON "learning_activities"("school_id", "teacher_id", "status");

-- CreateIndex
CREATE INDEX "learning_activities_school_id_target_class_target_section_idx" ON "learning_activities"("school_id", "target_class", "target_section");

-- CreateIndex
CREATE UNIQUE INDEX "learning_submissions_activity_id_student_id_key" ON "learning_submissions"("activity_id", "student_id");

-- CreateIndex
CREATE INDEX "achievements_school_id_status_category_idx" ON "achievements"("school_id", "status", "category");

-- CreateIndex
CREATE INDEX "achievements_student_id_status_idx" ON "achievements"("student_id", "status");

-- CreateIndex
CREATE INDEX "achievement_verifications_achievement_id_idx" ON "achievement_verifications"("achievement_id");

-- CreateIndex
CREATE INDEX "parent_consents_school_id_status_consent_type_idx" ON "parent_consents"("school_id", "status", "consent_type");

-- CreateIndex
CREATE UNIQUE INDEX "parent_consents_student_id_consent_type_key" ON "parent_consents"("student_id", "consent_type");

-- CreateIndex
CREATE INDEX "consent_history_consent_id_recorded_at_idx" ON "consent_history"("consent_id", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_admin_settings_school_id_key" ON "school_admin_settings"("school_id");

-- CreateIndex
CREATE INDEX "school_audit_logs_school_id_created_at_idx" ON "school_audit_logs"("school_id", "created_at");

-- CreateIndex
CREATE INDEX "school_audit_logs_school_id_entity_type_idx" ON "school_audit_logs"("school_id", "entity_type");

-- CreateIndex
CREATE INDEX "student_profiles_school_id_status_idx" ON "student_profiles"("school_id", "status");

-- CreateIndex
CREATE INDEX "student_profiles_school_id_student_class_section_idx" ON "student_profiles"("school_id", "student_class", "section");

-- CreateIndex
CREATE INDEX "student_profiles_school_id_admission_number_academic_year_idx" ON "student_profiles"("school_id", "admission_number", "academic_year");

-- CreateIndex
CREATE INDEX "teacher_profiles_school_id_employee_id_idx" ON "teacher_profiles"("school_id", "employee_id");

-- AddForeignKey
ALTER TABLE "stored_files" ADD CONSTRAINT "stored_files_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_files" ADD CONSTRAINT "stored_files_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_profile_change_requests" ADD CONSTRAINT "school_profile_change_requests_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_profile_change_requests" ADD CONSTRAINT "school_profile_change_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_profile_change_requests" ADD CONSTRAINT "school_profile_change_requests_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_school_assignments" ADD CONSTRAINT "teacher_school_assignments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_school_assignments" ADD CONSTRAINT "teacher_school_assignments_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_school_assignments" ADD CONSTRAINT "teacher_school_assignments_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_invitations" ADD CONSTRAINT "school_invitations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_invitations" ADD CONSTRAINT "school_invitations_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_import_jobs" ADD CONSTRAINT "bulk_import_jobs_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_import_jobs" ADD CONSTRAINT "bulk_import_jobs_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bulk_import_rows" ADD CONSTRAINT "bulk_import_rows_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "bulk_import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_reference_teachers" ADD CONSTRAINT "school_reference_teachers_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_reference_teachers" ADD CONSTRAINT "school_reference_teachers_import_job_id_fkey" FOREIGN KEY ("import_job_id") REFERENCES "bulk_import_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_reference_teachers" ADD CONSTRAINT "school_reference_teachers_matched_teacher_id_fkey" FOREIGN KEY ("matched_teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_reference_students" ADD CONSTRAINT "school_reference_students_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_reference_students" ADD CONSTRAINT "school_reference_students_import_job_id_fkey" FOREIGN KEY ("import_job_id") REFERENCES "bulk_import_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_reference_students" ADD CONSTRAINT "school_reference_students_matched_student_id_fkey" FOREIGN KEY ("matched_student_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_clubs" ADD CONSTRAINT "school_clubs_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_clubs" ADD CONSTRAINT "school_clubs_coordinator_id_fkey" FOREIGN KEY ("coordinator_id") REFERENCES "teacher_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "school_clubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_activities" ADD CONSTRAINT "club_activities_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_activities" ADD CONSTRAINT "club_activities_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "school_clubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_activities" ADD CONSTRAINT "club_activities_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_attendances" ADD CONSTRAINT "club_attendances_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_attendances" ADD CONSTRAINT "club_attendances_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "club_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_attendances" ADD CONSTRAINT "club_attendances_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_events" ADD CONSTRAINT "school_events_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_events" ADD CONSTRAINT "school_events_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_invitations" ADD CONSTRAINT "event_invitations_host_event_id_fkey" FOREIGN KEY ("host_event_id") REFERENCES "school_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_invitations" ADD CONSTRAINT "event_invitations_host_school_id_fkey" FOREIGN KEY ("host_school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_invitations" ADD CONSTRAINT "event_invitations_invited_school_id_fkey" FOREIGN KEY ("invited_school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_registrations" ADD CONSTRAINT "event_registrations_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_registrations" ADD CONSTRAINT "event_registrations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_registrations" ADD CONSTRAINT "event_registrations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_participations" ADD CONSTRAINT "competition_participations_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_participations" ADD CONSTRAINT "competition_participations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_participations" ADD CONSTRAINT "competition_participations_coordinator_teacher_id_fkey" FOREIGN KEY ("coordinator_teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_teams" ADD CONSTRAINT "competition_teams_participation_id_fkey" FOREIGN KEY ("participation_id") REFERENCES "competition_participations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_teams" ADD CONSTRAINT "competition_teams_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_team_members" ADD CONSTRAINT "competition_team_members_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "competition_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_team_members" ADD CONSTRAINT "competition_team_members_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_results" ADD CONSTRAINT "competition_results_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_results" ADD CONSTRAINT "competition_results_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_results" ADD CONSTRAINT "competition_results_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_results" ADD CONSTRAINT "competition_results_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "competition_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_announcements" ADD CONSTRAINT "school_announcements_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_announcements" ADD CONSTRAINT "school_announcements_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "school_announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_activities" ADD CONSTRAINT "learning_activities_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_submissions" ADD CONSTRAINT "learning_submissions_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "learning_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_submissions" ADD CONSTRAINT "learning_submissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievement_verifications" ADD CONSTRAINT "achievement_verifications_achievement_id_fkey" FOREIGN KEY ("achievement_id") REFERENCES "achievements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "achievement_verifications" ADD CONSTRAINT "achievement_verifications_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_consents" ADD CONSTRAINT "parent_consents_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_consents" ADD CONSTRAINT "parent_consents_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_history" ADD CONSTRAINT "consent_history_consent_id_fkey" FOREIGN KEY ("consent_id") REFERENCES "parent_consents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_admin_settings" ADD CONSTRAINT "school_admin_settings_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_audit_logs" ADD CONSTRAINT "school_audit_logs_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_audit_logs" ADD CONSTRAINT "school_audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
