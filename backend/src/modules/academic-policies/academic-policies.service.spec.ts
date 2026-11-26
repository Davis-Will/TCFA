import { Test, TestingModule } from '@nestjs/testing';
import { AcademicPoliciesService } from './academic-policies.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AssessmentType,
  ReportIntelligenceMode,
  RoleCode,
  TcfaDetailLevel,
} from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

describe('AcademicPoliciesService', () => {
  let service: AcademicPoliciesService;
  let prisma: {
    academicGradingPolicy: {
      findUnique: jest.Mock;
      upsert: jest.Mock;
    };
    reportConfiguration: {
      findUnique: jest.Mock;
      upsert: jest.Mock;
    };
    user: {
      findUnique: jest.Mock;
    };
    student: {
      findMany: jest.Mock;
    };
    academicSession: {
      findUnique: jest.Mock;
    };
    term: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
    };
    subject: {
      findMany: jest.Mock;
    };
    class: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
    };
    classArm: {
      findUnique: jest.Mock;
    };
    exam: {
      findMany: jest.Mock;
    };
  };

  const schoolAdmin: AuthenticatedUser = {
    id: 'admin-1',
    email: 'admin@haven.edu',
    firstName: 'Haven',
    lastName: 'Admin',
    roleCode: RoleCode.SCHOOL_ADMIN,
    schoolId: 'school-1',
    permissions: [],
    isActive: true,
  };

  beforeEach(async () => {
    prisma = {
      academicGradingPolicy: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      reportConfiguration: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
      },
      student: {
        findMany: jest.fn(),
      },
      academicSession: {
        findUnique: jest.fn(),
      },
      term: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      subject: {
        findMany: jest.fn(),
      },
      class: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'class-1',
          name: 'JSS 1',
          formTeacher: { firstName: 'Jane', lastName: 'Coordinator' },
        }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      classArm: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      exam: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AcademicPoliciesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AcademicPoliciesService>(AcademicPoliciesService);
  });

  describe('getGradingPolicy', () => {
    it('should return policy from DB if present', async () => {
      prisma.academicGradingPolicy.findUnique.mockResolvedValue({
        id: 'pol-1',
        schoolId: 'school-1',
        caWeight: 40,
        examWeight: 60,
        passMark: 50,
        gradeBands: [],
      });

      const res = await service.getGradingPolicy('school-1', schoolAdmin);
      expect(res.caWeight).toBe(40);
      expect(res.examWeight).toBe(60);
    });

    it('should return sensible defaults if not found in DB', async () => {
      prisma.academicGradingPolicy.findUnique.mockResolvedValue(null);

      const res = await service.getGradingPolicy('school-1', schoolAdmin);
      expect(res.caWeight).toBe(30);
      expect(res.examWeight).toBe(70);
    });
  });

  describe('generateStudentReportCard', () => {
    it('should calculate subject results with weighted CA and exam scores', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'student-1',
        firstName: 'Jane',
        lastName: 'Doe',
        gender: 'FEMALE',
        student: {
          id: 'st-1',
          classId: 'class-1',
          admissionNumber: 'HAV-001',
          class: { id: 'class-1', name: 'SS 2' },
          arm: { id: 'arm-1', name: 'A' },
          school: {
            id: 'school-1',
            name: 'Haven Academy',
            code: 'HAV',
            address: '123 Education Way',
            phone: '123456',
            email: 'info@haven.edu',
            logoUrl: null,
            motto: 'Knowledge is Power',
          },
        },
      });

      prisma.academicSession.findUnique.mockResolvedValue({
        id: 'sess-1',
        name: '2026/2027',
      });
      prisma.term.findUnique.mockResolvedValue({
        id: 'term-1',
        name: 'First Term',
      });
      prisma.term.findMany.mockResolvedValue([
        { id: 'term-1', name: 'First Term', sequence: 1 },
      ]);
      prisma.student.findMany.mockResolvedValue([
        {
          id: 'st-1',
          classId: 'class-1',
          user: { id: 'student-1', firstName: 'Jane', lastName: 'Doe' },
        },
      ]);

      prisma.academicGradingPolicy.findUnique.mockResolvedValue({
        caWeight: 30,
        examWeight: 70,
        passMark: 50,
        gradeBands: [
          { from: 70, to: 100, grade: 'A', remark: 'Excellent' },
          { from: 0, to: 69, grade: 'F', remark: 'Fail' },
        ],
      });

      prisma.reportConfiguration.findUnique.mockResolvedValue({
        intelligenceMode: ReportIntelligenceMode.STANDARD,
        tcfaDetailLevel: TcfaDetailLevel.NONE,
        showClassPosition: true,
        showSubjectPosition: true,
        showPassportPhoto: true,
        autoComments: [],
      });

      prisma.subject.findMany.mockResolvedValue([
        { id: 'sub-1', name: 'Mathematics' },
      ]);

      prisma.exam.findMany.mockResolvedValue([
        {
          id: 'exam-ca-1',
          subjectId: 'sub-1',
          assessmentType: AssessmentType.TEST,
          totalMarks: 20,
          attempts: [
            {
              studentId: 'student-1',
              totalMarksObtained: 18,
            },
          ],
        },
        {
          id: 'exam-terminal-1',
          subjectId: 'sub-1',
          assessmentType: AssessmentType.EXAMINATION,
          totalMarks: 100,
          attempts: [
            {
              studentId: 'student-1',
              totalMarksObtained: 85,
            },
          ],
        },
      ]);

      const report = await service.generateStudentReportCard(
        { studentId: 'student-1', sessionId: 'sess-1', termId: 'term-1' },
        schoolAdmin,
      );

      expect(report.student.name).toBe('JANE DOE');
      expect(report.subjectResults).toHaveLength(1);
      expect(report.subjectResults[0].subjectName).toBe('Mathematics');
      expect(report.subjectResults[0].columns).toBeDefined();
      expect(report.subjectResults[0].totalScore).toBeGreaterThan(0);
      expect(report.subjectResults[0].grade).toBeDefined();
      expect(report.summary.status).toBe('PASSED');
    });
  });
});
