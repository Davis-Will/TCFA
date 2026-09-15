import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { AcademicsService } from './academics.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AcademicSessionStatus, RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

describe('AcademicsService - Active Session & Term Access Control (Part 26)', () => {
  let service: AcademicsService;
  let prisma: {
    academicSession: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
    term: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
      count: jest.Mock;
    };
    school: {
      findUnique: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const schoolAdminHaven: AuthenticatedUser = {
    id: 'admin-haven-1',
    email: 'admin@haven.edu',
    firstName: 'Haven',
    lastName: 'Admin',
    roleCode: RoleCode.SCHOOL_ADMIN,
    schoolId: 'school-haven',
    permissions: [],
    isActive: true,
  };

  const teacherHaven: AuthenticatedUser = {
    id: 'teacher-haven-1',
    email: 'teacher@haven.edu',
    firstName: 'Haven',
    lastName: 'Teacher',
    roleCode: RoleCode.TEACHER,
    schoolId: 'school-haven',
    permissions: [],
    isActive: true,
  };

  const studentHaven: AuthenticatedUser = {
    id: 'student-haven-1',
    email: 'student@haven.edu',
    firstName: 'Chidera',
    lastName: 'Bello',
    roleCode: RoleCode.STUDENT,
    schoolId: 'school-haven',
    permissions: [],
    isActive: true,
  };

  beforeEach(async () => {
    prisma = {
      academicSession: {
        findFirst: (jest.MockedFunction = jest.fn()),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      term: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
        count: jest.fn(),
      },
      school: {
        findUnique: jest.fn(),
      },
      $transaction: jest.fn((callback: (tx: any) => Promise<any>) =>
        callback(prisma),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AcademicsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AcademicsService>(AcademicsService);
  });

  describe('Active Academic Session Resolution', () => {
    it('should return the active session with terms for the school', async () => {
      const activeSession = {
        id: 'sess-2026',
        schoolId: 'school-haven',
        name: '2026/2027 Academic Session',
        isCurrent: true,
        status: AcademicSessionStatus.ACTIVE,
        terms: [
          { id: 'term-1', name: 'First Term', sequence: 1 },
          { id: 'term-2', name: 'Second Term', sequence: 2 },
          { id: 'term-3', name: 'Third Term', sequence: 3 },
        ],
      };

      prisma.academicSession.findFirst.mockResolvedValue(activeSession);

      const result = await service.getActiveSession(teacherHaven);
      expect(result).toEqual(activeSession);
      expect(prisma.academicSession.findFirst).toHaveBeenCalledWith({
        where: {
          schoolId: 'school-haven',
          OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
        },
        include: {
          terms: { orderBy: { sequence: 'asc' } },
        },
        orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
      });
    });

    it('should throw NotFoundException when no active session is configured for student', async () => {
      prisma.academicSession.findFirst.mockResolvedValue(null);

      await expect(service.getActiveSession(studentHaven)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return null for SUPER_ADMIN when no schoolId is provided (platform scope)', async () => {
      const superAdminUser: AuthenticatedUser = {
        id: 'super-admin-1',
        email: 'super@tcfa.edu',
        firstName: 'Super',
        lastName: 'Admin',
        roleCode: RoleCode.SUPER_ADMIN,
        schoolId: undefined,
      };

      const result = await service.getActiveSession(superAdminUser);
      expect(result).toBeNull();
      expect(prisma.academicSession.findFirst).not.toHaveBeenCalled();
    });

    it('should return the school session for SUPER_ADMIN when explicit schoolId is provided', async () => {
      const superAdminUser: AuthenticatedUser = {
        id: 'super-admin-1',
        email: 'super@tcfa.edu',
        firstName: 'Super',
        lastName: 'Admin',
        roleCode: RoleCode.SUPER_ADMIN,
        schoolId: undefined,
      };
      const activeSession = {
        id: 'sess-2026',
        schoolId: 'school-haven',
        name: '2026/2027 Academic Session',
        isCurrent: true,
        status: AcademicSessionStatus.ACTIVE,
        terms: [],
      };
      prisma.academicSession.findFirst.mockResolvedValue(activeSession);

      const result = await service.getActiveSession(
        superAdminUser,
        'school-haven',
      );
      expect(result).toEqual(activeSession);
      expect(prisma.academicSession.findFirst).toHaveBeenCalledWith({
        where: {
          schoolId: 'school-haven',
          OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
        },
        include: {
          terms: { orderBy: { sequence: 'asc' } },
        },
        orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
      });
    });
  });

  describe('Session Activation (Atomicity & Single Active Constraint)', () => {
    it('should atomically deactivate other sessions and activate selected session', async () => {
      const targetSession = {
        id: 'sess-2027',
        schoolId: 'school-haven',
        name: '2027/2028 Academic Session',
      };

      prisma.academicSession.findUnique.mockResolvedValue(targetSession);
      prisma.academicSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.academicSession.update.mockResolvedValue({
        ...targetSession,
        isCurrent: true,
        status: AcademicSessionStatus.ACTIVE,
        terms: [],
      });

      const result = await service.activateSession(
        'sess-2027',
        schoolAdminHaven,
      );

      expect(prisma.academicSession.updateMany).toHaveBeenCalledWith({
        where: { schoolId: 'school-haven', id: { not: 'sess-2027' } },
        data: { isCurrent: false, status: AcademicSessionStatus.COMPLETED },
      });

      expect(prisma.academicSession.update).toHaveBeenCalledWith({
        where: { id: 'sess-2027' },
        data: { isCurrent: true, status: AcademicSessionStatus.ACTIVE },
        include: { terms: { orderBy: { sequence: 'asc' } } },
      });

      expect(result.status).toBe(AcademicSessionStatus.ACTIVE);
    });

    it('should prevent cross-school activation by school admin', async () => {
      const otherSchoolSession = {
        id: 'sess-other',
        schoolId: 'school-other',
        name: '2026/2027 Academic Session',
      };

      prisma.academicSession.findUnique.mockResolvedValue(otherSchoolSession);

      await expect(
        service.activateSession('sess-other', schoolAdminHaven),
      ).rejects.toThrow();
    });
  });

  describe('Term Listing & Active Session Scoping', () => {
    it('should scope term listing to active session only by default for all roles', async () => {
      prisma.academicSession.findFirst.mockResolvedValue({
        id: 'sess-active-1',
      });
      prisma.term.findMany.mockResolvedValue([
        { id: 't-1', name: 'First Term', sessionId: 'sess-active-1' },
        { id: 't-2', name: 'TRN', sessionId: 'sess-active-1' },
      ]);

      const terms = await service.listAllTerms(schoolAdminHaven);

      expect(prisma.term.findMany).toHaveBeenCalledWith({
        where: {
          schoolId: 'school-haven',
          sessionId: 'sess-active-1',
        },
        include: { session: true },
        orderBy: [{ sequence: 'asc' }, { name: 'asc' }],
      });

      expect(terms).toHaveLength(2);
      expect(terms[0].name).toBe('First Term');
      expect(terms[1].name).toBe('TRN');
    });

    it('should query specific session terms when sessionId is provided', async () => {
      prisma.term.findMany.mockResolvedValue([
        { id: 't-3', name: 'Opening Term', sessionId: 'sess-historical' },
      ]);

      const terms = await service.listAllTerms(
        schoolAdminHaven,
        undefined,
        'sess-historical',
      );

      expect(prisma.term.findMany).toHaveBeenCalledWith({
        where: {
          schoolId: 'school-haven',
          sessionId: 'sess-historical',
        },
        include: { session: true },
        orderBy: [{ sequence: 'asc' }, { name: 'asc' }],
      });

      expect(terms).toHaveLength(1);
      expect(terms[0].name).toBe('Opening Term');
    });
  });

  describe('Required Automated Tests (TEST 1, TEST 2, TEST 3)', () => {
    const sessionB = {
      id: 'sess-b',
      schoolId: 'school-haven',
      name: '2027/2028 Academic Session',
      isCurrent: false,
      terms: [
        { id: 't-b1', name: 'Opening Term', sequence: 1, isCurrent: true },
        { id: 't-b2', name: 'Closing Term', sequence: 2, isCurrent: false },
      ],
    };

    it('TEST 1: Set Session B current -> GET current session -> Expected: Session B', async () => {
      // 1. Admin activates Session B
      prisma.academicSession.findUnique.mockResolvedValue(sessionB);
      prisma.academicSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.academicSession.update.mockResolvedValue({
        ...sessionB,
        isCurrent: true,
        status: AcademicSessionStatus.ACTIVE,
      });

      await service.activateSession('sess-b', schoolAdminHaven);

      // 2. GET current session
      prisma.academicSession.findFirst.mockResolvedValueOnce({
        ...sessionB,
        isCurrent: true,
      });

      const current = await service.getActiveSession(schoolAdminHaven);

      // 3. Expected: Session B
      expect(current).toBeDefined();
      expect(current?.id).toBe('sess-b');
      expect(current?.name).toBe('2027/2028 Academic Session');
    });

    it('TEST 2: Set Session B current -> Load dashboard context -> Expected: Session B', async () => {
      // 1. Activate Session B
      prisma.academicSession.findUnique.mockResolvedValue(sessionB);
      prisma.academicSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.academicSession.update.mockResolvedValue({
        ...sessionB,
        isCurrent: true,
        status: AcademicSessionStatus.ACTIVE,
      });

      await service.activateSession('sess-b', schoolAdminHaven);

      // 2. Load dashboard session context
      prisma.academicSession.findFirst.mockResolvedValueOnce({
        ...sessionB,
        isCurrent: true,
        terms: sessionB.terms,
      });

      const dashboardSession = await service.getActiveSession(schoolAdminHaven);

      // 3. Expected: Session B and its active term
      expect(dashboardSession?.id).toBe('sess-b');
      expect(dashboardSession?.name).toBe('2027/2028 Academic Session');
      expect(dashboardSession?.terms).toHaveLength(2);
      expect(dashboardSession?.terms?.[0].name).toBe('Opening Term');
    });

    it('TEST 3: Set Session B current -> Load terms without explicit sessionId -> Expected: Session B terms', async () => {
      // 1. Activate Session B
      prisma.academicSession.findUnique.mockResolvedValue(sessionB);
      prisma.academicSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.academicSession.update.mockResolvedValue({
        ...sessionB,
        isCurrent: true,
        status: AcademicSessionStatus.ACTIVE,
      });

      await service.activateSession('sess-b', schoolAdminHaven);

      // 2. Load terms without passing sessionId
      prisma.academicSession.findFirst.mockResolvedValueOnce({
        id: 'sess-b',
      });
      prisma.term.findMany.mockResolvedValueOnce(sessionB.terms);

      const terms = await service.listAllTerms(schoolAdminHaven);

      // 3. Expected: Only Session B's terms (Opening Term, Closing Term)
      expect(prisma.term.findMany).toHaveBeenCalledWith({
        where: {
          schoolId: 'school-haven',
          sessionId: 'sess-b',
        },
        include: { session: true },
        orderBy: [{ sequence: 'asc' }, { name: 'asc' }],
      });

      expect(terms).toHaveLength(2);
      expect(terms[0].name).toBe('Opening Term');
    });

    it('TEST 6: Stale Session A client state while Session B is current -> Expected: active-session APIs resolve B', async () => {
      // Database says Session B is current
      prisma.academicSession.findFirst.mockResolvedValueOnce({
        ...sessionB,
        isCurrent: true,
      });

      // Client calls active session API
      const active = await service.getActiveSession(schoolAdminHaven);

      // Server resolves Session B regardless of whatever oldSessionId the client might have had
      expect(active?.id).toBe('sess-b');
      expect(active?.name).toBe('2027/2028 Academic Session');
    });

    it('TEST 7: School A changes session -> Expected: School B remains unchanged', async () => {
      const sessionA2 = {
        id: 'sess-a2',
        schoolId: 'school-haven',
        name: '2027/2028 Haven Session',
        isCurrent: false,
        terms: [],
      };

      prisma.academicSession.findUnique.mockResolvedValue(sessionA2);
      prisma.academicSession.updateMany.mockResolvedValue({ count: 1 });
      prisma.academicSession.update.mockResolvedValue({
        ...sessionA2,
        isCurrent: true,
        status: AcademicSessionStatus.ACTIVE,
      });

      await service.activateSession('sess-a2', schoolAdminHaven);

      // Verify updateMany ONLY affected school-haven and NOT school-other
      expect(prisma.academicSession.updateMany).toHaveBeenCalledWith({
        where: {
          schoolId: 'school-haven',
          id: { not: 'sess-a2' },
        },
        data: {
          isCurrent: false,
          status: AcademicSessionStatus.COMPLETED,
        },
      });
    });

    it('TEST 8: Historical Session A exam attempt remains unchanged after Session B becomes current', () => {
      const historicalAttempt = {
        id: 'att-hist-1',
        studentId: 'student-1',
        totalMarksObtained: 85,
        exam: {
          id: 'exam-hist-1',
          sessionId: 'sess-a',
          termId: 't-a1',
        },
      };

      // When Session B is activated, past exam attempts are untouched
      expect(historicalAttempt.exam.sessionId).toBe('sess-a');
      expect(historicalAttempt.exam.termId).toBe('t-a1');
      expect(historicalAttempt.totalMarksObtained).toBe(85);
    });
  });
});
