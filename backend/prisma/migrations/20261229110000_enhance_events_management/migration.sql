-- AlterEnum
ALTER TYPE "event_status" ADD VALUE 'REJECTED';

-- AlterEnum
ALTER TYPE "file_category" ADD VALUE 'EVENT_ATTACHMENT';

-- AlterTable
ALTER TABLE "school_events" ADD COLUMN     "address_line1" VARCHAR(250),
ADD COLUMN     "address_line2" VARCHAR(250),
ADD COLUMN     "approval_remarks" TEXT,
ADD COLUMN     "attachment_file_id" UUID,
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "contact_designation" VARCHAR(120),
ADD COLUMN     "contact_email" VARCHAR(180),
ADD COLUMN     "contact_phone" VARCHAR(40),
ADD COLUMN     "country" VARCHAR(100),
ADD COLUMN     "joining_instructions" TEXT,
ADD COLUMN     "last_autosaved_at" TIMESTAMPTZ(6),
ADD COLUMN     "meeting_platform" VARCHAR(80),
ADD COLUMN     "pin_code" VARCHAR(20),
ADD COLUMN     "reviewed_at" TIMESTAMPTZ(6),
ADD COLUMN     "reviewed_by_id" UUID,
ADD COLUMN     "state" VARCHAR(100);

-- CreateTable
CREATE TABLE "event_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "school_id" UUID,
    "created_by_id" UUID,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "event_categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "event_categories_school_id_is_active_idx" ON "event_categories"("school_id", "is_active");

-- CreateIndex
CREATE INDEX "event_categories_slug_idx" ON "event_categories"("slug");
