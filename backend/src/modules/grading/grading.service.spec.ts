import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { GradingService } from './grading.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  EssayGradingStatus,
  QuestionType,
  RoleCode,
} from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import { AiEssayEvaluationManager } from './ai/essay-evaluation-manager.service';

describe('GradingService', () => {
  let service: GradingService;
  let prisma: {
    studentAnswer: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      count: jest.Mock;
    };
    essayEvaluation: {
      upsert: jest.Mock;
    };
    examAttempt: {
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let aiManager: {
    evaluateEssay: jest.Mock;
  };

  const superAdmin: AuthenticatedUser = {
    id: 'user-super-1',
    email: 'super@tcfa.io',
    firstName: 'Super',
    lastName: 'Admin',
    roleCode: RoleCode.SUPER_ADMIN,
    schoolId: null,
    permissions: [],
    isActive: true,
  };

  const teacherHaven: AuthenticatedUser = {
    id: 'teacher-haven-1',
    email: 'teacher@haven.edu',
    firstName: 'John',
    lastName: 'Teacher',
    roleCode: RoleCode.TEACHER,
    schoolId: 'school-haven-id',
    permissions: [],
    isActive: true,
  };

  const mockSubmission = {
    id: 'sub-1',
    attemptId: 'attempt-1',
    questionId: 'q-1',
    essayText:
      'Photosynthesis is the biological process by which green plants use sunlight to synthesize nutrients.',
    wordCount: 15,
    gradingStatus: EssayGradingStatus.PENDING_AI,
    teacherScore: null,
    teacherFeedback: null,
    marksAwarded: 0,
    attempt: {
      student: {
        id: 'student-1',
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane@haven.edu',
        admissionNumber: 'HAV-001',
      },
      exam: {
        id: 'exam-1',
        title: 'Biology Essay Test',
        schoolId: 'school-haven-id',
        assessmentType: 'ESSAY',
        scoringMode: 'CONVENTIONAL_ACADEMIC',
        class: { id: 'c-1', name: 'SS 2' },
        subject: { id: 's-1', name: 'Biology' },
        term: { id: 't-1', name: 'First Term' },
      },
    },
    question: {
      id: 'q-1',
      questionType: QuestionType.ESSAY,
      questionText: 'Explain the process and significance of photosynthesis.',
      marks: 10,
      expectedAnswer:
        'Photosynthesis involves chlorophyll capturing light energy to produce glucose and oxygen.',
      markingGuidance: 'Award up to 10 marks based on key concept coverage.',
      rubric: null,
      timeLimitSeconds: 300,
    },
    essayEvaluation: null,
    gradedBy: null,
  };

  beforeEach(async () => {
    prisma = {
      studentAnswer: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      essayEvaluation: {
        upsert: jest.fn(),
      },
      examAttempt: {
        update: jest.fn(),
      },
      $transaction: jest.fn((callback) => callback(prisma)),
    };

    aiManager = {
      evaluateEssay: jest.fn().mockResolvedValue({
        suggestedMarks: 8,
        maxMarks: 10,
        confidenceScore: 0.9,
        feedbackSummary: 'Good coverage of photosynthesis.',
        strengths: ['Accurate concept coverage'],
        weaknesses: [],
        missingConcepts: [],
        dimensionScores: [],
        detectedMisconceptions: [],
        provider: 'gemini',
        model: 'gemini-1.5-flash',
        promptVersion: 'v3.0-gemini',
        latencyMs: 300,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GradingService,
        { provide: PrismaService, useValue: prisma },
        { provide: AiEssayEvaluationManager, useValue: aiManager },
      ],
    }).compile();

    service = module.get<GradingService>(GradingService);
  });

  describe('listSubmissions', () => {
    it('should list essay submissions scoped to school for teacher', async () => {
      prisma.studentAnswer.findMany.mockResolvedValue([mockSubmission]);
      prisma.studentAnswer.count.mockResolvedValue(1);

      const result = await service.listSubmissions(
        { page: 1, limit: 20 },
        teacherHaven,
      );

      expect(result.items).toHaveLength(1);
      expect(result.pagination.total).toBe(1);
      expect(prisma.studentAnswer.findMany).toHaveBeenCalled();
    });
  });

  describe('getSubmission', () => {
    it('should throw ForbiddenException if teacher accesses submission from another school', async () => {
      const otherSchoolSubmission = {
        ...mockSubmission,
        attempt: {
          ...mockSubmission.attempt,
          exam: {
            ...mockSubmission.attempt.exam,
            schoolId: 'other-school-id',
          },
        },
      };
      prisma.studentAnswer.findUnique.mockResolvedValue(otherSchoolSubmission);

      await expect(
        service.getSubmission('sub-1', teacherHaven),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow SuperAdmin to view submission from any school', async () => {
      prisma.studentAnswer.findUnique.mockResolvedValue(mockSubmission);

      const result = await service.getSubmission('sub-1', superAdmin);
      expect(result.id).toBe('sub-1');
    });
  });

  describe('evaluateWithAi', () => {
    it('should compute AI evaluation, upsert EssayEvaluation, and set AI_SUGGESTED status', async () => {
      prisma.studentAnswer.findUnique.mockResolvedValue(mockSubmission);
      prisma.essayEvaluation.upsert.mockResolvedValue({
        id: 'eval-1',
        suggestedScore: 8,
        maxScore: 10,
        explanation: 'Good coverage of photosynthesis.',
      });
      prisma.studentAnswer.update.mockResolvedValue({
        ...mockSubmission,
        gradingStatus: EssayGradingStatus.AI_SUGGESTED,
      });

      const result = await service.evaluateWithAi('sub-1', teacherHaven);

      expect(result.submissionId).toBe('sub-1');
      expect(aiManager.evaluateEssay).toHaveBeenCalled();
      expect(prisma.essayEvaluation.upsert).toHaveBeenCalled();
      expect(prisma.studentAnswer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { gradingStatus: EssayGradingStatus.AI_SUGGESTED },
        }),
      );
    });

    it('should return cached evaluation if already evaluated and not forced', async () => {
      const submissionWithEval = {
        ...mockSubmission,
        essayEvaluation: {
          id: 'eval-existing',
          suggestedScore: 8,
          studentAnswerSnapshot: mockSubmission.essayText,
          questionSnapshot: mockSubmission.question.questionText,
        },
      };
      prisma.studentAnswer.findUnique.mockResolvedValue(submissionWithEval);

      const result = await service.evaluateWithAi(
        'sub-1',
        teacherHaven,
        false, // forceReevaluate = false
      );

      expect(result.cached).toBe(true);
      expect(aiManager.evaluateEssay).not.toHaveBeenCalled();
    });
  });

  describe('gradeSubmission', () => {
    it('should save teacher grade, update student answer and recalculate attempt', async () => {
      prisma.studentAnswer.findUnique.mockResolvedValue(mockSubmission);
      prisma.studentAnswer.update.mockResolvedValue({
        ...mockSubmission,
        teacherScore: 8.5,
        marksAwarded: 8.5,
        gradingStatus: EssayGradingStatus.GRADED_BY_TEACHER,
      });
      prisma.studentAnswer.findMany.mockResolvedValue([
        {
          id: 'sub-1',
          attemptId: 'attempt-1',
          teacherScore: 8.5,
          marksAwarded: 8.5,
          question: { marks: 10, questionType: QuestionType.ESSAY },
        },
      ]);
      prisma.examAttempt.update.mockResolvedValue({});

      const result = await service.gradeSubmission(
        'sub-1',
        {
          score: 8.5,
          feedback: 'Great depth of explanation.',
          teacherNotes: 'Confirmed correct understanding.',
        },
        teacherHaven,
      );

      expect(result.success).toBe(true);
      expect(result.score).toBe(8.5);
      expect(prisma.studentAnswer.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            teacherScore: 8.5,
            marksAwarded: 8.5,
            gradingStatus: EssayGradingStatus.GRADED_BY_TEACHER,
            gradedById: teacherHaven.id,
          }),
        }),
      );
      expect(prisma.examAttempt.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'attempt-1' },
          data: expect.objectContaining({
            totalMarksObtained: 8.5,
            totalMarks: 10,
            accuracyScore: 85,
          }),
        }),
      );
    });

    it('should reject scores exceeding maximum marks', async () => {
      prisma.studentAnswer.findUnique.mockResolvedValue(mockSubmission);

      await expect(
        service.gradeSubmission(
          'sub-1',
          { score: 15 }, // Max is 10
          teacherHaven,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject negative scores', async () => {
      prisma.studentAnswer.findUnique.mockResolvedValue(mockSubmission);

      await expect(
        service.gradeSubmission('sub-1', { score: -2 }, teacherHaven),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
