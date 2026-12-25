-- AlterTable
ALTER TABLE "ExtractionRun" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "error" TEXT;
