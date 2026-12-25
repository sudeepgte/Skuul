-- CreateEnum
CREATE TYPE "visibility_scope" AS ENUM ('PUBLIC', 'SCHOOL', 'PRIVATE');

-- CreateEnum
CREATE TYPE "post_moderation_status" AS ENUM ('ACTIVE', 'UNDER_REVIEW', 'HIDDEN', 'REMOVED');

-- CreateEnum
CREATE TYPE "report_status" AS ENUM ('OPEN', 'REVIEWED', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "conversation_type" AS ENUM ('DIRECT', 'GROUP', 'CLUB', 'COMPETITION_TEAM');

-- CreateEnum
CREATE TYPE "special_experience_type" AS ENUM ('CLASSMATE_MYSTERY', 'FUTURE_ME_SIMULATOR', 'IMPOSSIBLE_CLASSROOM', 'WHAT_IF_ARENA');

-- CreateEnum
CREATE TYPE "special_experience_status" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED');

-- AlterTable
ALTER TABLE "learning_activities" ADD COLUMN     "attachment_file_id" UUID,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "material_url" VARCHAR(500),
ADD COLUMN     "max_attempts" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "learning_submissions" ADD COLUMN     "attachment_file_id" UUID,
ADD COLUMN     "feedback" TEXT,
ADD COLUMN     "feedback_released" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "score" DOUBLE PRECISION,
ADD COLUMN     "submission_text" TEXT;

-- AlterTable
ALTER TABLE "student_profiles" ADD COLUMN     "achievement_visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
ADD COLUMN     "bio" TEXT,
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "notify_achievements" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_announcements" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_assignments" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_clubs" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_competitions" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_events" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_messages" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_quizzes" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "profile_visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
ADD COLUMN     "project_visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
ADD COLUMN     "username" VARCHAR(60);

-- CreateTable
CREATE TABLE "student_interests" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "interest" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_interests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_skills" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_projects" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(80) NOT NULL,
    "skills_used" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "media_file_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "external_url" VARCHAR(500),
    "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_posts" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "author_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "post_type" VARCHAR(40) NOT NULL DEFAULT 'TEXT',
    "media_file_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
    "moderation_status" "post_moderation_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_comments" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "parent_id" UUID,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_reactions" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "reaction_type" VARCHAR(20) NOT NULL DEFAULT 'LIKE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_reactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_follows" (
    "id" UUID NOT NULL,
    "follower_id" UUID NOT NULL,
    "following_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_posts" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_reports" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "reporter_id" UUID NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "report_status" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "content_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "type" "conversation_type" NOT NULL DEFAULT 'DIRECT',
    "title" VARCHAR(180),
    "club_id" UUID,
    "team_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_members" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "last_read_at" TIMESTAMPTZ(6),
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "attachment_file_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_blocks" (
    "id" UUID NOT NULL,
    "blocker_id" UUID NOT NULL,
    "blocked_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_attempts" (
    "id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "score" DOUBLE PRECISION,
    "feedback" TEXT,
    "is_released" BOOLEAN NOT NULL DEFAULT false,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_at" TIMESTAMPTZ(6),

    CONSTRAINT "quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leaderboard_point_transactions" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "source_type" VARCHAR(60) NOT NULL,
    "source_id" VARCHAR(120) NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" VARCHAR(255) NOT NULL,
    "awarded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leaderboard_point_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "special_experiences" (
    "id" UUID NOT NULL,
    "experience_type" "special_experience_type" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "summary" TEXT NOT NULL,
    "prompt_data" JSONB NOT NULL DEFAULT '{}',
    "rules" TEXT,
    "evaluation_criteria" TEXT,
    "participation_type" VARCHAR(30) NOT NULL DEFAULT 'INDIVIDUAL',
    "time_limit_minutes" INTEGER,
    "submission_deadline" TIMESTAMPTZ(6),
    "status" "special_experience_status" NOT NULL DEFAULT 'PUBLISHED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "special_experiences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "special_experience_participations" (
    "id" UUID NOT NULL,
    "experience_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "team_name" VARCHAR(120),
    "response_text" TEXT,
    "response_data" JSONB NOT NULL DEFAULT '{}',
    "status" VARCHAR(40) NOT NULL DEFAULT 'STARTED',
    "feedback" TEXT,
    "result_released" BOOLEAN NOT NULL DEFAULT false,
    "submitted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "special_experience_participations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "student_interests_student_id_interest_key" ON "student_interests"("student_id", "interest");

-- CreateIndex
CREATE UNIQUE INDEX "student_skills_student_id_name_key" ON "student_skills"("student_id", "name");

-- CreateIndex
CREATE INDEX "student_projects_school_id_visibility_idx" ON "student_projects"("school_id", "visibility");

-- CreateIndex
CREATE INDEX "student_projects_student_id_idx" ON "student_projects"("student_id");

-- CreateIndex
CREATE INDEX "social_posts_school_id_visibility_moderation_status_created_idx" ON "social_posts"("school_id", "visibility", "moderation_status", "created_at");

-- CreateIndex
CREATE INDEX "social_posts_author_id_created_at_idx" ON "social_posts"("author_id", "created_at");

-- CreateIndex
CREATE INDEX "social_comments_post_id_created_at_idx" ON "social_comments"("post_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "social_reactions_post_id_user_id_key" ON "social_reactions"("post_id", "user_id");

-- CreateIndex
CREATE INDEX "social_follows_following_id_idx" ON "social_follows"("following_id");

-- CreateIndex
CREATE UNIQUE INDEX "social_follows_follower_id_following_id_key" ON "social_follows"("follower_id", "following_id");

-- CreateIndex
CREATE UNIQUE INDEX "saved_posts_post_id_user_id_key" ON "saved_posts"("post_id", "user_id");

-- CreateIndex
CREATE INDEX "content_reports_school_id_status_idx" ON "content_reports"("school_id", "status");

-- CreateIndex
CREATE INDEX "content_reports_entity_type_entity_id_idx" ON "content_reports"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "conversations_school_id_type_idx" ON "conversations"("school_id", "type");

-- CreateIndex
CREATE INDEX "conversation_members_user_id_idx" ON "conversation_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_members_conversation_id_user_id_key" ON "conversation_members"("conversation_id", "user_id");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "user_blocks_blocker_id_blocked_id_key" ON "user_blocks"("blocker_id", "blocked_id");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_attempts_activity_id_student_id_attempt_number_key" ON "quiz_attempts"("activity_id", "student_id", "attempt_number");

-- CreateIndex
CREATE INDEX "leaderboard_point_transactions_school_id_awarded_at_idx" ON "leaderboard_point_transactions"("school_id", "awarded_at");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboard_point_transactions_student_id_source_type_sourc_key" ON "leaderboard_point_transactions"("student_id", "source_type", "source_id");

-- CreateIndex
CREATE INDEX "special_experiences_experience_type_status_idx" ON "special_experiences"("experience_type", "status");

-- CreateIndex
CREATE INDEX "special_experience_participations_school_id_status_idx" ON "special_experience_participations"("school_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "special_experience_participations_experience_id_student_id_key" ON "special_experience_participations"("experience_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_username_key" ON "student_profiles"("username");

-- AddForeignKey
ALTER TABLE "student_interests" ADD CONSTRAINT "student_interests_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_skills" ADD CONSTRAINT "student_skills_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_projects" ADD CONSTRAINT "student_projects_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_comments" ADD CONSTRAINT "social_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_reactions" ADD CONSTRAINT "social_reactions_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_posts" ADD CONSTRAINT "saved_posts_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "social_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_members" ADD CONSTRAINT "conversation_members_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "learning_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboard_point_transactions" ADD CONSTRAINT "leaderboard_point_transactions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "special_experience_participations" ADD CONSTRAINT "special_experience_participations_experience_id_fkey" FOREIGN KEY ("experience_id") REFERENCES "special_experiences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "special_experience_participations" ADD CONSTRAINT "special_experience_participations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

