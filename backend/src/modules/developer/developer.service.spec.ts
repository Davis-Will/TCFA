import { Test, TestingModule } from '@nestjs/testing';
import { DeveloperService } from './developer.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

describe('DeveloperService', () => {
  let service: DeveloperService;
  let prisma: any;

  const mockUser: AuthenticatedUser = {
    id: 'user_admin_1',
    email: 'admin@school.com',
    roleCode: RoleCode.SCHOOL_ADMIN,
    schoolId: 'school_1',
  };

  beforeEach(async () => {
    prisma = {
      school: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'school_1', name: 'Test School' }),
      },
      apiKey: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'key_1',
            ...data,
            createdAt: new Date(),
          }),
        ),
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({ id: 'key_1', isActive: false }),
      },
      cognitiveFluencyConfiguration: {
        findFirst: jest.fn().mockResolvedValue({
          gradingScale: [
            { grade: 'A', minScore: 80, remark: 'Distinction' },
            { grade: 'B', minScore: 70, remark: 'Credit' },
            { grade: 'F', minScore: 0, remark: 'Fail' },
          ],
        }),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'student_1',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@student.com',
          schoolId: 'school_1',
          student: {
            admissionNumber: 'ADM-001',
            class: { name: 'JSS1' },
            arm: { name: 'A' },
          },
        }),
      },
      examAttempt: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      studentAnswer: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      exam: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'exam_1', ...data }),
          ),
        update: jest.fn().mockResolvedValue({ id: 'exam_1' }),
      },
      question: {
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      subject: {
        findFirst: jest.fn().mockResolvedValue({ id: 'sub_1', name: 'Math' }),
      },
      class: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'class_1',
          name: 'JSS1',
          schoolId: 'school_1',
          students: [],
        }),
      },
      term: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'term_1', sessionId: 'session_1' }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeveloperService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<DeveloperService>(DeveloperService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createApiKey', () => {
    it('should generate a hashed key and return plaintext once', async () => {
      const result = await service.createApiKey(
        {
          name: 'Testing Key',
          scopes: ['read:students', 'read:exams'],
          expiresInDays: 30,
        },
        mockUser,
      );

      expect(result).toBeDefined();
      expect(result.id).toBe('key_1');
      expect(result.secretKey).toMatch(/^tcfa_live_/);
      expect(result.keyPrefix).toMatch(/^tcfa_live_/);
      expect(result.scopes).toEqual(['read:students', 'read:exams']);
      expect(prisma.apiKey.create).toHaveBeenCalled();
    });
  });

  describe('getStudentTimeline', () => {
    it('should retrieve student timeline', async () => {
      const result = await service.getStudentTimeline('student_1', mockUser);
      expect(result).toBeDefined();
      expect(result.student.id).toBe('student_1');
      expect(result.timeline).toEqual([]);
    });
  });
});
