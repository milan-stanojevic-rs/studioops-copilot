-- CreateSequence
CREATE SEQUENCE "title_code_seq" START 1001;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('SERIES', 'FILM', 'GAME');

-- CreateEnum
CREATE TYPE "ReadinessStatus" AS ENUM ('READY', 'NEEDS_REVIEW', 'BLOCKED');

-- CreateEnum
CREATE TYPE "Severity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "BlockerCategory" AS ENUM ('LEGAL', 'LOCALIZATION', 'RATING', 'TECHNICAL', 'MARKETING', 'DEPENDENCY');

-- CreateEnum
CREATE TYPE "BlockerSource" AS ENUM ('RULE', 'AI', 'OPERATOR');

-- CreateEnum
CREATE TYPE "BlockerStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ExtractionStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'FAILED');

-- CreateEnum
CREATE TYPE "AiMode" AS ENUM ('LIVE', 'DEMO');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('TITLE_CREATED', 'TITLE_UPDATED', 'TITLE_ARCHIVED', 'BLOCKER_OPENED', 'BLOCKER_RESOLVED', 'EXTRACTION_COMPLETED', 'EXTRACTION_FAILED', 'EXTRACTION_EDITED', 'EXTRACTION_APPROVED', 'EXTRACTION_REJECTED');

-- CreateTable
CREATE TABLE "Title" (
    "id" TEXT NOT NULL DEFAULT ('TTL-'::text || nextval('title_code_seq'::regclass)),
    "title" TEXT NOT NULL,
    "contentType" "ContentType" NOT NULL,
    "targetLaunchDate" DATE,
    "targetMarkets" TEXT[],
    "requiredLocales" TEXT[],
    "ageRating" TEXT,
    "dependencies" TEXT[],
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Title_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Blocker" (
    "id" TEXT NOT NULL,
    "titleId" TEXT NOT NULL,
    "category" "BlockerCategory" NOT NULL,
    "severity" "Severity" NOT NULL,
    "source" "BlockerSource" NOT NULL,
    "description" TEXT NOT NULL,
    "locale" TEXT,
    "status" "BlockerStatus" NOT NULL DEFAULT 'OPEN',
    "resolvedAt" TIMESTAMPTZ(3),
    "resolvedBy" TEXT,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Blocker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtractionRun" (
    "id" TEXT NOT NULL,
    "titleId" TEXT,
    "status" "ExtractionStatus" NOT NULL,
    "mode" "AiMode" NOT NULL,
    "model" TEXT,
    "sourceText" TEXT NOT NULL,
    "rawOutput" JSONB,
    "extracted" JSONB,
    "schemaValid" BOOLEAN NOT NULL,
    "validationErrors" JSONB NOT NULL DEFAULT '[]',
    "readiness" "ReadinessStatus",
    "flags" JSONB NOT NULL DEFAULT '[]',
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "latencyMs" INTEGER,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtractionRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "actor" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "titleId" TEXT,
    "blockerId" TEXT,
    "extractionRunId" TEXT,
    "diff" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Title_targetLaunchDate_idx" ON "Title"("targetLaunchDate");

-- CreateIndex
CREATE INDEX "Blocker_titleId_status_idx" ON "Blocker"("titleId", "status");

-- CreateIndex
CREATE INDEX "Blocker_status_category_idx" ON "Blocker"("status", "category");

-- CreateIndex
CREATE INDEX "ExtractionRun_status_createdAt_idx" ON "ExtractionRun"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ExtractionRun_titleId_idx" ON "ExtractionRun"("titleId");

-- CreateIndex
CREATE INDEX "AuditLog_titleId_id_idx" ON "AuditLog"("titleId", "id");

-- AddForeignKey
ALTER TABLE "Blocker" ADD CONSTRAINT "Blocker_titleId_fkey" FOREIGN KEY ("titleId") REFERENCES "Title"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtractionRun" ADD CONSTRAINT "ExtractionRun_titleId_fkey" FOREIGN KEY ("titleId") REFERENCES "Title"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_titleId_fkey" FOREIGN KEY ("titleId") REFERENCES "Title"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ties the sequence to the column so TRUNCATE ... RESTART IDENTITY resets it
ALTER SEQUENCE "title_code_seq" OWNED BY "Title"."id";

-- Makes AuditLog append-only
CREATE FUNCTION "reject_audit_log_change"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "audit_log_no_update_or_delete"
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "reject_audit_log_change"();

CREATE TRIGGER "audit_log_no_truncate"
  BEFORE TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION "reject_audit_log_change"();
