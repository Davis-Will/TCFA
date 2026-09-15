import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { InsightType, RoleCode } from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  schoolScopeOf,
  assertSameSchool,
  assertExamAccess,
  assertStudentAccess,
  resolveTeacherScope,
} from '../../common/helpers/access';
import { interpretExamMetrics } from '../../common/helpers/interpretation';

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    type: InsightType | undefined,
    entityId: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const scope = schoolScopeOf(actor);
    const where: Record<string, unknown> = {};

    if (scope !== null) where.schoolId = scope;
    if (type) where.type = type;
    if (entityId) {
      if (type === InsightType.SCHOOL) {
        where.schoolId = scope !== null ? scope : entityId;
      } else if (type === InsightType.STUDENT) where.studentId = entityId;
      else if (type === InsightType.EXAM) where.examId = entityId;
      else if (type === InsightType.CLASS) where.classId = entityId;
    }

    if (actor.roleCode === RoleCode.TEACHER) {
      const teacherScope = await resolveTeacherScope(this.prisma, actor);
      const classIds = teacherScope?.classIds ?? [];
      const subjectIds = teacherScope?.subjectIds ?? [];
      const students = await this.prisma.student.findMany({
        where: { classId: { in: classIds } },
        select: { userId: true },
      });
      where.OR = [
        { studentId: { in: students.map((s) => s.userId) } },
        { classId: { in: classIds } },
        { exam: { subjectId: { in: subjectIds } } },
      ];
    } else if (actor.roleCode === RoleCode.STUDENT) {
      where.studentId = actor.id;
    }

    return this.prisma.aiInsight.findMany({
      where,
      orderBy: { generatedAt: 'desc' },
      include: {
        student: { select: { firstName: true, lastName: true } },
        exam: { select: { title: true } },
        class: { select: { name: true } },
      },
    });
  }

  async studentInsights(studentId: string, actor: AuthenticatedUser) {
    await assertStudentAccess(this.prisma, studentId, actor);

    let teacherSubjectIds: string[] | null = null;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      teacherSubjectIds = scope?.subjectIds ?? [];
    }

    const insights = await this.prisma.aiInsight.findMany({
      where: {
        studentId,
        type: InsightType.STUDENT,
        ...(teacherSubjectIds !== null
          ? { exam: { subjectId: { in: teacherSubjectIds } } }
          : {}),
      },
      orderBy: { generatedAt: 'desc' },
      include: {
        exam: { select: { title: true, subject: { select: { name: true } } } },
      },
    });

    const latestAttempt = await this.prisma.examAttempt.findFirst({
      where: {
        studentId,
        status: 'COMPLETED',
        ...(teacherSubjectIds !== null
          ? { exam: { subjectId: { in: teacherSubjectIds } } }
          : {}),
      },
      include: {
        cognitiveResult: true,
        exam: { select: { title: true, subject: { select: { name: true } } } },
      },
      orderBy: { submittedAt: 'desc' },
    });

    let latestInsight = null;
    if (latestAttempt?.cognitiveResult) {
      latestInsight = this.buildInsight(
        latestAttempt.studentId,
        latestAttempt.examId,
        latestAttempt.cognitiveResult,
      );
    }

    return { insights, latestInsight };
  }

  async examInsights(examId: string, actor: AuthenticatedUser) {
    const exam = await this.prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) throw new NotFoundException('Exam not found');
    assertSameSchool(actor, exam.schoolId, 'Exam insights');
    await assertExamAccess(this.prisma, exam, actor);

    const insights = await this.prisma.aiInsight.findMany({
      where: { examId, type: InsightType.EXAM },
      orderBy: { generatedAt: 'desc' },
      include: { student: { select: { firstName: true, lastName: true } } },
    });

    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        student: { select: { firstName: true, lastName: true } },
      },
    });

    const completed = attempts
      .filter((a) => a.cognitiveResult)
      .map((a) => ({
        cognitiveResult: {
          accuracy: a.cognitiveResult!.accuracy,
          speedScore: a.cognitiveResult!.speedScore,
          consistency: a.cognitiveResult!.consistency,
          efficiency: a.cognitiveResult!.efficiency,
          fluencyScore: a.cognitiveResult!.fluencyScore,
          fluencyLevel: a.cognitiveResult!.fluencyLevel,
        },
        student: a.student,
      }));
    const classInsight = completed.length
      ? this.buildClassInsight(completed)
      : null;

    return { insights, classInsight, attempts: completed.length };
  }

  private buildInsight(
    studentId: string,
    examId: string,
    cognitiveResult: {
      accuracy: number;
      speedScore: number;
      consistency: number;
      efficiency: number;
      fluencyScore: number;
      fluencyLevel: string;
    },
  ) {
    const interpretation = interpretExamMetrics({
      accuracy: cognitiveResult.accuracy,
      speedScore: cognitiveResult.speedScore,
      consistency: cognitiveResult.consistency,
    });

    return {
      studentId,
      examId,
      type: InsightType.STUDENT,
      title: interpretation.title,
      content: interpretation.content,
      recommendations: interpretation.recommendations,
      metrics: {
        accuracy: cognitiveResult.accuracy,
        speedScore: cognitiveResult.speedScore,
        consistency: cognitiveResult.consistency,
        efficiency: cognitiveResult.efficiency,
        fluencyScore: cognitiveResult.fluencyScore,
        fluencyLevel: cognitiveResult.fluencyLevel,
      },
    };
  }

  private buildClassInsight(
    attempts: {
      cognitiveResult: {
        accuracy: number;
        speedScore: number;
        consistency: number;
        efficiency: number;
        fluencyScore: number;
        fluencyLevel: string;
      };
      student: { firstName: string; lastName: string };
    }[],
  ) {
    const avgAccuracy =
      attempts.reduce((s, a) => s + a.cognitiveResult.accuracy, 0) /
      attempts.length;
    const avgSpeed =
      attempts.reduce((s, a) => s + a.cognitiveResult.speedScore, 0) /
      attempts.length;
    const avgConsistency =
      attempts.reduce((s, a) => s + a.cognitiveResult.consistency, 0) /
      attempts.length;
    const avgEfficiency =
      attempts.reduce((s, a) => s + a.cognitiveResult.efficiency, 0) /
      attempts.length;

    const interpretation = interpretExamMetrics({
      accuracy: avgAccuracy,
      speedScore: avgSpeed,
      consistency: avgConsistency,
    });

    return {
      type: InsightType.CLASS,
      title: interpretation.title,
      content: interpretation.content,
      recommendations: interpretation.recommendations,
      metrics: {
        avgAccuracy: Math.round(avgAccuracy * 10) / 10,
        avgSpeedScore: Math.round(avgSpeed * 10) / 10,
        avgConsistency: Math.round(avgConsistency * 10) / 10,
        avgEfficiency: Math.round(avgEfficiency * 10) / 10,
        studentCount: attempts.length,
      },
    };
  }
}
