import { Test, TestingModule } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

interface PrismaMock {
  school: { findUnique: jest.Mock };
  class: { findUnique: jest.Mock };
  classArm: { findUnique: jest.Mock };
  academicSession: { findFirst: jest.Mock };
  term: { findFirst: jest.Mock };
  subject: { findFirst: jest.Mock; findMany: jest.Mock };
  exam: { findFirst: jest.Mock };
  student: { findMany: jest.Mock };
  examAttempt: { findMany: jest.Mock };
  cognitiveFluencyConfiguration: { findFirst: jest.Mock };
  teacherAssignment: { findMany: jest.Mock };
}

describe('ReportsService - CFAP Report Calculation & Summary Pipeline', () => {
  let service: ReportsService;
  let prismaMock: PrismaMock;

  const mockActor: AuthenticatedUser = {
    id: 'teacher-1',
    schoolId: 'school-1',
    roleId: 'role-teacher',
    roleCode: RoleCode.TEACHER,
    email: 'teacher@school.com',
    firstName: 'Teacher',
    lastName: 'One',
    username: 'teacher1',
  };

  beforeEach(async () => {
    prismaMock = {
      school: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'school-1',
          name: 'SPIP Model College',
          code: 'SPIP001',
          logoUrl: null,
          address: '123 Education Way',
        }),
      },
      class: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'class-jss1',
          name: 'JSS 1',
        }),
      },
      classArm: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      academicSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'session-2026',
          name: '2026/2027',
        }),
      },
      term: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'term-1',
          name: 'First Term',
        }),
      },
      subject: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'sub-cs',
          name: 'Computer Science',
        }),
        findMany: jest
          .fn()
          .mockResolvedValue([{ id: 'sub-cs', name: 'Computer Science' }]),
      },
      exam: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'exam-1',
          title: 'First Term Computer Examination',
          passMark: 50,
          totalMarks: 60,
          correctScore: 2,
        }),
      },
      student: {
        findMany: jest.fn(),
      },
      examAttempt: {
        findMany: jest.fn(),
      },
      cognitiveFluencyConfiguration: {
        findFirst: jest.fn().mockResolvedValue({
          status: 'ACTIVE',
          accuracyWeight: 0.5,
          speedWeight: 0.3,
          consistencyWeight: 0.2,
          gradingScale: [
            { grade: 'A', minScore: 80, remark: 'Excellent' },
            { grade: 'B', minScore: 70, remark: 'Very Good' },
            { grade: 'C', minScore: 60, remark: 'Credit' },
            { grade: 'D', minScore: 50, remark: 'Pass' },
            { grade: 'E', minScore: 40, remark: 'Fair' },
            { grade: 'F', minScore: 0, remark: 'Fail' },
          ],
        }),
      },
      teacherAssignment: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ classId: 'class-jss1', subjectId: 'sub-cs' }]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
  });

  describe('Case 1: 1 Assessed Student and 3 Unassessed Students', () => {
    it('should compute authoritative 58/60 (96.7%), rank 1st of 1 assessed, and filter unassessed from averages', async () => {
      prismaMock.student.findMany.mockResolvedValue([
        {
          id: 'st-chidera',
          userId: 'user-chidera',
          admissionNumber: 'SPIP/2026/001',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: {
            firstName: 'Chidera',
            lastName: 'Bello',
            admissionNumber: 'SPIP/2026/001',
            username: 'chidera',
          },
        },
        {
          id: 'st-unassessed-1',
          userId: 'user-unassessed-1',
          admissionNumber: 'SPIP/2026/002',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: {
            firstName: 'Ade',
            lastName: 'Ojo',
            admissionNumber: 'SPIP/2026/002',
            username: 'ade',
          },
        },
        {
          id: 'st-unassessed-2',
          userId: 'user-unassessed-2',
          admissionNumber: 'SPIP/2026/003',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: {
            firstName: 'Fatima',
            lastName: 'Ali',
            admissionNumber: 'SPIP/2026/003',
            username: 'fatima',
          },
        },
        {
          id: 'st-unassessed-3',
          userId: 'user-unassessed-3',
          admissionNumber: 'SPIP/2026/004',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: {
            firstName: 'Emeka',
            lastName: 'Okeke',
            admissionNumber: 'SPIP/2026/004',
            username: 'emeka',
          },
        },
      ]);

      const answers = Array.from({ length: 30 }, (_, i) => {
        const isCorrect = i < 29;
        return {
          isAnswered: true,
          isCorrect,
          timedOut: false,
          timeTakenSeconds: 2.4,
          marksAwarded: isCorrect ? 2 : 0,
          speedBonusAwarded: 0,
          question: { id: `q-${i + 1}`, marks: 1, timeLimitSeconds: 10 },
        };
      });

      prismaMock.examAttempt.findMany.mockResolvedValue([
        {
          id: 'att-1',
          studentId: 'st-chidera',
          status: 'COMPLETED',
          exam: {
            id: 'exam-1',
            title: 'First Term Computer Examination',
            passMark: 50,
            totalMarks: 60,
            correctScore: 2,
            durationSeconds: 300,
            perQuestionTimeSeconds: 10,
            subject: { id: 'sub-cs', name: 'Computer Science' },
            class: { id: 'class-jss1', name: 'JSS 1' },
          },
          answers,
        },
      ]);

      const report = await service.generateClassPerformanceReport(
        { classId: 'class-jss1' },
        mockActor,
      );

      expect(report.summary.totalStudentsInClass).toBe(4);
      expect(report.summary.assessedStudentsCount).toBe(1);
      expect(report.summary.averageScorePct).toBe(96.7);
      expect(report.summary.passRatePct).toBe(100.0);
      expect(report.summary.highestScorePct).toBe(96.7);
      expect(report.summary.highestScoreStudentName).toBe('Chidera Bello');
      expect(report.summary.fastestResponseTimeSeconds).toBe(2.4);
      expect(report.summary.fastestStudentName).toBe('Chidera Bello');
      expect(report.summary.highestAccuracyPct).toBe(96.7);
      expect(report.summary.highestAccuracyStudentName).toBe('Chidera Bello');

      const chidera = report.students.find(
        (s) => s.studentId === 'st-chidera',
      )!;
      expect(chidera.isAssessed).toBe(true);
      expect(chidera.rank).toBe(1);
      expect(chidera.totalScoreObtained).toBe(58);
      expect(chidera.totalPossibleScore).toBe(60);
      expect(chidera.percentageScore).toBe(96.7);
      expect(chidera.grade).toBe('A');
      expect(chidera.academicRemark).toBe('Excellent');
      expect(chidera.status).toBe('Pass');

      const unassessed = report.students.filter((s) => !s.isAssessed);
      expect(unassessed.length).toBe(3);
      for (const u of unassessed) {
        expect(u.rank).toBeNull();
        expect(u.totalScoreObtained).toBeNull();
        expect(u.totalPossibleScore).toBeNull();
        expect(u.percentageScore).toBeNull();
        expect(u.accuracyPct).toBeNull();
        expect(u.speedScore).toBeNull();
        expect(u.consistencyPct).toBeNull();
        expect(u.cognitiveFluencyIndex).toBeNull();
        expect(u.grade).toBe('N/A');
        expect(u.academicRemark).toBe('Not Assessed');
        expect(u.status).toBe('Not Assessed');
      }
    });
  });

  describe('Case 2: Zero Assessed Students', () => {
    it('should return null for class averages and pass rates with no division by zero', async () => {
      prismaMock.student.findMany.mockResolvedValue([
        {
          id: 'st-1',
          userId: 'user-1',
          admissionNumber: 'SPIP/001',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: { firstName: 'Student', lastName: 'One', username: 'st1' },
        },
      ]);
      prismaMock.examAttempt.findMany.mockResolvedValue([]);

      const report = await service.generateClassPerformanceReport(
        { classId: 'class-jss1' },
        mockActor,
      );

      expect(report.summary.totalStudentsInClass).toBe(1);
      expect(report.summary.assessedStudentsCount).toBe(0);
      expect(report.summary.averageScorePct).toBeNull();
      expect(report.summary.passRatePct).toBeNull();
      expect(report.summary.highestScorePct).toBeNull();
      expect(report.summary.fastestResponseTimeSeconds).toBeNull();

      expect(report.students[0].isAssessed).toBe(false);
      expect(report.students[0].rank).toBeNull();
      expect(report.students[0].status).toBe('Not Assessed');
    });
  });

  describe('Case 3: All 4 Students Assessed', () => {
    it('should rank 1st to 4th and calculate exact class average', async () => {
      prismaMock.student.findMany.mockResolvedValue([
        {
          id: 'st-1',
          userId: 'user-1',
          admissionNumber: 'SPIP/001',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: { firstName: 'Alice', lastName: 'A', username: 'alice' },
        },
        {
          id: 'st-2',
          userId: 'user-2',
          admissionNumber: 'SPIP/002',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: { firstName: 'Bob', lastName: 'B', username: 'bob' },
        },
        {
          id: 'st-3',
          userId: 'user-3',
          admissionNumber: 'SPIP/003',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: { firstName: 'Charlie', lastName: 'C', username: 'charlie' },
        },
        {
          id: 'st-4',
          userId: 'user-4',
          admissionNumber: 'SPIP/004',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: { firstName: 'David', lastName: 'D', username: 'david' },
        },
      ]);

      const makeAttempt = (
        studentId: string,
        correctCount: number,
        responseTime: number,
      ) => ({
        id: `att-${studentId}`,
        studentId,
        status: 'COMPLETED',
        exam: {
          id: 'exam-1',
          title: 'Math Exam',
          passMark: 50,
          totalMarks: 50,
          correctScore: 1,
          durationSeconds: 300,
          perQuestionTimeSeconds: 10,
          subject: { id: 'sub-cs', name: 'Computer Science' },
          class: { id: 'class-jss1', name: 'JSS 1' },
        },
        answers: Array.from({ length: 50 }, (_, i) => ({
          isAnswered: true,
          isCorrect: i < correctCount,
          timedOut: false,
          timeTakenSeconds: responseTime,
          marksAwarded: i < correctCount ? 1 : 0,
          speedBonusAwarded: 0,
          question: { id: `q-${i + 1}`, marks: 1, timeLimitSeconds: 10 },
        })),
      });

      prismaMock.examAttempt.findMany.mockResolvedValue([
        makeAttempt('st-1', 45, 2.0),
        makeAttempt('st-2', 40, 3.0),
        makeAttempt('st-3', 30, 4.0),
        makeAttempt('st-4', 20, 5.0),
      ]);

      const report = await service.generateClassPerformanceReport(
        { classId: 'class-jss1' },
        mockActor,
      );

      expect(report.summary.totalStudentsInClass).toBe(4);
      expect(report.summary.assessedStudentsCount).toBe(4);
      expect(report.summary.averageScorePct).toBe(67.5);
      expect(report.summary.passRatePct).toBe(75.0);
      expect(report.summary.highestScorePct).toBe(90.0);
      expect(report.summary.highestScoreStudentName).toBe('Alice A');
      expect(report.summary.lowestScorePct).toBe(40.0);
      expect(report.summary.lowestScoreStudentName).toBe('David D');

      expect(report.students[0].studentName).toBe('Alice A');
      expect(report.students[0].rank).toBe(1);
      expect(report.students[0].grade).toBe('A');

      expect(report.students[1].studentName).toBe('Bob B');
      expect(report.students[1].rank).toBe(2);
      expect(report.students[1].grade).toBe('A');

      expect(report.students[2].studentName).toBe('Charlie C');
      expect(report.students[2].rank).toBe(3);
      expect(report.students[2].grade).toBe('C');

      expect(report.students[3].studentName).toBe('David D');
      expect(report.students[3].rank).toBe(4);
      expect(report.students[3].grade).toBe('E');
      expect(report.students[3].status).toBe('Fail');
    });
  });

  describe('Case 5: Multiple Subjects Aggregation', () => {
    it('should aggregate across multiple subjects proportionally: 143/160 -> 89.4%', async () => {
      prismaMock.student.findMany.mockResolvedValue([
        {
          id: 'st-chidera',
          userId: 'user-chidera',
          admissionNumber: 'SPIP/001',
          classId: 'class-jss1',
          class: { name: 'JSS 1' },
          arm: null,
          user: {
            firstName: 'Chidera',
            lastName: 'Bello',
            username: 'chidera',
          },
        },
      ]);

      const mathAnswers = Array.from({ length: 30 }, (_, i) => ({
        isAnswered: true,
        isCorrect: i < 29,
        timedOut: false,
        timeTakenSeconds: 2.0,
        marksAwarded: i < 29 ? 2 : 0,
        speedBonusAwarded: 0,
        question: { id: `qm-${i + 1}`, marks: 1, timeLimitSeconds: 10 },
      }));

      const englishAnswers = Array.from({ length: 50 }, (_, i) => ({
        isAnswered: true,
        isCorrect: i < 40,
        timedOut: false,
        timeTakenSeconds: 3.0,
        marksAwarded: i < 40 ? 1 : 0,
        speedBonusAwarded: 0,
        question: { id: `qe-${i + 1}`, marks: 1, timeLimitSeconds: 10 },
      }));

      const scienceAnswers = Array.from({ length: 50 }, (_, i) => ({
        isAnswered: true,
        isCorrect: i < 45,
        timedOut: false,
        timeTakenSeconds: 2.5,
        marksAwarded: i < 45 ? 1 : 0,
        speedBonusAwarded: 0,
        question: { id: `qs-${i + 1}`, marks: 1, timeLimitSeconds: 10 },
      }));

      prismaMock.examAttempt.findMany.mockResolvedValue([
        {
          id: 'att-math',
          studentId: 'st-chidera',
          status: 'COMPLETED',
          exam: {
            id: 'exam-math',
            title: 'Mathematics Exam',
            passMark: 50,
            totalMarks: 60,
            correctScore: 2,
            durationSeconds: 300,
            perQuestionTimeSeconds: 10,
            subject: { id: 'sub-math', name: 'Mathematics' },
            class: { id: 'class-jss1', name: 'JSS 1' },
          },
          answers: mathAnswers,
        },
        {
          id: 'att-english',
          studentId: 'st-chidera',
          status: 'COMPLETED',
          exam: {
            id: 'exam-english',
            title: 'English Exam',
            passMark: 50,
            totalMarks: 50,
            correctScore: 1,
            durationSeconds: 300,
            perQuestionTimeSeconds: 10,
            subject: { id: 'sub-english', name: 'English' },
            class: { id: 'class-jss1', name: 'JSS 1' },
          },
          answers: englishAnswers,
        },
        {
          id: 'att-science',
          studentId: 'st-chidera',
          status: 'COMPLETED',
          exam: {
            id: 'exam-science',
            title: 'Science Exam',
            passMark: 50,
            totalMarks: 50,
            correctScore: 1,
            durationSeconds: 300,
            perQuestionTimeSeconds: 10,
            subject: { id: 'sub-science', name: 'Basic Science' },
            class: { id: 'class-jss1', name: 'JSS 1' },
          },
          answers: scienceAnswers,
        },
      ]);

      const report = await service.generateClassPerformanceReport(
        { classId: 'class-jss1' },
        mockActor,
      );

      const chidera = report.students[0];
      expect(chidera.totalScoreObtained).toBe(143);
      expect(chidera.totalPossibleScore).toBe(160);
      expect(chidera.percentageScore).toBe(89.4);
      expect(chidera.grade).toBe('A');
      expect(chidera.academicRemark).toBe('Excellent');
      expect(report.summary.averageScorePct).toBe(89.4);
      expect(chidera.allClassSubjects.length).toBeGreaterThan(0);
      const mathSub = chidera.allClassSubjects.find((s) =>
        s.subjectName.includes('Mathematics'),
      );
      if (mathSub) {
        expect(mathSub.isAssessed).toBe(true);
        expect(mathSub.grade).toBe('A');
        expect(mathSub.remark).toBe('Excellent');
      }
    });
  });
});
