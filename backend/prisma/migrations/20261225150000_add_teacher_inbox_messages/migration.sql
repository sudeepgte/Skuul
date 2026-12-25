-- CreateEnum
CREATE TYPE "inbox_message_category" AS ENUM ('REGISTRATION', 'ANNOUNCEMENT', 'ASSIGNMENT', 'SYSTEM', 'IMPORTANT');

-- CreateTable
CREATE TABLE "inbox_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "idempotency_key" VARCHAR(180),
    "school_id" UUID,
    "recipient_id" UUID NOT NULL,
    "sender_id" UUID,
    "sender_name" VARCHAR(150) NOT NULL DEFAULT 'Skiilskuul',
    "sender_email" VARCHAR(255),
    "category" "inbox_message_category" NOT NULL DEFAULT 'SYSTEM',
    "subject" VARCHAR(220) NOT NULL,
    "body" TEXT NOT NULL,
    "action_label" VARCHAR(80),
    "action_target" VARCHAR(120),
    "related_entity_type" VARCHAR(80),
    "related_entity_id" VARCHAR(80),
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "is_important" BOOLEAN NOT NULL DEFAULT false,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbox_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "inbox_messages_idempotency_key_key" ON "inbox_messages"("idempotency_key");
CREATE INDEX "inbox_messages_recipient_id_is_archived_created_at_idx" ON "inbox_messages"("recipient_id", "is_archived", "created_at");
CREATE INDEX "inbox_messages_recipient_id_is_read_idx" ON "inbox_messages"("recipient_id", "is_read");
CREATE INDEX "inbox_messages_recipient_id_category_idx" ON "inbox_messages"("recipient_id", "category");
