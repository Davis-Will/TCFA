import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { FluencyConfigService } from './fluency-config.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RoleCode, FluencyConfigStatus } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

interface PrismaMock {
  cognitiveFluencyConfiguration: {
    findFirst: jest.Mock;
    findMany: jest.Mock;
    findUnique: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  user: {
    findFirst: jest.Mock;
  };
}

describe('FluencyConfigService', () => {
  let service: FluencyConfigService;
  let prisma: PrismaMock;
  let auditService: { record: jest.Mock };

  const superAdmin: AuthenticatedUser = {
    id: 'user-super-admin',
    schoolId: null,
    roleId: 'role-super',
    roleCode: RoleCode.SUPER_ADMIN,
    email: 'admin@spip.edu',
    firstName: 'Super',
    lastName: 'Admin',
    username: 'admin',
  };

  const teacherUser: AuthenticatedUser = {
    id: 'user-teacher',
    schoolId: 'school-1',
    roleId: 'role-teacher',
    roleCode: RoleCode.TEACHER,
    email: 'teacher@spip.edu',
    firstName: 'John',
    lastName: 'Teacher',
    username: 'teacher',
  };

  beforeEach(async () => {
    prisma = {
      cognitiveFluencyConfiguration: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
        create: jest
          .fn()
          .mockImplementation(({ data }: { data: Record<string, unknown> }) =>
            Promise.resolve({ id: 'config-1', ...data }),
          ),
        update: jest
          .fn()
          .mockImplementation(
            ({
              where,
              data,
            }: {
              where: { id: string };
              data: Record<string, unknown>;
            }) => Promise.resolve({ id: where.id, ...data }),
          ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: {
        findFirst: jest.fn(),
      },
    };

    auditService = {
      record: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FluencyConfigService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<FluencyConfigService>(FluencyConfigService);
  });

  it('should accept a valid 100% total weight configuration (50/40/10)', async () => {
    const dto = {
      accuracyWeight: 50,
      speedWeight: 40,
      consistencyWeight: 10,
    };

    const result = await service.createDraftConfig(dto, superAdmin);
    expect(result).toBeDefined();
    expect(result.accuracyWeight).toBe(50);
    expect(result.speedWeight).toBe(40);
    expect(result.consistencyWeight).toBe(10);
    expect(result.completionWeight).toBe(0);
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATED_FLUENCY_CONFIGURATION' }),
    );
  });

  it('should accept a valid dynamic configuration (60/30/10)', async () => {
    const dto = {
      accuracyWeight: 60,
      speedWeight: 30,
      consistencyWeight: 10,
    };

    const result = await service.createDraftConfig(dto, superAdmin);
    expect(result).toBeDefined();
    expect(result.accuracyWeight).toBe(60);
    expect(result.speedWeight).toBe(30);
    expect(result.consistencyWeight).toBe(10);
  });

  it('should reject a 90% total weight configuration', async () => {
    const dto = {
      accuracyWeight: 50,
      speedWeight: 30,
      consistencyWeight: 10,
    };

    await expect(service.createDraftConfig(dto, superAdmin)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('should reject a 110% total weight configuration', async () => {
    const dto = {
      accuracyWeight: 50,
      speedWeight: 40,
      consistencyWeight: 20,
    };

    await expect(service.createDraftConfig(dto, superAdmin)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('should reject negative weights', async () => {
    const dto = {
      accuracyWeight: -10,
      speedWeight: 80,
      consistencyWeight: 30,
    };

    await expect(service.createDraftConfig(dto, superAdmin)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('should prevent non-admin users from creating configuration drafts', async () => {
    const dto = {
      accuracyWeight: 50,
      speedWeight: 40,
      consistencyWeight: 10,
    };

    await expect(service.createDraftConfig(dto, teacherUser)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should accurately simulate component contributions: (80*0.50 + 75*0.40 + 85*0.10) = 78.5 CFI', () => {
    const sim = service.simulate({
      accuracyWeight: 50,
      speedWeight: 40,
      consistencyWeight: 10,
      accuracy: 80,
      speedScore: 75,
      consistency: 85,
    });

    expect(sim.isValid).toBe(true);
    expect(sim.contributions.accuracyContrib).toBe(40.0);
    expect(sim.contributions.speedContrib).toBe(30.0);
    expect(sim.contributions.consistencyContrib).toBe(8.5);
    expect(sim.finalFluencyIndex).toBe(78.5);
  });

  it('should verify that Completion Rate does not contribute to CFI', () => {
    const simA = service.simulate({
      accuracyWeight: 50,
      speedWeight: 40,
      consistencyWeight: 10,
      accuracy: 80,
      speedScore: 75,
      consistency: 85,
      completionRate: 10,
    });

    const simB = service.simulate({
      accuracyWeight: 50,
      speedWeight: 40,
      consistencyWeight: 10,
      accuracy: 80,
      speedScore: 75,
      consistency: 85,
      completionRate: 100,
    });

    expect(simA.finalFluencyIndex).toBe(78.5);
    expect(simB.finalFluencyIndex).toBe(78.5);
    expect(simA.finalFluencyIndex).toEqual(simB.finalFluencyIndex);
  });

  it('should activate a draft configuration and archive previous active versions', async () => {
    prisma.cognitiveFluencyConfiguration.findUnique.mockResolvedValue({
      id: 'config-draft',
      scope: 'GLOBAL',
      status: FluencyConfigStatus.DRAFT,
    });

    const activated = await service.activateConfig('config-draft', superAdmin);
    const updateCall = (
      prisma.cognitiveFluencyConfiguration.updateMany.mock.calls[0] as [
        { where: Record<string, unknown>; data: Record<string, unknown> },
      ]
    )[0];
    expect(updateCall.where).toEqual({
      scope: 'GLOBAL',
      schoolId: undefined,
      status: FluencyConfigStatus.ACTIVE,
    });
    expect(updateCall.data.status).toBe(FluencyConfigStatus.ARCHIVED);
    expect(updateCall.data.archivedAt).toBeInstanceOf(Date);
    expect(activated).toBeDefined();
  });
});
