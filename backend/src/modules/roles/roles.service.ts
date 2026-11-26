import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RoleCode } from '../../generated/prisma/enums';

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  [RoleCode.SUPER_ADMIN]: [
    'system:manage',
    'school:manage',
    'user:manage',
    'role:manage',
    'settings:manage',
    'audit:read',
    'analytics:read',
    'report:generate',
  ],
  [RoleCode.SCHOOL_ADMIN]: [
    'school:manage',
    'user:manage',
    'settings:manage',
    'audit:read',
    'analytics:read',
    'report:generate',
    'session:manage',
    'class:manage',
    'subject:manage',
    'teacher:manage',
    'student:manage',
    'exam:manage',
  ],
  [RoleCode.FORM_TEACHER]: [
    'attendance:manage',
    'ratings:manage',
    'remarks:manage',
    'report:generate',
    'student:read',
    'analytics:read',
    'broadsheet:read',
    'class:read',
    'result:read',
  ],
  [RoleCode.TEACHER]: [
    'exam:manage',
    'question:manage',
    'analytics:read',
    'report:generate',
    'student:read',
    'result:read',
  ],
  [RoleCode.STUDENT]: ['exam:take', 'result:read', 'analytics:self'],
};

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureDefaultRoles() {
    for (const code of Object.values(RoleCode)) {
      await this.prisma.role.upsert({
        where: { code },
        create: {
          code,
          name: this.roleDisplayName(code),
          permissions: DEFAULT_ROLE_PERMISSIONS[code],
          isSystem: true,
          isActive: true,
        },
        update: {
          name: this.roleDisplayName(code),
          permissions: DEFAULT_ROLE_PERMISSIONS[code],
        },
      });
    }
  }

  async findAll() {
    return this.prisma.role.findMany({
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        permissions: true,
        isSystem: true,
        isActive: true,
      },
    });
  }

  async updatePermissions(
    roleId: string,
    permissions: string[],
  ): Promise<Record<string, unknown>> {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) {
      return {};
    }
    if (role.isSystem) {
      const base = DEFAULT_ROLE_PERMISSIONS[role.code] ?? [];
      const merged = [...new Set([...base, ...permissions])];
      return this.prisma.role.update({
        where: { id: roleId },
        data: { permissions: merged },
        select: { id: true, code: true, permissions: true },
      });
    }
    return this.prisma.role.update({
      where: { id: roleId },
      data: { permissions },
      select: { id: true, code: true, permissions: true },
    });
  }

  private roleDisplayName(code: RoleCode): string {
    switch (code) {
      case RoleCode.SUPER_ADMIN:
        return 'Super Administrator';
      case RoleCode.SCHOOL_ADMIN:
        return 'School Administrator';
      case RoleCode.FORM_TEACHER:
        return 'Form Teacher';
      case RoleCode.TEACHER:
        return 'Teacher';
      case RoleCode.STUDENT:
        return 'Student';
    }
  }
}
