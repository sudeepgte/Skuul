-- CreateEnum
CREATE TYPE "learning_resource_type" AS ENUM ('STUDY_MATERIAL', 'VIDEO', 'NOTES', 'WORKSHEET', 'REFERENCE_LINK', 'STUDY_GUIDE');

-- CreateEnum
CREATE TYPE "learning_resource_status" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "learning_difficulty" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "content_review_action" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'INFO_REQUESTED');

-- CreateEnum
CREATE TYPE "pathway_step_type" AS ENUM ('RESOURCE', 'PRACTICE_QUIZ', 'PROJECT', 'TASK');

-- CreateTable
CREATE TABLE "learning_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_subjects" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(30),
    "description" TEXT,
    "category_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_resources" (
    "id" UUID NOT NULL,
    "title" VARCHAR(220) NOT NULL,
    "description" TEXT NOT NULL,
    "resource_type" "learning_resource_type" NOT NULL,
    "subject_id" UUID,
    "subject_name" VARCHAR(100) NOT NULL,
    "topic" VARCHAR(150),
    "chapter" VARCHAR(150),
    "target_classes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "min_age" INTEGER,
    "max_age" INTEGER,
    "difficulty" "learning_difficulty" NOT NULL DEFAULT 'BEGINNER',
    "duration_minutes" INTEGER,
    "thumbnail_url" VARCHAR(500),
    "video_url" VARCHAR(500),
    "external_url" VARCHAR(500),
    "attachment_file_id" UUID,
    "content_body" TEXT,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "visibility_scope" NOT NULL DEFAULT 'PUBLIC',
    "status" "learning_resource_status" NOT NULL DEFAULT 'DRAFT',
    "author_id" UUID NOT NULL,
    "author_role" VARCHAR(40) NOT NULL DEFAULT 'SUPER_ADMIN',
    "author_name" VARCHAR(150),
    "school_id" UUID,
    "source_activity_id" UUID,
    "review_note" TEXT,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_resource_bookmarks" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_resource_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_resource_progress" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "open_count" INTEGER NOT NULL DEFAULT 1,
    "video_position_sec" INTEGER NOT NULL DEFAULT 0,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "last_opened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "student_resource_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_content_reviews" (
    "id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "action" "content_review_action" NOT NULL,
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_content_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_content_audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "actor_email" VARCHAR(255) NOT NULL,
    "actor_role" VARCHAR(40) NOT NULL,
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(120),
    "summary" VARCHAR(500) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_content_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_courses" (
    "id" UUID NOT NULL,
    "title" VARCHAR(220) NOT NULL,
    "description" TEXT NOT NULL,
    "category_id" UUID,
    "subject_id" UUID,
    "subject_name" VARCHAR(100) NOT NULL,
    "difficulty" "learning_difficulty" NOT NULL DEFAULT 'BEGINNER',
    "target_classes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "estimated_minutes" INTEGER,
    "learning_objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "thumbnail_url" VARCHAR(500),
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "visibility_scope" NOT NULL DEFAULT 'PUBLIC',
    "status" "learning_resource_status" NOT NULL DEFAULT 'DRAFT',
    "author_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_course_modules" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_course_modules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_course_lessons" (
    "id" UUID NOT NULL,
    "module_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "content_type" VARCHAR(40) NOT NULL DEFAULT 'NOTES',
    "resource_id" UUID,
    "video_url" VARCHAR(500),
    "content_body" TEXT,
    "duration_minutes" INTEGER,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_course_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_quizzes" (
    "id" UUID NOT NULL,
    "title" VARCHAR(220) NOT NULL,
    "description" TEXT,
    "instructions" TEXT,
    "subject_id" UUID,
    "subject_name" VARCHAR(100) NOT NULL,
    "topic" VARCHAR(150),
    "target_classes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "difficulty" "learning_difficulty" NOT NULL DEFAULT 'BEGINNER',
    "duration_minutes" INTEGER,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "pass_percent" INTEGER NOT NULL DEFAULT 60,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "visibility_scope" NOT NULL DEFAULT 'PUBLIC',
    "status" "learning_resource_status" NOT NULL DEFAULT 'DRAFT',
    "author_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "practice_quizzes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_questions" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "question_type" "quiz_question_type" NOT NULL DEFAULT 'MULTIPLE_CHOICE',
    "options" JSONB NOT NULL DEFAULT '[]',
    "correct_answer" JSONB NOT NULL DEFAULT 'null',
    "explanation" TEXT,
    "marks" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_quiz_attempts" (
    "id" UUID NOT NULL,
    "quiz_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "score" DOUBLE PRECISION,
    "max_possible_score" DOUBLE PRECISION,
    "percentage" DOUBLE PRECISION,
    "passed" BOOLEAN,
    "status" VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6),
    "submitted_at" TIMESTAMPTZ(6),

    CONSTRAINT "practice_quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_pathways" (
    "id" UUID NOT NULL,
    "title" VARCHAR(220) NOT NULL,
    "description" TEXT NOT NULL,
    "category_id" UUID,
    "category_name" VARCHAR(100) NOT NULL,
    "difficulty" "learning_difficulty" NOT NULL DEFAULT 'BEGINNER',
    "target_classes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "estimated_minutes" INTEGER,
    "learning_objectives" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "thumbnail_url" VARCHAR(500),
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "visibility_scope" NOT NULL DEFAULT 'PUBLIC',
    "status" "learning_resource_status" NOT NULL DEFAULT 'DRAFT',
    "author_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "learning_pathways_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_pathway_steps" (
    "id" UUID NOT NULL,
    "pathway_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "step_type" "pathway_step_type" NOT NULL DEFAULT 'RESOURCE',
    "resource_id" UUID,
    "practice_quiz_id" UUID,
    "completion_rule" VARCHAR(60) NOT NULL DEFAULT 'MANUAL_CONFIRM',
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_pathway_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_pathway_progress" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "pathway_id" UUID NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
    "completed_steps_count" INTEGER NOT NULL DEFAULT 0,
    "total_steps_count" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "last_accessed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_pathway_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_pathway_step_progress" (
    "id" UUID NOT NULL,
    "pathway_progress_id" UUID NOT NULL,
    "step_id" UUID NOT NULL,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "reflection_note" TEXT,
    "linked_project_id" UUID,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "student_pathway_step_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "career_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "careers" (
    "id" UUID NOT NULL,
    "category_id" UUID,
    "category_name" VARCHAR(100) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "responsibilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "required_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "related_subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "education_pathways" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "related_activities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "related_pathway_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "status" "learning_resource_status" NOT NULL DEFAULT 'DRAFT',
    "author_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "careers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_career_bookmarks" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "career_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_career_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "learning_categories_name_key" ON "learning_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "learning_categories_slug_key" ON "learning_categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "learning_subjects_name_key" ON "learning_subjects"("name");

-- CreateIndex
CREATE UNIQUE INDEX "learning_subjects_code_key" ON "learning_subjects"("code");

-- CreateIndex
CREATE INDEX "learning_subjects_category_id_is_active_idx" ON "learning_subjects"("category_id", "is_active");

-- CreateIndex
CREATE INDEX "learning_resources_status_resource_type_subject_name_idx" ON "learning_resources"("status", "resource_type", "subject_name");

-- CreateIndex
CREATE INDEX "learning_resources_is_featured_status_idx" ON "learning_resources"("is_featured", "status");

-- CreateIndex
CREATE INDEX "learning_resources_author_id_status_idx" ON "learning_resources"("author_id", "status");

-- CreateIndex
CREATE INDEX "learning_resources_source_activity_id_idx" ON "learning_resources"("source_activity_id");

-- CreateIndex
CREATE INDEX "learning_resource_bookmarks_student_id_idx" ON "learning_resource_bookmarks"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "learning_resource_bookmarks_student_id_resource_id_key" ON "learning_resource_bookmarks"("student_id", "resource_id");

-- CreateIndex
CREATE INDEX "student_resource_progress_student_id_last_opened_at_idx" ON "student_resource_progress"("student_id", "last_opened_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_resource_progress_student_id_resource_id_key" ON "student_resource_progress"("student_id", "resource_id");

-- CreateIndex
CREATE INDEX "learning_content_reviews_resource_id_created_at_idx" ON "learning_content_reviews"("resource_id", "created_at");

-- CreateIndex
CREATE INDEX "learning_content_audit_logs_entity_type_entity_id_idx" ON "learning_content_audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "learning_content_audit_logs_created_at_idx" ON "learning_content_audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "learning_courses_status_subject_name_idx" ON "learning_courses"("status", "subject_name");

-- CreateIndex
CREATE INDEX "learning_course_modules_course_id_sort_order_idx" ON "learning_course_modules"("course_id", "sort_order");

-- CreateIndex
CREATE INDEX "learning_course_lessons_module_id_sort_order_idx" ON "learning_course_lessons"("module_id", "sort_order");

-- CreateIndex
CREATE INDEX "practice_quizzes_status_subject_name_idx" ON "practice_quizzes"("status", "subject_name");

-- CreateIndex
CREATE INDEX "practice_questions_quiz_id_sort_order_idx" ON "practice_questions"("quiz_id", "sort_order");

-- CreateIndex
CREATE INDEX "practice_quiz_attempts_student_id_submitted_at_idx" ON "practice_quiz_attempts"("student_id", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "practice_quiz_attempts_quiz_id_student_id_attempt_number_key" ON "practice_quiz_attempts"("quiz_id", "student_id", "attempt_number");

-- CreateIndex
CREATE INDEX "learning_pathways_status_category_name_idx" ON "learning_pathways"("status", "category_name");

-- CreateIndex
CREATE INDEX "learning_pathway_steps_pathway_id_sort_order_idx" ON "learning_pathway_steps"("pathway_id", "sort_order");

-- CreateIndex
CREATE INDEX "student_pathway_progress_student_id_status_idx" ON "student_pathway_progress"("student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_pathway_progress_student_id_pathway_id_key" ON "student_pathway_progress"("student_id", "pathway_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_pathway_step_progress_pathway_progress_id_step_id_key" ON "student_pathway_step_progress"("pathway_progress_id", "step_id");

-- CreateIndex
CREATE UNIQUE INDEX "career_categories_name_key" ON "career_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "career_categories_slug_key" ON "career_categories"("slug");

-- CreateIndex
CREATE INDEX "careers_status_category_name_idx" ON "careers"("status", "category_name");

-- CreateIndex
CREATE INDEX "student_career_bookmarks_student_id_idx" ON "student_career_bookmarks"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_career_bookmarks_student_id_career_id_key" ON "student_career_bookmarks"("student_id", "career_id");

-- AddForeignKey
ALTER TABLE "learning_subjects" ADD CONSTRAINT "learning_subjects_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "learning_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_resources" ADD CONSTRAINT "learning_resources_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "learning_subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_resource_bookmarks" ADD CONSTRAINT "learning_resource_bookmarks_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_resource_bookmarks" ADD CONSTRAINT "learning_resource_bookmarks_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_resource_progress" ADD CONSTRAINT "student_resource_progress_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_resource_progress" ADD CONSTRAINT "student_resource_progress_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_content_reviews" ADD CONSTRAINT "learning_content_reviews_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_courses" ADD CONSTRAINT "learning_courses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "learning_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_courses" ADD CONSTRAINT "learning_courses_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "learning_subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_course_modules" ADD CONSTRAINT "learning_course_modules_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "learning_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_course_lessons" ADD CONSTRAINT "learning_course_lessons_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "learning_course_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_course_lessons" ADD CONSTRAINT "learning_course_lessons_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_quizzes" ADD CONSTRAINT "practice_quizzes_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "learning_subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_questions" ADD CONSTRAINT "practice_questions_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "practice_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_quiz_attempts" ADD CONSTRAINT "practice_quiz_attempts_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "practice_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_quiz_attempts" ADD CONSTRAINT "practice_quiz_attempts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_pathways" ADD CONSTRAINT "learning_pathways_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "learning_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_pathway_steps" ADD CONSTRAINT "learning_pathway_steps_pathway_id_fkey" FOREIGN KEY ("pathway_id") REFERENCES "learning_pathways"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_pathway_steps" ADD CONSTRAINT "learning_pathway_steps_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "learning_resources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_pathway_steps" ADD CONSTRAINT "learning_pathway_steps_practice_quiz_id_fkey" FOREIGN KEY ("practice_quiz_id") REFERENCES "practice_quizzes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_pathway_progress" ADD CONSTRAINT "student_pathway_progress_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_pathway_progress" ADD CONSTRAINT "student_pathway_progress_pathway_id_fkey" FOREIGN KEY ("pathway_id") REFERENCES "learning_pathways"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_pathway_step_progress" ADD CONSTRAINT "student_pathway_step_progress_pathway_progress_id_fkey" FOREIGN KEY ("pathway_progress_id") REFERENCES "student_pathway_progress"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_pathway_step_progress" ADD CONSTRAINT "student_pathway_step_progress_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "learning_pathway_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "careers" ADD CONSTRAINT "careers_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "career_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_career_bookmarks" ADD CONSTRAINT "student_career_bookmarks_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_career_bookmarks" ADD CONSTRAINT "student_career_bookmarks_career_id_fkey" FOREIGN KEY ("career_id") REFERENCES "careers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
