import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AcademicSessionStatus,
  FluencyConfigStatus,
  RoleCode,
} from '../../generated/prisma/enums';
import { Prisma } from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  assertStudentAccess,
  requireSchoolScope,
  resolveTeacherScope,
} from '../../common/helpers/access';
import { getFluencyRemarkFromScale } from '../../common/helpers/interpretation';
import {
  AnalyticsQueryDto,
  QueryAnalyticsStudentsDto,
} from './dto/analytics.dto';
import {
  aggregatePeriodMetrics,
  CfiWeights,
  DEFAULT_CFI_WEIGHTS,
  PeriodQuestionItem,
} from '../scoring/scoring.service';

export interface AIInsightItem {
  title: string;
  message: string;
  badge: string;
  type: 'success' | 'info' | 'warning';
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  private getScopedSchoolId(
    actor: AuthenticatedUser,
    querySchoolId?: string,
  ): string | null {
    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      return querySchoolId ?? null;
    }
    return requireSchoolScope(actor);
  }

  private async getScopedExamWhere(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto,
  ): Promise<Prisma.ExamWhereInput> {
    const where: Prisma.ExamWhereInput = {};
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    if (schoolId) where.schoolId = schoolId;

    if (query.sessionId) {
      where.sessionId = query.sessionId;
    } else if (schoolId) {
      const activeSession = await this.prisma.academicSession.findFirst({
        where: {
          schoolId,
          OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
        },
        orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
        select: { id: true },
      });
      if (activeSession) {
        where.sessionId = activeSession.id;
      } else if (
        actor.roleCode === RoleCode.TEACHER ||
        actor.roleCode === RoleCode.STUDENT
      ) {
        where.sessionId = '__NO_ACTIVE_SESSION__';
      }
    }

    if (query.termId) where.termId = query.termId;
    if (query.classId) where.classId = query.classId;
    if (query.armId) where.armId = query.armId;

    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (scope) {
        if (query.subjectId && !scope.subjectIds.includes(query.subjectId)) {
          throw new ForbiddenException('You are not assigned to this subject');
        }
        if (query.classId && !scope.classIds.includes(query.classId)) {
          throw new ForbiddenException('You are not assigned to this class');
        }
        if (
          query.armId &&
          scope.classArmIds.length > 0 &&
          !scope.classArmIds.includes(query.armId)
        ) {
          throw new ForbiddenException(
            'You are not assigned to this class arm',
          );
        }
        where.subjectId = query.subjectId
          ? query.subjectId
          : { in: scope.subjectIds };
        where.classId = query.classId ? query.classId : { in: scope.classIds };
        if (query.armId) {
          where.armId = query.armId;
        } else if (scope.classArmIds.length > 0) {
          where.OR = [{ armId: { in: scope.classArmIds } }, { armId: null }];
        }
      } else {
        where.subjectId = { in: [] };
        where.classId = { in: [] };
      }
    } else if (query.subjectId) {
      where.subjectId = query.subjectId;
    }

    return where;
  }

  private async getScopedAttemptWhere(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto,
  ): Promise<Prisma.ExamAttemptWhereInput> {
    const examWhere = await this.getScopedExamWhere(actor, query);
    const where: Prisma.ExamAttemptWhereInput = { exam: examWhere };

    if (actor.roleCode === RoleCode.STUDENT) {
      where.studentId = actor.id;
    } else if (query.studentId) {
      where.studentId = query.studentId;
    } else if (query.armId) {
      where.OR = [
        { exam: { ...examWhere, armId: query.armId } },
        {
          exam: examWhere,
          student: { student: { armId: query.armId } },
        },
      ];
      delete (where as Record<string, unknown>).exam;
    }
    return where;
  }

  private async getScopedSessionTerms(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto,
  ): Promise<Array<{ id: string; name: string; sequence: number }>> {
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    let targetSessionId = query.sessionId;

    if (!targetSessionId && schoolId) {
      const activeSession = await this.prisma.academicSession.findFirst({
        where: {
          schoolId,
          OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
        },
        orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
        select: { id: true },
      });
      if (activeSession) {
        targetSessionId = activeSession.id;
      }
    } else if (!targetSessionId) {
      const firstActiveSession = await this.prisma.academicSession.findFirst({
        where: {
          OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
        },
        orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
        select: { id: true },
      });
      if (firstActiveSession) {
        targetSessionId = firstActiveSession.id;
      }
    }

    const termWhere: Prisma.TermWhereInput = {};
    if (targetSessionId) {
      termWhere.sessionId = targetSessionId;
    }
    if (schoolId) {
      termWhere.schoolId = schoolId;
    }

    if (!this.prisma?.term) return [];

    return this.prisma.term.findMany({
      where: termWhere,
      select: { id: true, name: true, sequence: true },
      orderBy: { sequence: 'asc' },
    });
  }

  async overview(actor: AuthenticatedUser, query: AnalyticsQueryDto = {}) {
    const attemptWhere = await this.getScopedAttemptWhere(actor, query);
    const examWhere = await this.getScopedExamWhere(actor, query);

    const [examsCount, totalAttempts, completedAttempts, sessionTerms] =
      await Promise.all([
        this.prisma.exam.count({ where: examWhere }),
        this.prisma.examAttempt.count({ where: attemptWhere }),
        this.prisma.examAttempt.findMany({
          where: { ...attemptWhere, status: 'COMPLETED' },
          include: {
            cognitiveResult: true,
            exam: {
              select: {
                id: true,
                title: true,
                passMark: true,
                sessionId: true,
                termId: true,
                subjectId: true,
                subject: { select: { id: true, name: true } },
                term: { select: { id: true, name: true, sequence: true } },
              },
            },
          },
        }),
        this.getScopedSessionTerms(actor, query),
      ]);

    const completedCount = completedAttempts.length;
    const withCog = completedAttempts.filter((a) => a.cognitiveResult !== null);
    const avgAccuracy = withCog.length
      ? Math.round(
          (withCog.reduce((s, a) => s + (a.cognitiveResult?.accuracy ?? 0), 0) /
            withCog.length) *
            10,
        ) / 10
      : 0;
    const avgSpeed = withCog.length
      ? Math.round(
          (withCog.reduce(
            (s, a) => s + (a.cognitiveResult?.speedSeconds ?? 0),
            0,
          ) /
            withCog.length) *
            10,
        ) / 10
      : 0;
    const avgFluency = withCog.length
      ? Math.round(
          (withCog.reduce(
            (s, a) => s + (a.cognitiveResult?.fluencyScore ?? 0),
            0,
          ) /
            withCog.length) *
            10,
        ) / 10
      : 0;

    const distributionBands = { failing: 0, average: 0, good: 0, mastery: 0 };
    const subjectMap = new Map<
      string,
      {
        count: number;
        totalScorePct: number;
        totalSpeed: number;
        totalFluency: number;
      }
    >();

    let passedCount = 0;
    for (const a of completedAttempts) {
      const passMark = a.exam.passMark ?? 50;
      const pct =
        a.totalMarks > 0
          ? Math.min(100, (a.totalMarksObtained / a.totalMarks) * 100)
          : 0;
      if (pct >= passMark) passedCount++;

      if (pct < 40) distributionBands.failing++;
      else if (pct < 60) distributionBands.average++;
      else if (pct < 80) distributionBands.good++;
      else distributionBands.mastery++;

      const subName = a.exam?.subject?.name ?? 'General';
      const cur = subjectMap.get(subName) ?? {
        count: 0,
        totalScorePct: 0,
        totalSpeed: 0,
        totalFluency: 0,
      };
      cur.count++;
      cur.totalScorePct += pct;
      cur.totalSpeed += a.cognitiveResult?.speedSeconds ?? 0;
      cur.totalFluency += a.cognitiveResult?.fluencyScore ?? 0;
      subjectMap.set(subName, cur);
    }

    const subjectBreakdown = Array.from(subjectMap.entries()).map(
      ([subject, data]) => ({
        subject,
        attempts: data.count,
        avgScorePct: Math.round((data.totalScorePct / data.count) * 10) / 10,
        avgSpeedSeconds: Math.round((data.totalSpeed / data.count) * 10) / 10,
        avgFluencyScore: Math.round((data.totalFluency / data.count) * 10) / 10,
      }),
    );

    const trends = sessionTerms.map((term) => {
      const termAttempts = completedAttempts.filter(
        (a) => a.exam.termId === term.id || a.exam.term?.id === term.id,
      );
      const withCogTerm = termAttempts.filter(
        (a) => a.cognitiveResult !== null,
      );
      const avgAcc = withCogTerm.length
        ? Math.round(
            withCogTerm.reduce(
              (sum, a) => sum + (a.cognitiveResult?.accuracy ?? 0),
              0,
            ) / withCogTerm.length,
          )
        : 0;
      const avgFlu = withCogTerm.length
        ? Math.round(
            withCogTerm.reduce(
              (sum, a) => sum + (a.cognitiveResult?.fluencyScore ?? 0),
              0,
            ) / withCogTerm.length,
          )
        : 0;

      return {
        label: term.name,
        attempts: termAttempts.length,
        accuracyPct: avgAcc,
        fluencyScore: avgFlu,
      };
    });

    const passRate =
      completedCount > 0
        ? Math.round((passedCount / completedCount) * 1000) / 10
        : 0;
    const failRate =
      completedCount > 0 ? Math.round((100 - passRate) * 10) / 10 : 0;
    const completionRate =
      totalAttempts > 0
        ? Math.round((completedCount / totalAttempts) * 1000) / 10
        : 0;

    const aiInsights: AIInsightItem[] = [];

    if (passRate >= 75) {
      aiInsights.push({
        title: 'Strong Academic Mastery',
        message: `Pass rate reached ${passRate}% across completed assessments this term.`,
        badge: `+${passRate}% Pass Rate`,
        type: 'success',
      });
    } else if (completedCount > 0) {
      aiInsights.push({
        title: 'Academic Attention Recommended',
        message: `Pass rate stands at ${passRate}%. Targeted subject review recommended for struggling classes.`,
        badge: `${failRate}% Fail Rate`,
        type: 'warning',
      });
    }

    if (avgSpeed > 0 && avgSpeed <= 45) {
      aiInsights.push({
        title: 'High Cognitive Fluency',
        message: `Students answered questions in an average of ${avgSpeed}s with ${avgAccuracy}% accuracy.`,
        badge: `${avgSpeed}s Avg Speed`,
        type: 'info',
      });
    }

    if (aiInsights.length === 0) {
      aiInsights.push({
        title: 'Assessment Baseline Established',
        message:
          'System performance metrics trace directly to real student exam attempts and timer telemetry.',
        badge: 'TCFA Verified',
        type: 'info',
      });
    }

    let superAdminData: Record<string, unknown> = {};

    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      const [
        totalSchools,
        totalStudents,
        totalTeachers,
        totalClasses,
        schoolsList,
      ] = await Promise.all([
        this.prisma.school.count(),
        this.prisma.student.count(),
        this.prisma.teacher.count(),
        this.prisma.class.count(),
        this.prisma.school.findMany({
          select: {
            id: true,
            name: true,
            code: true,
            _count: {
              select: {
                students: true,
                teachers: true,
                classes: true,
                exams: true,
              },
            },
            exams: {
              select: {
                attempts: {
                  where: { status: 'COMPLETED' },
                  select: {
                    cognitiveResult: {
                      select: {
                        accuracy: true,
                        speedSeconds: true,
                        efficiency: true,
                        fluencyScore: true,
                      },
                    },
                  },
                },
              },
            },
          },
        }),
      ]);

      const schoolStats = schoolsList.map((sch) => {
        const cogResults = sch.exams
          .flatMap((e) => e.attempts)
          .map((a) => a.cognitiveResult)
          .filter(
            (c): c is NonNullable<typeof c> => c !== null && c !== undefined,
          );

        const sAcc = cogResults.length
          ? Math.round(
              (cogResults.reduce((sum, c) => sum + c.accuracy, 0) /
                cogResults.length) *
                10,
            ) / 10
          : 0;
        const sSpeed = cogResults.length
          ? Math.round(
              (cogResults.reduce((sum, c) => sum + c.speedSeconds, 0) /
                cogResults.length) *
                10,
            ) / 10
          : 0;
        const sEff = cogResults.length
          ? Math.round(
              (cogResults.reduce((sum, c) => sum + c.efficiency, 0) /
                cogResults.length) *
                10,
            ) / 10
          : 0;
        const sFluency = cogResults.length
          ? Math.round(
              (cogResults.reduce((sum, c) => sum + c.fluencyScore, 0) /
                cogResults.length) *
                10,
            ) / 10
          : 0;

        return {
          schoolId: sch.id,
          name: sch.name,
          students: sch._count.students,
          teachers: sch._count.teachers,
          classes: sch._count.classes,
          exams: sch._count.exams,
          avgAccuracy: sAcc,
          avgSpeed: sSpeed,
          avgEfficiency: sEff,
          avgFluency: sFluency,
        };
      });

      const topSchools = [...schoolStats].sort(
        (a, b) => b.avgFluency - a.avgFluency,
      );

      superAdminData = {
        totalSchools,
        totalStudents,
        totalTeachers,
        totalClasses,
        schoolStats,
        topSchools,
      };
    }

    let schoolAdminTotals: Record<string, unknown> = {};

    if (actor.roleCode === RoleCode.SCHOOL_ADMIN && actor.schoolId) {
      const [sStudents, sTeachers, sClasses, sExams] = await Promise.all([
        this.prisma.student.count({ where: { schoolId: actor.schoolId } }),
        this.prisma.teacher.count({ where: { schoolId: actor.schoolId } }),
        this.prisma.class.count({ where: { schoolId: actor.schoolId } }),
        this.prisma.exam.count({ where: examWhere }),
      ]);
      schoolAdminTotals = {
        students: sStudents,
        teachers: sTeachers,
        classes: sClasses,
        exams: sExams,
        recentAttempts: completedCount,
      };
    }

    let studentOverviewData: Record<string, unknown> = {};

    if (actor.roleCode === RoleCode.STUDENT) {
      const studentAttempts = await this.prisma.examAttempt.findMany({
        where: { ...attemptWhere, status: 'COMPLETED' },
        include: {
          exam: {
            select: {
              durationSeconds: true,
              perQuestionTimeSeconds: true,
              correctScore: true,
              subject: { select: { name: true } },
            },
          },
          answers: {
            include: {
              question: { select: { marks: true, timeLimitSeconds: true } },
            },
          },
        },
      });

      const qItems: PeriodQuestionItem[] = studentAttempts.flatMap((a) => {
        const defaultLimit =
          a.exam.perQuestionTimeSeconds ??
          (a.exam.durationSeconds > 0 && a.answers.length > 0
            ? Math.round(a.exam.durationSeconds / a.answers.length)
            : 30);
        return a.answers.map((ans) => {
          const qLimit = ans.question?.timeLimitSeconds ?? defaultLimit;
          const qUsed =
            ans.isAnswered && ans.timeTakenSeconds !== null
              ? ans.timeTakenSeconds
              : ans.timedOut
                ? qLimit
                : (ans.timeTakenSeconds ?? qLimit);
          const rawMarks = Number(ans.question?.marks ?? 1);
          const multiplier = Number(a.exam.correctScore ?? 1);
          const questionTotalMarks = rawMarks * multiplier;
          const marksAwarded =
            ans.marksAwarded != null && Number(ans.marksAwarded) > 0
              ? Number(ans.marksAwarded)
              : ans.isCorrect
                ? questionTotalMarks
                : 0;

          return {
            isAnswered: ans.isAnswered,
            isCorrect: ans.isCorrect,
            timedOut: ans.timedOut,
            timeUsed: qUsed,
            timeLimit: qLimit,
            marks: questionTotalMarks,
            marksAwarded,
            speedBonusAwarded: Number(ans.speedBonusAwarded ?? 0),
            totalMarks: questionTotalMarks,
          };
        });
      });

      const activeConfig =
        await this.prisma.cognitiveFluencyConfiguration.findFirst({
          where: {
            status: FluencyConfigStatus.ACTIVE,
            OR: [
              { schoolId: actor.schoolId ?? undefined },
              { scope: 'GLOBAL' },
            ],
          },
          orderBy: { activatedAt: 'desc' },
        });
      const cfiWeights: CfiWeights = {
        accuracyWeight:
          activeConfig?.accuracyWeight ?? DEFAULT_CFI_WEIGHTS.accuracyWeight,
        speedWeight:
          activeConfig?.speedWeight ?? DEFAULT_CFI_WEIGHTS.speedWeight,
        consistencyWeight:
          activeConfig?.consistencyWeight ??
          DEFAULT_CFI_WEIGHTS.consistencyWeight,
      };
      const gradingScale =
        (activeConfig?.gradingScale as Array<{
          grade: string;
          minScore: number;
          remark: string;
        }>) ?? null;

      const periodAgg = aggregatePeriodMetrics(qItems, cfiWeights);

      studentOverviewData = {
        latest: {
          accuracy:
            periodAgg.accuracyPct !== null
              ? Math.round(periodAgg.accuracyPct * 10) / 10
              : null,
          speed:
            periodAgg.speedScore !== null
              ? Math.round(periodAgg.speedScore * 10) / 10
              : null,
          speedSeconds:
            periodAgg.averageResponseTimeSeconds !== null
              ? Math.round(periodAgg.averageResponseTimeSeconds * 10) / 10
              : null,
          consistency:
            periodAgg.consistencyScore !== null
              ? Math.round(periodAgg.consistencyScore * 10) / 10
              : null,
          fluencyScore:
            periodAgg.periodCfi !== null
              ? Math.round(periodAgg.periodCfi * 10) / 10
              : null,
          fluencyLevel:
            periodAgg.periodCfi !== null
              ? getFluencyRemarkFromScale(periodAgg.periodCfi, gradingScale)
              : 'N/A',
        },
      };
    }

    let teacherOverviewData: Record<string, unknown> = {};

    if (actor.roleCode === RoleCode.TEACHER && actor.schoolId) {
      const assignments = await this.prisma.teacherAssignment.findMany({
        where: { teacherId: actor.id, isActive: true },
        include: {
          class: { select: { id: true, name: true } },
          arm: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true } },
        },
      });

      const effectiveAssignments = query.classId
        ? assignments.filter((a) => a.classId === query.classId)
        : assignments;

      const assignedClassIds = [
        ...new Set(effectiveAssignments.map((a) => a.classId)),
      ];

      const [distinctStudentsCount, activeExamsCount, activeConfig] =
        await Promise.all([
          assignedClassIds.length > 0
            ? this.prisma.student.count({
                where: {
                  classId: { in: assignedClassIds },
                  schoolId: actor.schoolId,
                },
              })
            : 0,
          this.prisma.exam.count({
            where: {
              ...examWhere,
              status: { in: ['LIVE', 'PUBLISHED'] },
            },
          }),
          this.prisma.cognitiveFluencyConfiguration.findFirst({
            where: {
              OR: [
                { schoolId: actor.schoolId, status: 'ACTIVE' },
                { scope: 'GLOBAL', status: 'ACTIVE' },
              ],
            },
            orderBy: { activatedAt: 'desc' },
          }),
        ]);

      const cfiWeights = {
        accuracyWeight: activeConfig?.accuracyWeight ?? 50,
        speedWeight: activeConfig?.speedWeight ?? 40,
        consistencyWeight: activeConfig?.consistencyWeight ?? 10,
      };

      const teacherAttempts = await this.prisma.examAttempt.findMany({
        where: { ...attemptWhere, status: 'COMPLETED' },
        include: {
          exam: {
            select: {
              id: true,
              title: true,
              durationSeconds: true,
              perQuestionTimeSeconds: true,
              subject: { select: { id: true, name: true } },
              class: { select: { id: true, name: true } },
            },
          },
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              student: {
                select: {
                  class: { select: { name: true } },
                  arm: { select: { name: true } },
                },
              },
            },
          },
          cognitiveResult: true,
          answers: {
            select: {
              questionId: true,
              isAnswered: true,
              isCorrect: true,
              timedOut: true,
              timeTakenSeconds: true,
              questionText: true,
              sequenceOrder: true,
              question: {
                select: {
                  id: true,
                  questionText: true,
                  sequenceOrder: true,
                  timeLimitSeconds: true,
                },
              },
            },
          },
        },
      });

      let totalAssignedQuestions = 0;
      let totalAnsweredQuestions = 0;
      let totalCorrectQuestions = 0;

      for (const a of teacherAttempts) {
        totalAssignedQuestions += a.answers.length;
        totalAnsweredQuestions += a.answers.filter(
          (ans) => ans.isAnswered,
        ).length;
        totalCorrectQuestions += a.answers.filter(
          (ans) => ans.isCorrect,
        ).length;
      }

      const totalUnansweredQuestions = Math.max(
        0,
        totalAssignedQuestions - totalAnsweredQuestions,
      );
      const attemptAccuracy =
        totalAnsweredQuestions > 0
          ? Math.round(
              (totalCorrectQuestions / totalAnsweredQuestions) * 1000,
            ) / 10
          : 0;
      const effectiveAccuracy =
        totalAssignedQuestions > 0
          ? Math.round(
              (totalCorrectQuestions / totalAssignedQuestions) * 1000,
            ) / 10
          : 0;
      const accuracyDifference =
        Math.round((attemptAccuracy - effectiveAccuracy) * 10) / 10;
      const responseCompletionRate =
        totalAssignedQuestions > 0
          ? Math.round(
              (totalAnsweredQuestions / totalAssignedQuestions) * 1000,
            ) / 10
          : 0;

      let correctnessInsight = '';
      if (totalAssignedQuestions > 0) {
        if (accuracyDifference >= 5) {
          correctnessInsight = `Learners are generally accurate when they attempt questions (${attemptAccuracy}%), but unanswered questions are reducing their overall effective performance (${effectiveAccuracy}%).`;
        } else if (effectiveAccuracy < 50) {
          correctnessInsight = `Effective accuracy is currently low across assigned cohorts (${effectiveAccuracy}%). Targeted subject review recommended.`;
        } else {
          correctnessInsight = `Learners demonstrate strong pacing completion with minimal discrepancy between attempt accuracy and effective accuracy.`;
        }
      }

      // Exam Breakdown Map
      const examMap = new Map<
        string,
        {
          examId: string;
          examTitle: string;
          subject: string;
          className: string;
          attempts: number;
          totalAssignedQ: number;
          totalAnsweredQ: number;
          totalCorrectQ: number;
          speedScores: number[];
          consistencies: number[];
          fluencies: number[];
        }
      >();

      for (const a of teacherAttempts) {
        const key = a.examId;
        const cur = examMap.get(key) ?? {
          examId: a.exam.id,
          examTitle: a.exam.title,
          subject: a.exam.subject.name,
          className: a.exam.class.name,
          attempts: 0,
          totalAssignedQ: 0,
          totalAnsweredQ: 0,
          totalCorrectQ: 0,
          speedScores: [],
          consistencies: [],
          fluencies: [],
        };
        cur.attempts++;
        cur.totalAssignedQ += a.answers.length;
        cur.totalAnsweredQ += a.answers.filter((ans) => ans.isAnswered).length;
        cur.totalCorrectQ += a.answers.filter((ans) => ans.isCorrect).length;
        if (a.cognitiveResult) {
          cur.speedScores.push(a.cognitiveResult.speedScore ?? 0);
          cur.consistencies.push(a.cognitiveResult.consistency ?? 0);
          cur.fluencies.push(a.cognitiveResult.fluencyScore ?? 0);
        }
        examMap.set(key, cur);
      }

      const examEffectivenessList = Array.from(examMap.values()).map((e) => {
        const attAcc =
          e.totalAnsweredQ > 0
            ? Math.round((e.totalCorrectQ / e.totalAnsweredQ) * 1000) / 10
            : 0;
        const effAcc =
          e.totalAssignedQ > 0
            ? Math.round((e.totalCorrectQ / e.totalAssignedQ) * 1000) / 10
            : 0;
        const avgSpdScore = e.speedScores.length
          ? Math.round(
              (e.speedScores.reduce((s, v) => s + v, 0) /
                e.speedScores.length) *
                10,
            ) / 10
          : 0;
        const avgCns = e.consistencies.length
          ? Math.round(
              (e.consistencies.reduce((s, v) => s + v, 0) /
                e.consistencies.length) *
                10,
            ) / 10
          : 0;
        const avgCfi = e.fluencies.length
          ? Math.round(
              (e.fluencies.reduce((s, v) => s + v, 0) / e.fluencies.length) *
                10,
            ) / 10
          : 0;
        const compRate =
          e.totalAssignedQ > 0
            ? Math.round((e.totalAnsweredQ / e.totalAssignedQ) * 1000) / 10
            : 0;

        return {
          examId: e.examId,
          examTitle: e.examTitle,
          name:
            e.examTitle.length > 18
              ? e.examTitle.slice(0, 16) + '…'
              : e.examTitle,
          subject: e.subject,
          className: e.className,
          attempts: e.attempts,
          attemptAccuracy: attAcc,
          effectiveAccuracy: effAcc,
          speedScore: avgSpdScore,
          consistency: avgCns,
          completion: compRate,
          cfi: avgCfi,
        };
      });

      // Students Requiring Attention
      const studentMap = new Map<
        string,
        {
          studentId: string;
          studentName: string;
          subject: string;
          className: string;
          totalAssignedQ: number;
          totalAnsweredQ: number;
          totalCorrectQ: number;
          speedScores: number[];
          consistencies: number[];
          fluencies: number[];
        }
      >();

      for (const a of teacherAttempts) {
        const sKey = a.studentId;
        const sCur = studentMap.get(sKey) ?? {
          studentId: a.student.id,
          studentName: `${a.student.firstName} ${a.student.lastName}`,
          subject: a.exam.subject.name,
          className: a.student.student?.class?.name ?? a.exam.class.name,
          totalAssignedQ: 0,
          totalAnsweredQ: 0,
          totalCorrectQ: 0,
          speedScores: [],
          consistencies: [],
          fluencies: [],
        };
        sCur.totalAssignedQ += a.answers.length;
        sCur.totalAnsweredQ += a.answers.filter((ans) => ans.isAnswered).length;
        sCur.totalCorrectQ += a.answers.filter((ans) => ans.isCorrect).length;
        if (a.cognitiveResult) {
          sCur.speedScores.push(a.cognitiveResult.speedScore ?? 0);
          sCur.consistencies.push(a.cognitiveResult.consistency ?? 0);
          sCur.fluencies.push(a.cognitiveResult.fluencyScore ?? 0);
        }
        studentMap.set(sKey, sCur);
      }

      const studentsRequiringAttention: Array<{
        studentId: string;
        studentName: string;
        subject: string;
        className: string;
        effectiveAccuracy: number;
        speed: number;
        consistency: number;
        cfi: number;
        primarySignal: string;
      }> = [];

      for (const s of studentMap.values()) {
        const effAcc =
          s.totalAssignedQ > 0
            ? Math.round((s.totalCorrectQ / s.totalAssignedQ) * 1000) / 10
            : 0;
        const unansRate =
          s.totalAssignedQ > 0
            ? Math.round(
                ((s.totalAssignedQ - s.totalAnsweredQ) / s.totalAssignedQ) *
                  100,
              )
            : 0;
        const spd = s.speedScores.length
          ? Math.round(
              s.speedScores.reduce((acc, v) => acc + v, 0) /
                s.speedScores.length,
            )
          : 0;
        const cns = s.consistencies.length
          ? Math.round(
              s.consistencies.reduce((acc, v) => acc + v, 0) /
                s.consistencies.length,
            )
          : 0;
        const cfi = s.fluencies.length
          ? Math.round(
              (s.fluencies.reduce((acc, v) => acc + v, 0) /
                s.fluencies.length) *
                10,
            ) / 10
          : 0;

        let primarySignal = 'Normal';
        if (unansRate >= 20 && effAcc < 60) {
          primarySignal = 'High Unanswered Rate';
        } else if (effAcc < 60) {
          primarySignal = 'Low Effective Accuracy';
        } else if (spd < 50) {
          primarySignal = 'Slow Response Speed';
        } else if (cns < 60) {
          primarySignal = 'Low Pacing Consistency';
        } else if (cfi < 65) {
          primarySignal = 'Low CFI';
        }

        if (primarySignal !== 'Normal' || cfi < 70) {
          studentsRequiringAttention.push({
            studentId: s.studentId,
            studentName: s.studentName,
            subject: s.subject,
            className: s.className,
            effectiveAccuracy: effAcc,
            speed: spd,
            consistency: cns,
            cfi,
            primarySignal:
              primarySignal === 'Normal'
                ? 'Needs Fluency Practice'
                : primarySignal,
          });
        }
      }

      studentsRequiringAttention.sort((a, b) => a.cfi - b.cfi);

      // Instructional Signals: Strengths & Areas Requiring Attention
      const strengths: string[] = [];
      const areasRequiringAttention: string[] = [];

      if (attemptAccuracy >= 80) {
        strengths.push(
          `Strong attempt accuracy (${attemptAccuracy}% accuracy on attempted items)`,
        );
      }
      if (effectiveAccuracy >= 75) {
        strengths.push(
          `High effective accuracy (${effectiveAccuracy}% total curriculum mastery)`,
        );
      }
      const avgSpeedScore = withCog.length
        ? Math.round(
            (withCog.reduce(
              (s, a) => s + (a.cognitiveResult?.speedScore ?? 0),
              0,
            ) /
              withCog.length) *
              10,
          ) / 10
        : 0;

      const avgConsistency = withCog.length
        ? Math.round(
            (withCog.reduce(
              (s, a) => s + (a.cognitiveResult?.consistency ?? 0),
              0,
            ) /
              withCog.length) *
              10,
          ) / 10
        : 0;

      if (avgSpeedScore >= 70) {
        strengths.push(
          `Fast response performance (Speed Score: ${avgSpeedScore}/100)`,
        );
      }
      if (avgConsistency >= 75) {
        strengths.push(
          `Consistent pacing (${avgConsistency}% pacing stability)`,
        );
      }
      const topExam = examEffectivenessList.find((e) => e.cfi >= 80);
      if (topExam) {
        strengths.push(
          `High-performing subject (${topExam.subject}: ${topExam.cfi} CFI)`,
        );
      }
      if (strengths.length === 0 && totalAttempts > 0) {
        strengths.push(
          'Baseline assessment participation recorded across assigned subjects',
        );
      }

      if (accuracyDifference >= 5) {
        areasRequiringAttention.push(
          `High unanswered-question rate (${accuracyDifference} percentage points drag between attempt and effective accuracy)`,
        );
      }
      if (effectiveAccuracy < 60 && totalAssignedQuestions > 0) {
        areasRequiringAttention.push(
          `Low effective accuracy (${effectiveAccuracy}% overall cohort mastery)`,
        );
      }
      if (avgSpeedScore > 0 && avgSpeedScore < 60) {
        areasRequiringAttention.push(
          `Slow response performance (${avgSpeedScore}/100 speed score)`,
        );
      }
      if (avgConsistency > 0 && avgConsistency < 65) {
        areasRequiringAttention.push(
          `Inconsistent pacing (${avgConsistency}% pacing variation)`,
        );
      }
      if (avgFluency > 0 && avgFluency < 65) {
        areasRequiringAttention.push(
          `Low CFI (${avgFluency} composite fluency index)`,
        );
      }
      if (areasRequiringAttention.length === 0 && totalAttempts > 0) {
        areasRequiringAttention.push(
          'No urgent instructional bottlenecks detected in current cohorts',
        );
      }

      // Part 12: My Teaching Assignments Enriched List
      const assignmentCards = await Promise.all(
        assignments.map(async (a) => {
          const studentCount = await this.prisma.student.count({
            where: {
              classId: a.classId,
              ...(a.armId ? { armId: a.armId } : {}),
              ...(actor.schoolId ? { schoolId: actor.schoolId } : {}),
            },
          });

          const examCount = await this.prisma.exam.count({
            where: {
              subjectId: a.subjectId,
              classId: a.classId,
              ...(a.armId ? { armId: a.armId } : {}),
              ...(actor.schoolId ? { schoolId: actor.schoolId } : {}),
            },
          });

          const matchedAttempts = teacherAttempts.filter(
            (att) =>
              att.exam.subject.name === a.subject.name &&
              att.exam.class.name === a.class.name,
          );

          let effAcc: number | null = null;
          let cfi: number | null = null;

          if (matchedAttempts.length > 0) {
            let totalAssignedQ = 0;
            let totalCorrectQ = 0;
            const cfiList: number[] = [];

            for (const att of matchedAttempts) {
              totalAssignedQ += att.answers.length;
              totalCorrectQ += att.answers.filter(
                (ans) => ans.isCorrect,
              ).length;
              if (att.cognitiveResult?.fluencyScore != null) {
                cfiList.push(att.cognitiveResult.fluencyScore);
              }
            }

            if (totalAssignedQ > 0) {
              effAcc = Math.round((totalCorrectQ / totalAssignedQ) * 1000) / 10;
            }
            if (cfiList.length > 0) {
              cfi =
                Math.round(
                  (cfiList.reduce((s, v) => s + v, 0) / cfiList.length) * 10,
                ) / 10;
            }
          }

          return {
            id: a.id,
            subjectName: a.subject.name,
            className: a.arm ? `${a.class.name} (${a.arm.name})` : a.class.name,
            studentsCount: studentCount,
            assessmentsCount: examCount,
            effectiveAccuracy: effAcc,
            cfi,
          };
        }),
      );

      // Part 13: Managed Assessments & Exam Health Detailed Table
      const rawManagedExams = await this.prisma.exam.findMany({
        where: examWhere,
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          subject: { select: { name: true } },
          class: { select: { name: true } },
          attempts: {
            where: { status: 'COMPLETED' },
            include: {
              cognitiveResult: true,
              answers: {
                select: {
                  isAnswered: true,
                  isCorrect: true,
                  timeTakenSeconds: true,
                },
              },
            },
          },
        },
      });

      const managedExamsHealth = await Promise.all(
        rawManagedExams.map(async (exam) => {
          const eligibleStudents = await this.prisma.student.count({
            where: {
              classId: exam.classId,
              ...(exam.armId ? { armId: exam.armId } : {}),
              ...(actor.schoolId ? { schoolId: actor.schoolId } : {}),
            },
          });

          const completed = exam.attempts;
          let effAcc: number | null = null;
          let spd: number | null = null;
          let cfi: number | null = null;
          let completionPct = 0;

          if (eligibleStudents > 0) {
            completionPct =
              Math.round((completed.length / eligibleStudents) * 1000) / 10;
          } else if (completed.length > 0) {
            completionPct = 100;
          }

          if (completed.length > 0) {
            let totalQ = 0;
            let correctQ = 0;
            const spdList: number[] = [];
            const cfiList: number[] = [];

            for (const att of completed) {
              totalQ += att.answers.length;
              correctQ += att.answers.filter((ans) => ans.isCorrect).length;
              if (att.cognitiveResult?.speedScore != null) {
                spdList.push(att.cognitiveResult.speedScore);
              }
              if (att.cognitiveResult?.fluencyScore != null) {
                cfiList.push(att.cognitiveResult.fluencyScore);
              }
            }

            if (totalQ > 0) {
              effAcc = Math.round((correctQ / totalQ) * 1000) / 10;
            }
            if (spdList.length > 0) {
              spd =
                Math.round(
                  (spdList.reduce((s, v) => s + v, 0) / spdList.length) * 10,
                ) / 10;
            }
            if (cfiList.length > 0) {
              cfi =
                Math.round(
                  (cfiList.reduce((s, v) => s + v, 0) / cfiList.length) * 10,
                ) / 10;
            }
          }

          return {
            id: exam.id,
            title: exam.title,
            status: exam.status,
            subjectName: exam.subject.name,
            className: exam.class.name,
            students: eligibleStudents,
            submitted: completed.length,
            completion: completionPct,
            effectiveAccuracy: effAcc,
            speed: spd,
            cfi,
          };
        }),
      );

      // Part 14: Question Performance Telemetry
      const qStatsMap = new Map<
        string,
        {
          id: string;
          text: string;
          order: number;
          totalPresented: number;
          totalAnswered: number;
          totalCorrect: number;
          responseTimes: number[];
        }
      >();

      let qIdxCounter = 1;
      let fastAccurateCount = 0;
      let slowAccurateCount = 0;
      let fastInaccurateCount = 0;
      let slowInaccurateCount = 0;

      for (const a of teacherAttempts) {
        const defaultLimit =
          a.exam.perQuestionTimeSeconds ??
          (a.exam.durationSeconds > 0 && a.answers.length > 0
            ? Math.round(a.exam.durationSeconds / a.answers.length)
            : 30);

        for (const ans of a.answers) {
          const qId = ans.questionId || `q-${qIdxCounter}`;
          const qText =
            ans.question?.questionText ||
            ans.questionText ||
            `Question ${ans.question?.sequenceOrder || ans.sequenceOrder || qIdxCounter}`;
          const qOrder =
            ans.question?.sequenceOrder || ans.sequenceOrder || qIdxCounter;

          const qCur = qStatsMap.get(qId) ?? {
            id: qId,
            text: qText,
            order: qOrder,
            totalPresented: 0,
            totalAnswered: 0,
            totalCorrect: 0,
            responseTimes: [],
          };

          qCur.totalPresented++;
          if (ans.isAnswered) {
            qCur.totalAnswered++;
            if (ans.timeTakenSeconds !== null) {
              qCur.responseTimes.push(ans.timeTakenSeconds);
            }
          }
          if (ans.isCorrect) {
            qCur.totalCorrect++;
          }
          qStatsMap.set(qId, qCur);

          // Part 15: Response Pacing Matrix
          if (ans.isAnswered && ans.timeTakenSeconds !== null) {
            const qLimit = ans.question?.timeLimitSeconds ?? defaultLimit;
            const isFast = ans.timeTakenSeconds <= qLimit * 0.5;
            if (ans.isCorrect) {
              if (isFast) fastAccurateCount++;
              else slowAccurateCount++;
            } else {
              if (isFast) fastInaccurateCount++;
              else slowInaccurateCount++;
            }
          }
          qIdxCounter++;
        }
      }

      const qStatsList = Array.from(qStatsMap.values()).map((q, idx) => {
        const correctness =
          q.totalPresented > 0
            ? Math.round((q.totalCorrect / q.totalPresented) * 1000) / 10
            : 0;
        const avgTime = q.responseTimes.length
          ? Math.round(
              (q.responseTimes.reduce((s, v) => s + v, 0) /
                q.responseTimes.length) *
                10,
            ) / 10
          : 0;
        return {
          id: q.id,
          order: q.order || idx + 1,
          text: q.text,
          correctness,
          avgTime,
        };
      });

      const mostDifficultQuestions = [...qStatsList]
        .sort((a, b) => a.correctness - b.correctness)
        .slice(0, 5)
        .map((q) => ({
          label: `Q${q.order} — ${q.correctness}% correct`,
          questionText: q.text,
          correctness: q.correctness,
          avgTimeSeconds: q.avgTime,
        }));

      const slowestQuestions = [...qStatsList]
        .sort((a, b) => b.avgTime - a.avgTime)
        .slice(0, 5)
        .map((q) => ({
          label: `Q${q.order} — ${q.avgTime}s average`,
          questionText: q.text,
          correctness: q.correctness,
          avgTimeSeconds: q.avgTime,
        }));

      const highErrorAndSlowQuestions = [...qStatsList]
        .filter((q) => q.correctness < 70)
        .sort((a, b) => b.avgTime - a.avgTime)
        .slice(0, 5)
        .map((q) => ({
          label: `Q${q.order} — ${q.correctness}% correct · ${q.avgTime}s avg`,
          questionText: q.text,
          correctness: q.correctness,
          avgTimeSeconds: q.avgTime,
        }));

      // Part 15: Response Pacing Percentages
      const totalAnsweredResponses =
        fastAccurateCount +
        slowAccurateCount +
        fastInaccurateCount +
        slowInaccurateCount;

      const responsePacing = {
        fastAndAccurate:
          totalAnsweredResponses > 0
            ? Math.round((fastAccurateCount / totalAnsweredResponses) * 1000) /
              10
            : 0,
        slowButAccurate:
          totalAnsweredResponses > 0
            ? Math.round((slowAccurateCount / totalAnsweredResponses) * 1000) /
              10
            : 0,
        fastButInaccurate:
          totalAnsweredResponses > 0
            ? Math.round(
                (fastInaccurateCount / totalAnsweredResponses) * 1000,
              ) / 10
            : 0,
        slowAndInaccurate:
          totalAnsweredResponses > 0
            ? Math.round(
                (slowInaccurateCount / totalAnsweredResponses) * 1000,
              ) / 10
            : 0,
        thresholdDescription:
          'Fast: response time ≤ 50% of time limit; Slow: response time > 50% of time limit',
      };

      // Part 16: Subject Performance Breakdown
      const subjectPerformance = effectiveAssignments.map((asg) => {
        const subId = asg.subjectId;
        const subName = asg.subject.name;
        const className = asg.arm
          ? `${asg.class.name} (${asg.arm.name})`
          : asg.class.name;
        const subAttempts = teacherAttempts.filter(
          (a) =>
            (a.exam.subject.id === subId ||
              a.exam.subject.name.toLowerCase() === subName.toLowerCase()) &&
            (a.exam.class.id === asg.classId ||
              a.exam.class.name === asg.class.name),
        );

        let effAcc: number | null = null;
        let attAcc: number | null = null;
        let compRate: number | null = null;
        let spd: number | null = null;
        let cns: number | null = null;
        let cfi: number | null = null;

        if (subAttempts.length > 0) {
          let totalAssignedQ = 0;
          let totalAnsweredQ = 0;
          let totalCorrectQ = 0;
          const spdList: number[] = [];
          const cnsList: number[] = [];
          const cfiList: number[] = [];

          for (const a of subAttempts) {
            totalAssignedQ += a.answers.length;
            totalAnsweredQ += a.answers.filter((ans) => ans.isAnswered).length;
            totalCorrectQ += a.answers.filter((ans) => ans.isCorrect).length;
            if (a.cognitiveResult) {
              if (a.cognitiveResult.speedScore != null)
                spdList.push(a.cognitiveResult.speedScore);
              if (a.cognitiveResult.consistency != null)
                cnsList.push(a.cognitiveResult.consistency);
              if (a.cognitiveResult.fluencyScore != null)
                cfiList.push(a.cognitiveResult.fluencyScore);
            }
          }

          if (totalAssignedQ > 0) {
            effAcc = Math.round((totalCorrectQ / totalAssignedQ) * 1000) / 10;
            compRate =
              Math.round((totalAnsweredQ / totalAssignedQ) * 1000) / 10;
          }
          if (totalAnsweredQ > 0) {
            attAcc = Math.round((totalCorrectQ / totalAnsweredQ) * 1000) / 10;
          }
          if (spdList.length > 0)
            spd =
              Math.round(
                (spdList.reduce((s, v) => s + v, 0) / spdList.length) * 10,
              ) / 10;
          if (cnsList.length > 0)
            cns =
              Math.round(
                (cnsList.reduce((s, v) => s + v, 0) / cnsList.length) * 10,
              ) / 10;
          if (cfiList.length > 0)
            cfi =
              Math.round(
                (cfiList.reduce((s, v) => s + v, 0) / cfiList.length) * 10,
              ) / 10;
        }

        return {
          subjectId: subId,
          subjectName: subName,
          classId: asg.classId,
          className,
          effectiveAccuracy: effAcc,
          attemptAccuracy: attAcc,
          completionRate: compRate,
          speedScore: spd,
          consistency: cns,
          cfi,
        };
      });

      teacherOverviewData = {
        teachingReach: {
          classesCount: assignedClassIds.length,
          subjectAssignmentsCount: assignments.length,
          studentsCount: distinctStudentsCount,
        },
        activeAssessmentsCount: activeExamsCount,
        correctnessOverview: {
          attemptAccuracy,
          effectiveAccuracy,
          difference: accuracyDifference,
          insight: correctnessInsight,
        },
        assessmentEngagement: {
          questionsAnswered: totalAnsweredQuestions,
          questionsUnanswered: totalUnansweredQuestions,
          completionRate: responseCompletionRate,
        },
        cognitiveFluencyBreakdown: {
          effectiveAccuracy,
          speedScore: avgSpeedScore,
          consistency: avgConsistency,
          cfi: avgFluency,
          weights: cfiWeights,
        },
        examEffectivenessList,
        studentsRequiringAttention: studentsRequiringAttention.slice(0, 10),
        instructionalSignals: {
          strengths,
          areasRequiringAttention,
        },
        assignmentCards,
        managedExamsHealth,
        questionPerformance: {
          mostDifficult: mostDifficultQuestions,
          slowest: slowestQuestions,
          highErrorAndSlow: highErrorAndSlowQuestions,
        },
        responsePacing,
        subjectPerformance,
      };
    }

    return {
      role: actor.roleCode,
      totals: {
        exams: examsCount,
        totalAttempts,
        completedAttempts: completedCount,
        ...schoolAdminTotals,
      },
      metrics: {
        averageScore: avgAccuracy,
        passRate,
        failRate,
        completionRate,
        averageTimeSeconds: avgSpeed,
        fluencyScore: avgFluency,
      },
      averages: {
        accuracy: avgAccuracy,
        speed: avgSpeed,
        efficiency: 0,
        fluency: avgFluency,
      },
      distributionBands,
      subjectBreakdown,
      trends,
      points: trends,
      aiInsights,
      ...studentOverviewData,
      ...superAdminData,
      ...teacherOverviewData,
    };
  }

  async performanceAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const attemptWhere = await this.getScopedAttemptWhere(actor, query);
    const attempts = await this.prisma.examAttempt.findMany({
      where: { ...attemptWhere, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        exam: {
          select: { subject: { select: { name: true } }, passMark: true },
        },
      },
    });

    const bands = { failing: 0, average: 0, good: 0, mastery: 0 };
    const subjectMap = new Map<
      string,
      {
        count: number;
        totalScorePct: number;
        totalSpeed: number;
        totalFluency: number;
      }
    >();

    const totalCount = attempts.length;
    let totalScoreSum = 0;
    let totalSpeedSum = 0;
    let totalFluencySum = 0;
    let passCount = 0;

    for (const a of attempts) {
      const pct =
        a.totalMarks > 0
          ? Math.min(100, (a.totalMarksObtained / a.totalMarks) * 100)
          : 0;
      totalScoreSum += pct;
      totalSpeedSum += a.cognitiveResult?.speedSeconds ?? 0;
      totalFluencySum += a.cognitiveResult?.fluencyScore ?? 0;
      if (pct >= (a.exam.passMark ?? 50)) passCount++;

      if (pct < 40) bands.failing++;
      else if (pct < 60) bands.average++;
      else if (pct < 80) bands.good++;
      else bands.mastery++;

      const subName = a.exam.subject.name;
      const cur = subjectMap.get(subName) ?? {
        count: 0,
        totalScorePct: 0,
        totalSpeed: 0,
        totalFluency: 0,
      };
      cur.count++;
      cur.totalScorePct += pct;
      cur.totalSpeed += a.cognitiveResult?.speedSeconds ?? 0;
      cur.totalFluency += a.cognitiveResult?.fluencyScore ?? 0;
      subjectMap.set(subName, cur);
    }

    const avgScore = totalCount
      ? Math.round((totalScoreSum / totalCount) * 10) / 10
      : 0;
    const passRate = totalCount
      ? Math.round((passCount / totalCount) * 100)
      : 0;
    const failRate = totalCount ? 100 - passRate : 0;
    const avgSpeed = totalCount
      ? Math.round((totalSpeedSum / totalCount) * 10) / 10
      : 0;
    const avgFluency = totalCount
      ? Math.round((totalFluencySum / totalCount) * 10) / 10
      : 0;

    const subjectBreakdown = Array.from(subjectMap.entries()).map(
      ([subject, data]) => ({
        subject,
        attempts: data.count,
        avgScorePct: Math.round((data.totalScorePct / data.count) * 10) / 10,
        avgSpeedSeconds: Math.round((data.totalSpeed / data.count) * 10) / 10,
        avgFluencyScore: Math.round((data.totalFluency / data.count) * 10) / 10,
      }),
    );

    return {
      totalCompleted: attempts.length,
      distributionBands: bands,
      subjectBreakdown,
      metrics: {
        averageScore: avgScore,
        passRate,
        failRate,
        fluencyScore: avgFluency,
        averageTimeSeconds: avgSpeed,
        completionRate: totalCount > 0 ? 100 : 0,
      },
    };
  }

  async assessmentAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const examWhere = await this.getScopedExamWhere(actor, query);
    const exams = await this.prisma.exam.findMany({
      where: examWhere,
      include: {
        subject: { select: { name: true } },
        class: { select: { name: true } },
        _count: { select: { attempts: true, questions: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const statusCounts: Record<string, number> = {
      DRAFT: 0,
      PUBLISHED: 0,
      LIVE: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      ARCHIVED: 0,
    };

    for (const e of exams) {
      const statusKey = String(e.status);
      if (statusCounts[statusKey] !== undefined) {
        statusCounts[statusKey]++;
      }
    }

    const list = exams.map((e) => ({
      id: e.id,
      title: e.title,
      subject: e.subject.name,
      className: e.class.name,
      status: e.status,
      totalQuestions: e._count.questions,
      attemptsCount: e._count.attempts,
      durationMinutes: Math.round(e.durationSeconds / 60),
    }));

    const totalAttempts = exams.reduce((sum, e) => sum + e._count.attempts, 0);
    const completedAttempts = await this.prisma.examAttempt.count({
      where: { exam: examWhere, status: 'COMPLETED' },
    });

    return {
      totalExams: exams.length,
      statusBreakdown: statusCounts,
      exams: list,
      totals: {
        totalExams: exams.length,
        exams: exams.length,
        totalAttempts,
        completedAttempts,
      },
    };
  }

  async questionAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const examWhere = await this.getScopedExamWhere(actor, query);
    const questions = await this.prisma.question.findMany({
      where: { exam: examWhere },
      include: {
        exam: { select: { title: true, subject: { select: { name: true } } } },
        answers: {
          select: {
            isAnswered: true,
            isCorrect: true,
            timedOut: true,
            timeTakenSeconds: true,
            selectedAnswer: true,
          },
        },
      },
      take: 100,
    });

    let totalAnswers = 0;
    let totalCorrect = 0;
    let totalTimeouts = 0;
    let totalTimeSpent = 0;

    const items = questions.map((q) => {
      const qAns = q.answers;
      const count = qAns.length;
      const correct = qAns.filter((a) => a.isCorrect).length;
      const timeouts = qAns.filter((a) => a.timedOut).length;
      const incorrect = count - correct - timeouts;

      const accuracyPct = count > 0 ? Math.round((correct / count) * 100) : 0;
      const incorrectPct =
        count > 0 ? Math.round((incorrect / count) * 100) : 0;
      const timeoutPct = count > 0 ? Math.round((timeouts / count) * 100) : 0;

      // Distractor Analysis: Most selected wrong option
      const wrongOptionCounts: Record<string, number> = {};
      for (const ans of qAns) {
        if (!ans.isCorrect && ans.selectedAnswer) {
          wrongOptionCounts[ans.selectedAnswer] =
            (wrongOptionCounts[ans.selectedAnswer] ?? 0) + 1;
        }
      }
      let mostSelectedWrongOption: string | null = null;
      let maxWrongCount = 0;
      for (const [opt, cnt] of Object.entries(wrongOptionCounts)) {
        if (cnt > maxWrongCount) {
          maxWrongCount = cnt;
          mostSelectedWrongOption = opt;
        }
      }

      totalAnswers += count;
      totalCorrect += correct;
      totalTimeouts += timeouts;
      totalTimeSpent += qAns.reduce((s, a) => s + (a.timeTakenSeconds ?? 0), 0);

      return {
        id: q.id,
        examTitle: q.exam.title,
        subject: q.exam.subject.name,
        questionText:
          q.questionText.length > 80
            ? q.questionText.slice(0, 80) + '...'
            : q.questionText,
        difficulty: q.difficultyLevel,
        marks: q.marks,
        totalAttempts: count,
        correctPct: accuracyPct,
        incorrectPct,
        unansweredPct: timeoutPct,
        accuracyPct,
        timeoutPct,
        mostSelectedWrongOption: mostSelectedWrongOption
          ? `Option ${mostSelectedWrongOption}`
          : 'None',
        isAtRisk: accuracyPct < 40 || timeoutPct > 30,
      };
    });

    return {
      totalQuestions: questions.length,
      aggregate: {
        totalAnswers,
        overallAccuracy:
          totalAnswers > 0
            ? Math.round((totalCorrect / totalAnswers) * 100)
            : 0,
        overallTimeoutRate:
          totalAnswers > 0
            ? Math.round((totalTimeouts / totalAnswers) * 100)
            : 0,
        avgTimePerAnswer:
          totalAnswers > 0
            ? Math.round((totalTimeSpent / totalAnswers) * 10) / 10
            : 0,
      },
      questions: items.sort((a, b) =>
        a.isAtRisk === b.isAtRisk ? 0 : a.isAtRisk ? -1 : 1,
      ),
    };
  }

  async studentsList(
    query: QueryAnalyticsStudentsDto,
    actor: AuthenticatedUser,
  ) {
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    const where: Prisma.StudentWhereInput = {};
    if (schoolId) where.schoolId = schoolId;
    if (query.classId) where.classId = query.classId;
    if (query.armId) where.armId = query.armId;
    if (query.search) {
      where.user = {
        OR: [
          { firstName: { contains: query.search, mode: 'insensitive' } },
          { lastName: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    let teacherSubjectIds: string[] | null = null;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (scope) {
        where.classId = { in: scope.classIds };
        teacherSubjectIds = scope.subjectIds;
      } else {
        where.classId = { in: [] };
        teacherSubjectIds = [];
      }
    } else if (actor.roleCode === RoleCode.STUDENT) {
      where.userId = actor.id;
    }

    const attemptExamWhere: Prisma.ExamWhereInput = {};
    if (query.termId) attemptExamWhere.termId = query.termId;
    if (query.sessionId) attemptExamWhere.sessionId = query.sessionId;
    if (query.subjectId) {
      attemptExamWhere.subjectId =
        teacherSubjectIds !== null
          ? teacherSubjectIds.includes(query.subjectId)
            ? query.subjectId
            : '__UNAUTHORIZED__'
          : query.subjectId;
    } else if (teacherSubjectIds !== null) {
      attemptExamWhere.subjectId = { in: teacherSubjectIds };
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [total, students] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.findMany({
        where,
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              email: true,
              username: true,
              attempts: {
                where: {
                  status: 'COMPLETED',
                  ...(Object.keys(attemptExamWhere).length > 0
                    ? { exam: attemptExamWhere }
                    : {}),
                },
                include: { cognitiveResult: true },
              },
            },
          },
          class: { select: { name: true } },
          arm: { select: { name: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const items = students.map((s) => {
      const cog = s.user.attempts
        .map((a) => a.cognitiveResult)
        .filter((c): c is NonNullable<typeof c> => Boolean(c));
      const avgAcc = cog.length
        ? Math.round(
            cog.reduce(
              (sum: number, c: { accuracy: number }) => sum + c.accuracy,
              0,
            ) / cog.length,
          )
        : 0;
      const avgFluency = cog.length
        ? Math.round(
            cog.reduce(
              (sum: number, c: { fluencyScore: number }) =>
                sum + c.fluencyScore,
              0,
            ) / cog.length,
          )
        : 0;

      return {
        id: s.id,
        userId: s.userId,
        name: `${s.user.firstName} ${s.user.lastName}`,
        email: s.user.email,
        class: s.class.name,
        arm: s.arm?.name ?? null,
        completedExams: s.user.attempts.length,
        avgAccuracy: avgAcc,
        avgFluency,
        status:
          avgAcc >= 70
            ? 'HIGH_PERFORMER'
            : avgAcc >= 50
              ? 'ON_TRACK'
              : 'NEEDS_ATTENTION',
      };
    });

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async teacherAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    const where: Prisma.TeacherWhereInput = {};
    if (schoolId) where.schoolId = schoolId;

    const teachers = await this.prisma.teacher.findMany({
      where,
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            teacherAssignments: {
              where: { isActive: true },
              include: {
                class: { select: { name: true } },
                subject: { select: { name: true } },
              },
            },
          },
        },
        school: { select: { name: true } },
      },
    });

    const teacherStats = await Promise.all(
      teachers.map(async (t) => {
        const exams = await this.prisma.exam.findMany({
          where: { teacherId: t.userId },
          select: { id: true, _count: { select: { attempts: true } } },
        });

        const attempts = await this.prisma.examAttempt.findMany({
          where: { exam: { teacherId: t.userId }, status: 'COMPLETED' },
          include: { cognitiveResult: true },
        });

        const assignedClasses = [
          ...new Set(t.user.teacherAssignments.map((a) => a.class.name)),
        ].join(', ');
        const assignedSubjects = [
          ...new Set(t.user.teacherAssignments.map((a) => a.subject.name)),
        ].join(', ');

        const uniqueStudents = new Set(attempts.map((a) => a.studentId)).size;

        const completedWithRes = attempts.filter((a) => a.cognitiveResult);
        const avgScore = completedWithRes.length
          ? Math.round(
              (completedWithRes.reduce(
                (s, a) =>
                  s + (a.cognitiveResult?.accuracy ?? a.accuracyScore ?? 0),
                0,
              ) /
                completedWithRes.length) *
                10,
            ) / 10
          : 0;

        const avgAccuracy = completedWithRes.length
          ? Math.round(
              (completedWithRes.reduce(
                (s, a) => s + (a.cognitiveResult?.accuracy ?? 0),
                0,
              ) /
                completedWithRes.length) *
                10,
            ) / 10
          : 0;

        const avgSpeedSec = completedWithRes.length
          ? Math.round(
              (completedWithRes.reduce(
                (s, a) => s + (a.cognitiveResult?.speedSeconds ?? 0),
                0,
              ) /
                completedWithRes.length) *
                10,
            ) / 10
          : 0;

        const avgFluency = completedWithRes.length
          ? Math.round(
              (completedWithRes.reduce(
                (s, a) => s + (a.cognitiveResult?.fluencyScore ?? 0),
                0,
              ) /
                completedWithRes.length) *
                10,
            ) / 10
          : 0;

        const rating =
          avgScore >= 85
            ? 'EXCEPTIONAL'
            : avgScore >= 75
              ? 'EXCELLENT'
              : avgScore >= 60
                ? 'GOOD'
                : 'NEEDS ATTENTION';

        return {
          id: t.id,
          name: `${t.user.firstName} ${t.user.lastName}`,
          email: t.user.email,
          school: t.school.name,
          assignedClasses: assignedClasses || 'General',
          assignedSubjects: assignedSubjects || 'Multiple',
          activeAssignmentsCount: t.user.teacherAssignments.length,
          examsCount: exams.length,
          examsCreated: exams.length,
          attemptsCount: attempts.length,
          totalStudentAttempts: attempts.length,
          studentsAssessed: uniqueStudents,
          averageScorePct: avgScore,
          averageAccuracyPct: avgAccuracy,
          averageResponseTimeSeconds: avgSpeedSec,
          fluencyIndex: avgFluency,
          rating,
        };
      }),
    );

    return {
      totalTeachers: teachers.length,
      teachers: teacherStats,
    };
  }

  async classAnalysis(actor: AuthenticatedUser, query: AnalyticsQueryDto = {}) {
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    const where: Prisma.ClassWhereInput = {};
    if (schoolId) where.schoolId = schoolId;
    if (query.classId) where.id = query.classId;

    const classes = await this.prisma.class.findMany({
      where,
      include: {
        _count: { select: { students: true, arms: true, exams: true } },
        arms: { select: { id: true, name: true } },
      },
      orderBy: { name: 'asc' },
    });

    const list = await Promise.all(
      classes.map(async (c) => {
        const attempts = await this.prisma.examAttempt.findMany({
          where: { exam: { classId: c.id }, status: 'COMPLETED' },
          include: {
            cognitiveResult: true,
            exam: { select: { passMark: true } },
          },
        });

        const completedCount = attempts.length;
        const avgAcc = completedCount
          ? Math.round(
              attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.accuracy ?? 0),
                0,
              ) / completedCount,
            )
          : 0;
        const avgSpeed = completedCount
          ? Math.round(
              (attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.speedSeconds ?? 0),
                0,
              ) /
                completedCount) *
                10,
            ) / 10
          : 0;

        let passed = 0;
        for (const a of attempts) {
          const passMark = a.exam.passMark ?? 50;
          const pct =
            a.totalMarks > 0
              ? Math.min(100, (a.totalMarksObtained / a.totalMarks) * 100)
              : 0;
          if (pct >= passMark) passed++;
        }

        const passRate = completedCount
          ? Math.round((passed / completedCount) * 100)
          : 0;

        return {
          id: c.id,
          name: c.name,
          studentsCount: c._count.students,
          armsCount: c._count.arms,
          examsCount: c._count.exams,
          completedAttemptsCount: completedCount,
          averageScorePct: avgAcc,
          passRatePct: passRate,
          failRatePct: completedCount ? 100 - passRate : 0,
          averageTimeSeconds: avgSpeed,
        };
      }),
    );

    return {
      totalClasses: classes.length,
      classes: list,
    };
  }

  async classArmAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    const where: Prisma.ClassArmWhereInput = {};
    if (schoolId) where.class = { schoolId };
    if (query.classId) where.classId = query.classId;
    if (query.armId) where.id = query.armId;

    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (scope) {
        if (scope.classArmIds.length > 0) {
          where.id = query.armId ? query.armId : { in: scope.classArmIds };
        } else if (scope.classIds.length > 0) {
          where.classId = { in: scope.classIds };
        }
      } else {
        where.id = { in: [] };
      }
    }

    const arms = await this.prisma.classArm.findMany({
      where,
      include: {
        class: { select: { id: true, name: true, levelOrder: true } },
        _count: { select: { students: true, exams: true } },
      },
      orderBy: [{ class: { levelOrder: 'asc' } }, { name: 'asc' }],
    });

    const list = await Promise.all(
      arms.map(async (arm) => {
        const attempts = await this.prisma.examAttempt.findMany({
          where: {
            OR: [
              { exam: { armId: arm.id } },
              { student: { student: { armId: arm.id } } },
            ],
            status: 'COMPLETED',
          },
          include: {
            cognitiveResult: true,
            exam: { select: { passMark: true } },
          },
        });

        const completedCount = attempts.length;
        const avgAcc = completedCount
          ? Math.round(
              attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.accuracy ?? 0),
                0,
              ) / completedCount,
            )
          : 0;
        const avgSpeed = completedCount
          ? Math.round(
              (attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.speedSeconds ?? 0),
                0,
              ) /
                completedCount) *
                10,
            ) / 10
          : 0;
        const avgFluency = completedCount
          ? Math.round(
              (attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.fluencyScore ?? 0),
                0,
              ) /
                completedCount) *
                10,
            ) / 10
          : 0;

        let passed = 0;
        let totalScoreSum = 0;
        for (const a of attempts) {
          const passMark = a.exam.passMark ?? 50;
          const pct =
            a.totalMarks > 0
              ? Math.min(100, (a.totalMarksObtained / a.totalMarks) * 100)
              : 0;
          totalScoreSum += pct;
          if (pct >= passMark) passed++;
        }

        const avgScore = completedCount
          ? Math.round((totalScoreSum / completedCount) * 10) / 10
          : 0;
        const passRate = completedCount
          ? Math.round((passed / completedCount) * 100)
          : 0;

        return {
          id: arm.id,
          armName: arm.name,
          className: arm.class.name,
          name: `${arm.class.name} - ${arm.name}`,
          studentsCount: arm._count.students,
          examsCount: arm._count.exams,
          completedAttemptsCount: completedCount,
          completedAttempts: completedCount,
          averageScorePct: avgScore,
          averageAccuracyPct: avgAcc,
          averageTimeSeconds: avgSpeed,
          averageFluencyScore: avgFluency,
          passRatePct: passRate,
          failRatePct: completedCount ? 100 - passRate : 0,
        };
      }),
    );

    return {
      totalArms: arms.length,
      arms: list,
    };
  }

  async subjectAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    const where: Prisma.SubjectWhereInput = {};
    if (schoolId) where.schoolId = schoolId;
    if (query.classId) where.classId = query.classId;
    if (query.subjectId) where.id = query.subjectId;

    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (scope) {
        if (query.subjectId && !scope.subjectIds.includes(query.subjectId)) {
          throw new ForbiddenException('You are not assigned to this subject');
        }
        if (query.classId && !scope.classIds.includes(query.classId)) {
          throw new ForbiddenException('You are not assigned to this class');
        }
        if (scope.subjectIds.length > 0) {
          where.id = query.subjectId
            ? query.subjectId
            : { in: scope.subjectIds };
        } else {
          where.id = { in: [] };
        }
        if (query.classId) {
          where.classId = query.classId;
        } else if (scope.classIds.length > 0) {
          where.classId = { in: scope.classIds };
        }
      } else {
        where.id = { in: [] };
      }
    }

    const subjects = await this.prisma.subject.findMany({
      where,
      include: {
        class: { select: { id: true, name: true, levelOrder: true } },
        _count: { select: { exams: true } },
      },
      orderBy: [{ class: { levelOrder: 'asc' } }, { name: 'asc' }],
    });

    const list = await Promise.all(
      subjects.map(async (s) => {
        const attemptWhere: Prisma.ExamAttemptWhereInput = {
          exam: {
            subjectId: s.id,
            ...(query.termId ? { termId: query.termId } : {}),
            ...(query.sessionId ? { sessionId: query.sessionId } : {}),
          },
          status: 'COMPLETED',
        };

        if (query.armId) {
          attemptWhere.OR = [
            { exam: { armId: query.armId } },
            { student: { student: { armId: query.armId } } },
          ];
        }

        const attempts = await this.prisma.examAttempt.findMany({
          where: attemptWhere,
          include: {
            cognitiveResult: true,
            exam: { select: { passMark: true } },
          },
        });

        const count = attempts.length;
        const avgAcc = count
          ? Math.round(
              attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.accuracy ?? 0),
                0,
              ) / count,
            )
          : 0;
        const avgSpeed = count
          ? Math.round(
              (attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.speedSeconds ?? 0),
                0,
              ) /
                count) *
                10,
            ) / 10
          : 0;

        let passed = 0;
        let totalScoreSum = 0;
        for (const a of attempts) {
          const passMark = a.exam.passMark ?? 50;
          const pct =
            a.totalMarks > 0
              ? Math.min(100, (a.totalMarksObtained / a.totalMarks) * 100)
              : 0;
          totalScoreSum += pct;
          if (pct >= passMark) passed++;
        }

        const avgScore = count
          ? Math.round((totalScoreSum / count) * 10) / 10
          : 0;

        const avgFluency = count
          ? Math.round(
              attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.fluencyScore ?? 0),
                0,
              ) / count,
            )
          : 0;

        const displayName = s.class?.name
          ? `${s.name} (${s.class.name})`
          : s.name;

        return {
          id: s.id,
          name: displayName,
          rawName: s.name,
          subject: displayName,
          className: s.class.name,
          examsCount: s._count.exams,
          attempts: count,
          completedAttempts: count,
          avgScorePct: avgScore,
          averageScorePct: avgScore,
          averageAccuracyPct: avgAcc,
          passRatePct: count ? Math.round((passed / count) * 100) : 0,
          avgSpeedSeconds: avgSpeed,
          avgFluencyScore: avgFluency,
        };
      }),
    );

    const subjectBreakdown = list.map((s) => ({
      subject: s.name,
      attempts: s.completedAttempts,
      avgScorePct: s.avgScorePct,
      avgSpeedSeconds: s.avgSpeedSeconds,
      avgFluencyScore: s.avgFluencyScore,
    }));

    return {
      totalSubjects: subjects.length,
      subjects: list,
      subjectBreakdown,
    };
  }

  async schoolAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const where: Prisma.SchoolWhereInput = { isActive: true };
    if (actor.roleCode !== RoleCode.SUPER_ADMIN && actor.schoolId) {
      where.id = actor.schoolId;
    } else if (query.schoolId) {
      where.id = query.schoolId;
    }

    const schools = await this.prisma.school.findMany({
      where,
      include: {
        _count: {
          select: {
            students: true,
            teachers: true,
            classes: true,
            exams: true,
          },
        },
      },
    });

    const list = await Promise.all(
      schools.map(async (s) => {
        const attempts = await this.prisma.examAttempt.findMany({
          where: { exam: { schoolId: s.id }, status: 'COMPLETED' },
          include: { cognitiveResult: true },
        });

        const count = attempts.length;
        const avgAcc = count
          ? Math.round(
              attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.accuracy ?? 0),
                0,
              ) / count,
            )
          : 0;
        const avgFluency = count
          ? Math.round(
              attempts.reduce(
                (sum, a) => sum + (a.cognitiveResult?.fluencyScore ?? 0),
                0,
              ) / count,
            )
          : 0;

        return {
          id: s.id,
          name: s.name,
          code: s.code,
          studentsCount: s._count.students,
          teachersCount: s._count.teachers,
          classesCount: s._count.classes,
          examsCount: s._count.exams,
          completedAttempts: count,
          averageAccuracyPct: avgAcc,
          averageFluencyScore: avgFluency,
        };
      }),
    );

    return {
      totalSchools: schools.length,
      schools: list.sort(
        (a, b) => b.averageFluencyScore - a.averageFluencyScore,
      ),
    };
  }

  async attendanceAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const attemptWhere = await this.getScopedAttemptWhere(actor, query);
    const attempts = await this.prisma.examAttempt.findMany({
      where: attemptWhere,
      select: { status: true, startedAt: true, submittedAt: true },
    });

    const totals: Record<string, number> = {
      TOTAL: attempts.length,
      NOT_STARTED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      TIMED_OUT: 0,
      ABANDONED: 0,
      SUBMITTED: 0,
    };

    for (const a of attempts) {
      const statusKey = String(a.status);
      if (totals[statusKey] !== undefined) {
        totals[statusKey]++;
      }
    }

    const completionRatePct =
      totals.TOTAL > 0
        ? Math.round((totals.COMPLETED / totals.TOTAL) * 100)
        : 0;
    const timeoutRatePct =
      totals.TOTAL > 0
        ? Math.round((totals.TIMED_OUT / totals.TOTAL) * 100)
        : 0;

    return {
      summary: totals,
      rates: {
        completionRatePct,
        timeoutRatePct,
      },
    };
  }

  async timeAnalysis(actor: AuthenticatedUser, query: AnalyticsQueryDto = {}) {
    const attemptWhere = await this.getScopedAttemptWhere(actor, query);
    const attempts = await this.prisma.examAttempt.findMany({
      where: { ...attemptWhere, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        exam: { select: { subject: { select: { name: true } } } },
        answers: {
          select: { timeTakenSeconds: true, isCorrect: true, timedOut: true },
        },
      },
      take: 100,
    });

    let totalPacingTime = 0;
    let totalQuestions = 0;
    let timedOutQuestions = 0;
    let totalFluencySum = 0;
    const subjectMap = new Map<
      string,
      { count: number; totalSpeed: number; totalFluency: number }
    >();

    for (const a of attempts) {
      totalFluencySum += a.cognitiveResult?.fluencyScore ?? 0;
      const subName = a.exam?.subject?.name ?? 'General';
      const cur = subjectMap.get(subName) ?? {
        count: 0,
        totalSpeed: 0,
        totalFluency: 0,
      };
      cur.count++;
      cur.totalSpeed += a.cognitiveResult?.speedSeconds ?? 0;
      cur.totalFluency += a.cognitiveResult?.fluencyScore ?? 0;
      subjectMap.set(subName, cur);

      for (const ans of a.answers) {
        totalQuestions++;
        totalPacingTime += ans.timeTakenSeconds ?? 0;
        if (ans.timedOut) timedOutQuestions++;
      }
    }

    const avgQuestionTimeSeconds =
      totalQuestions > 0
        ? Math.round((totalPacingTime / totalQuestions) * 10) / 10
        : 0;
    const questionTimeoutPct =
      totalQuestions > 0
        ? Math.round((timedOutQuestions / totalQuestions) * 100)
        : 0;

    const avgFluency = attempts.length
      ? Math.round((totalFluencySum / attempts.length) * 10) / 10
      : 0;

    const subjectBreakdown = Array.from(subjectMap.entries()).map(
      ([subject, data]) => ({
        subject,
        avgSpeedSeconds: Math.round((data.totalSpeed / data.count) * 10) / 10,
        avgFluencyScore: Math.round((data.totalFluency / data.count) * 10) / 10,
      }),
    );

    return {
      analyzedAttempts: attempts.length,
      totalQuestionsAnalyzed: totalQuestions,
      avgQuestionTimeSeconds,
      questionTimeoutPct,
      subjectBreakdown,
      metrics: {
        averageTimeSeconds: avgQuestionTimeSeconds,
        fluencyScore: avgFluency,
        completionRate:
          totalQuestions > 0
            ? Math.round(
                ((totalQuestions - timedOutQuestions) / totalQuestions) * 100,
              )
            : 0,
      },
    };
  }

  async trendAnalysis(actor: AuthenticatedUser, query: AnalyticsQueryDto = {}) {
    const attemptWhere = await this.getScopedAttemptWhere(actor, query);
    const [attempts, sessionTerms] = await Promise.all([
      this.prisma.examAttempt.findMany({
        where: { ...attemptWhere, status: 'COMPLETED' },
        include: {
          cognitiveResult: true,
          exam: {
            select: {
              termId: true,
              term: { select: { id: true, name: true, sequence: true } },
            },
          },
        },
        orderBy: { submittedAt: 'asc' },
        take: 200,
      }),
      this.getScopedSessionTerms(actor, query),
    ]);

    let points: Array<{
      label: string;
      attempts: number;
      accuracyPct: number;
      fluencyScore: number;
    }> = [];

    if (sessionTerms.length > 0) {
      points = sessionTerms.map((term) => {
        const termAttempts = attempts.filter(
          (a) => a.exam.termId === term.id || a.exam.term?.id === term.id,
        );
        const withCog = termAttempts.filter((a) => a.cognitiveResult !== null);
        const avgAcc = withCog.length
          ? Math.round(
              withCog.reduce(
                (sum, a) => sum + (a.cognitiveResult?.accuracy ?? 0),
                0,
              ) / withCog.length,
            )
          : 0;
        const avgFlu = withCog.length
          ? Math.round(
              withCog.reduce(
                (sum, a) => sum + (a.cognitiveResult?.fluencyScore ?? 0),
                0,
              ) / withCog.length,
            )
          : 0;

        return {
          label: term.name,
          attempts: termAttempts.length,
          accuracyPct: avgAcc,
          fluencyScore: avgFlu,
        };
      });
    } else {
      const termGroup = new Map<
        string,
        { count: number; sumAcc: number; sumFluency: number }
      >();

      for (const a of attempts) {
        const termName = a.exam.term?.name;
        if (!termName) continue;
        const cur = termGroup.get(termName) ?? {
          count: 0,
          sumAcc: 0,
          sumFluency: 0,
        };
        cur.count++;
        cur.sumAcc += a.cognitiveResult?.accuracy ?? a.accuracyScore;
        cur.sumFluency += a.cognitiveResult?.fluencyScore ?? a.fluencyScore;
        termGroup.set(termName, cur);
      }

      points = Array.from(termGroup.entries()).map(([term, data]) => ({
        label: term,
        attempts: data.count,
        accuracyPct: Math.round(data.sumAcc / data.count),
        fluencyScore: Math.round(data.sumFluency / data.count),
      }));
    }

    return {
      points,
      trends: points,
    };
  }

  async rankingAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const schoolId = this.getScopedSchoolId(actor, query.schoolId);
    const studentWhere: Prisma.StudentWhereInput = {};
    if (schoolId) studentWhere.schoolId = schoolId;
    if (query.classId) studentWhere.classId = query.classId;

    const students = await this.prisma.student.findMany({
      where: studentWhere,
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            attempts: {
              where: { status: 'COMPLETED' },
              include: { cognitiveResult: true },
            },
          },
        },
        class: { select: { name: true } },
      },
    });

    const ranked = students
      .map((s) => {
        const cogs = s.user.attempts
          .map((a) => a.cognitiveResult)
          .filter((c): c is NonNullable<typeof c> => Boolean(c));
        const avgFluency = cogs.length
          ? Math.round(
              cogs.reduce(
                (sum: number, c: { fluencyScore: number }) =>
                  sum + c.fluencyScore,
                0,
              ) / cogs.length,
            )
          : 0;
        const avgAcc = cogs.length
          ? Math.round(
              cogs.reduce(
                (sum: number, c: { accuracy: number }) => sum + c.accuracy,
                0,
              ) / cogs.length,
            )
          : 0;

        return {
          studentId: s.id,
          name: `${s.user.firstName} ${s.user.lastName}`,
          className: s.class.name,
          completedExams: s.user.attempts.length,
          avgAccuracyPct: avgAcc,
          fluencyScore: avgFluency,
        };
      })
      .sort((a, b) => b.fluencyScore - a.fluencyScore)
      .slice(0, 20);

    return {
      leaderboard: ranked.map((r, idx) => ({ rank: idx + 1, ...r })),
    };
  }

  async progressAnalysis(
    actor: AuthenticatedUser,
    query: AnalyticsQueryDto = {},
  ) {
    const attemptWhere = await this.getScopedAttemptWhere(actor, query);
    const attempts = await this.prisma.examAttempt.findMany({
      where: { ...attemptWhere, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        exam: { select: { term: { select: { name: true } } } },
      },
      orderBy: { submittedAt: 'asc' },
    });

    const half = Math.floor(attempts.length / 2);
    const firstHalf = attempts.slice(0, half);
    const secondHalf = attempts.slice(half);

    const avgFirst = firstHalf.length
      ? firstHalf.reduce((s, a) => s + (a.cognitiveResult?.accuracy ?? 0), 0) /
        firstHalf.length
      : 0;
    const avgSecond = secondHalf.length
      ? secondHalf.reduce((s, a) => s + (a.cognitiveResult?.accuracy ?? 0), 0) /
        secondHalf.length
      : 0;

    const deltaPct = Math.round((avgSecond - avgFirst) * 10) / 10;

    return {
      baselineAccuracyPct: Math.round(avgFirst * 10) / 10,
      currentAccuracyPct: Math.round(avgSecond * 10) / 10,
      improvementDeltaPct: deltaPct,
      isImproving: deltaPct >= 0,
    };
  }

  async reportsExport(actor: AuthenticatedUser, query: AnalyticsQueryDto = {}) {
    const attemptWhere = await this.getScopedAttemptWhere(actor, query);
    const attempts = await this.prisma.examAttempt.findMany({
      where: attemptWhere,
      include: {
        student: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            student: { select: { class: { select: { name: true } } } },
          },
        },
        exam: {
          select: {
            title: true,
            subject: { select: { name: true } },
            passMark: true,
          },
        },
        cognitiveResult: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    const rows = attempts.map((a) => {
      const scoreObtained = a.totalMarksObtained;
      const pct =
        a.totalMarks > 0
          ? Math.min(
              100,
              Math.round((a.totalMarksObtained / a.totalMarks) * 1000) / 10,
            )
          : 0;
      return {
        attemptId: a.id,
        studentName: `${a.student.firstName} ${a.student.lastName}`,
        studentEmail: a.student.email,
        className: a.student.student?.class?.name ?? 'N/A',
        examTitle: a.exam.title,
        subject: a.exam.subject.name,
        status: a.status,
        scoreObtained,
        totalMarks: a.totalMarks,
        scorePercentage: pct,
        passed: pct >= (a.exam.passMark ?? 50),
        accuracyPct: a.cognitiveResult?.accuracy ?? 0,
        speedSeconds: a.cognitiveResult?.speedSeconds ?? 0,
        fluencyScore: a.cognitiveResult?.fluencyScore ?? 0,
        date: a.submittedAt ?? a.createdAt,
      };
    });

    return {
      generatedAt: new Date().toISOString(),
      recordCount: rows.length,
      rows,
    };
  }

  async schoolComparison() {
    const schools = await this.prisma.school.findMany({
      where: { isActive: true },
      select: { id: true, name: true, code: true },
    });
    return schools;
  }

  async studentAnalytics(
    id: string,
    actor: AuthenticatedUser,
    termId?: string,
  ) {
    const student = await this.prisma.student.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
        class: { select: { name: true } },
        arm: { select: { name: true } },
        school: { select: { id: true, name: true } },
      },
    });

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    await assertStudentAccess(this.prisma, student.id, actor);

    let teacherSubjectIds: string[] | null = null;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      teacherSubjectIds = scope ? scope.subjectIds : [];
    }

    const attemptWhere: Prisma.ExamAttemptWhereInput = {
      OR: [{ studentId: student.id }, { studentId: student.userId }],
      ...(teacherSubjectIds !== null
        ? {
            exam: {
              subjectId: { in: teacherSubjectIds },
              ...(termId && termId !== 'ALL'
                ? {
                    OR: [
                      { termId },
                      {
                        term: {
                          name: { contains: termId, mode: 'insensitive' },
                        },
                      },
                    ],
                  }
                : {}),
            },
          }
        : termId && termId !== 'ALL'
          ? {
              exam: {
                OR: [
                  { termId },
                  {
                    term: {
                      name: { contains: termId, mode: 'insensitive' },
                    },
                  },
                ],
              },
            }
          : {}),
    };

    // Fetch student's exam attempts with cognitive results
    const attempts = await this.prisma.examAttempt.findMany({
      where: attemptWhere,
      include: {
        exam: {
          select: {
            title: true,
            class: { select: { name: true } },
            subject: { select: { name: true } },
            term: { select: { name: true } },
          },
        },
        cognitiveResult: true,
      },
      orderBy: { submittedAt: 'desc' },
    });

    const activeConfig =
      await this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: {
          status: FluencyConfigStatus.ACTIVE,
          OR: [
            { schoolId: student.schoolId ?? actor.schoolId ?? undefined },
            { scope: 'GLOBAL' },
          ],
        },
        orderBy: { activatedAt: 'desc' },
      });
    const gradingScale =
      (activeConfig?.gradingScale as Array<{
        grade: string;
        minScore: number;
        remark: string;
      }>) ?? null;

    const formattedAttempts = attempts.map((a) => {
      const accuracy = a.cognitiveResult
        ? a.cognitiveResult.accuracy
        : a.totalAnswered > 0
          ? Math.round((a.totalCorrect / a.totalAnswered) * 100 * 10) / 10
          : (a.accuracyScore ?? 0);

      const speedSeconds = a.cognitiveResult
        ? a.cognitiveResult.speedSeconds
        : a.totalAnswered > 0
          ? Math.round(a.totalTimeSpentSeconds / a.totalAnswered)
          : 0;

      const speedScore = a.cognitiveResult
        ? a.cognitiveResult.speedScore
        : (a.speedScore ?? 0);

      const fluencyScore = a.cognitiveResult
        ? a.cognitiveResult.fluencyScore
        : (a.fluencyScore ?? 0);

      return {
        exam: a.exam.title ?? 'Exam',
        term: a.exam.term?.name ?? 'Term',
        class: a.exam.class.name ?? 'Class',
        submittedAt: a.submittedAt?.toISOString() ?? a.createdAt.toISOString(),
        cognitiveResult: {
          id: a.cognitiveResult?.id ?? a.id,
          attemptId: a.id,
          studentId: a.studentId,
          examId: a.examId,
          accuracy,
          speedSeconds,
          speedScore,
          consistency: a.cognitiveResult?.efficiency ?? a.efficiencyScore ?? 80,
          efficiency: a.cognitiveResult?.efficiency ?? a.efficiencyScore ?? 80,
          fluencyScore,
          fluencyLevel:
            fluencyScore != null
              ? getFluencyRemarkFromScale(fluencyScore, gradingScale)
              : 'N/A',
          computedAt:
            a.cognitiveResult?.computedAt.toISOString() ??
            a.createdAt.toISOString(),
        },
      };
    });

    // Fetch class progress history if any
    const histories = await this.prisma.studentProgressHistory.findMany({
      where: { studentId: student.userId },
      include: {
        session: { select: { name: true } },
        class: { select: { name: true } },
        term: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formattedHistory = histories.map((h) => ({
      session: h.session.name,
      class: h.class.name,
      arm: null as string | null,
      startDate: h.createdAt.toISOString(),
      endDate: null as string | null,
    }));

    const studentName = student.user
      ? `${student.user.firstName} ${student.user.lastName}`.trim()
      : 'Student';

    return {
      student: {
        id: student.id,
        name: studentName,
        admissionNumber: student.admissionNumber ?? null,
      },
      attempts: formattedAttempts,
      classHistory: formattedHistory,
    };
  }

  getScoringFormula() {
    return {
      version: '2.0.0',
      name: 'TCFA Cognitive Fluency Index (CFI) Standard Model',
      formula:
        'CFI = (0.50 * Accuracy) + (0.40 * SpeedScore) + (0.10 * Consistency)',
      weights: {
        accuracy: 0.5,
        speedScore: 0.4,
        consistency: 0.1,
      },
      definitions: [
        {
          metric: 'Accuracy (%)',
          formula: '(Correct Answers / Answered Questions) * 100',
          description: 'Percentage of answered questions answered correctly',
        },
        {
          metric: 'Question Speed Score (0-100)',
          formula:
            'max(0, min(100, ((TimeLimit - TimeUsed + 1) / TimeLimit) * 100))',
          description:
            'Dynamic per-question speed score relative to time limit',
        },
        {
          metric: 'Consistency Score (0-100)',
          formula: 'max(0, min(100, (1 - SD(TimeUtilization)) * 100))',
          description:
            'Standard deviation of time utilization (Time Used / Time Limit) across questions',
        },
        {
          metric: 'Completion Rate (%)',
          formula: '(Answered Questions / Total Questions) * 100',
          description:
            'Separate diagnostic tracking test completion (excluded from CFI)',
        },
      ],
      limitations:
        'The Cognitive Fluency Index measures test-taking pacing and accuracy indicators. It is not a clinical or psychometric IQ measurement.',
    };
  }

  simulateFluency(dto: {
    accuracy?: number;
    speedScore?: number;
    completionRate?: number;
    consistency?: number;
  }) {
    const acc = Math.min(100, Math.max(0, dto.accuracy ?? 80));
    const speed = Math.min(100, Math.max(0, dto.speedScore ?? 75));
    const comp = Math.min(100, Math.max(0, dto.completionRate ?? 90));
    const cons = Math.min(100, Math.max(0, dto.consistency ?? 85));

    const accuracyContribution = Math.round(acc * 0.5 * 100) / 100;
    const speedContribution = Math.round(speed * 0.4 * 100) / 100;
    const consistencyContribution = Math.round(cons * 0.1 * 100) / 100;

    const fluencyIndex =
      Math.round(
        (accuracyContribution + speedContribution + consistencyContribution) *
          10,
      ) / 10;
    const fluencyLevel =
      fluencyIndex >= 85
        ? 'EXCEPTIONAL'
        : fluencyIndex >= 70
          ? 'HIGH'
          : fluencyIndex >= 50
            ? 'MODERATE'
            : 'LOW';

    return {
      inputs: {
        accuracy: acc,
        speedScore: speed,
        completionRate: comp,
        consistency: cons,
      },
      contributions: {
        accuracyContribution,
        speedContribution,
        consistencyContribution,
      },
      fluencyIndex,
      fluencyLevel,
    };
  }
}
