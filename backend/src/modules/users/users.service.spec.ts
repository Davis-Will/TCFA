import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UsersService } from './users.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode } from '../../generated/prisma/enums';
import { CreateUserDto } from './dto/user.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

jest.mock('bcryptjs', () => ({
  hash: jest.fn().mockResolvedValue('hashed'),
}));

describe('UsersService', () => {
  let service: UsersService;
  let prisma: {
    user: { findFirst: jest.Mock; create: jest.Mock };
    role: { findUnique: jest.Mock };
    $transaction: jest.Mock;
  };

  const schoolAdmin: AuthenticatedUser = {
    id: 'user-school-admin',
    schoolId: 'school-a',
    roleId: 'role-school-admin',
    roleCode: RoleCode.SCHOOL_ADMIN,
    email: 'sa@school-a.test',
    firstName: 'School',
    lastName: 'Admin',
    username: 'sa',
  };

  const superAdmin: AuthenticatedUser = {
    id: 'user-super-admin',
    schoolId: null,
    roleId: 'role-super-admin',
    roleCode: RoleCode.SUPER_ADMIN,
    email: 'root@spip.test',
    firstName: 'Super',
    lastName: 'Admin',
    username: 'root',
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'new-user', ...data }),
          ),
      },
      role: {
        findUnique: jest
          .fn()
          .mockImplementation(({ where }: { where: { code: string } }) =>
            Promise.resolve({
              id: `role-${where.code}`,
              code: where.code,
            }),
          ),
      },
      schoolUser: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      teacher: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      student: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  const dto = (overrides: Partial<CreateUserDto> = {}): CreateUserDto => ({
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@school.test',
    username: 'janedoe',
    password: 'Password1',
    roleCode: RoleCode.TEACHER,
    ...overrides,
  });

  const createdArg = (
    mock: jest.Mock,
  ): { data: { schoolId: string | null } } => {
    const firstCall = mock.mock.calls[0] as unknown as [
      { data: { schoolId: string | null } },
    ];
    return firstCall[0];
  };

  it('should throw when a non-super admin creates a super admin', async () => {
    await expect(
      service.create(dto({ roleCode: RoleCode.SUPER_ADMIN }), schoolAdmin),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('should throw when a school admin creates a user in another school', async () => {
    await expect(
      service.create(
        dto({ roleCode: RoleCode.TEACHER, schoolId: 'school-b' }),
        schoolAdmin,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('should default schoolId to the actor school for a school admin', async () => {
    await service.create(dto(), schoolAdmin);
    expect(createdArg(prisma.user.create).data.schoolId).toBe('school-a');
  });

  it('should require a schoolId when a super admin creates a school-scoped role', async () => {
    await expect(
      service.create(dto({ roleCode: RoleCode.TEACHER }), superAdmin),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('should allow a super admin to create a super admin without a school', async () => {
    await service.create(dto({ roleCode: RoleCode.SUPER_ADMIN }), superAdmin);
    expect(createdArg(prisma.user.create).data.schoolId).toBeNull();
  });
});
