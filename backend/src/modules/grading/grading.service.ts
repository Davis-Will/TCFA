import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  EssayGradingStatus,
  QuestionType,
  RoleCode,
} from '../../generated/prisma/enums';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { GradeEssayDto, QuerySubmissionsDto } from './dto/grading.dto';
import { AiEssayEvaluationManager } from './ai/essay-evaluation-manager.service';
import { EssayEvaluationRequest } from './ai/essay-evaluation.interface';

@Injectable()
export class GradingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aiEvaluationManager: AiEssayEvaluationManager,
  ) {}

  async listSubmissions(query: QuerySubmissionsDto, actor: AuthenticatedUser) {
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 20)));
    const skip = (page - 1) * limit;

    const examWhere: Prisma.ExamWhereInput = {};
    if (actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId) {
      examWhere.schoolId = actor.schoolId;
    } else if (
      query.schoolId &&
      query.schoolId !== 'undefined' &&
      query.schoolId !== 'null'
    ) {
      examWhere.schoolId = query.schoolId;
    }

    if (
      query.classId &&
      query.classId !== 'undefined' &&
      query.classId !== 'null'
    ) {
      examWhere.classId = query.classId;
    }
    if (
      query.subjectId &&
      query.subjectId !== 'undefined' &&
      query.subjectId !== 'null'
    ) {
      examWhere.subjectId = query.subjectId;
    }

    const attemptWhere: Prisma.ExamAttemptWhereInput = {};
    if (
      query.examId &&
      query.examId !== 'undefined' &&
      query.examId !== 'null'
    ) {
      attemptWhere.examId = query.examId;
    }
    if (Object.keys(examWhere).length > 0) {
      attemptWhere.exam = examWhere;
    }

    if (query.search && query.search.trim()) {
      const s = query.search.trim();
      attemptWhere.student = {
        OR: [
          { firstName: { contains: s, mode: 'insensitive' } },
          { lastName: { contains: s, mode: 'insensitive' } },
          { admissionNumber: { contains: s, mode: 'insensitive' } },
        ],
      };
    }

    const whereClause: Prisma.StudentAnswerWhereInput = {
      question: {
        questionType: QuestionType.ESSAY,
      },
    };

    if (Object.keys(attemptWhere).length > 0) {
      whereClause.attempt = attemptWhere;
    }

    if (
      query.status &&
      query.status !== ('undefined' as unknown) &&
      query.status !== ('null' as unknown)
    ) {
      whereClause.gradingStatus = query.status;
    }

    const [items, total] = await Promise.all([
      this.prisma.studentAnswer.findMany({
        where: whereClause,
        include: {
          attempt: {
            include: {
              student: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                  admissionNumber: true,
                },
              },
              exam: {
                select: {
                  id: true,
                  title: true,
                  assessmentType: true,
                  scoringMode: true,
                  class: { select: { id: true, name: true } },
                  subject: { select: { id: true, name: true } },
                  term: { select: { id: true, name: true } },
                },
              },
            },
          },
          question: {
            select: {
              id: true,
              questionText: true,
              marks: true,
              expectedAnswer: true,
              markingGuidance: true,
              rubric: true,
              timeLimitSeconds: true,
            },
          },
          essayEvaluation: true,
          gradedBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: [{ answeredAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.studentAnswer.count({ where: whereClause }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getSubmission(studentAnswerId: string, actor: AuthenticatedUser) {
    const answer = await this.prisma.studentAnswer.findUnique({
      where: { id: studentAnswerId },
      include: {
        attempt: {
          include: {
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                admissionNumber: true,
              },
            },
            exam: {
              select: {
                id: true,
                title: true,
                schoolId: true,
                assessmentType: true,
                scoringMode: true,
                class: { select: { id: true, name: true } },
                subject: { select: { id: true, name: true } },
                term: { select: { id: true, name: true } },
              },
            },
          },
        },
        question: true,
        essayEvaluation: true,
        gradedBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });

    if (!answer) {
      throw new NotFoundException('Submission answer not found');
    }

    if (
      actor.roleCode !== RoleCode.SUPER_ADMIN &&
      answer.attempt.exam.schoolId !== actor.schoolId
    ) {
      throw new ForbiddenException(
        'Access denied to submission from other school',
      );
    }

    return answer;
  }

  async evaluateWithAi(
    studentAnswerId: string,
    actor: AuthenticatedUser,
    forceReevaluate = false,
  ) {
    const submission = await this.getSubmission(studentAnswerId, actor);

    const question = submission.question;
    const maxMarks = Number(question.marks) || 10;
    const essayText = submission.essayText?.trim() || '';

    // Duplicate check: if evaluation already exists and content hasn't changed and not forced, return cached
    if (
      !forceReevaluate &&
      submission.essayEvaluation &&
      submission.essayEvaluation.studentAnswerSnapshot === essayText &&
      submission.essayEvaluation.questionSnapshot === question.questionText
    ) {
      return {
        submissionId: submission.id,
        evaluation: submission.essayEvaluation,
        cached: true,
      };
    }

    const requestPayload: EssayEvaluationRequest = {
      studentAnswerId: submission.id,
      questionText: question.questionText,
      studentAnswer: essayText,
      maxMarks,
      expectedAnswer: question.expectedAnswer ?? undefined,
      markingGuidance: question.markingGuidance ?? undefined,
      rubric: (question.rubric as Record<string, unknown>) ?? undefined,
      subjectName: submission.attempt.exam.subject?.name,
      assessmentType: submission.attempt.exam.assessmentType,
    };

    const evaluation =
      await this.aiEvaluationManager.evaluateEssay(requestPayload);

    // Prepare rubric breakdown object to store in database Json column
    const rubricBreakdownJson = {
      confidenceScore: evaluation.confidenceScore,
      dimensionScores: evaluation.dimensionScores,
      detectedMisconceptions: evaluation.detectedMisconceptions,
      latencyMs: evaluation.latencyMs,
    };

    // Upsert the EssayEvaluation record with full snapshot
    const savedEvaluation = await this.prisma.essayEvaluation.upsert({
      where: { studentAnswerId: submission.id },
      create: {
        studentAnswerId: submission.id,
        questionId: question.id,
        studentId: submission.attempt.student.id,
        suggestedScore: evaluation.suggestedMarks,
        maxScore: maxMarks,
        explanation: evaluation.feedbackSummary,
        strengths: evaluation.strengths,
        weaknesses: evaluation.weaknesses,
        missingConcepts: evaluation.missingConcepts,
        rubricBreakdown:
          rubricBreakdownJson as unknown as Prisma.InputJsonValue,
        aiProvider: evaluation.provider,
        aiModel: evaluation.model,
        promptVersion: evaluation.promptVersion,
        questionSnapshot: question.questionText,
        expectedAnswerSnapshot: question.expectedAnswer,
        rubricSnapshot: question.rubric as Prisma.InputJsonValue,
        studentAnswerSnapshot: essayText,
      },
      update: {
        suggestedScore: evaluation.suggestedMarks,
        maxScore: maxMarks,
        explanation: evaluation.feedbackSummary,
        strengths: evaluation.strengths,
        weaknesses: evaluation.weaknesses,
        missingConcepts: evaluation.missingConcepts,
        rubricBreakdown:
          rubricBreakdownJson as unknown as Prisma.InputJsonValue,
        aiProvider: evaluation.provider,
        aiModel: evaluation.model,
        promptVersion: evaluation.promptVersion,
        questionSnapshot: question.questionText,
        expectedAnswerSnapshot: question.expectedAnswer,
        rubricSnapshot: question.rubric as Prisma.InputJsonValue,
        studentAnswerSnapshot: essayText,
        evaluatedAt: new Date(),
      },
    });

    // Update StudentAnswer status if not yet graded by teacher
    if (submission.gradingStatus !== EssayGradingStatus.GRADED_BY_TEACHER) {
      await this.prisma.studentAnswer.update({
        where: { id: submission.id },
        data: {
          gradingStatus: EssayGradingStatus.AI_SUGGESTED,
        },
      });
    }

    return {
      submissionId: submission.id,
      evaluation: savedEvaluation,
      cached: false,
    };
  }

  async gradeSubmission(
    studentAnswerId: string,
    dto: GradeEssayDto,
    actor: AuthenticatedUser,
  ) {
    const submission = await this.getSubmission(studentAnswerId, actor);

    const maxMarks = Number(submission.question.marks) || 10;
    if (dto.score < 0 || dto.score > maxMarks) {
      throw new BadRequestException(
        `Grade score must be between 0 and maximum marks (${maxMarks})`,
      );
    }

    const now = new Date();

    // 1. Update StudentAnswer with official teacher score and marksAwarded
    await this.prisma.studentAnswer.update({
      where: { id: submission.id },
      data: {
        teacherScore: dto.score,
        marksAwarded: dto.score,
        teacherFeedback: dto.feedback ?? 'Graded and approved by teacher.',
        teacherOverride: Boolean(dto.teacherNotes),
        overrideReason: dto.teacherNotes,
        gradingStatus: EssayGradingStatus.GRADED_BY_TEACHER,
        gradedById: actor.id,
        gradedAt: now,
        isCorrect: dto.score >= maxMarks * 0.5,
      },
    });

    // 2. Recalculate ExamAttempt totalMarksObtained
    await this.recalculateAttemptMarks(submission.attemptId);

    return {
      success: true,
      submissionId: submission.id,
      score: dto.score,
      maxMarks,
    };
  }

  async bulkEvaluateAttemptAi(attemptId: string, actor: AuthenticatedUser) {
    const submissions = await this.prisma.studentAnswer.findMany({
      where: {
        attemptId,
        question: {
          questionType: QuestionType.ESSAY,
        },
      },
      select: { id: true },
    });

    let processedCount = 0;
    for (const sub of submissions) {
      try {
        await this.evaluateWithAi(sub.id, actor, true);
        processedCount++;
      } catch {
        // Continue processing others
      }
    }

    return {
      message: `Successfully generated advisory AI evaluations for all ${processedCount} essay questions in this attempt.`,
      totalFound: submissions.length,
      processedCount,
    };
  }

  async bulkEvaluateAi(examId: string, actor: AuthenticatedUser) {
    const submissions = await this.prisma.studentAnswer.findMany({
      where: {
        attempt: {
          examId,
          ...(actor.schoolId ? { exam: { schoolId: actor.schoolId } } : {}),
        },
        question: {
          questionType: QuestionType.ESSAY,
        },
        gradingStatus: {
          in: [
            EssayGradingStatus.PENDING_AI,
            EssayGradingStatus.PENDING_TEACHER_REVIEW,
          ],
        },
      },
      select: { id: true },
    });

    let processedCount = 0;
    for (const sub of submissions) {
      try {
        await this.evaluateWithAi(sub.id, actor);
        processedCount++;
      } catch {
        // Continue processing others
      }
    }

    return {
      message: `Successfully evaluated ${processedCount} of ${submissions.length} pending essay submissions with AI`,
      totalFound: submissions.length,
      processedCount,
    };
  }

  private recalculateAttemptMarks(attemptId: string) {
    return this.prisma.$transaction(async (tx) => {
      const answers = await tx.studentAnswer.findMany({
        where: { attemptId },
        include: { question: true },
      });

      let totalEarned = 0;
      let totalMaxMarks = 0;

      for (const a of answers) {
        const qMarks = Number(a.question?.marks) || 1;
        totalMaxMarks += qMarks;

        if (a.question?.questionType === QuestionType.ESSAY) {
          totalEarned += Number(a.teacherScore ?? a.marksAwarded ?? 0);
        } else {
          totalEarned += Number(a.marksAwarded ?? 0);
        }
      }

      await tx.examAttempt.update({
        where: { id: attemptId },
        data: {
          totalMarksObtained: totalEarned,
          totalMarks: totalMaxMarks,
          accuracyScore:
            totalMaxMarks > 0
              ? Math.min(100, Math.round((totalEarned / totalMaxMarks) * 100))
              : 0,
        },
      });
    });
  }
}
