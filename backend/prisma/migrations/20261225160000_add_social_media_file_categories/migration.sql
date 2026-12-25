-- AlterEnum: Add social feed and project showcase media categories
ALTER TYPE "file_category" ADD VALUE IF NOT EXISTS 'SOCIAL_MEDIA';
ALTER TYPE "file_category" ADD VALUE IF NOT EXISTS 'SOCIAL_IMAGE';
ALTER TYPE "file_category" ADD VALUE IF NOT EXISTS 'SOCIAL_VIDEO';
ALTER TYPE "file_category" ADD VALUE IF NOT EXISTS 'PROJECT_IMAGE';
ALTER TYPE "file_category" ADD VALUE IF NOT EXISTS 'PROJECT_VIDEO';
