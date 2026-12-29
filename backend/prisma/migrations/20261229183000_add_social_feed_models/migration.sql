-- AlterEnum
ALTER TYPE "post_moderation_status" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "post_moderation_status" ADD VALUE IF NOT EXISTS 'PENDING_REVIEW';
ALTER TYPE "post_moderation_status" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TYPE "post_moderation_status" ADD VALUE IF NOT EXISTS 'ARCHIVED';
ALTER TYPE "post_moderation_status" ADD VALUE IF NOT EXISTS 'DELETED';

-- AlterTable: social_posts
ALTER TABLE "social_posts"
  ADD COLUMN IF NOT EXISTS "category_id" UUID,
  ADD COLUMN IF NOT EXISTS "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "tagged_user_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "related_project_id" UUID,
  ADD COLUMN IF NOT EXISTS "alt_text" TEXT,
  ADD COLUMN IF NOT EXISTS "allow_comments" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "allow_sharing" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "hide_like_count" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "is_archived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "is_draft" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "rejection_reason" TEXT;

-- AlterTable: social_comments
ALTER TABLE "social_comments"
  ADD COLUMN IF NOT EXISTS "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "is_hidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMPTZ(6);

-- CreateTable: social_categories
CREATE TABLE IF NOT EXISTS "social_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "description" VARCHAR(240),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_comment_likes
CREATE TABLE IF NOT EXISTS "social_comment_likes" (
    "id" UUID NOT NULL,
    "comment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_comment_likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_follow_requests
CREATE TABLE IF NOT EXISTS "social_follow_requests" (
    "id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "target_id" UUID NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_follow_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_mutes
CREATE TABLE IF NOT EXISTS "social_mutes" (
    "id" UUID NOT NULL,
    "muter_id" UUID NOT NULL,
    "muted_id" UUID NOT NULL,
    "mute_stories" BOOLEAN NOT NULL DEFAULT true,
    "mute_posts" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_mutes_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_reels
CREATE TABLE IF NOT EXISTS "social_reels" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "author_id" UUID NOT NULL,
    "video_file_id" VARCHAR(255) NOT NULL,
    "cover_file_id" VARCHAR(255),
    "caption" TEXT,
    "category_id" UUID,
    "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "audio_title" VARCHAR(160),
    "tagged_user_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
    "allow_comments" BOOLEAN NOT NULL DEFAULT true,
    "allow_sharing" BOOLEAN NOT NULL DEFAULT true,
    "show_in_main_feed" BOOLEAN NOT NULL DEFAULT true,
    "duration_seconds" INTEGER NOT NULL DEFAULT 15,
    "moderation_status" "post_moderation_status" NOT NULL DEFAULT 'ACTIVE',
    "rejection_reason" TEXT,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_reels_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_stories
CREATE TABLE IF NOT EXISTS "social_stories" (
    "id" UUID NOT NULL,
    "school_id" UUID,
    "author_id" UUID NOT NULL,
    "story_type" VARCHAR(20) NOT NULL DEFAULT 'TEXT',
    "media_file_id" VARCHAR(255),
    "text_content" TEXT,
    "text_font" VARCHAR(60),
    "text_color" VARCHAR(30),
    "background_style" VARCHAR(120),
    "visibility" "visibility_scope" NOT NULL DEFAULT 'SCHOOL',
    "allow_replies" BOOLEAN NOT NULL DEFAULT true,
    "allow_reactions" BOOLEAN NOT NULL DEFAULT true,
    "moderation_status" "post_moderation_status" NOT NULL DEFAULT 'ACTIVE',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_stories_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_story_views
CREATE TABLE IF NOT EXISTS "social_story_views" (
    "id" UUID NOT NULL,
    "story_id" UUID NOT NULL,
    "viewer_id" UUID NOT NULL,
    "viewed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_story_views_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_story_reactions
CREATE TABLE IF NOT EXISTS "social_story_reactions" (
    "id" UUID NOT NULL,
    "story_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "emoji" VARCHAR(16) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_story_reactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_highlights
CREATE TABLE IF NOT EXISTS "social_highlights" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "cover_file_id" VARCHAR(255),
    "story_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_highlights_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_collections
CREATE TABLE IF NOT EXISTS "social_collections" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "cover_file_id" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_collection_items
CREATE TABLE IF NOT EXISTS "social_collection_items" (
    "id" UUID NOT NULL,
    "collection_id" UUID NOT NULL,
    "entity_type" VARCHAR(20) NOT NULL DEFAULT 'POST',
    "entity_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_collection_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_restrictions
CREATE TABLE IF NOT EXISTS "social_restrictions" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "school_id" UUID,
    "restriction_type" VARCHAR(60) NOT NULL,
    "reason" TEXT NOT NULL,
    "admin_remarks" TEXT,
    "starts_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_restrictions_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_settings
CREATE TABLE IF NOT EXISTS "social_settings" (
    "id" UUID NOT NULL,
    "max_image_size_mb" INTEGER NOT NULL DEFAULT 10,
    "max_video_size_mb" INTEGER NOT NULL DEFAULT 100,
    "max_media_per_post" INTEGER NOT NULL DEFAULT 10,
    "min_reel_duration_sec" INTEGER NOT NULL DEFAULT 5,
    "max_reel_duration_sec" INTEGER NOT NULL DEFAULT 90,
    "story_duration_hours" INTEGER NOT NULL DEFAULT 24,
    "caption_char_limit" INTEGER NOT NULL DEFAULT 2200,
    "comment_char_limit" INTEGER NOT NULL DEFAULT 500,
    "hashtag_limit" INTEGER NOT NULL DEFAULT 15,
    "restricted_words" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "default_audience" VARCHAR(40) NOT NULL DEFAULT 'SCHOOL',
    "allow_cross_school" BOOLEAN NOT NULL DEFAULT false,
    "require_post_approval" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_reel_likes
CREATE TABLE IF NOT EXISTS "social_reel_likes" (
    "id" UUID NOT NULL,
    "reel_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_reel_likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_reel_comments
CREATE TABLE IF NOT EXISTS "social_reel_comments" (
    "id" UUID NOT NULL,
    "reel_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "parent_id" UUID,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_reel_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_reel_saves
CREATE TABLE IF NOT EXISTS "social_reel_saves" (
    "id" UUID NOT NULL,
    "reel_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_reel_saves_pkey" PRIMARY KEY ("id")
);

-- CreateTable: social_story_comments
CREATE TABLE IF NOT EXISTS "social_story_comments" (
    "id" UUID NOT NULL,
    "story_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "parent_id" UUID,
    "content" TEXT NOT NULL,
    "is_private" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "social_story_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "social_posts_category_id_idx" ON "social_posts"("category_id");
CREATE INDEX IF NOT EXISTS "social_comments_parent_id_idx" ON "social_comments"("parent_id");
CREATE UNIQUE INDEX IF NOT EXISTS "social_categories_name_key" ON "social_categories"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "social_categories_slug_key" ON "social_categories"("slug");
CREATE INDEX IF NOT EXISTS "social_categories_is_active_sort_order_idx" ON "social_categories"("is_active", "sort_order");
CREATE UNIQUE INDEX IF NOT EXISTS "social_comment_likes_comment_id_user_id_key" ON "social_comment_likes"("comment_id", "user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "social_follow_requests_requester_id_target_id_key" ON "social_follow_requests"("requester_id", "target_id");
CREATE INDEX IF NOT EXISTS "social_follow_requests_target_id_status_idx" ON "social_follow_requests"("target_id", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "social_mutes_muter_id_muted_id_key" ON "social_mutes"("muter_id", "muted_id");
CREATE INDEX IF NOT EXISTS "social_reels_school_id_moderation_status_created_at_idx" ON "social_reels"("school_id", "moderation_status", "created_at");
CREATE INDEX IF NOT EXISTS "social_reels_author_id_created_at_idx" ON "social_reels"("author_id", "created_at");
CREATE INDEX IF NOT EXISTS "social_stories_school_id_expires_at_idx" ON "social_stories"("school_id", "expires_at");
CREATE INDEX IF NOT EXISTS "social_stories_author_id_expires_at_idx" ON "social_stories"("author_id", "expires_at");
CREATE UNIQUE INDEX IF NOT EXISTS "social_story_views_story_id_viewer_id_key" ON "social_story_views"("story_id", "viewer_id");
CREATE UNIQUE INDEX IF NOT EXISTS "social_story_reactions_story_id_user_id_key" ON "social_story_reactions"("story_id", "user_id");
CREATE INDEX IF NOT EXISTS "social_highlights_user_id_idx" ON "social_highlights"("user_id");
CREATE INDEX IF NOT EXISTS "social_collections_user_id_idx" ON "social_collections"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "social_collection_items_collection_id_entity_type_entity_id_key" ON "social_collection_items"("collection_id", "entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "social_restrictions_student_id_is_active_idx" ON "social_restrictions"("student_id", "is_active");
CREATE UNIQUE INDEX IF NOT EXISTS "social_reel_likes_reel_id_user_id_key" ON "social_reel_likes"("reel_id", "user_id");
CREATE INDEX IF NOT EXISTS "social_reel_comments_reel_id_created_at_idx" ON "social_reel_comments"("reel_id", "created_at");
CREATE INDEX IF NOT EXISTS "social_reel_comments_parent_id_idx" ON "social_reel_comments"("parent_id");
CREATE UNIQUE INDEX IF NOT EXISTS "social_reel_saves_reel_id_user_id_key" ON "social_reel_saves"("reel_id", "user_id");
CREATE INDEX IF NOT EXISTS "social_story_comments_story_id_created_at_idx" ON "social_story_comments"("story_id", "created_at");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "social_comment_likes" ADD CONSTRAINT "social_comment_likes_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "social_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "social_collection_items" ADD CONSTRAINT "social_collection_items_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "social_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "social_reel_likes" ADD CONSTRAINT "social_reel_likes_reel_id_fkey" FOREIGN KEY ("reel_id") REFERENCES "social_reels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "social_reel_comments" ADD CONSTRAINT "social_reel_comments_reel_id_fkey" FOREIGN KEY ("reel_id") REFERENCES "social_reels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "social_reel_saves" ADD CONSTRAINT "social_reel_saves_reel_id_fkey" FOREIGN KEY ("reel_id") REFERENCES "social_reels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "social_story_comments" ADD CONSTRAINT "social_story_comments_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "social_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
