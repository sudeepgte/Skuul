-- CreateEnum
CREATE TYPE "skill_verification_status" AS ENUM ('SELF_DECLARED', 'PENDING', 'VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED');

-- CreateEnum
CREATE TYPE "project_status" AS ENUM ('DRAFT', 'PUBLISHED');

-- AlterTable
ALTER TABLE "achievements" ADD COLUMN     "issuing_organization" VARCHAR(200);

-- AlterTable
ALTER TABLE "inbox_messages" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "student_projects" ADD COLUMN     "completed_at" DATE,
ADD COLUMN     "github_url" VARCHAR(500),
ADD COLUMN     "status" "project_status" NOT NULL DEFAULT 'PUBLISHED',
ADD COLUMN     "team_members" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "student_skills" ADD COLUMN     "category" VARCHAR(60) NOT NULL DEFAULT 'Other',
ADD COLUMN     "evidence_file_id" UUID,
ADD COLUMN     "proficiency_level" VARCHAR(30) NOT NULL DEFAULT 'INTERMEDIATE',
ADD COLUMN     "reviewer_remarks" TEXT,
ADD COLUMN     "status" "skill_verification_status" NOT NULL DEFAULT 'SELF_DECLARED';

-- CreateTable
CREATE TABLE "portfolio_shares" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "token" VARCHAR(96) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "revoked_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portfolio_shares_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "portfolio_shares_token_key" ON "portfolio_shares"("token");

-- CreateIndex
CREATE INDEX "portfolio_shares_student_id_is_active_idx" ON "portfolio_shares"("student_id", "is_active");

-- CreateIndex
CREATE INDEX "student_skills_student_id_status_idx" ON "student_skills"("student_id", "status");

-- AddForeignKey
ALTER TABLE "portfolio_shares" ADD CONSTRAINT "portfolio_shares_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

