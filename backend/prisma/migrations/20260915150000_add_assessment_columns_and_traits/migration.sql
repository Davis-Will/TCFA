-- AlterTable
ALTER TABLE "AcademicGradingPolicy" ADD COLUMN IF NOT EXISTS "assessmentColumns" JSONB;

-- AlterTable
ALTER TABLE "ReportConfiguration" ADD COLUMN IF NOT EXISTS "behavioralTraits" JSONB,
ADD COLUMN IF NOT EXISTS "ratingScale" JSONB;
