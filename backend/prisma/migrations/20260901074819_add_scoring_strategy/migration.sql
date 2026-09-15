-- CreateEnum
CREATE TYPE "FluencyConfigStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ScoringStrategyType" AS ENUM ('MANUAL_LEGACY', 'TCFA_STANDARD', 'DYNAMIC_PERCENTAGE');

-- CreateEnum
CREATE TYPE "StrategyVisibility" AS ENUM ('HIDDEN', 'READ_ONLY', 'TEACHER_CONFIGURABLE', 'GLOBALLY_ENFORCED');

-- CreateEnum
CREATE TYPE "GlobalPolicyMode" AS ENUM ('ALLOW_TEACHER_CHOICE', 'ENFORCE_ONE_STRATEGY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ExamStatus" ADD VALUE 'SCHEDULED';
ALTER TYPE "ExamStatus" ADD VALUE 'ACTIVE';
ALTER TYPE "ExamStatus" ADD VALUE 'CLOSED';
ALTER TYPE "ExamStatus" ADD VALUE 'ARCHIVED';

-- AlterTable
ALTER TABLE "CognitiveResult" ADD COLUMN     "configId" TEXT;

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "accessPassword" TEXT,
ADD COLUMN     "scoringSnapshot" JSONB,
ADD COLUMN     "scoringStrategy" "ScoringStrategyType",
ADD COLUMN     "shuffleQuestions" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "speedBonusEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "speedBonusTiers" JSONB;

-- AlterTable
ALTER TABLE "ExamAttempt" ADD COLUMN     "totalSpeedBonus" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "sequenceOrder" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StudentAnswer" ADD COLUMN     "correctAnswer" "AnswerKey",
ADD COLUMN     "marksAwarded" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "optionA" TEXT,
ADD COLUMN     "optionB" TEXT,
ADD COLUMN     "optionC" TEXT,
ADD COLUMN     "optionD" TEXT,
ADD COLUMN     "questionText" TEXT,
ADD COLUMN     "speedBonusAwarded" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "CognitiveFluencyConfiguration" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'GLOBAL',
    "schoolId" TEXT,
    "sessionId" TEXT,
    "termId" TEXT,
    "accuracyWeight" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "speedWeight" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "completionWeight" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "consistencyWeight" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "gradingScale" JSONB,
    "status" "FluencyConfigStatus" NOT NULL DEFAULT 'DRAFT',
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "CognitiveFluencyConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoringPolicy" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT,
    "globalMode" "GlobalPolicyMode" NOT NULL DEFAULT 'ALLOW_TEACHER_CHOICE',
    "enforcedStrategy" "ScoringStrategyType",
    "manualVisibility" "StrategyVisibility" NOT NULL DEFAULT 'TEACHER_CONFIGURABLE',
    "tcfaVisibility" "StrategyVisibility" NOT NULL DEFAULT 'TEACHER_CONFIGURABLE',
    "dynamicVisibility" "StrategyVisibility" NOT NULL DEFAULT 'TEACHER_CONFIGURABLE',
    "tcfaNumberOfBands" INTEGER NOT NULL DEFAULT 5,
    "tcfaBonusSequence" JSONB NOT NULL DEFAULT '[5,4,3,2,1]',
    "tcfaKnowledgePct" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "tcfaSpeedPct" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "dynamicKnowledgePct" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "dynamicSpeedPct" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScoringPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamScoringSnapshot" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "strategy" "ScoringStrategyType" NOT NULL,
    "totalMarks" DOUBLE PRECISION NOT NULL,
    "totalQuestions" INTEGER NOT NULL,
    "knowledgePercentage" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "speedPercentage" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "numberOfBands" INTEGER NOT NULL DEFAULT 5,
    "bonusSequence" JSONB NOT NULL DEFAULT '[5,4,3,2,1]',
    "decayModel" TEXT NOT NULL DEFAULT 'LINEAR',
    "speedBonusEnabled" BOOLEAN NOT NULL DEFAULT false,
    "speedBonusTiers" JSONB,
    "snapshotVersion" TEXT NOT NULL DEFAULT '1.0',
    "snapshotAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamScoringSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CognitiveFluencyConfiguration_schoolId_status_idx" ON "CognitiveFluencyConfiguration"("schoolId", "status");

-- CreateIndex
CREATE INDEX "CognitiveFluencyConfiguration_sessionId_termId_status_idx" ON "CognitiveFluencyConfiguration"("sessionId", "termId", "status");

-- CreateIndex
CREATE INDEX "ScoringPolicy_schoolId_idx" ON "ScoringPolicy"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "ScoringPolicy_schoolId_key" ON "ScoringPolicy"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamScoringSnapshot_examId_key" ON "ExamScoringSnapshot"("examId");

-- CreateIndex
CREATE INDEX "ExamScoringSnapshot_examId_idx" ON "ExamScoringSnapshot"("examId");

-- CreateIndex
CREATE INDEX "CognitiveResult_configId_idx" ON "CognitiveResult"("configId");

-- AddForeignKey
ALTER TABLE "CognitiveResult" ADD CONSTRAINT "CognitiveResult_configId_fkey" FOREIGN KEY ("configId") REFERENCES "CognitiveFluencyConfiguration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CognitiveFluencyConfiguration" ADD CONSTRAINT "CognitiveFluencyConfiguration_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CognitiveFluencyConfiguration" ADD CONSTRAINT "CognitiveFluencyConfiguration_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AcademicSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CognitiveFluencyConfiguration" ADD CONSTRAINT "CognitiveFluencyConfiguration_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CognitiveFluencyConfiguration" ADD CONSTRAINT "CognitiveFluencyConfiguration_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoringPolicy" ADD CONSTRAINT "ScoringPolicy_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScoringPolicy" ADD CONSTRAINT "ScoringPolicy_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamScoringSnapshot" ADD CONSTRAINT "ExamScoringSnapshot_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
