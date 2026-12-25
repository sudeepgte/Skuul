-- CreateTable
CREATE TABLE "learning_bookmarks" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "activity_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_bookmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learning_bookmarks_student_id_idx" ON "learning_bookmarks"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "learning_bookmarks_student_id_activity_id_key" ON "learning_bookmarks"("student_id", "activity_id");

-- AddForeignKey
ALTER TABLE "learning_bookmarks" ADD CONSTRAINT "learning_bookmarks_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_bookmarks" ADD CONSTRAINT "learning_bookmarks_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "learning_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;