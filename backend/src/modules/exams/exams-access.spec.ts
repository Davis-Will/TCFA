import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { ExamsService } from './exams.service';
import { ScoringService } from '../scoring/scoring.service';
import { ScoringPolicyService } from '../scoring/scoring-policy.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode, ExamStatus } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

interface PrismaMock {
  exam: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };
  question: {
    findMany: jest.Mock;
    count: jest.Mock;
    deleteMany: jest.Mock;
  };
  aiInsight: {
    deleteMany: jest.Mock;
  };
  report: {
    deleteMany: jest.Mock;
  };
  cognitiveResult: {
    deleteMany: jest.Mock;
  };
  examAttempt: {
    findMany: jest.Mock;
    deleteMany: jest.Mock;
  };
  studentAnswer: {
    deleteMany: jest.Mock;
  };
  subject: {
    findFirst: jest.Mock;
    findUnique: jest.Mock;
  };
  class: {
    findFirst: jest.Mock;
  };
  classArm: {
    findFirst: jest.Mock;
  };
  teacherAssignment: {
    findMany: jest.Mock;
    findFirst: jest.Mock;
  };
  academicSession: {
    findFirst: jest.Mock;
  };
  term: {
    findFirst: jest.Mock;
  };
  $transaction: jest.Mock;
}

