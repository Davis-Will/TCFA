import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

interface TeacherOverviewResponse {
  correctnessOverview: {
    effectiveAccuracy: number;
    attemptAccuracy: number;
    difference: number;
    insight: string;
  };
  assessmentEngagement: {
    questionsAnswered: number;
    questionsUnanswered: number;
    completionRate: number;
  };
  cognitiveFluencyBreakdown: {
    weights: {
      accuracyWeight: number;
      speedWeight: number;
      consistencyWeight: number;
    };
  };
  responsePacing: {
    fastAndAccurate: number;
    slowButAccurate: number;
    slowAndInaccurate: number;
  };
}

describe('AnalyticsService - Teacher Analytics & Pedagogical Intelligence (Parts 1-25)', () => {
  let service: AnalyticsService;
  let prisma: {
    teacherAssignment: { findMany: jest.Mock };
    student: { count: jest.Mock };
    exam: { count: jest.Mock; findMany: jest.Mock };
    cognitiveFluencyConfiguration: { findFirst: jest.Mock };
    examAttempt: { findMany: jest.Mock; count: jest.Mock };
    academicSession: { findFirst: jest.Mock };
    term: { findMany: jest.Mock };
    school: { findMany: jest.Mock; count: jest.Mock };
    user: { count: jest.Mock };
    topicPerformance: { findMany: jest.Mock };
    studentTermSummary: { findMany: jest.Mock };
  };

  const teacher: AuthenticatedUser = {
    id: 'teacher-user-1',
    email: 'teacher@haven.edu',
    firstName: 'Chidi',
    lastName: 'Okonkwo',
    roleCode: RoleCode.TEACHER,
    schoolId: 'school-haven',
    permissions: [],
    isActive: true,
  };

  beforeEach(async () => {
    prisma = {
      teacherAssignment: {
        findMany: jest.fn(),
      },
      student: {
        count: jest.fn(),
      },
      exam: {
        count: jest.fn(),
        findMany: jest.fn(),
      },
      cognitiveFluencyConfiguration: {
        findFirst: jest.fn(),
      },
      examAttempt: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
      academicSession: {
        findFirst: jest.fn(),
      },
      term: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      school: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
      user: {
        count: jest.fn(),
      },
      topicPerformance: {
        findMany: jest.fn(),
      },
      studentTermSummary: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  describe('Teacher Subject Scoping Security (Part 21)', () => {
    it('should throw ForbiddenException if teacher queries an unassigned subject', async () => {
      prisma.teacherAssignment.findMany.mockResolvedValue([
        {
          id: 'asg-1',
          classId: 'class-jss1',
          armId: null,
          subjectId: 'sub-comp-sci',
          class: { id: 'class-jss1', name: 'JSS1' },
          arm: null,
          subject: { id: 'sub-comp-sci', name: 'Computer Science' },
        },
      ]);

      await expect(
        service.overview(teacher, { subjectId: 'sub-mathematics' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if teacher queries an unassigned class', async () => {
      prisma.teacherAssignment.findMany.mockResolvedValue([
        {
          id: 'asg-1',
          classId: 'class-jss1',
          armId: null,
          subjectId: 'sub-comp-sci',
          class: { id: 'class-jss1', name: 'JSS1' },
          arm: null,
          subject: { id: 'sub-comp-sci', name: 'Computer Science' },
        },
      ]);

      await expect(
        service.overview(teacher, { classId: 'class-sss3' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Metrics Computation: Effective Accuracy, Attempt Accuracy & Pacing (Parts 6, 7, 14, 15)', () => {
    it('should compute Effective Accuracy (20/30 = 66.7%), Attempt Accuracy (20/25 = 80%), and Completion (25/30 = 83.3%)', async () => {
      prisma.teacherAssignment.findMany.mockResolvedValue([
        {
          id: 'asg-1',
          classId: 'class-jss1',
          armId: null,
          subjectId: 'sub-comp-sci',
          class: { id: 'class-jss1', name: 'JSS1' },
          arm: null,
          subject: { id: 'sub-comp-sci', name: 'Computer Science' },
        },
      ]);

      prisma.student.count.mockResolvedValue(30);
      prisma.exam.count.mockResolvedValue(1);
      prisma.cognitiveFluencyConfiguration.findFirst.mockResolvedValue({
        accuracyWeight: 50,
        speedWeight: 40,
        consistencyWeight: 10,
      });

      // 30 assigned questions, 25 answered, 20 correct, 5 unanswered (timeouts), 5 wrong
      const answers = [];
      for (let i = 1; i <= 30; i++) {
        const isAnswered = i <= 25;
        const isCorrect = i <= 20;
        answers.push({
          questionId: `q-${i}`,
          isAnswered,
          isCorrect,
          timedOut: !isAnswered,
          timeTakenSeconds: isAnswered ? (i <= 10 ? 4.0 : 8.0) : null,
          question: {
            id: `q-${i}`,
            questionText: `Question ${i}`,
            sequenceOrder: i,
            timeLimitSeconds: 10,
          },
        });
      }

      prisma.examAttempt.findMany.mockResolvedValue([
        {
          id: 'att-1',
          studentId: 'student-1',
          exam: {
            id: 'exam-1',
            title: 'FIRST TERM COMPUTER EXAMINATION',
            durationSeconds: 300,
            perQuestionTimeSeconds: 10,
            subject: { id: 'sub-comp-sci', name: 'Computer Science' },
            class: { id: 'class-jss1', name: 'JSS1' },
          },
          student: {
            id: 'student-1',
            firstName: 'Chidera',
            lastName: 'Bello',
            student: { class: { name: 'JSS1' }, arm: null },
          },
          cognitiveResult: {
            speedScore: 80,
            consistency: 85,
            fluencyScore: 73.8,
          },
          answers,
        },
      ]);

      prisma.exam.findMany.mockResolvedValue([]);

      const overview = (await service.overview(
        teacher,
      )) as unknown as TeacherOverviewResponse;

      // Part 6 & 24 Accuracy verification
      expect(overview.correctnessOverview.effectiveAccuracy).toBe(66.7);
      expect(overview.correctnessOverview.attemptAccuracy).toBe(80);
      expect(overview.correctnessOverview.difference).toBe(13.3);

      // Part 7 Engagement verification
      expect(overview.assessmentEngagement.questionsAnswered).toBe(25);
      expect(overview.assessmentEngagement.questionsUnanswered).toBe(5);
      expect(overview.assessmentEngagement.completionRate).toBe(83.3);

      // Part 9 Cognitive Fluency Breakdown verification
      expect(overview.cognitiveFluencyBreakdown.weights).toEqual({
        accuracyWeight: 50,
        speedWeight: 40,
        consistencyWeight: 10,
      });

      // Part 15 Response Pacing verification (Fast <= 5.0s, Slow > 5.0s)
      // 10 Fast (all correct), 15 Slow (10 correct, 5 wrong)
      expect(overview.responsePacing.fastAndAccurate).toBe(40); // 10/25 = 40%
      expect(overview.responsePacing.slowButAccurate).toBe(40); // 10/25 = 40%
      expect(overview.responsePacing.slowAndInaccurate).toBe(20); // 5/25 = 20%
    });
  });

  describe('Student Analytics Scoping for Teachers (Item 10)', () => {
    it('should strictly query attempts for the teacher assigned subjects only', async () => {
      prisma.teacherAssignment.findMany.mockResolvedValue([
        {
          id: 'asg-1',
          classId: 'class-jss1',
          armId: null,
          subjectId: 'sub-comp-sci',
          class: { id: 'class-jss1', name: 'JSS1' },
          arm: null,
          subject: { id: 'sub-comp-sci', name: 'Computer Science' },
        },
      ]);

      (
        prisma as unknown as { student: { findFirst: jest.Mock } }
      ).student.findFirst = jest.fn().mockResolvedValue({
        id: 'student-1',
        userId: 'user-student-1',
        schoolId: 'school-haven',
        classId: 'class-jss1',
        user: {
          firstName: 'Chidera',
          lastName: 'Bello',
          email: 'chidera@spip.local',
        },
        class: { name: 'JSS1' },
        arm: null,
        school: { id: 'school-haven', name: 'Haven High' },
      });

      (
        prisma as unknown as { studentProgressHistory: { findMany: jest.Mock } }
      ).studentProgressHistory = {
        findMany: jest.fn().mockResolvedValue([]),
      };

      prisma.examAttempt.findMany.mockResolvedValue([
        {
          id: 'att-1',
          studentId: 'student-1',
          exam: {
            title: 'FIRST TERM COMPUTER EXAMINATION',
            class: { name: 'JSS1' },
            subject: { name: 'Computer Science' },
            term: { name: 'First Term' },
          },
          cognitiveResult: {
            id: 'cog-1',
            accuracy: 90,
            speedSeconds: 3.5,
            speedScore: 85,
            efficiency: 88,
            fluencyScore: 87.8,
            fluencyLevel: 'EXCEPTIONAL',
            computedAt: new Date(),
          },
          submittedAt: new Date(),
          createdAt: new Date(),
        },
      ]);

      const result = await service.studentAnalytics('student-1', teacher);

      expect(result.student.name).toBe('Chidera Bello');
      expect(result.attempts.length).toBe(1);
      expect(result.attempts[0].exam).toBe('FIRST TERM COMPUTER EXAMINATION');

      const findManyCall = (
        prisma.examAttempt.findMany.mock.calls as Array<
          [{ where?: { exam?: { subjectId?: { in?: string[] } } } }]
        >
      )[0][0];
      expect(findManyCall.where?.exam?.subjectId).toEqual({
        in: ['sub-comp-sci'],
      });
    });
  });
});
