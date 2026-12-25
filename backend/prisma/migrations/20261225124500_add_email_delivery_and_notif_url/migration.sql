-- CreateEnum
CREATE TYPE "email_delivery_status" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "action_url" VARCHAR(255);

-- CreateTable
CREATE TABLE "email_delivery_logs" (
    "id" UUID NOT NULL,
    "idempotency_key" VARCHAR(180) NOT NULL,
    "recipient_email" VARCHAR(255) NOT NULL,
    "recipient_user_id" UUID,
    "school_id" UUID,
    "template" VARCHAR(80) NOT NULL,
    "subject" VARCHAR(220) NOT NULL,
    "status" "email_delivery_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "last_error" TEXT,
    "metadata" JSONB,
    "sent_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_delivery_logs_idempotency_key_key" ON "email_delivery_logs"("idempotency_key");

-- CreateIndex
CREATE INDEX "email_delivery_logs_status_created_at_idx" ON "email_delivery_logs"("status", "created_at");

-- CreateIndex
CREATE INDEX "email_delivery_logs_school_id_idx" ON "email_delivery_logs"("school_id");

-- CreateIndex
CREATE INDEX "email_delivery_logs_recipient_email_idx" ON "email_delivery_logs"("recipient_email");