describe('ExamsService - Teacher Isolation & IDOR Access Control', () => {
  let service: ExamsService;
  let prisma: PrismaMock;

  const teacherMath: AuthenticatedUser = {
    id: 'teacher-math-id',
    schoolId: 'school-1',
    roleId: 'role-teacher',
    roleCode: RoleCode.TEACHER,
    email: 'math.teacher@school.edu',
    firstName: 'Math',
    lastName: 'Teacher',
    username: 'mathteacher',
  };

  const schoolAdmin: AuthenticatedUser = {
    id: 'admin-id',
    schoolId: 'school-1',
    roleId: 'role-admin',
    roleCode: RoleCode.SCHOOL_ADMIN,
    email: 'admin@school.edu',
    firstName: 'School',
    lastName: 'Admin',
    username: 'schooladmin',
  };

  const mathExam = {
    id: 'exam-math-1',
    schoolId: 'school-1',
    subjectId: 'sub-math',
    classId: 'class-jss1',
    armId: null,
    teacherId: 'teacher-math-id',
    sessionId: 'session-1',
    termId: 'term-1',
    title: 'JSS1 Mathematics Exam',
    status: ExamStatus.DRAFT,
    correctScore: 2,
    durationSeconds: 1800,
  };

  const englishExam = {
    id: 'exam-eng-1',
    schoolId: 'school-1',
    subjectId: 'sub-english',
    classId: 'class-jss1',
    armId: null,
    teacherId: 'teacher-eng-id',
    sessionId: 'session-1',
    termId: 'term-1',
    title: 'JSS1 English Exam',
    status: ExamStatus.DRAFT,
    correctScore: 2,
    durationSeconds: 1800,
  };

  beforeEach(async () => {
    prisma = {
      exam: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      question: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      aiInsight: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      report: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      cognitiveResult: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      examAttempt: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      studentAnswer: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      subject: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
      },
      class: {
        findFirst: jest.fn(),
      },
      classArm: {
        findFirst: jest.fn(),
      },
      teacherAssignment: {
        findMany: jest
          .fn()
          .mockImplementation(
            ({ where }: { where: { teacherId?: string } }) => {
              if (where?.teacherId === 'teacher-math-id') {
                return Promise.resolve([
                  {
                    subjectId: 'sub-math',
                    classId: 'class-jss1',
                    armId: null,
                    isActive: true,
                  },
                ]);
              }
              return Promise.resolve([]);
            },
          ),
        findFirst: jest.fn(),
      },
      academicSession: {
        findFirst: jest.fn(),
      },
      term: {
        findFirst: jest.fn(),
      },
      $transaction: jest
        .fn()
        .mockImplementation(
          (
            callbackOrArray:
              ((p: unknown) => Promise<unknown>) | Promise<unknown>[],
          ) => {
            if (typeof callbackOrArray === 'function') {
              return callbackOrArray(prisma);
            }
            return Promise.all(callbackOrArray);
          },
        ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExamsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ScoringService, useValue: {} },
        {
          provide: ScoringPolicyService,
          useValue: {
            getEffectivePolicy: jest.fn().mockResolvedValue({
              globalMode: 'ALLOW_TEACHER_CHOICE',
              enforcedStrategy: null,
              manualVisibility: 'TEACHER_CONFIGURABLE',
              tcfaVisibility: 'TEACHER_CONFIGURABLE',
              dynamicVisibility: 'TEACHER_CONFIGURABLE',
              tcfaNumberOfBands: 5,
              tcfaBonusSequence: [5, 4, 3, 2, 1],
              tcfaKnowledgePct: 50,
              tcfaSpeedPct: 50,
              dynamicKnowledgePct: 50,
              dynamicSpeedPct: 50,
            }),
            resolveAndValidateStrategy: jest.fn().mockReturnValue(null),
            validateStrategyConfig: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ExamsService>(ExamsService);
  });

  describe('IDOR & Subject Access Protection on Exam Management', () => {
    it('should allow Math Teacher to update an exam for Mathematics', async () => {
      prisma.exam.findUnique.mockResolvedValue(mathExam);
      prisma.exam.update.mockResolvedValue({
        ...mathExam,
        title: 'Updated Math Exam',
      });
      prisma.question.findMany.mockResolvedValue([]);

      const result = await service.update(
        'exam-math-1',
        { title: 'Updated Math Exam' },
        teacherMath,
      );
      expect(result).toBeDefined();
    });

    it('should forbid Math Teacher from updating an exam for English (IDOR protection)', async () => {
      prisma.exam.findUnique.mockResolvedValue(englishExam);

      await expect(
        service.update('exam-eng-1', { title: 'Hacked Title' }, teacherMath),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid Math Teacher from publishing an English exam', async () => {
      prisma.exam.findUnique.mockResolvedValue(englishExam);

      await expect(service.publish('exam-eng-1', teacherMath)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should forbid Math Teacher from deleting an English exam', async () => {
      prisma.exam.findUnique.mockResolvedValue(englishExam);

      await expect(service.remove('exam-eng-1', teacherMath)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow School Admin to manage English exam', async () => {
      prisma.exam.findUnique.mockResolvedValue(englishExam);
      prisma.exam.update.mockResolvedValue({
        ...englishExam,
        status: ExamStatus.PUBLISHED,
      });
      prisma.question.count.mockResolvedValue(10);

      const published = await service.publish('exam-eng-1', schoolAdmin);
      expect(published).toBeDefined();
    });
  });

  describe('Exam Completion Control for Teachers & Admins', () => {
    it('should allow Math Teacher to mark a PUBLISHED exam as completed', async () => {
      const publishedMathExam = {
        ...mathExam,
        status: ExamStatus.PUBLISHED,
      };
      prisma.exam.findUnique.mockResolvedValue(publishedMathExam);
      prisma.exam.update.mockResolvedValue({
        ...publishedMathExam,
        status: ExamStatus.COMPLETED,
        endTime: new Date(),
      });

      const completed = await service.complete('exam-math-1', teacherMath);
      expect(completed.status).toBe(ExamStatus.COMPLETED);
      expect(prisma.exam.update).toHaveBeenCalled();
      const callArgs = (
        prisma.exam.update.mock.calls[0] as [
          { where: { id: string }; data: { status: ExamStatus } },
        ]
      )[0];
      expect(callArgs.where.id).toBe('exam-math-1');
      expect(callArgs.data.status).toBe(ExamStatus.COMPLETED);
    });

    it('should allow Math Teacher to mark a LIVE exam as completed', async () => {
      const liveMathExam = {
        ...mathExam,
        status: ExamStatus.LIVE,
      };
      prisma.exam.findUnique.mockResolvedValue(liveMathExam);
      prisma.exam.update.mockResolvedValue({
        ...liveMathExam,
        status: ExamStatus.COMPLETED,
        endTime: new Date(),
      });

      const completed = await service.complete('exam-math-1', teacherMath);
      expect(completed.status).toBe(ExamStatus.COMPLETED);
    });

    it('should throw BadRequestException when attempting to complete a DRAFT exam', async () => {
      prisma.exam.findUnique.mockResolvedValue(mathExam); // DRAFT

      await expect(
        service.complete('exam-math-1', teacherMath),
      ).rejects.toThrow('Only PUBLISHED or LIVE exams can be completed');
    });

    it('should allow School Admin to uncomplete a COMPLETED exam', async () => {
      const completedExam = {
        ...mathExam,
        status: ExamStatus.COMPLETED,
        endTime: new Date(),
      };
      prisma.exam.findUnique.mockResolvedValue(completedExam);
      prisma.exam.update.mockResolvedValue({
        ...completedExam,
        status: ExamStatus.PUBLISHED,
        endTime: null,
      });

      const uncompleted = await service.uncomplete('exam-math-1', schoolAdmin);
      expect(uncompleted.status).toBe(ExamStatus.PUBLISHED);
      expect(prisma.exam.update).toHaveBeenCalled();
      const callArgs = (
        prisma.exam.update.mock.calls[0] as [
          {
            where: { id: string };
            data: { status: ExamStatus; endTime: Date | null };
          },
        ]
      )[0];
      expect(callArgs.where.id).toBe('exam-math-1');
      expect(callArgs.data.status).toBe(ExamStatus.PUBLISHED);
      expect(callArgs.data.endTime).toBeNull();
    });

    it('should forbid Teacher from uncompleting an exam', async () => {
      const completedExam = {
        ...mathExam,
        status: ExamStatus.COMPLETED,
      };
      prisma.exam.findUnique.mockResolvedValue(completedExam);

      await expect(
        service.uncomplete('exam-math-1', teacherMath),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException when uncompleting a non-COMPLETED exam', async () => {
      prisma.exam.findUnique.mockResolvedValue(mathExam); // DRAFT

      await expect(
        service.uncomplete('exam-math-1', schoolAdmin),
      ).rejects.toThrow('Only COMPLETED exams can be uncompleted');
    });
  });
});
