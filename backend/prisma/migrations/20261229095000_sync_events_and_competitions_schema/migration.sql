-- CreateEnum
CREATE TYPE "event_venue_type" AS ENUM ('PHYSICAL', 'ONLINE', 'HYBRID');

-- CreateEnum
CREATE TYPE "event_approval_status" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "event_approval_mode" AS ENUM ('AUTOMATIC', 'MANUAL');

-- CreateEnum
CREATE TYPE "organiser_verification_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "evaluation_status" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED');

-- AlterEnum
ALTER TYPE "attendance_status" ADD VALUE 'LATE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "event_invitation_status" ADD VALUE 'WITHDRAWN';
ALTER TYPE "event_invitation_status" ADD VALUE 'EXPIRED';

-- AlterEnum
ALTER TYPE "event_registration_status" ADD VALUE 'WAITLISTED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "event_status" ADD VALUE 'PENDING_APPROVAL';
ALTER TYPE "event_status" ADD VALUE 'ONGOING';

-- AlterEnum
ALTER TYPE "event_visibility" ADD VALUE 'WIDER_AUDIENCE';

-- AlterTable
ALTER TABLE "competitions" ADD COLUMN     "organiser_id" UUID;

-- AlterTable
ALTER TABLE "event_invitations" ADD COLUMN     "expires_at" TIMESTAMPTZ(6),
ADD COLUMN     "message" TEXT;

-- AlterTable
ALTER TABLE "event_registrations" ADD COLUMN     "answers" JSONB,
ADD COLUMN     "attendance_marked_at" TIMESTAMPTZ(6),
ADD COLUMN     "attendance_marked_by_id" UUID,
ADD COLUMN     "rejection_reason" TEXT;

-- AlterTable
ALTER TABLE "school_events" ADD COLUMN     "allow_waitlist" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "approval_mode" "event_approval_mode" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "approval_status" "event_approval_status" NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN     "grade_eligibility" VARCHAR(200),
ADD COLUMN     "instructions" TEXT,
ADD COLUMN     "online_link" VARCHAR(500),
ADD COLUMN     "registration_questions" JSONB,
ADD COLUMN     "registration_required" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "suspended" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "venue_type" "event_venue_type" NOT NULL DEFAULT 'PHYSICAL';

-- CreateTable
CREATE TABLE "event_coordinators" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "can_record_attendance" BOOLEAN NOT NULL DEFAULT true,
    "can_publish_announcements" BOOLEAN NOT NULL DEFAULT true,
    "can_update_instructions" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_coordinators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_announcements" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_audit_logs" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_judges" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competition_judges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_evaluation_criteria" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "max_marks" DOUBLE PRECISION NOT NULL,
    "weightage" DOUBLE PRECISION,
    "order_index" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competition_evaluation_criteria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_evaluations" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "judge_id" UUID NOT NULL,
    "participant_id" UUID NOT NULL,
    "status" "evaluation_status" NOT NULL DEFAULT 'NOT_STARTED',
    "total_score" DOUBLE PRECISION,
    "feedback" TEXT,
    "submitted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competition_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_evaluation_scores" (
    "id" UUID NOT NULL,
    "evaluation_id" UUID NOT NULL,
    "criteria_id" UUID NOT NULL,
    "marks" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "competition_evaluation_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_organisers" (
    "id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "type" VARCHAR(60) NOT NULL DEFAULT 'EXTERNAL',
    "contact_person" VARCHAR(150),
    "email" VARCHAR(180) NOT NULL,
    "phone" VARCHAR(40),
    "registration_info" TEXT,
    "status" "organiser_verification_status" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competition_organisers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "event_coordinators_teacher_id_idx" ON "event_coordinators"("teacher_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_coordinators_event_id_teacher_id_key" ON "event_coordinators"("event_id", "teacher_id");

-- CreateIndex
CREATE INDEX "event_announcements_event_id_created_at_idx" ON "event_announcements"("event_id", "created_at");

-- CreateIndex
CREATE INDEX "event_audit_logs_event_id_created_at_idx" ON "event_audit_logs"("event_id", "created_at");

-- CreateIndex
CREATE INDEX "competition_judges_user_id_idx" ON "competition_judges"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "competition_judges_competition_id_user_id_key" ON "competition_judges"("competition_id", "user_id");

-- CreateIndex
CREATE INDEX "competition_evaluation_criteria_competition_id_order_index_idx" ON "competition_evaluation_criteria"("competition_id", "order_index");

-- CreateIndex
CREATE INDEX "competition_evaluations_competition_id_status_idx" ON "competition_evaluations"("competition_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "competition_evaluations_competition_id_judge_id_participant_key" ON "competition_evaluations"("competition_id", "judge_id", "participant_id");

-- CreateIndex
CREATE UNIQUE INDEX "competition_evaluation_scores_evaluation_id_criteria_id_key" ON "competition_evaluation_scores"("evaluation_id", "criteria_id");

-- CreateIndex
CREATE UNIQUE INDEX "competition_organisers_email_key" ON "competition_organisers"("email");

-- CreateIndex
CREATE INDEX "competition_organisers_status_idx" ON "competition_organisers"("status");

-- AddForeignKey
ALTER TABLE "event_coordinators" ADD CONSTRAINT "event_coordinators_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_announcements" ADD CONSTRAINT "event_announcements_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_audit_logs" ADD CONSTRAINT "event_audit_logs_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "school_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_judges" ADD CONSTRAINT "competition_judges_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_evaluation_criteria" ADD CONSTRAINT "competition_evaluation_criteria_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_evaluations" ADD CONSTRAINT "competition_evaluations_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_evaluation_scores" ADD CONSTRAINT "competition_evaluation_scores_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "competition_evaluations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_evaluation_scores" ADD CONSTRAINT "competition_evaluation_scores_criteria_id_fkey" FOREIGN KEY ("criteria_id") REFERENCES "competition_evaluation_criteria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_organiser_id_fkey" FOREIGN KEY ("organiser_id") REFERENCES "competition_organisers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

