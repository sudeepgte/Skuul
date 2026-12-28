-- AlterEnum
ALTER TYPE "learning_resource_type" ADD VALUE IF NOT EXISTS 'PDF';
ALTER TYPE "learning_resource_type" ADD VALUE IF NOT EXISTS 'DOCUMENT';
ALTER TYPE "learning_resource_type" ADD VALUE IF NOT EXISTS 'PRESENTATION';
ALTER TYPE "learning_resource_type" ADD VALUE IF NOT EXISTS 'AUDIO';
ALTER TYPE "learning_resource_type" ADD VALUE IF NOT EXISTS 'IMAGE';

-- AlterEnum
ALTER TYPE "quiz_question_type" ADD VALUE IF NOT EXISTS 'FILL_IN_THE_BLANKS';

-- AlterEnum
ALTER TYPE "pathway_step_type" ADD VALUE IF NOT EXISTS 'COURSE';

-- AlterTable: teacher_profiles
ALTER TABLE "teacher_profiles"
  ADD COLUMN IF NOT EXISTS "city" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "certifications" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable: learning_categories
ALTER TABLE "learning_categories"
  ADD COLUMN IF NOT EXISTS "icon" VARCHAR(80);

-- AlterTable: learning_subjects
ALTER TABLE "learning_subjects"
  ADD COLUMN IF NOT EXISTS "target_classes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable: learning_courses
ALTER TABLE "learning_courses"
  ADD COLUMN IF NOT EXISTS "short_description" TEXT,
  ADD COLUMN IF NOT EXISTS "target_audience" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "prerequisites" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "skills_gained" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "instructor_name" VARCHAR(150),
  ADD COLUMN IF NOT EXISTS "language" VARCHAR(60) DEFAULT 'English';

-- CreateTable: student_course_enrollments
CREATE TABLE IF NOT EXISTS "student_course_enrollments" (
  "id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "course_id" UUID NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS',
  "completed_lesson_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "completed_lessons_count" INTEGER NOT NULL DEFAULT 0,
  "total_lessons_count" INTEGER NOT NULL DEFAULT 0,
  "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(6),
  "last_accessed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "student_course_enrollments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "student_course_enrollments_student_id_course_id_key"
  ON "student_course_enrollments"("student_id", "course_id");

CREATE INDEX IF NOT EXISTS "student_course_enrollments_student_id_status_idx"
  ON "student_course_enrollments"("student_id", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'student_course_enrollments_student_id_fkey'
  ) THEN
    ALTER TABLE "student_course_enrollments"
      ADD CONSTRAINT "student_course_enrollments_student_id_fkey"
      FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'student_course_enrollments_course_id_fkey'
  ) THEN
    ALTER TABLE "student_course_enrollments"
      ADD CONSTRAINT "student_course_enrollments_course_id_fkey"
      FOREIGN KEY ("course_id") REFERENCES "learning_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AlterTable: learning_course_lessons
ALTER TABLE "learning_course_lessons"
  ADD COLUMN IF NOT EXISTS "external_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "attachment_file_id" UUID;

-- AlterTable: practice_quizzes
ALTER TABLE "practice_quizzes"
  ADD COLUMN IF NOT EXISTS "total_marks" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "randomize_questions" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "show_explanations" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: practice_questions
ALTER TABLE "practice_questions"
  ADD COLUMN IF NOT EXISTS "image_file_id" UUID,
  ADD COLUMN IF NOT EXISTS "image_url" VARCHAR(500);

-- AlterTable: learning_pathways
ALTER TABLE "learning_pathways"
  ADD COLUMN IF NOT EXISTS "detailed_overview" TEXT,
  ADD COLUMN IF NOT EXISTS "prerequisites" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "skills_gained" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable: learning_pathway_steps
ALTER TABLE "learning_pathway_steps"
  ADD COLUMN IF NOT EXISTS "learning_objective" TEXT,
  ADD COLUMN IF NOT EXISTS "course_id" UUID,
  ADD COLUMN IF NOT EXISTS "external_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "requires_quiz_pass" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: careers
ALTER TABLE "careers"
  ADD COLUMN IF NOT EXISTS "image_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "related_course_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "suggested_projects" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "certifications" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "career_opportunities" TEXT[] DEFAULT ARRAY[]::TEXT[];
