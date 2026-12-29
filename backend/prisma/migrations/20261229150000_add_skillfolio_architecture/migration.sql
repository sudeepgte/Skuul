-- CreateEnum
CREATE TYPE "skillfolio_category_kind" AS ENUM ('SKILL', 'PROJECT', 'CERTIFICATE', 'ACHIEVEMENT');

-- CreateEnum
CREATE TYPE "project_stage" AS ENUM ('IDEA', 'IN_PROGRESS', 'COMPLETED', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "project_verification_status" AS ENUM ('DRAFT', 'SUBMITTED', 'PENDING_REVIEW', 'ADDITIONAL_EVIDENCE_REQUIRED', 'VERIFIED', 'REJECTED', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "project_source_type" AS ENUM ('PERSONAL', 'CLASSROOM', 'LEARNING_HUB', 'CLUB', 'EVENT', 'COMPETITION', 'SOCIAL_FEED', 'EXTERNAL');

-- CreateEnum
CREATE TYPE "certificate_status" AS ENUM ('DRAFT', 'PENDING_VERIFICATION', 'ADDITIONAL_EVIDENCE_REQUIRED', 'VERIFIED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "verification_authority" AS ENUM ('TEACHER', 'SCHOOL_ADMIN', 'EXTERNAL_ORGANISER', 'SUPER_ADMIN', 'SELF_ONLY');

-- CreateEnum
CREATE TYPE "dispute_status" AS ENUM ('OPEN', 'UNDER_REVIEW', 'ESCALATED', 'RESOLVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "skillfolio_entity_type" AS ENUM ('SKILL', 'PROJECT', 'CERTIFICATE', 'ACHIEVEMENT');

-- CreateEnum
CREATE TYPE "recommendation_target_type" AS ENUM ('COMPETITION', 'EVENT', 'CLUB', 'LEARNING_PATHWAY', 'PROJECT');

-- CreateEnum
CREATE TYPE "recommendation_status" AS ENUM ('RECOMMENDED', 'ACCEPTED', 'DECLINED', 'COMPLETED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "achievement_status" ADD VALUE 'DRAFT';
ALTER TYPE "achievement_status" ADD VALUE 'ADDITIONAL_EVIDENCE_REQUIRED';
ALTER TYPE "achievement_status" ADD VALUE 'WITHDRAWN';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "file_category" ADD VALUE 'SKILL_EVIDENCE';
ALTER TYPE "file_category" ADD VALUE 'PROJECT_DOCUMENT';
ALTER TYPE "file_category" ADD VALUE 'CERTIFICATE_FILE';

-- AlterEnum
ALTER TYPE "visibility_scope" ADD VALUE 'COMMUNITY';

-- DropIndex
DROP INDEX "student_projects_student_id_idx";

-- AlterTable
ALTER TABLE "achievements" ADD COLUMN     "award_position" VARCHAR(120),
ADD COLUMN     "category_name" VARCHAR(100),
ADD COLUMN     "declaration_accepted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "evidence_url" VARCHAR(500),
ADD COLUMN     "related_club_id" UUID,
ADD COLUMN     "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL';

-- AlterTable
ALTER TABLE "student_profiles" ADD COLUMN     "career_interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "featured_project_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "featured_skill_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "portfolio_updated_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "student_projects" ADD COLUMN     "declaration_accepted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "demo_file_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "doc_file_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "evidence_reviewed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_team_project" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "last_autosaved_at" TIMESTAMPTZ(6),
ADD COLUMN     "learning_outcomes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "methodology" TEXT,
ADD COLUMN     "objective" TEXT,
ADD COLUMN     "outcome" TEXT,
ADD COLUMN     "presentation_file_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "problem_statement" TEXT,
ADD COLUMN     "project_source" "project_source_type" NOT NULL DEFAULT 'PERSONAL',
ADD COLUMN     "project_stage" "project_stage" NOT NULL DEFAULT 'COMPLETED',
ADD COLUMN     "related_activity_name" VARCHAR(200),
ADD COLUMN     "related_competition_id" UUID,
ADD COLUMN     "related_event_id" UUID,
ADD COLUMN     "related_subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "reviewer_remarks" TEXT,
ADD COLUMN     "role_in_project" VARCHAR(120),
ADD COLUMN     "short_description" VARCHAR(400),
ADD COLUMN     "source_social_post_id" UUID,
ADD COLUMN     "start_date" DATE,
ADD COLUMN     "thumbnail_file_id" UUID,
ADD COLUMN     "tools_technologies" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "verification_scope" VARCHAR(120),
ADD COLUMN     "verification_status" "project_verification_status" NOT NULL DEFAULT 'PUBLISHED',
ADD COLUMN     "verified_at" TIMESTAMPTZ(6),
ADD COLUMN     "verified_by_id" UUID,
ADD COLUMN     "verified_by_role" VARCHAR(40),
ADD COLUMN     "video_url" VARCHAR(500);

-- AlterTable
ALTER TABLE "student_skills" ADD COLUMN     "declaration_accepted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "evidence_url" VARCHAR(500),
ADD COLUMN     "experience_duration" VARCHAR(80),
ADD COLUMN     "related_project_id" UUID,
ADD COLUMN     "related_subject" VARCHAR(100),
ADD COLUMN     "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL';

-- CreateTable
CREATE TABLE "skillfolio_categories" (
    "id" UUID NOT NULL,
    "kind" "skillfolio_category_kind" NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "icon" VARCHAR(60),
    "parent_category" VARCHAR(100),
    "allowed_evidence_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "default_authority" "verification_authority" NOT NULL DEFAULT 'TEACHER',
    "evidence_required" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "skillfolio_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill_catalog_items" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category_name" VARCHAR(100) NOT NULL,
    "parent_category" VARCHAR(100),
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "skill_catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_project_reviews" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "reviewer_role" VARCHAR(40) NOT NULL,
    "action" "project_verification_status" NOT NULL,
    "evidence_quality" VARCHAR(80),
    "learning_outcomes_note" TEXT,
    "verification_scope" VARCHAR(120),
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_project_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recognised_sources" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "website" VARCHAR(300),
    "verification_url_pattern" VARCHAR(400),
    "verification_method" VARCHAR(60) NOT NULL DEFAULT 'MANUAL_REVIEW',
    "is_recognised" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "recognised_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_certificates" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "issuing_organization" VARCHAR(200) NOT NULL,
    "issuer_name" VARCHAR(150),
    "credential_id" VARCHAR(120),
    "issue_date" DATE NOT NULL,
    "expiry_date" DATE,
    "certificate_level" VARCHAR(80),
    "related_skill_id" UUID,
    "related_project_id" UUID,
    "related_event_id" UUID,
    "related_competition_id" UUID,
    "competition_result_id" UUID,
    "certificate_file_id" UUID,
    "credential_url" VARCHAR(500),
    "description" TEXT,
    "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
    "declaration_accepted" BOOLEAN NOT NULL DEFAULT false,
    "status" "certificate_status" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_by_id" UUID,
    "verified_by_role" VARCHAR(40),
    "verified_at" TIMESTAMPTZ(6),
    "reviewer_remarks" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificate_reviews" (
    "id" UUID NOT NULL,
    "certificate_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "reviewer_role" VARCHAR(40) NOT NULL,
    "action" "certificate_status" NOT NULL,
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "certificate_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "badge_definitions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "icon" VARCHAR(60) NOT NULL DEFAULT 'award',
    "category" VARCHAR(80) NOT NULL,
    "criteria_summary" TEXT NOT NULL,
    "rule_type" VARCHAR(80) NOT NULL,
    "rule_config" JSONB NOT NULL DEFAULT '{}',
    "eligible_activity" VARCHAR(120),
    "required_verification" BOOLEAN NOT NULL DEFAULT true,
    "issuing_authority" VARCHAR(140) NOT NULL DEFAULT 'Skiilskuul Platform',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "badge_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_badge_awards" (
    "id" UUID NOT NULL,
    "badge_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "related_entity_type" VARCHAR(60),
    "related_entity_id" UUID,
    "verification_status" VARCHAR(40) NOT NULL DEFAULT 'VERIFIED',
    "awarded_by_id" UUID,
    "awarded_reason" TEXT,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_badge_awards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skillfolio_verification_rules" (
    "id" UUID NOT NULL,
    "record_type" VARCHAR(80) NOT NULL,
    "label" VARCHAR(140) NOT NULL,
    "normal_authority" "verification_authority" NOT NULL,
    "allow_teacher" BOOLEAN NOT NULL DEFAULT false,
    "allow_school_admin" BOOLEAN NOT NULL DEFAULT false,
    "allow_external" BOOLEAN NOT NULL DEFAULT false,
    "allow_super_admin" BOOLEAN NOT NULL DEFAULT false,
    "require_evidence" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "skillfolio_verification_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_recommendations" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "target_type" "recommendation_target_type" NOT NULL,
    "target_id" UUID,
    "opportunity_name" VARCHAR(200) NOT NULL,
    "reason" TEXT NOT NULL,
    "related_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "related_project_id" UUID,
    "status" "recommendation_status" NOT NULL DEFAULT 'RECOMMENDED',
    "student_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_disputes" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "entity_type" "skillfolio_entity_type" NOT NULL,
    "entity_id" UUID NOT NULL,
    "record_title" VARCHAR(200) NOT NULL,
    "original_status" VARCHAR(60) NOT NULL,
    "raised_by_id" UUID NOT NULL,
    "raised_by_role" VARCHAR(40) NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence_note" TEXT,
    "is_suspected_fraud" BOOLEAN NOT NULL DEFAULT false,
    "status" "dispute_status" NOT NULL DEFAULT 'OPEN',
    "resolved_by_id" UUID,
    "resolution_note" TEXT,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "verification_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portfolio_audit_logs" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "student_id" UUID,
    "actor_id" UUID NOT NULL,
    "actor_email" VARCHAR(255) NOT NULL,
    "actor_role" VARCHAR(40) NOT NULL,
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(120) NOT NULL,
    "summary" VARCHAR(500) NOT NULL,
    "remarks" TEXT,
    "before_data" JSONB,
    "after_data" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portfolio_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "skillfolio_categories_kind_is_active_sort_order_idx" ON "skillfolio_categories"("kind", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "skillfolio_categories_kind_slug_key" ON "skillfolio_categories"("kind", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "skill_catalog_items_name_key" ON "skill_catalog_items"("name");

-- CreateIndex
CREATE INDEX "skill_catalog_items_category_name_is_active_sort_order_idx" ON "skill_catalog_items"("category_name", "is_active", "sort_order");

-- CreateIndex
CREATE INDEX "student_project_reviews_project_id_created_at_idx" ON "student_project_reviews"("project_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "recognised_sources_name_key" ON "recognised_sources"("name");

-- CreateIndex
CREATE INDEX "recognised_sources_category_is_active_idx" ON "recognised_sources"("category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "student_certificates_competition_result_id_key" ON "student_certificates"("competition_result_id");

-- CreateIndex
CREATE INDEX "student_certificates_school_id_status_idx" ON "student_certificates"("school_id", "status");

-- CreateIndex
CREATE INDEX "student_certificates_student_id_status_idx" ON "student_certificates"("student_id", "status");

-- CreateIndex
CREATE INDEX "certificate_reviews_certificate_id_created_at_idx" ON "certificate_reviews"("certificate_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "badge_definitions_code_key" ON "badge_definitions"("code");

-- CreateIndex
CREATE INDEX "badge_definitions_is_active_sort_order_idx" ON "badge_definitions"("is_active", "sort_order");

-- CreateIndex
CREATE INDEX "student_badge_awards_student_id_issued_at_idx" ON "student_badge_awards"("student_id", "issued_at");

-- CreateIndex
CREATE INDEX "student_badge_awards_school_id_idx" ON "student_badge_awards"("school_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_badge_awards_badge_id_student_id_key" ON "student_badge_awards"("badge_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "skillfolio_verification_rules_record_type_key" ON "skillfolio_verification_rules"("record_type");

-- CreateIndex
CREATE INDEX "student_recommendations_school_id_teacher_id_created_at_idx" ON "student_recommendations"("school_id", "teacher_id", "created_at");

-- CreateIndex
CREATE INDEX "student_recommendations_student_id_status_idx" ON "student_recommendations"("student_id", "status");

-- CreateIndex
CREATE INDEX "verification_disputes_status_is_suspected_fraud_created_at_idx" ON "verification_disputes"("status", "is_suspected_fraud", "created_at");

-- CreateIndex
CREATE INDEX "verification_disputes_school_id_student_id_idx" ON "verification_disputes"("school_id", "student_id");

-- CreateIndex
CREATE INDEX "portfolio_audit_logs_student_id_created_at_idx" ON "portfolio_audit_logs"("student_id", "created_at");

-- CreateIndex
CREATE INDEX "portfolio_audit_logs_school_id_created_at_idx" ON "portfolio_audit_logs"("school_id", "created_at");

-- CreateIndex
CREATE INDEX "portfolio_audit_logs_entity_type_entity_id_idx" ON "portfolio_audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "student_projects_student_id_verification_status_idx" ON "student_projects"("student_id", "verification_status");

-- CreateIndex
CREATE INDEX "student_projects_source_social_post_id_idx" ON "student_projects"("source_social_post_id");

-- AddForeignKey
ALTER TABLE "student_project_reviews" ADD CONSTRAINT "student_project_reviews_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "student_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_certificates" ADD CONSTRAINT "student_certificates_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_certificates" ADD CONSTRAINT "student_certificates_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_reviews" ADD CONSTRAINT "certificate_reviews_certificate_id_fkey" FOREIGN KEY ("certificate_id") REFERENCES "student_certificates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_badge_awards" ADD CONSTRAINT "student_badge_awards_badge_id_fkey" FOREIGN KEY ("badge_id") REFERENCES "badge_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_badge_awards" ADD CONSTRAINT "student_badge_awards_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_recommendations" ADD CONSTRAINT "student_recommendations_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_recommendations" ADD CONSTRAINT "student_recommendations_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teacher_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_recommendations" ADD CONSTRAINT "student_recommendations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_disputes" ADD CONSTRAINT "verification_disputes_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_disputes" ADD CONSTRAINT "verification_disputes_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
