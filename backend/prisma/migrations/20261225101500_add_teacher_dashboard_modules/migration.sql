-- CreateEnum
CREATE TYPE "quiz_question_type" AS ENUM ('MULTIPLE_CHOICE', 'MULTIPLE_SELECT', 'TRUE_FALSE', 'SHORT_ANSWER', 'LONG_ANSWER');

-- CreateEnum
CREATE TYPE "quiz_result_release_policy" AS ENUM ('IMMEDIATE', 'AFTER_CLOSE', 'MANUAL');

-- CreateEnum
CREATE TYPE "late_submission_policy" AS ENUM ('DISALLOWED', 'ALLOWED', 'ALLOWED_WITH_PENALTY');

-- CreateEnum
CREATE TYPE "competition_recommendation_status" AS ENUM ('RECOMMENDED', 'ACCEPTED', 'DECLINED', 'SUBMITTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "file_category" ADD VALUE 'CLUB_ACTIVITY_ATTACHMENT';
ALTER TYPE "file_category" ADD VALUE 'LEARNING_CONTENT';
ALTER TYPE "file_category" ADD VALUE 'ASSIGNMENT_ATTACHMENT';
ALTER TYPE "file_category" ADD VALUE 'SUBMISSION_ATTACHMENT';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "learning_activity_status" ADD VALUE 'DRAFT';
ALTER TYPE "learning_activity_status" ADD VALUE 'PUBLISHED';
ALTER TYPE "learning_activity_status" ADD VALUE 'SCHEDULED';
ALTER TYPE "learning_activity_status" ADD VALUE 'EVALUATED';
ALTER TYPE "learning_activity_status" ADD VALUE 'RESULTS_RELEASED';

-- AlterEnum
ALTER TYPE "learning_activity_type" ADD VALUE 'MATERIAL';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "learning_submission_status" ADD VALUE 'LATE';
ALTER TYPE "learning_submission_status" ADD VALUE 'RETURNED';

-- AlterTable
ALTER TABLE "club_activities" ADD COLUMN     "attachment_file_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "end_time" VARCHAR(20),
ADD COLUMN     "start_time" VARCHAR(20),
ADD COLUMN     "target_participants" VARCHAR(200);

-- AlterTable
ALTER TABLE "club_attendances" ADD COLUMN     "recorded_by_id" UUID;

-- AlterTable
ALTER TABLE "learning_activities" ADD COLUMN     "academic_year" VARCHAR(30),
ADD COLUMN     "allowed_file_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "content_type" VARCHAR(50),
ADD COLUMN     "duration_minutes" INTEGER,
ADD COLUMN     "instructions" TEXT,
ADD COLUMN     "late_submission_policy" "late_submission_policy" NOT NULL DEFAULT 'DISALLOWED',
ADD COLUMN     "max_marks" DOUBLE PRECISION,
ADD COLUMN     "passing_marks" DOUBLE PRECISION,
ADD COLUMN     "published_at" TIMESTAMPTZ(6),
ADD COLUMN     "randomize_questions" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "result_release_policy" "quiz_result_release_policy" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "results_released" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "submission_type" VARCHAR(30) NOT NULL DEFAULT 'TEXT_AND_FILE',
ADD COLUMN     "topic" VARCHAR(150),
ADD COLUMN     "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL';

-- AlterTable
ALTER TABLE "learning_submissions" ADD COLUMN     "attempt_number" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "evaluated_at" TIMESTAMPTZ(6),
ADD COLUMN     "evaluated_by_id" UUID,
ADD COLUMN     "is_late" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "quiz_attempts" ADD COLUMN     "auto_score" DOUBLE PRECISION,
ADD COLUMN     "evaluated_at" TIMESTAMPTZ(6),
ADD COLUMN     "evaluated_by_id" UUID,
ADD COLUMN     "expires_at" TIMESTAMPTZ(6),
ADD COLUMN     "manual_score" DOUBLE PRECISION,
ADD COLUMN     "max_possible_score" DOUBLE PRECISION,
ADD COLUMN     "question_order" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "status" VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED';

-- AlterTable
ALTER TABLE "teacher_profiles" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "notify_achievements" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_admin_messages" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_announcements" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_clubs" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_quizzes" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_submissions" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "show_email_to_students" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "show_mobile_to_students" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "learning_submission_reviews" (
    "id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "status" "learning_submission_status" NOT NULL,
    "score" DOUBLE PRECISION,
    "feedback" TEXT,
    "feedback_released" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_submission_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_questions" (
    "id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "question_type" "quiz_question_type" NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "correct_answer" JSONB NOT NULL DEFAULT 'null',
    "marks" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "explanation" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "quiz_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_attempt_reviews" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "awarded_marks" DOUBLE PRECISION NOT NULL,
    "feedback" TEXT,
    "reviewed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_attempt_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_recommendations" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "supporting_notes" TEXT,
    "relevant_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "evidence_file_id" UUID,
    "status" "competition_recommendation_status" NOT NULL DEFAULT 'RECOMMENDED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "competition_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_progress_observations" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "subject" VARCHAR(100),
    "observation" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "teacher_progress_observations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learning_submission_reviews_submission_id_created_at_idx" ON "learning_submission_reviews"("submission_id", "created_at");

-- CreateIndex
CREATE INDEX "quiz_questions_activity_id_sort_order_idx" ON "quiz_questions"("activity_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_attempt_reviews_attempt_id_question_id_key" ON "quiz_attempt_reviews"("attempt_id", "question_id");

-- CreateIndex
CREATE INDEX "competition_recommendations_school_id_teacher_id_idx" ON "competition_recommendations"("school_id", "teacher_id");

-- CreateIndex
CREATE INDEX "competition_recommendations_student_id_status_idx" ON "competition_recommendations"("student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "competition_recommendations_competition_id_student_id_teach_key" ON "competition_recommendations"("competition_id", "student_id", "teacher_id");

-- CreateIndex
CREATE INDEX "teacher_progress_observations_school_id_student_id_idx" ON "teacher_progress_observations"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "teacher_progress_observations_teacher_id_created_at_idx" ON "teacher_progress_observations"("teacher_id", "created_at");

-- AddForeignKey
ALTER TABLE "learning_submission_reviews" ADD CONSTRAINT "learning_submission_reviews_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "learning_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_submission_reviews" ADD CONSTRAINT "learning_submission_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "learning_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempt_reviews" ADD CONSTRAINT "quiz_attempt_reviews_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "quiz_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempt_reviews" ADD CONSTRAINT "quiz_attempt_reviews_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "quiz_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempt_reviews" ADD CONSTRAINT "quiz_attempt_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_recommendations" ADD CONSTRAINT "competition_recommendations_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_recommendations" ADD CONSTRAINT "competition_recommendations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_recommendations" ADD CONSTRAINT "competition_recommendations_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_progress_observations" ADD CONSTRAINT "teacher_progress_observations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_progress_observations" ADD CONSTRAINT "teacher_progress_observations_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

