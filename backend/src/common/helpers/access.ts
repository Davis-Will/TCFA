import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../types/authenticated-user.interface';
import type { PrismaService } from '../../prisma/prisma.service';

/**
 * Resolves the schoolId a user may operate within.
 * Super admins have no implicit school scope (null = all schools).
 */
export function schoolScopeOf(actor: AuthenticatedUser): string | null {
  return actor.roleCode === RoleCode.SUPER_ADMIN ? null : actor.schoolId;
}

/** Returns actor.schoolId or fallbackSchoolId for super admins, throws if non-super-admin has no school. */
export function requireSchoolScope(
  actor: AuthenticatedUser,
  fallbackSchoolId?: string,
): string {
  if (actor.roleCode === RoleCode.SUPER_ADMIN) {
    if (fallbackSchoolId) return fallbackSchoolId;
    if (actor.schoolId) return actor.schoolId;
    throw new BadRequestException(
      'A schoolId is required for this action when acting as Super Admin',
    );
  }
  if (!actor.schoolId) {
    throw new ForbiddenException('You are not assigned to a school');
  }
  return actor.schoolId;
}

/** Throws NotFound if the entity does not belong to the actor's school (bypassed for SUPER_ADMIN). */
export function assertSameSchool(
  actor: AuthenticatedUser,
  entitySchoolId: string | null,
  label = 'record',
): void {
  if (actor.roleCode === RoleCode.SUPER_ADMIN) return;
  if (!actor.schoolId || actor.schoolId !== entitySchoolId) {
    throw new NotFoundException(`${label} not found`);
  }
}

export interface TeacherScope {
  subjectIds: string[];
  classIds: string[];
  classArmIds: string[];
}

export interface FormTeacherScope {
  classIds: string[];
  classArmIds: string[];
}

const TEACHER_ROLES: RoleCode[] = [RoleCode.TEACHER];

/**
 * Resolves the classes/arms a form teacher is assigned to coordinate.
 */
export async function resolveFormTeacherScope(
  prisma: PrismaService,
  actor: AuthenticatedUser,
): Promise<FormTeacherScope | null> {
  if (actor.roleCode !== RoleCode.FORM_TEACHER || !actor.schoolId) {
    return null;
  }

  const [classes, arms] = await Promise.all([
    prisma.class.findMany({
      where: {
        formTeacherId: actor.id,
        schoolId: actor.schoolId,
        isActive: true,
      },
      select: { id: true },
    }),
    prisma.classArm.findMany({
      where: { classTeacherId: actor.id, isActive: true },
      select: { id: true, classId: true },
    }),
  ]);

  const classIds = [
    ...new Set([...classes.map((c) => c.id), ...arms.map((a) => a.classId)]),
  ];
  const classArmIds = [...new Set(arms.map((a) => a.id))];

  return { classIds, classArmIds };
}

/**
 * Resolves the subjects/classes/arms a teacher is assigned to teach.
 * Returns null for non-teacher roles or teachers without a school.
 */
export async function resolveTeacherScope(
  prisma: PrismaService,
  actor: AuthenticatedUser,
): Promise<TeacherScope | null> {
  if (!TEACHER_ROLES.includes(actor.roleCode) || !actor.schoolId) {
    return null;
  }

  const assignments = await prisma.teacherAssignment.findMany({
    where: { teacherId: actor.id, isActive: true },
    select: { subjectId: true, classId: true, armId: true },
  });

  return {
    subjectIds: [...new Set(assignments.map((a) => a.subjectId))],
    classIds: [...new Set(assignments.map((a) => a.classId))],
    classArmIds: [
      ...new Set(
        assignments
          .map((a) => a.armId)
          .filter((id): id is string => Boolean(id)),
      ),
    ],
  };
}

/**
 * Resolves a Prisma `where` filter fragment that limits queries to the
 * records a user may access:
 * - SUPER_ADMIN: no restriction (null)
 * - school staff: schoolId = actor.schoolId
 * - TEACHER: schoolId + subject/class from their assignments
 * - FORM_TEACHER: schoolId + classes from their form teacher assignment
 */
export async function resolveAccessFilter(
  prisma: PrismaService,
  actor: AuthenticatedUser,
): Promise<Record<string, unknown> | null> {
  if (actor.roleCode === RoleCode.SUPER_ADMIN) {
    return null;
  }
  if (!actor.schoolId) {
    throw new ForbiddenException('You are not assigned to a school');
  }

  const base: Record<string, unknown> = { schoolId: actor.schoolId };

  if (actor.roleCode === RoleCode.TEACHER) {
    const scope = await resolveTeacherScope(prisma, actor);
    if (scope) {
      base['subjectId'] = { in: scope.subjectIds };
      base['classId'] = { in: scope.classIds };
    } else {
      base['subjectId'] = { in: [] };
      base['classId'] = { in: [] };
    }
  } else if (actor.roleCode === RoleCode.FORM_TEACHER) {
    const scope = await resolveFormTeacherScope(prisma, actor);
    if (scope) {
      base['classId'] = { in: scope.classIds };
    } else {
      base['classId'] = { in: [] };
    }
  }

  return base;
}

