-- AlterTable
ALTER TABLE "school_clubs" ADD COLUMN "eligible_sections" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "school_clubs" ADD COLUMN "meeting_mode" VARCHAR(20) NOT NULL DEFAULT 'IN_PERSON';
ALTER TABLE "school_clubs" ADD COLUMN "meeting_details" TEXT;

-- AlterTable
ALTER TABLE "club_activities" ADD COLUMN "meeting_mode" VARCHAR(20) NOT NULL DEFAULT 'IN_PERSON';
ALTER TABLE "club_activities" ADD COLUMN "activity_kind" VARCHAR(20) NOT NULL DEFAULT 'SESSION';
ALTER TABLE "club_activities" ADD COLUMN "capacity" INTEGER;