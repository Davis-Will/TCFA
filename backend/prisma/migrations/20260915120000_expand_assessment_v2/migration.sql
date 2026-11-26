-- CreateEnum
CREATE TYPE "AssessmentType" AS ENUM ('EXAMINATION', 'TEST', 'CONTINUOUS_ASSESSMENT', 'ASSIGNMENT', 'QUIZ', 'ESSAY', 'PRACTICAL', 'OTHER');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('OBJECTIVE', 'ESSAY');

-- CreateEnum
CREATE TYPE "AssessmentScoringMode" AS ENUM ('TCFA_COGNITIVE', 'CONVENTIONAL_ACADEMIC');

-- CreateEnum
CREATE TYPE "EssayGradingStatus" AS ENUM ('NOT_APPLICABLE', 'PENDING_AI', 'AI_SUGGESTED', 'PENDING_TEACHER_REVIEW', 'GRADED_BY_TEACHER', 'OVERRIDDEN_BY_TEACHER', 'MANUALLY_GRADED', 'FINALIZED');

-- CreateEnum
CREATE TYPE "MaterialType" AS ENUM ('DOCUMENT', 'SPREADSHEET', 'PRESENTATION', 'VIDEO', 'IMAGE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportIntelligenceMode" AS ENUM ('STANDARD', 'TCFA_ENHANCED');

-- CreateEnum
CREATE TYPE "TcfaDetailLevel" AS ENUM ('NONE', 'SUMMARY', 'DETAILED');

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN "assessmentType" "AssessmentType" NOT NULL DEFAULT 'EXAMINATION',
ADD COLUMN "scoringMode" "AssessmentScoringMode" NOT NULL DEFAULT 'TCFA_COGNITIVE',
ADD COLUMN "assessmentWeight" DOUBLE PRECISION,
ADD COLUMN "instructions" TEXT,
ADD COLUMN "allowLateSubmission" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isLocked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN "questionType" "QuestionType" NOT NULL DEFAULT 'OBJECTIVE',
ADD COLUMN "expectedAnswer" TEXT,
ADD COLUMN "rubric" JSONB,
ADD COLUMN "markingGuidance" TEXT,
ALTER COLUMN "optionA" DROP NOT NULL,
ALTER COLUMN "optionB" DROP NOT NULL,
ALTER COLUMN "optionC" DROP NOT NULL,
ALTER COLUMN "optionD" DROP NOT NULL,
ALTER COLUMN "correctAnswer" DROP NOT NULL;

-- AlterTable
ALTER TABLE "StudentAnswer" ADD COLUMN "essayText" TEXT,
ADD COLUMN "wordCount" INTEGER,
ADD COLUMN "gradingStatus" "EssayGradingStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
ADD COLUMN "teacherScore" DOUBLE PRECISION,
ADD COLUMN "teacherFeedback" TEXT,
ADD COLUMN "teacherOverride" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "overrideReason" TEXT,
ADD COLUMN "gradedById" TEXT,
ADD COLUMN "gradedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "LearningMaterial" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "armId" TEXT,
    "subjectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "materialType" "MaterialType" NOT NULL,
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningMaterialVersion" (
    "id" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "previewPath" TEXT,
    "changeSummary" TEXT,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningMaterialVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningMaterialAccess" (
    "id" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearningMaterialAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EssayEvaluation" (
    "id" TEXT NOT NULL,
    "studentAnswerId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "suggestedScore" DOUBLE PRECISION NOT NULL,
    "maxScore" DOUBLE PRECISION NOT NULL,
    "explanation" TEXT NOT NULL,
    "strengths" JSONB NOT NULL,
    "weaknesses" JSONB NOT NULL,
    "missingConcepts" JSONB NOT NULL,
    "rubricBreakdown" JSONB,
    "aiProvider" TEXT NOT NULL,
    "aiModel" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "questionSnapshot" TEXT NOT NULL,
    "expectedAnswerSnapshot" TEXT,
    "rubricSnapshot" JSONB,
    "studentAnswerSnapshot" TEXT NOT NULL,
    "evaluatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EssayEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcademicGradingPolicy" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "caWeight" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "examWeight" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "gradeBands" JSONB NOT NULL,
    "passMark" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcademicGradingPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportConfiguration" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "intelligenceMode" "ReportIntelligenceMode" NOT NULL DEFAULT 'STANDARD',
    "tcfaDetailLevel" "TcfaDetailLevel" NOT NULL DEFAULT 'NONE',
    "showClassPosition" BOOLEAN NOT NULL DEFAULT true,
    "showSubjectPosition" BOOLEAN NOT NULL DEFAULT true,
    "showPassportPhoto" BOOLEAN NOT NULL DEFAULT true,
    "autoComments" JSONB NOT NULL DEFAULT '[]',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReportConfiguration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Exam_assessmentType_idx" ON "Exam"("assessmentType");

-- CreateIndex
CREATE INDEX "Question_questionType_idx" ON "Question"("questionType");

-- CreateIndex
CREATE INDEX "StudentAnswer_gradingStatus_idx" ON "StudentAnswer"("gradingStatus");

-- CreateIndex
CREATE INDEX "LearningMaterial_schoolId_classId_subjectId_idx" ON "LearningMaterial"("schoolId", "classId", "subjectId");

-- CreateIndex
CREATE INDEX "LearningMaterial_sessionId_termId_idx" ON "LearningMaterial"("sessionId", "termId");

-- CreateIndex
CREATE INDEX "LearningMaterialVersion_materialId_idx" ON "LearningMaterialVersion"("materialId");

-- CreateIndex
CREATE UNIQUE INDEX "LearningMaterialVersion_materialId_versionNumber_key" ON "LearningMaterialVersion"("materialId", "versionNumber");

-- CreateIndex
CREATE INDEX "LearningMaterialAccess_materialId_userId_idx" ON "LearningMaterialAccess"("materialId", "userId");

-- CreateIndex
CREATE INDEX "LearningMaterialAccess_createdAt_idx" ON "LearningMaterialAccess"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EssayEvaluation_studentAnswerId_key" ON "EssayEvaluation"("studentAnswerId");

-- CreateIndex
CREATE INDEX "EssayEvaluation_questionId_idx" ON "EssayEvaluation"("questionId");

-- CreateIndex
CREATE INDEX "EssayEvaluation_studentId_idx" ON "EssayEvaluation"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicGradingPolicy_schoolId_key" ON "AcademicGradingPolicy"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "ReportConfiguration_schoolId_key" ON "ReportConfiguration"("schoolId");

-- AddForeignKey
ALTER TABLE "StudentAnswer" ADD CONSTRAINT "StudentAnswer_gradedById_fkey" FOREIGN KEY ("gradedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AcademicSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_armId_fkey" FOREIGN KEY ("armId") REFERENCES "ClassArm"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterialVersion" ADD CONSTRAINT "LearningMaterialVersion_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "LearningMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterialVersion" ADD CONSTRAINT "LearningMaterialVersion_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterialAccess" ADD CONSTRAINT "LearningMaterialAccess_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "LearningMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningMaterialAccess" ADD CONSTRAINT "LearningMaterialAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EssayEvaluation" ADD CONSTRAINT "EssayEvaluation_studentAnswerId_fkey" FOREIGN KEY ("studentAnswerId") REFERENCES "StudentAnswer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EssayEvaluation" ADD CONSTRAINT "EssayEvaluation_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EssayEvaluation" ADD CONSTRAINT "EssayEvaluation_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicGradingPolicy" ADD CONSTRAINT "AcademicGradingPolicy_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicGradingPolicy" ADD CONSTRAINT "AcademicGradingPolicy_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportConfiguration" ADD CONSTRAINT "ReportConfiguration_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportConfiguration" ADD CONSTRAINT "ReportConfiguration_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