/**
 * Resolves the schoolId a create action must target.
 * - SUPER_ADMIN: must supply the target schoolId explicitly.
 * - Everyone else: always bound to their own school.
 */
export async function resolveSchoolId(
  prisma: PrismaService,
  actor: AuthenticatedUser,
  dtoSchoolId?: string,
): Promise<string> {
  if (actor.roleCode !== RoleCode.SUPER_ADMIN) {
    return requireSchoolScope(actor);
  }
  if (!dtoSchoolId) {
    throw new BadRequestException(
      'A schoolId is required when creating on behalf of a school',
    );
  }
  const school = await prisma.school.findUnique({
    where: { id: dtoSchoolId },
    select: { id: true },
  });
  if (!school) {
    throw new NotFoundException('School not found');
  }
  return dtoSchoolId;
}

/**
 * Throws unless the actor may access the given exam:
 * - super admins always pass
 * - school staff must belong to the exam's school
 * - teachers must own the exam OR be assigned to its class/arm/subject
 * - students must belong to the exam's school and assigned class/arm
 */
export async function assertExamAccess(
  prisma: PrismaService,
  exam: {
    schoolId: string;
    teacherId: string;
    subjectId: string;
    classId: string;
    armId: string | null;
  },
  actor: AuthenticatedUser,
): Promise<void> {
  if (actor.roleCode === RoleCode.SUPER_ADMIN) return;
  if (!actor.schoolId || actor.schoolId !== exam.schoolId) {
    throw new NotFoundException('Exam not found');
  }
  if (actor.roleCode === RoleCode.SCHOOL_ADMIN) return;
  if (actor.roleCode === RoleCode.FORM_TEACHER) {
    const scope = await resolveFormTeacherScope(prisma, actor);
    if (!scope || !scope.classIds.includes(exam.classId)) {
      throw new ForbiddenException(
        'You do not have access to exams for this class',
      );
    }
    return;
  }
  if (actor.roleCode === RoleCode.TEACHER) {
    const scope = await resolveTeacherScope(prisma, actor);
    if (!scope || !scope.subjectIds.includes(exam.subjectId)) {
      throw new ForbiddenException(
        'You do not have access to exams in this subject',
      );
    }
    return;
  }
  if (actor.roleCode === RoleCode.STUDENT) {
    const student = await prisma.student.findUnique({
      where: { userId: actor.id },
      select: { classId: true, armId: true },
    });
    if (!student || student.classId !== exam.classId) {
      throw new NotFoundException('Exam not found');
    }
    if (exam.armId && student.armId !== exam.armId) {
      throw new NotFoundException('Exam not found');
    }
    return;
  }
  throw new ForbiddenException('You do not have access to this exam');
}

/**
 * Asserts that the actor may access student personal records (profile, analytics, results, history).
 * - SUPER_ADMIN: unrestricted access
 * - SCHOOL_ADMIN: access within assigned school
 * - FORM_TEACHER: access within assigned class
 * - TEACHER: access within assigned classes
 * - STUDENT: access ONLY to their own record
 */
export async function assertStudentAccess(
  prisma: PrismaService,
  targetStudentIdOrUserId: string,
  actor: AuthenticatedUser,
): Promise<void> {
  if (actor.roleCode === RoleCode.SUPER_ADMIN) return;

  const student = await prisma.student.findFirst({
    where: {
      OR: [
        { id: targetStudentIdOrUserId },
        { userId: targetStudentIdOrUserId },
      ],
    },
    select: {
      id: true,
      userId: true,
      schoolId: true,
      classId: true,
      armId: true,
    },
  });

  if (!student) {
    throw new NotFoundException('Student record not found');
  }

  if (actor.roleCode === RoleCode.SCHOOL_ADMIN) {
    if (!actor.schoolId || actor.schoolId !== student.schoolId) {
      throw new NotFoundException('Student record not found');
    }
    return;
  }

  if (actor.roleCode === RoleCode.FORM_TEACHER) {
    if (!actor.schoolId || actor.schoolId !== student.schoolId) {
      throw new NotFoundException('Student record not found');
    }
    const scope = await resolveFormTeacherScope(prisma, actor);
    if (!scope || !scope.classIds.includes(student.classId)) {
      throw new NotFoundException('Student record not found');
    }
    return;
  }

  if (actor.roleCode === RoleCode.TEACHER) {
    if (!actor.schoolId || actor.schoolId !== student.schoolId) {
      throw new NotFoundException('Student record not found');
    }
    const scope = await resolveTeacherScope(prisma, actor);
    if (!scope || !scope.classIds.includes(student.classId)) {
      throw new NotFoundException('Student record not found');
    }
    return;
  }

  if (actor.roleCode === RoleCode.STUDENT) {
    if (actor.id !== student.userId && actor.id !== student.id) {
      throw new ForbiddenException(
        'You may only access your own student records',
      );
    }
    return;
  }

  throw new ForbiddenException('Insufficient permissions');
}
