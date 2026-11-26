import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AcademicSessionStatus,
  ReportType,
  RoleCode,
} from '../../generated/prisma/enums';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  schoolScopeOf,
  requireSchoolScope,
  assertSameSchool,
  assertExamAccess,
  assertStudentAccess,
  resolveTeacherScope,
  TeacherScope,
} from '../../common/helpers/access';
import { ClassPerformanceReportQueryDto } from './dto/class-performance-report.dto';
import {
  PeriodQuestionItem,
  aggregatePeriodMetrics,
  CfiWeights,
  DEFAULT_CFI_WEIGHTS,
} from '../scoring/scoring.service';

export interface StudentClassSubjectRow {
  subjectId: string;
  subjectName: string;
  isAssessed: boolean;
  scoreObtained: number | null;
  totalMarks: number | null;
  percentageScore: number | null;
  classAveragePct: number | null;
  classHighestScore: number | null;
  classLowestScore: number | null;
  positionInSubject: number | null;
  totalRankedInSubject: number;
  accuracyPct: number | null;
  speedScore: number | null;
  speedSeconds: number | null;
  consistencyPct: number | null;
  completionRatePct: number | null;
  fluencyIndex: number | null;
  grade: string;
  remark: string;
}

export interface ClassReportStudentRow {
  rank: number | null;
  studentId: string;
  studentName: string;
  studentCode: string;
  gender: string | null;
  className: string;
  armName: string | null;
  isAssessed: boolean;
  status: string;
  totalScoreObtained: number | null;
  totalPossibleScore: number | null;
  percentageScore: number | null;
  baseAcademicScore: number | null;
  speedBonus: number | null;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  timeoutCount: number;
  accuracyPct: number | null;
  averageResponseTimeSeconds: number | null;
  speedScore: number | null;
  consistencyPct: number | null;
  completionRatePct: number | null;
  cognitiveFluencyIndex: number | null;
  periodCfi: number | null;
  passed: boolean | null;
  grade?: string;
  academicRemark?: string;
  subjectBreakdown: Array<{
    subjectName: string;
    scoreObtained: number;
    totalMarks: number;
    percentage: number;
    accuracyPct: number;
    speedScore: number;
    speedSeconds: number;
    consistencyPct: number | null;
    fluencyIndex: number;
  }>;
  allClassSubjects: StudentClassSubjectRow[];
}

export function toTitleCase(str?: string | null): string {
  if (!str) return '';
  const minorWords = new Set([
    'and',
    'or',
    'of',
    'for',
    'in',
    'on',
    'at',
    'to',
    'a',
    'an',
    'the',
  ]);
  const acronyms: Record<string, string> = {
    cbt: 'CBT',
    ict: 'ICT',
    cfi: 'CFI',
    tcfa: 'TCFA',
    ai: 'AI',
    stem: 'STEM',
    jss: 'JSS',
    sss: 'SSS',
    pr: 'PR',
    i: 'I',
    ii: 'II',
    iii: 'III',
    iv: 'IV',
    v: 'V',
    vi: 'VI',
    vii: 'VII',
    viii: 'VIII',
    ix: 'IX',
    x: 'X',
  };

  return str
    .toLowerCase()
    .split(/\s+/)
    .map((word, index) => {
      const clean = word.replace(/[^a-z0-9]/g, '');
      if (acronyms[clean]) {
        return word.replace(new RegExp(clean, 'i'), acronyms[clean]);
      }
      if (word.length === 1) {
        return word.toUpperCase();
      }
      if (index > 0 && minorWords.has(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async generate(
    type: ReportType,
    filters: Record<string, unknown>,
    actor: AuthenticatedUser,
  ) {
    const schoolId =
      actor.roleCode === RoleCode.SUPER_ADMIN
        ? (filters.schoolId as string | undefined)
        : requireSchoolScope(actor);

    if (!schoolId) {
      throw new BadRequestException(
        'A schoolId is required to generate a report',
      );
    }

    if (actor.roleCode === RoleCode.TEACHER) {
      await this.assertTeacherReportScope(type, filters, actor);
    }

    const data = await this.buildReport(type, schoolId, filters);
    const narrative = this.generateNarrative(type, data);

    const report = await this.prisma.report.create({
      data: {
        schoolId,
        examId: filters.examId as string | undefined,
        type,
        title: this.generateTitle(type, filters),
        filters: filters as Prisma.InputJsonValue,
        summary: { ...data, narrative },
        generatedById: actor.id,
      },
    });

    return { report, data, narrative };
  }

  async generateClassPerformanceReport(
    query: ClassPerformanceReportQueryDto,
    actor: AuthenticatedUser,
  ) {
    let schoolId =
      actor.roleCode === RoleCode.SUPER_ADMIN
        ? (query.schoolId ?? actor.schoolId)
        : requireSchoolScope(actor);

    if (!schoolId && actor.roleCode === RoleCode.SUPER_ADMIN) {
      const defaultSchool = await this.prisma.school.findFirst({
        where: { isActive: true },
        select: { id: true },
      });
      schoolId = defaultSchool?.id ?? null;
    }

    if (!schoolId) {
      throw new BadRequestException(
        'A schoolId is required for this report. Please select or create a school first.',
      );
    }

    let teacherScope: TeacherScope | null = null;

    if (actor.roleCode === RoleCode.TEACHER) {
      teacherScope = await resolveTeacherScope(this.prisma, actor);
      if (!teacherScope || teacherScope.classIds.length === 0) {
        throw new ForbiddenException('You are not assigned to any class');
      }
      if (query.classId && !teacherScope.classIds.includes(query.classId)) {
        throw new ForbiddenException('You are not assigned to this class');
      }
      if (query.armId && !teacherScope.classArmIds.includes(query.armId)) {
        throw new ForbiddenException('You are not assigned to this class arm');
      }
      if (
        query.subjectId &&
        !teacherScope.subjectIds.includes(query.subjectId)
      ) {
        throw new ForbiddenException('You are not assigned to this subject');
      }
      if (query.examId) {
        const exam = await this.prisma.exam.findUnique({
          where: { id: query.examId },
        });
        if (!exam) throw new NotFoundException('Exam not found');
        await assertExamAccess(this.prisma, exam, actor);
      }
      if (query.studentId) {
        await assertStudentAccess(this.prisma, query.studentId, actor);
      }
    }

    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        name: true,
        code: true,
        logoUrl: true,
        address: true,
        motto: true,
        phone: true,
        section: true,
      },
    });
    if (!school) throw new NotFoundException('School not found');

    const [cls, arm, subject, exam, session, term] = await Promise.all([
      query.classId
        ? this.prisma.class.findUnique({ where: { id: query.classId } })
        : null,
      query.armId
        ? this.prisma.classArm.findUnique({ where: { id: query.armId } })
        : null,
      query.subjectId
        ? this.prisma.subject.findUnique({ where: { id: query.subjectId } })
        : null,
      query.examId
        ? this.prisma.exam.findUnique({ where: { id: query.examId } })
        : null,
      query.sessionId
        ? this.prisma.academicSession.findUnique({
            where: { id: query.sessionId },
          })
        : null,
      query.termId
        ? this.prisma.term.findUnique({ where: { id: query.termId } })
        : null,
    ]);

    const studentWhere: Prisma.StudentWhereInput = {
      schoolId,
      isActive: true,
    };
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (scope) {
        studentWhere.classId = { in: scope.classIds };
      }
    }
    if (query.classId) studentWhere.classId = query.classId;
    if (query.armId) studentWhere.armId = query.armId;
    if (query.studentId) {
      studentWhere.OR = [{ id: query.studentId }, { userId: query.studentId }];
    }

    const students = await this.prisma.student.findMany({
      where: studentWhere,
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            username: true,
            admissionNumber: true,
            gender: true,
          },
        },
        class: { select: { name: true } },
        arm: { select: { name: true } },
      },
    });

    let activeSession = session;
    if (!activeSession && schoolId) {
      activeSession = await this.prisma.academicSession.findFirst({
        where: {
          schoolId,
          OR: [{ isCurrent: true }, { status: AcademicSessionStatus.ACTIVE }],
        },
        orderBy: [{ isCurrent: 'desc' }, { updatedAt: 'desc' }],
      });
    }

    const examWhere: Prisma.ExamWhereInput = {
      schoolId,
      ...(query.classId ? { classId: query.classId } : {}),
      ...(query.armId ? { armId: query.armId } : {}),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.examId ? { id: query.examId } : {}),
      ...(query.sessionId
        ? { sessionId: query.sessionId }
        : activeSession
          ? { sessionId: activeSession.id }
          : {}),
    };

    if (query.termId) {
      const isCuid = query.termId.startsWith('c') && query.termId.length > 15;
      if (isCuid) {
        examWhere.termId = query.termId;
      } else {
        examWhere.term = {
          name: { equals: query.termId, mode: 'insensitive' },
        };
      }
    }

    if (actor.roleCode === RoleCode.TEACHER && teacherScope) {
      examWhere.OR = [
        { teacherId: actor.id },
        {
          classId: { in: teacherScope.classIds },
          subjectId: { in: teacherScope.subjectIds },
        },
      ];
    }

    const classSubjectList = query.classId
      ? await this.prisma.subject.findMany({
          where: {
            schoolId,
            ...(actor.roleCode === RoleCode.TEACHER && teacherScope
              ? { id: { in: teacherScope.subjectIds } }
              : {}),
            OR: [
              { classId: query.classId },
              { exams: { some: { classId: query.classId } } },
              { teacherAssignments: { some: { classId: query.classId } } },
            ],
          },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        })
      : [];

    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        status: 'COMPLETED',
        exam: examWhere,
      },
      include: {
        cognitiveResult: true,
        answers: {
          include: {
            question: {
              select: {
                id: true,
                marks: true,
                timeLimitSeconds: true,
              },
            },
          },
        },
        exam: {
          select: {
            id: true,
            title: true,
            passMark: true,
            totalMarks: true,
            correctScore: true,
            durationSeconds: true,
            perQuestionTimeSeconds: true,
            subject: { select: { id: true, name: true } },
            class: { select: { id: true, name: true } },
          },
        },
      },
    });

    const classSubjectsMap = new Map<string, { id: string; name: string }>();
    classSubjectList.forEach((s) =>
      classSubjectsMap.set(s.id, {
        id: s.id,
        name: s.name,
      }),
    );
    attempts.forEach((a) => {
      if (a.exam.subject) {
        classSubjectsMap.set(a.exam.subject.id, {
          id: a.exam.subject.id,
          name: a.exam.subject.name,
        });
      }
    });
    const classSubjects = Array.from(classSubjectsMap.values());

    const activeConfig =
      await this.prisma.cognitiveFluencyConfiguration.findFirst({
        where: {
          status: 'ACTIVE',
          OR: [{ schoolId: schoolId }, { scope: 'GLOBAL' }],
        },
        orderBy: { activatedAt: 'desc' },
      });

    const cfiWeights: CfiWeights = {
      accuracyWeight:
        activeConfig?.accuracyWeight ?? DEFAULT_CFI_WEIGHTS.accuracyWeight,
      speedWeight: activeConfig?.speedWeight ?? DEFAULT_CFI_WEIGHTS.speedWeight,
      consistencyWeight:
        activeConfig?.consistencyWeight ??
        DEFAULT_CFI_WEIGHTS.consistencyWeight,
    };

    const rawScale = activeConfig?.gradingScale as
      | Array<{
          grade: string;
          minScore: number;
          remark: string;
        }>
      | undefined
      | null;
    const sortedScale =
      rawScale && Array.isArray(rawScale) && rawScale.length > 0
        ? [...rawScale].sort((a, b) => b.minScore - a.minScore)
        : [];

    const getGradeAndRemark = (
      pct: number | null,
    ): { grade: string; remark: string } => {
      if (pct === null || pct === undefined || isNaN(pct)) {
        return { grade: 'N/A', remark: 'Not Assessed' };
      }
      if (sortedScale.length === 0) {
        return { grade: 'N/A', remark: 'N/A' };
      }
      for (const rule of sortedScale) {
        if (pct >= rule.minScore) {
          return { grade: rule.grade, remark: rule.remark || rule.grade };
        }
      }
      const lowest = sortedScale[sortedScale.length - 1];
      return {
        grade: lowest?.grade || 'N/A',
        remark: lowest?.remark || lowest?.grade || 'N/A',
      };
    };

    const subjectStatsMap = new Map<
      string,
      {
        subjectId: string;
        subjectName: string;
        scores: Array<{
          studentId: string;
          scoreObtained: number | null;
          totalMarks: number | null;
          percentageScore: number | null;
          accuracyPct: number | null;
          speedScore: number | null;
          speedSeconds: number | null;
          consistencyPct: number | null;
          completionRatePct: number | null;
          fluencyIndex: number | null;
        }>;
        classAveragePct: number | null;
        highestScore: number | null;
        lowestScore: number | null;
      }
    >();

    classSubjects.forEach((sub) => {
      subjectStatsMap.set(sub.id, {
        subjectId: sub.id,
        subjectName: sub.name,
        scores: [],
        classAveragePct: null,
        highestScore: null,
        lowestScore: null,
      });
    });

    attempts.forEach((a) => {
      const subId = a.exam.subject.id;
      const subStat = subjectStatsMap.get(subId) ?? {
        subjectId: subId,
        subjectName: a.exam.subject.name,
        scores: [],
        classAveragePct: null,
        highestScore: null,
        lowestScore: null,
      };

      const defaultTimeLimit =
        a.exam.perQuestionTimeSeconds ??
        (a.exam.durationSeconds > 0 && a.answers.length > 0
          ? Math.round(a.exam.durationSeconds / a.answers.length)
          : 30);

      const totalExamMarks =
        a.exam.totalMarks ||
        (a.exam.correctScore ?? 1) * a.answers.length ||
        100;
      const numQuestions = a.answers.length || 1;
      const defaultQuestionMarks = totalExamMarks / numQuestions;

      let attemptMarksAwarded = 0;
      let attemptSpeedBonus = 0;

      const attemptQItems: PeriodQuestionItem[] = a.answers.map((ans) => {
        const qLimit = ans.question?.timeLimitSeconds ?? defaultTimeLimit;
        const qUsed =
          ans.isAnswered && ans.timeTakenSeconds !== null
            ? ans.timeTakenSeconds
            : ans.timedOut
              ? qLimit
              : (ans.timeTakenSeconds ?? qLimit);
        const questionMarks = defaultQuestionMarks;
        const marksAwarded =
          ans.marksAwarded != null && Number(ans.marksAwarded) > 0
            ? Number(ans.marksAwarded)
            : ans.isCorrect
              ? Number(ans.question?.marks ?? 1) *
                Number(a.exam.correctScore ?? 1)
              : 0;
        const speedBonusAwarded = Number(ans.speedBonusAwarded ?? 0);

        attemptMarksAwarded += marksAwarded;
        attemptSpeedBonus += speedBonusAwarded;

        return {
          isAnswered: ans.isAnswered,
          isCorrect: ans.isCorrect,
          timedOut: ans.timedOut,
          timeUsed: qUsed,
          timeLimit: qLimit,
          marks: questionMarks,
          marksAwarded,
          speedBonusAwarded,
          totalMarks: questionMarks,
        };
      });

      const subAgg = aggregatePeriodMetrics(attemptQItems, cfiWeights);
      const scoreObtained = Math.min(
        totalExamMarks,
        Number((attemptMarksAwarded + attemptSpeedBonus).toFixed(2)),
      );
      const percentageScore =
        totalExamMarks > 0
          ? Math.min(
              100,
              Math.round((scoreObtained / totalExamMarks) * 1000) / 10,
            )
          : null;

      subStat.scores.push({
        studentId: a.studentId,
        scoreObtained,
        totalMarks: totalExamMarks,
        percentageScore,
        accuracyPct:
          subAgg.accuracyPct !== null
            ? Math.round(subAgg.accuracyPct * 10) / 10
            : null,
        speedScore:
          subAgg.speedScore !== null
            ? Math.round(subAgg.speedScore * 10) / 10
            : null,
        speedSeconds:
          subAgg.averageResponseTimeSeconds !== null
            ? Math.round(subAgg.averageResponseTimeSeconds * 10) / 10
            : null,
        consistencyPct:
          subAgg.consistencyScore !== null
            ? Math.round(subAgg.consistencyScore * 10) / 10
            : null,
        completionRatePct:
          subAgg.completionRatePct !== null
            ? Math.round(subAgg.completionRatePct * 10) / 10
            : null,
        fluencyIndex:
          subAgg.periodCfi !== null
            ? Math.round(subAgg.periodCfi * 10) / 10
            : null,
      });

      subjectStatsMap.set(subId, subStat);
    });

    subjectStatsMap.forEach((stat) => {
      const assessedScores = stat.scores.filter(
        (x) => x.percentageScore !== null,
      );
      if (assessedScores.length > 0) {
        const sumPct = assessedScores.reduce(
          (s, x) => s + (x.percentageScore ?? 0),
          0,
        );
        stat.classAveragePct =
          Math.round((sumPct / assessedScores.length) * 10) / 10;
        stat.highestScore = Math.max(
          ...assessedScores.map((x) => x.percentageScore ?? 0),
        );
        stat.lowestScore = Math.min(
          ...assessedScores.map((x) => x.percentageScore ?? 0),
        );
        stat.scores.sort((a, b) => {
          // Primary: Percentage score (descending)
          const bPct = b.percentageScore ?? 0;
          const aPct = a.percentageScore ?? 0;
          if (Math.abs(bPct - aPct) > 0.001) return bPct - aPct;

          // Tie-breaker 1: Total score obtained (descending)
          const bScore = b.scoreObtained ?? 0;
          const aScore = a.scoreObtained ?? 0;
          if (Math.abs(bScore - aScore) > 0.001) return bScore - aScore;

          // Tie-breaker 2: Cognitive Fluency Index / CFI (descending)
          const bCfi = b.fluencyIndex ?? 0;
          const aCfi = a.fluencyIndex ?? 0;
          if (Math.abs(bCfi - aCfi) > 0.001) return bCfi - aCfi;

          // Tie-breaker 3: Accuracy rate (descending)
          const bAcc = b.accuracyPct ?? 0;
          const aAcc = a.accuracyPct ?? 0;
          if (Math.abs(bAcc - aAcc) > 0.001) return bAcc - aAcc;

          // Tie-breaker 4: Speed score (descending)
          const bSpd = b.speedScore ?? 0;
          const aSpd = a.speedScore ?? 0;
          if (Math.abs(bSpd - aSpd) > 0.001) return bSpd - aSpd;

          // Tie-breaker 5: Consistency % (descending)
          const bCns = b.consistencyPct ?? 0;
          const aCns = a.consistencyPct ?? 0;
          if (Math.abs(bCns - aCns) > 0.001) return bCns - aCns;

          return a.studentId.localeCompare(b.studentId);
        });
      } else {
        stat.classAveragePct = null;
        stat.highestScore = null;
        stat.lowestScore = null;
      }
    });

    const rankingMethod = query.rankingMethod ?? 'OVERALL_BEST';

    const rankingLabels: Record<string, string> = {
      OVERALL_BEST: 'Overall Best (Cognitive Fluency Index)',
      COGNITIVE_FLUENCY: 'Cognitive Fluency Index (CFI)',
      HIGHEST_SCORE: 'Highest Academic Score (%)',
      ACADEMIC_SCORE: 'Academic Performance (%)',
      HIGHEST_ACCURACY: 'Highest Accuracy Rate (%)',
      HIGHEST_SPEED: 'Highest Standardized Speed Score',
      FASTEST_RESPONSE: 'Fastest Response Time (Seconds)',
      BEST_SPEED_ACCURACY: 'Best Speed + Accuracy Balance',
      HIGHEST_FLUENCY: 'Highest Cognitive Fluency Index',
      LOWEST_PERFORMANCE: 'Lowest Academic Performance (Remedial Focus)',
      ALPHABETICAL: 'Alphabetical Order (Student Name)',
    };

    const studentRows: ClassReportStudentRow[] = students.map(
      (st): ClassReportStudentRow => {
        const stAttempts = attempts.filter(
          (a) => a.studentId === st.userId || a.studentId === st.id,
        );

        const stAllQItems: PeriodQuestionItem[] = [];
        let stTotalPossibleMarks = 0;
        let stTotalScoreObtained = 0;
        let stTotalBaseMarks = 0;
        let stTotalSpeedBonus = 0;

        stAttempts.forEach((a) => {
          const defaultTimeLimit =
            a.exam.perQuestionTimeSeconds ??
            (a.exam.durationSeconds > 0 && a.answers.length > 0
              ? Math.round(a.exam.durationSeconds / a.answers.length)
              : 30);
          const totalExamMarks =
            a.exam.totalMarks ||
            (a.exam.correctScore ?? 1) * a.answers.length ||
            100;
          stTotalPossibleMarks += totalExamMarks;

          const numQuestions = a.answers.length || 1;
          const defaultQuestionMarks = totalExamMarks / numQuestions;

          let attemptMarksObtained = 0;
          let attemptSpeedBonus = 0;

          a.answers.forEach((ans) => {
            const qLimit = ans.question?.timeLimitSeconds ?? defaultTimeLimit;
            const qUsed =
              ans.isAnswered && ans.timeTakenSeconds !== null
                ? ans.timeTakenSeconds
                : ans.timedOut
                  ? qLimit
                  : (ans.timeTakenSeconds ?? qLimit);
            const questionMarks = defaultQuestionMarks;
            const marksAwarded =
              ans.marksAwarded != null && Number(ans.marksAwarded) > 0
                ? Number(ans.marksAwarded)
                : ans.isCorrect
                  ? Number(ans.question?.marks ?? 1) *
                    Number(a.exam.correctScore ?? 1)
                  : 0;
            const speedBonusAwarded = Number(ans.speedBonusAwarded ?? 0);

            attemptMarksObtained += marksAwarded;
            attemptSpeedBonus += speedBonusAwarded;

            stAllQItems.push({
              isAnswered: ans.isAnswered,
              isCorrect: ans.isCorrect,
              timedOut: ans.timedOut,
              timeUsed: qUsed,
              timeLimit: qLimit,
              marks: questionMarks,
              marksAwarded,
              speedBonusAwarded,
              totalMarks: questionMarks,
            });
          });

          stTotalBaseMarks += attemptMarksObtained;
          stTotalSpeedBonus += attemptSpeedBonus;
          stTotalScoreObtained += Math.min(
            totalExamMarks,
            Number((attemptMarksObtained + attemptSpeedBonus).toFixed(2)),
          );
        });

        const stAgg = aggregatePeriodMetrics(stAllQItems, cfiWeights);

        const bySub = new Map<
          string,
          {
            name: string;
            obtained: number;
            total: number;
            accuracy: number | null;
            speedScore: number | null;
            speedSeconds: number | null;
            consistencyPct: number | null;
            fluency: number | null;
          }
        >();

        for (const a of stAttempts) {
          const sName = a.exam.subject.name;
          const cur = bySub.get(sName) ?? {
            name: sName,
            obtained: 0,
            total: 0,
            accuracy: null,
            speedScore: null,
            speedSeconds: null,
            consistencyPct: null,
            fluency: null,
          };

          const defaultTimeLimit =
            a.exam.perQuestionTimeSeconds ??
            (a.exam.durationSeconds > 0 && a.answers.length > 0
              ? Math.round(a.exam.durationSeconds / a.answers.length)
              : 30);
          const totalExamMarks =
            a.exam.totalMarks ||
            (a.exam.correctScore ?? 1) * a.answers.length ||
            100;
          const numQuestions = a.answers.length || 1;
          const defaultQuestionMarks = totalExamMarks / numQuestions;

          let attemptMarksObtained = 0;
          let attemptSpeedBonus = 0;

          const subQItems: PeriodQuestionItem[] = a.answers.map((ans) => {
            const qLimit = ans.question?.timeLimitSeconds ?? defaultTimeLimit;
            const qUsed =
              ans.isAnswered && ans.timeTakenSeconds !== null
                ? ans.timeTakenSeconds
                : ans.timedOut
                  ? qLimit
                  : (ans.timeTakenSeconds ?? qLimit);
            const questionMarks = defaultQuestionMarks;
            const marksAwarded =
              ans.marksAwarded != null && Number(ans.marksAwarded) > 0
                ? Number(ans.marksAwarded)
                : ans.isCorrect
                  ? Number(ans.question?.marks ?? 1) *
                    Number(a.exam.correctScore ?? 1)
                  : 0;
            const speedBonusAwarded = Number(ans.speedBonusAwarded ?? 0);

            attemptMarksObtained += marksAwarded;
            attemptSpeedBonus += speedBonusAwarded;

            return {
              isAnswered: ans.isAnswered,
              isCorrect: ans.isCorrect,
              timedOut: ans.timedOut,
              timeUsed: qUsed,
              timeLimit: qLimit,
              marks: questionMarks,
              marksAwarded,
              speedBonusAwarded,
              totalMarks: questionMarks,
            };
          });

          const subAttemptAgg = aggregatePeriodMetrics(subQItems, cfiWeights);

          const attemptScore = Math.min(
            totalExamMarks,
            Number((attemptMarksObtained + attemptSpeedBonus).toFixed(2)),
          );

          cur.obtained += attemptScore;
          cur.total += totalExamMarks;
          cur.accuracy = subAttemptAgg.accuracyPct;
          cur.speedScore = subAttemptAgg.speedScore;
          cur.speedSeconds = subAttemptAgg.averageResponseTimeSeconds;
          cur.consistencyPct = subAttemptAgg.consistencyScore;
          cur.fluency = subAttemptAgg.periodCfi;
          bySub.set(sName, cur);
        }

        const subjectBreakdown = Array.from(bySub.values()).map((sb) => ({
          subjectName: sb.name,
          scoreObtained: Math.round(sb.obtained * 100) / 100,
          totalMarks: sb.total,
          percentage:
            sb.total > 0
              ? Math.min(100, Math.round((sb.obtained / sb.total) * 1000) / 10)
              : 0,
          accuracyPct:
            sb.accuracy !== null ? Math.round(sb.accuracy * 10) / 10 : 0,
          speedScore:
            sb.speedScore !== null ? Math.round(sb.speedScore * 10) / 10 : 0,
          speedSeconds:
            sb.speedSeconds !== null
              ? Math.round(sb.speedSeconds * 10) / 10
              : 0,
          consistencyPct:
            sb.consistencyPct !== null
              ? Math.round(sb.consistencyPct * 10) / 10
              : null,
          fluencyIndex:
            sb.fluency !== null ? Math.round(sb.fluency * 10) / 10 : 0,
        }));

        const allClassSubjects: StudentClassSubjectRow[] = classSubjects.map(
          (cs) => {
            const stat = subjectStatsMap.get(cs.id);
            const stScoreIndex = stat?.scores.findIndex(
              (x) => x.studentId === st.id || x.studentId === st.userId,
            );
            const stScore =
              stScoreIndex !== undefined && stScoreIndex !== -1
                ? stat?.scores[stScoreIndex]
                : null;

            if (stScore) {
              const { grade, remark } = getGradeAndRemark(stScore.fluencyIndex);
              return {
                subjectId: cs.id,
                subjectName: toTitleCase(cs.name),
                isAssessed: true,
                scoreObtained: stScore.scoreObtained,
                totalMarks: stScore.totalMarks,
                percentageScore: stScore.percentageScore,
                classAveragePct: stat?.classAveragePct ?? null,
                classHighestScore: stat?.highestScore ?? null,
                classLowestScore: stat?.lowestScore ?? null,
                positionInSubject: (stScoreIndex ?? 0) + 1,
                totalRankedInSubject: stat?.scores.length ?? 0,
                accuracyPct: stScore.accuracyPct,
                speedScore: stScore.speedScore,
                speedSeconds: stScore.speedSeconds,
                consistencyPct: stScore.consistencyPct,
                completionRatePct: stScore.completionRatePct,
                fluencyIndex: stScore.fluencyIndex,
                grade,
                remark,
              };
            }

            return {
              subjectId: cs.id,
              subjectName: toTitleCase(cs.name),
              isAssessed: false,
              scoreObtained: null,
              totalMarks: null,
              percentageScore: null,
              classAveragePct: stat?.classAveragePct ?? null,
              classHighestScore: stat?.highestScore ?? null,
              classLowestScore: stat?.lowestScore ?? null,
              positionInSubject: null,
              totalRankedInSubject: stat?.scores.length ?? 0,
              accuracyPct: null,
              speedScore: null,
              speedSeconds: null,
              consistencyPct: null,
              completionRatePct: null,
              fluencyIndex: null,
              grade: 'N/A',
              remark: 'Not Assessed',
            };
          },
        );

        const passMark = exam?.passMark ?? 50;
        const isStudentAssessed = stAgg.isAssessed;
        const totalPossibleScore = isStudentAssessed
          ? stTotalPossibleMarks
          : null;
        const totalScoreObtained = isStudentAssessed
          ? Math.min(
              stTotalPossibleMarks,
              Number(stTotalScoreObtained.toFixed(2)),
            )
          : null;
        const percentageScore =
          isStudentAssessed && totalPossibleScore && totalPossibleScore > 0
            ? Math.min(
                100,
                Math.round(
                  ((totalScoreObtained ?? 0) / totalPossibleScore) * 1000,
                ) / 10,
              )
            : null;
        const baseAcademicScore =
          isStudentAssessed && totalPossibleScore && totalPossibleScore > 0
            ? Math.min(
                100,
                Math.round((stTotalBaseMarks / totalPossibleScore) * 1000) / 10,
              )
            : null;
        const speedBonus = isStudentAssessed
          ? Math.round(stTotalSpeedBonus * 100) / 100
          : null;

        const passed = isStudentAssessed
          ? (percentageScore ?? 0) >= passMark
          : null;
        const status = !isStudentAssessed
          ? 'Not Assessed'
          : passed
            ? 'Pass'
            : 'Fail';

        const { grade, remark } = isStudentAssessed
          ? getGradeAndRemark(percentageScore)
          : { grade: 'N/A', remark: 'Not Assessed' };

        return {
          rank: null,
          studentId: st.id,
          studentName: toTitleCase(`${st.user.firstName} ${st.user.lastName}`),
          studentCode:
            st.user.admissionNumber ?? st.admissionNumber ?? st.user.username,
          gender: st.user.gender ?? null,
          className: toTitleCase(st.class.name),
          armName: st.arm?.name ? toTitleCase(st.arm.name) : null,
          isAssessed: isStudentAssessed,
          status,
          grade,
          academicRemark: remark,
          totalScoreObtained,
          totalPossibleScore,
          percentageScore,
          baseAcademicScore,
          speedBonus,
          correctCount: stAgg.totalCorrect,
          incorrectCount: Math.max(0, stAgg.totalAnswered - stAgg.totalCorrect),
          unansweredCount: Math.max(
            0,
            stAgg.totalQuestions - stAgg.totalAnswered,
          ),
          timeoutCount: stAgg.totalTimeouts,
          accuracyPct:
            isStudentAssessed && stAgg.accuracyPct !== null
              ? Math.round(stAgg.accuracyPct * 10) / 10
              : null,
          averageResponseTimeSeconds:
            isStudentAssessed && stAgg.averageResponseTimeSeconds !== null
              ? Math.round(stAgg.averageResponseTimeSeconds * 10) / 10
              : null,
          speedScore:
            isStudentAssessed && stAgg.speedScore !== null
              ? Math.round(stAgg.speedScore * 10) / 10
              : null,
          consistencyPct:
            isStudentAssessed && stAgg.consistencyScore !== null
              ? Math.round(stAgg.consistencyScore * 10) / 10
              : null,
          completionRatePct:
            isStudentAssessed && stAgg.completionRatePct !== null
              ? Math.round(stAgg.completionRatePct * 10) / 10
              : null,
          cognitiveFluencyIndex:
            isStudentAssessed && stAgg.periodCfi !== null
              ? Math.round(stAgg.periodCfi * 10) / 10
              : null,
          periodCfi:
            isStudentAssessed && stAgg.periodCfi !== null
              ? Math.round(stAgg.periodCfi * 10) / 10
              : null,
          passed,
          subjectBreakdown,
          allClassSubjects,
        };
      },
    );

    const assessedStudents = studentRows.filter((r) => r.isAssessed);
    const unassessedStudents = studentRows.filter((r) => !r.isAssessed);

    const primarySort: Record<
      string,
      (a: ClassReportStudentRow, b: ClassReportStudentRow) => number
    > = {
      OVERALL_BEST: (a, b) =>
        (b.cognitiveFluencyIndex ?? 0) - (a.cognitiveFluencyIndex ?? 0),
      COGNITIVE_FLUENCY: (a, b) =>
        (b.cognitiveFluencyIndex ?? 0) - (a.cognitiveFluencyIndex ?? 0),
      HIGHEST_FLUENCY: (a, b) =>
        (b.cognitiveFluencyIndex ?? 0) - (a.cognitiveFluencyIndex ?? 0),
      HIGHEST_SCORE: (a, b) =>
        (b.percentageScore ?? 0) - (a.percentageScore ?? 0),
      ACADEMIC_SCORE: (a, b) =>
        (b.percentageScore ?? 0) - (a.percentageScore ?? 0),
      HIGHEST_ACCURACY: (a, b) => (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0),
      HIGHEST_SPEED: (a, b) => (b.speedScore ?? 0) - (a.speedScore ?? 0),
      FASTEST_RESPONSE: (a, b) =>
        (a.averageResponseTimeSeconds ?? 999) -
        (b.averageResponseTimeSeconds ?? 999),
      BEST_SPEED_ACCURACY: (a, b) =>
        (b.speedScore ?? 0) * 0.45 +
        (b.accuracyPct ?? 0) * 0.55 -
        ((a.speedScore ?? 0) * 0.45 + (a.accuracyPct ?? 0) * 0.55),
      LOWEST_PERFORMANCE: (a, b) =>
        (a.percentageScore ?? 0) - (b.percentageScore ?? 0),
      ALPHABETICAL: (a, b) => a.studentName.localeCompare(b.studentName),
    };

    assessedStudents.sort((a, b) => {
      const primary =
        primarySort[rankingMethod]?.(a, b) ??
        (b.cognitiveFluencyIndex ?? 0) - (a.cognitiveFluencyIndex ?? 0);
      if (Math.abs(primary) > 0.001) return primary;
      // Deterministic tie-breaker chain
      const bPct = b.percentageScore ?? 0;
      const aPct = a.percentageScore ?? 0;
      if (Math.abs(bPct - aPct) > 0.001) return bPct - aPct;
      const bAcc = b.accuracyPct ?? 0;
      const aAcc = a.accuracyPct ?? 0;
      if (Math.abs(bAcc - aAcc) > 0.001) return bAcc - aAcc;
      const bSpd = b.speedScore ?? 0;
      const aSpd = a.speedScore ?? 0;
      if (Math.abs(bSpd - aSpd) > 0.001) return bSpd - aSpd;
      const bCns = b.consistencyPct ?? 0;
      const aCns = a.consistencyPct ?? 0;
      if (Math.abs(bCns - aCns) > 0.001) return bCns - aCns;
      return a.studentName.localeCompare(b.studentName);
    });

    assessedStudents.forEach((r, idx) => {
      r.rank = idx + 1;
    });

    unassessedStudents.sort((a, b) =>
      a.studentName.localeCompare(b.studentName),
    );
    unassessedStudents.forEach((r) => {
      r.rank = null;
    });

    const finalStudentRows = [...assessedStudents, ...unassessedStudents];
    const assessedCount = assessedStudents.length;

    const avgScore =
      assessedCount > 0
        ? Math.round(
            (assessedStudents.reduce(
              (s, r) => s + (r.percentageScore ?? 0),
              0,
            ) /
              assessedCount) *
              10,
          ) / 10
        : null;
    const avgAccuracy =
      assessedCount > 0
        ? Math.round(
            (assessedStudents.reduce((s, r) => s + (r.accuracyPct ?? 0), 0) /
              assessedCount) *
              10,
          ) / 10
        : null;
    const avgSpeedScore =
      assessedCount > 0
        ? Math.round(
            (assessedStudents.reduce((s, r) => s + (r.speedScore ?? 0), 0) /
              assessedCount) *
              10,
          ) / 10
        : null;
    const assessedWithConsistency = assessedStudents.filter(
      (r) => r.consistencyPct !== null,
    );
    const avgConsistency =
      assessedWithConsistency.length > 0
        ? Math.round(
            (assessedWithConsistency.reduce(
              (s, r) => s + (r.consistencyPct ?? 0),
              0,
            ) /
              assessedWithConsistency.length) *
              10,
          ) / 10
        : null;
    const avgResponseTime =
      assessedCount > 0
        ? Math.round(
            (assessedStudents.reduce(
              (s, r) => s + (r.averageResponseTimeSeconds ?? 0),
              0,
            ) /
              assessedCount) *
              10,
          ) / 10
        : null;
    const avgCompletion =
      assessedCount > 0
        ? Math.round(
            (assessedStudents.reduce(
              (s, r) => s + (r.completionRatePct ?? 0),
              0,
            ) /
              assessedCount) *
              10,
          ) / 10
        : null;
    const passCount = assessedStudents.filter((r) => r.passed === true).length;
    const passRate =
      assessedCount > 0
        ? Math.round((passCount / assessedCount) * 1000) / 10
        : null;

    const assessedWithResponseTimes = assessedStudents.filter(
      (r) => r.averageResponseTimeSeconds !== null,
    );
    const fastestAssessed =
      assessedWithResponseTimes.length > 0
        ? [...assessedWithResponseTimes].sort(
            (a, b) =>
              (a.averageResponseTimeSeconds ?? 999) -
              (b.averageResponseTimeSeconds ?? 999),
          )[0]
        : null;

    const assessedWithAccuracy = assessedStudents.filter(
      (r) => r.accuracyPct !== null,
    );
    const highestAccAssessed =
      assessedWithAccuracy.length > 0
        ? [...assessedWithAccuracy].sort(
            (a, b) => (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0),
          )[0]
        : null;

    const assessedWithScores = assessedStudents.filter(
      (r) => r.percentageScore !== null,
    );
    const highestScoreAssessed =
      assessedWithScores.length > 0
        ? [...assessedWithScores].sort(
            (a, b) => (b.percentageScore ?? 0) - (a.percentageScore ?? 0),
          )[0]
        : null;
    const lowestScoreAssessed =
      assessedWithScores.length > 0
        ? [...assessedWithScores].sort(
            (a, b) => (a.percentageScore ?? 0) - (b.percentageScore ?? 0),
          )[0]
        : null;

    const assessedWithSpeed = assessedStudents.filter(
      (r) => r.speedScore !== null,
    );
    const highestSpeedAssessed =
      assessedWithSpeed.length > 0
        ? [...assessedWithSpeed].sort(
            (a, b) => (b.speedScore ?? 0) - (a.speedScore ?? 0),
          )[0]
        : null;

    const avgFluency =
      assessedCount > 0
        ? Math.round(
            (assessedStudents.reduce(
              (s, r) => s + (r.cognitiveFluencyIndex ?? 0),
              0,
            ) /
              assessedCount) *
              10,
          ) / 10
        : null;

    return {
      school: {
        name: school.name,
        code: school.code,
        logoUrl: school.logoUrl ?? null,
        address: school.address ?? null,
        motto: school.motto ?? null,
        phone: school.phone ?? null,
        section: school.section ?? null,
      },
      meta: {
        academicSession: toTitleCase(
          session?.name ?? activeSession?.name ?? 'Current Academic Session',
        ),
        term: toTitleCase(term?.name ?? 'All Terms (Active Session)'),
        className: toTitleCase(cls?.name ?? 'All Classes'),
        armName: arm?.name ? toTitleCase(arm.name) : 'All Arms',
        subjectName: toTitleCase(subject?.name ?? 'All Subjects'),
        examTitle: toTitleCase(exam?.title ?? 'All Exams'),
        period: 'Current Academic Term',
        generatedAt: new Date().toISOString(),
        rankingMethod,
        rankingLabel:
          rankingLabels[rankingMethod] ?? 'Overall Best Performance',
        classSubjects: classSubjects.map((s) => ({
          id: s.id,
          name: toTitleCase(s.name),
        })),
        gradingScale: sortedScale,
      },
      summary: {
        totalStudentsInClass: students.length,
        assessedStudentsCount: assessedCount,
        averageScorePct: avgScore,
        classAccuracyPct: avgAccuracy,
        averageSpeedScore: avgSpeedScore,
        averageConsistencyPct: avgConsistency,
        averageResponseTimeSeconds: avgResponseTime,
        completionRatePct: avgCompletion,
        passRatePct: passRate,
        highestScorePct: highestScoreAssessed
          ? highestScoreAssessed.percentageScore
          : null,
        highestScoreStudentName: highestScoreAssessed
          ? highestScoreAssessed.studentName
          : null,
        lowestScorePct: lowestScoreAssessed
          ? lowestScoreAssessed.percentageScore
          : null,
        lowestScoreStudentName: lowestScoreAssessed
          ? lowestScoreAssessed.studentName
          : null,
        highestAccuracyPct: highestAccAssessed
          ? highestAccAssessed.accuracyPct
          : null,
        highestAccuracyStudentName: highestAccAssessed
          ? highestAccAssessed.studentName
          : null,
        highestSpeedScore: highestSpeedAssessed
          ? highestSpeedAssessed.speedScore
          : null,
        highestSpeedStudentName: highestSpeedAssessed
          ? highestSpeedAssessed.studentName
          : null,
        fastestResponseTimeSeconds: fastestAssessed
          ? fastestAssessed.averageResponseTimeSeconds
          : null,
        fastestStudentName: fastestAssessed
          ? fastestAssessed.studentName
          : null,
        averageFluencyScore: avgFluency,
      },
      students: finalStudentRows,
    };
  }

  async list(actor: AuthenticatedUser) {
    const scope = schoolScopeOf(actor);
    const where: Prisma.ReportWhereInput = {};
    if (scope) {
      where.schoolId = scope;
    }

    if (actor.roleCode === RoleCode.STUDENT) {
      const student = await this.prisma.student.findUnique({
        where: { userId: actor.id },
        select: { id: true },
      });
      where.OR = [
        { generatedById: actor.id },
        { filters: { path: ['studentId'], equals: actor.id } },
        ...(student
          ? [{ filters: { path: ['studentId'], equals: student.id } }]
          : []),
      ];
    }

    return this.prisma.report.findMany({
      where,
      orderBy: { generatedAt: 'desc' },
      include: {
        generatedBy: { select: { firstName: true, lastName: true } },
        exam: { select: { title: true } },
      },
    });
  }

  async findById(id: string, actor: AuthenticatedUser) {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: {
        generatedBy: { select: { firstName: true, lastName: true } },
        exam: { select: { title: true } },
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    assertSameSchool(actor, report.schoolId, 'Report');

    if (actor.roleCode === RoleCode.STUDENT) {
      const filters = (report.filters ?? {}) as Record<string, unknown>;
      const student = await this.prisma.student.findUnique({
        where: { userId: actor.id },
        select: { id: true },
      });
      const isStudentReport =
        report.generatedById === actor.id ||
        filters.studentId === actor.id ||
        (student && filters.studentId === student.id);
      if (!isStudentReport) {
        throw new NotFoundException('Report not found');
      }
    }

    return report;
  }

  private async assertTeacherReportScope(
    type: ReportType,
    filters: Record<string, unknown>,
    actor: AuthenticatedUser,
  ) {
    const scope = await resolveTeacherScope(this.prisma, actor);
    if (!scope || scope.classIds.length === 0) {
      throw new ForbiddenException(
        'You are not assigned to any class and cannot generate reports',
      );
    }

    switch (type) {
      case ReportType.SCHOOL:
        throw new ForbiddenException(
          'Teachers cannot generate school-wide reports',
        );
      case ReportType.CLASS:
      case ReportType.ARM: {
        const classId = filters.classId as string | undefined;
        const armId = filters.armId as string | undefined;
        if (!classId || !scope.classIds.includes(classId)) {
          throw new ForbiddenException('You are not assigned to this class');
        }
        if (armId && !scope.classArmIds.includes(armId)) {
          throw new ForbiddenException('You are not assigned to this arm');
        }
        return;
      }
      case ReportType.SUBJECT: {
        const subjectId = filters.subjectId as string | undefined;
        if (!subjectId || !scope.subjectIds.includes(subjectId)) {
          throw new ForbiddenException('You are not assigned to this subject');
        }
        return;
      }
      case ReportType.EXAM: {
        const examId = filters.examId as string | undefined;
        if (!examId) {
          throw new BadRequestException(
            'An examId is required for an exam report',
          );
        }
        const exam = await this.prisma.exam.findUnique({
          where: { id: examId },
        });
        if (!exam) throw new NotFoundException('Exam not found');
        await assertExamAccess(this.prisma, exam, actor);
        return;
      }
      case ReportType.TEACHER:
        if (filters.teacherId !== actor.id) {
          throw new ForbiddenException(
            'You can only generate reports for yourself',
          );
        }
        return;
      case ReportType.STUDENT: {
        const studentId = filters.studentId as string | undefined;
        if (!studentId) {
          throw new BadRequestException(
            'A studentId is required for a student report',
          );
        }
        const student = await this.prisma.student.findUnique({
          where: { id: studentId },
        });
        if (!student) throw new NotFoundException('Student not found');
        if (!scope.classIds.includes(student.classId)) {
          throw new ForbiddenException(
            "You are not assigned to this student's class",
          );
        }
        return;
      }
      default:
        throw new BadRequestException('Unknown report type');
    }
  }

  private async buildReport(
    type: ReportType,
    schoolId: string,
    filters: Record<string, unknown>,
  ) {
    switch (type) {
      case ReportType.SCHOOL:
        return this.schoolReport(schoolId);
      case ReportType.CLASS:
        return this.classReport(
          schoolId,
          filters.classId as string,
          filters.armId as string | undefined,
        );
      case ReportType.ARM:
        return this.armReport(
          schoolId,
          filters.classId as string,
          filters.armId as string,
        );
      case ReportType.SUBJECT:
        return this.subjectReport(schoolId, filters.subjectId as string);
      case ReportType.EXAM:
        return this.examReport(schoolId, filters.examId as string);
      case ReportType.TEACHER:
        return this.teacherReport(schoolId, filters.teacherId as string);
      case ReportType.STUDENT:
        return this.studentReport(schoolId, filters.studentId as string);
      default:
        throw new BadRequestException('Unknown report type');
    }
  }

  private async schoolReport(schoolId: string) {
    const [students, teachers, classes, exams, attempts, subjectStats] =
      await Promise.all([
        this.prisma.student.count({ where: { schoolId, isActive: true } }),
        this.prisma.teacher.count({ where: { schoolId, isActive: true } }),
        this.prisma.class.count({ where: { schoolId, isActive: true } }),
        this.prisma.exam.count({ where: { schoolId } }),
        this.prisma.examAttempt.findMany({
          where: { exam: { schoolId }, status: 'COMPLETED' },
          include: {
            cognitiveResult: true,
            answers: {
              include: {
                question: { select: { timeLimitSeconds: true, marks: true } },
              },
            },
            exam: {
              select: {
                durationSeconds: true,
                perQuestionTimeSeconds: true,
                correctScore: true,
              },
            },
          },
        }),
        this.prisma.subject.findMany({
          where: { schoolId, isActive: true },
          include: {
            exams: {
              where: { status: { in: ['PUBLISHED', 'LIVE', 'COMPLETED'] } },
            },
          },
        }),
      ]);

    const allQItems: PeriodQuestionItem[] = attempts.flatMap((a) => {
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

    const agg = aggregatePeriodMetrics(allQItems);

    return {
      totals: { students, teachers, classes, exams },
      performance: {
        accuracy:
          agg.accuracyPct !== null
            ? Math.round(agg.accuracyPct * 10) / 10
            : null,
        speed:
          agg.speedScore !== null ? Math.round(agg.speedScore * 10) / 10 : null,
        speedSeconds:
          agg.averageResponseTimeSeconds !== null
            ? Math.round(agg.averageResponseTimeSeconds * 10) / 10
            : null,
        consistency:
          agg.consistencyScore !== null
            ? Math.round(agg.consistencyScore * 10) / 10
            : null,
        efficiency:
          agg.consistencyScore !== null
            ? Math.round(agg.consistencyScore * 10) / 10
            : null,
        fluency:
          agg.periodCfi !== null ? Math.round(agg.periodCfi * 10) / 10 : null,
      },
      subjects: subjectStats.map((s) => ({
        name: s.name,
        class: s.classId,
        examCount: s.exams.length,
      })),
    };
  }

  private async classReport(schoolId: string, classId: string, armId?: string) {
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, schoolId },
    });
    if (!cls) throw new NotFoundException('Class not found');

    const armFilter = armId ? { armId } : { OR: [{ armId: null }, { armId }] };
    const students = await this.prisma.student.findMany({
      where: { classId, isActive: true, ...armFilter },
      include: { user: true, arm: true },
    });

    const exams = await this.prisma.exam.findMany({
      where: { classId, ...armFilter },
    });

    const attempts = await this.prisma.examAttempt.findMany({
      where: { exam: { classId, ...armFilter }, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        answers: {
          include: {
            question: { select: { timeLimitSeconds: true, marks: true } },
          },
        },
        exam: {
          select: {
            durationSeconds: true,
            perQuestionTimeSeconds: true,
            correctScore: true,
          },
        },
        student: { select: { firstName: true, lastName: true, id: true } },
      },
    });

    const studentStats = students.map((s) => {
      const aList = attempts.filter((at) => at.studentId === s.userId);
      const studentQItems: PeriodQuestionItem[] = aList.flatMap((a) => {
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

      const agg = aggregatePeriodMetrics(studentQItems);

      return {
        studentId: s.userId,
        name: `${s.user.firstName} ${s.user.lastName}`,
        arm: s.arm?.name,
        examsTaken: aList.length,
        avgAccuracy:
          agg.accuracyPct !== null
            ? Math.round(agg.accuracyPct * 10) / 10
            : null,
        speedScore:
          agg.speedScore !== null ? Math.round(agg.speedScore * 10) / 10 : null,
        consistency:
          agg.consistencyScore !== null
            ? Math.round(agg.consistencyScore * 10) / 10
            : null,
        avgFluency:
          agg.periodCfi !== null ? Math.round(agg.periodCfi * 10) / 10 : null,
      };
    });

    studentStats.sort((a, b) => (b.avgFluency ?? 0) - (a.avgFluency ?? 0));

    return {
      class: cls.name,
      arm: armId ?? 'All',
      students: studentStats.length,
      exams: exams.length,
      studentRanking: studentStats,
    };
  }

  private async armReport(schoolId: string, classId: string, armId: string) {
    return this.classReport(schoolId, classId, armId);
  }

  private async subjectReport(schoolId: string, subjectId: string) {
    const subject = await this.prisma.subject.findFirst({
      where: { id: subjectId, schoolId },
    });
    if (!subject) throw new NotFoundException('Subject not found');

    const exams = await this.prisma.exam.findMany({
      where: { subjectId, status: { in: ['PUBLISHED', 'LIVE', 'COMPLETED'] } },
      include: { term: true, class: true },
      orderBy: { examDate: 'asc' },
    });

    const attempts = await this.prisma.examAttempt.findMany({
      where: { exam: { subjectId }, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        answers: {
          include: {
            question: { select: { timeLimitSeconds: true, marks: true } },
          },
        },
        student: { select: { firstName: true, lastName: true } },
        exam: {
          select: {
            title: true,
            durationSeconds: true,
            perQuestionTimeSeconds: true,
            correctScore: true,
            term: { select: { name: true } },
            class: { select: { name: true } },
          },
        },
      },
    });

    const examStats = exams.map((e) => {
      const a = attempts.filter((at) => at.examId === e.id);
      const examQItems: PeriodQuestionItem[] = a.flatMap((att) => {
        const defaultLimit =
          att.exam.perQuestionTimeSeconds ??
          (att.exam.durationSeconds > 0 && att.answers.length > 0
            ? Math.round(att.exam.durationSeconds / att.answers.length)
            : 30);
        return att.answers.map((ans) => {
          const qLimit = ans.question?.timeLimitSeconds ?? defaultLimit;
          const qUsed =
            ans.isAnswered && ans.timeTakenSeconds !== null
              ? ans.timeTakenSeconds
              : ans.timedOut
                ? qLimit
                : (ans.timeTakenSeconds ?? qLimit);
          const rawMarks = Number(ans.question?.marks ?? 1);
          const multiplier = Number(att.exam.correctScore ?? 1);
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

      const agg = aggregatePeriodMetrics(examQItems);

      return {
        examId: e.id,
        title: e.title,
        term: e.term.name,
        class: e.class.name,
        participants: a.length,
        avgAccuracy:
          agg.accuracyPct !== null
            ? Math.round(agg.accuracyPct * 10) / 10
            : null,
        speedScore:
          agg.speedScore !== null ? Math.round(agg.speedScore * 10) / 10 : null,
        avgFluency:
          agg.periodCfi !== null ? Math.round(agg.periodCfi * 10) / 10 : null,
      };
    });

    return {
      subject: subject.name,
      class: subject.classId,
      exams: examStats,
      totalParticipants: attempts.length,
    };
  }

  private async examReport(schoolId: string, examId: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, schoolId },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        answers: {
          include: {
            question: { select: { timeLimitSeconds: true, marks: true } },
          },
        },
        student: { select: { firstName: true, lastName: true, email: true } },
      },
    });

    const defaultLimit =
      exam.perQuestionTimeSeconds ??
      (exam.durationSeconds > 0 && exam.totalMarks > 0
        ? Math.round(exam.durationSeconds / exam.totalMarks)
        : 30);

    const allExamQItems: PeriodQuestionItem[] = attempts.flatMap((a) =>
      a.answers.map((ans) => {
        const qLimit = ans.question?.timeLimitSeconds ?? defaultLimit;
        const qUsed =
          ans.isAnswered && ans.timeTakenSeconds !== null
            ? ans.timeTakenSeconds
            : ans.timedOut
              ? qLimit
              : (ans.timeTakenSeconds ?? qLimit);
        const rawMarks = Number(ans.question?.marks ?? 1);
        const multiplier = Number(exam.correctScore ?? 1);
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
      }),
    );

    const agg = aggregatePeriodMetrics(allExamQItems);

    const stats = {
      participants: attempts.length,
      avgAccuracy:
        agg.accuracyPct !== null ? Math.round(agg.accuracyPct * 10) / 10 : null,
      avgSpeed:
        agg.averageResponseTimeSeconds !== null
          ? Math.round(agg.averageResponseTimeSeconds * 10) / 10
          : null,
      speedScore:
        agg.speedScore !== null ? Math.round(agg.speedScore * 10) / 10 : null,
      avgEfficiency:
        agg.consistencyScore !== null
          ? Math.round(agg.consistencyScore * 10) / 10
          : null,
      avgFluency:
        agg.periodCfi !== null ? Math.round(agg.periodCfi * 10) / 10 : null,
    };

    const questionAnalysis = await this.prisma.question.findMany({
      where: { examId },
      select: {
        id: true,
        questionText: true,
        correctAnswer: true,
        difficultyLevel: true,
        marks: true,
        timeLimitSeconds: true,
      },
    });

    const answers = await this.prisma.studentAnswer.findMany({
      where: { attempt: { examId } },
      include: { question: true },
    });

    const questionStats = questionAnalysis.map((q) => {
      const qAnswers = answers.filter((a) => a.questionId === q.id);
      const correct = qAnswers.filter((a) => a.isCorrect).length;
      const total = qAnswers.length;
      return {
        questionId: q.id,
        text: q.questionText,
        difficulty: q.difficultyLevel,
        attempts: total,
        correctRate: total ? Math.round((correct / total) * 1000) / 10 : 0,
      };
    });

    return {
      exam: {
        id: exam.id,
        title: exam.title,
        subject: exam.subjectId,
        class: exam.classId,
        date: exam.examDate,
      },
      stats,
      questionAnalysis: questionStats,
      participants: attempts.map((a) => ({
        student: `${a.student.firstName} ${a.student.lastName}`,
        email: a.student.email,
        accuracy: a.cognitiveResult?.accuracy,
        speedScore: a.cognitiveResult?.speedScore,
        consistency: a.cognitiveResult?.consistency,
        fluency: a.cognitiveResult?.fluencyScore,
        level: a.cognitiveResult?.fluencyLevel,
      })),
    };
  }

  private async teacherReport(schoolId: string, teacherId: string) {
    const teacher = await this.prisma.teacher.findUnique({
      where: { userId: teacherId, schoolId },
    });
    if (!teacher) throw new NotFoundException('Teacher not found');

    const assignments = await this.prisma.teacherAssignment.findMany({
      where: { teacherId, isActive: true },
      include: { class: true, subject: true, arm: true },
    });

    const examIds = await this.prisma.exam.findMany({
      where: { teacherId },
      select: { id: true },
    });

    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId: { in: examIds.map((e) => e.id) }, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        answers: {
          include: {
            question: { select: { timeLimitSeconds: true, marks: true } },
          },
        },
        exam: {
          select: {
            title: true,
            durationSeconds: true,
            perQuestionTimeSeconds: true,
            correctScore: true,
            subject: { select: { name: true } },
            class: { select: { name: true } },
          },
        },
      },
    });

    const teacherQItems: PeriodQuestionItem[] = attempts.flatMap((a) => {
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

    const agg = aggregatePeriodMetrics(teacherQItems);

    return {
      teacher: { userId: teacher.userId },
      assignments: assignments.map((a) => ({
        class: a.class.name,
        arm: a.arm?.name,
        subject: a.subject.name,
      })),
      examsTaught: examIds.length,
      totalAttempts: attempts.length,
      avgAccuracy:
        agg.accuracyPct !== null ? Math.round(agg.accuracyPct * 10) / 10 : null,
      avgSpeedScore:
        agg.speedScore !== null ? Math.round(agg.speedScore * 10) / 10 : null,
      avgFluency:
        agg.periodCfi !== null ? Math.round(agg.periodCfi * 10) / 10 : null,
    };
  }

  private async studentReport(schoolId: string, studentId: string) {
    const student = await this.prisma.student.findUnique({
      where: { userId: studentId, schoolId },
      include: { user: true },
    });
    if (!student) throw new NotFoundException('Student not found');

    const attempts = await this.prisma.examAttempt.findMany({
      where: { studentId, status: 'COMPLETED' },
      include: {
        cognitiveResult: true,
        answers: {
          include: {
            question: { select: { timeLimitSeconds: true, marks: true } },
          },
        },
        exam: {
          select: {
            title: true,
            durationSeconds: true,
            perQuestionTimeSeconds: true,
            correctScore: true,
            subject: { select: { name: true } },
            term: { select: { name: true } },
            class: { select: { name: true } },
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
    });

    const subjectMap = new Map<string, PeriodQuestionItem[]>();
    for (const a of attempts) {
      const sub = a.exam.subject.name;
      const defaultLimit =
        a.exam.perQuestionTimeSeconds ??
        (a.exam.durationSeconds > 0 && a.answers.length > 0
          ? Math.round(a.exam.durationSeconds / a.answers.length)
          : 30);
      const items = a.answers.map((ans) => {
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
      const prev = subjectMap.get(sub) ?? [];
      subjectMap.set(sub, [...prev, ...items]);
    }

    const subjectProgress = Array.from(subjectMap.entries()).map(
      ([subject, qItems]) => {
        const agg = aggregatePeriodMetrics(qItems);
        return {
          subject,
          exams: attempts.filter((a) => a.exam.subject.name === subject).length,
          avgAccuracy:
            agg.accuracyPct !== null
              ? Math.round(agg.accuracyPct * 10) / 10
              : null,
          avgSpeedScore:
            agg.speedScore !== null
              ? Math.round(agg.speedScore * 10) / 10
              : null,
          avgFluency:
            agg.periodCfi !== null ? Math.round(agg.periodCfi * 10) / 10 : null,
        };
      },
    );

    const classHistory = await this.prisma.studentClassHistory.findMany({
      where: { studentId },
      include: { session: true, class: true, arm: true },
      orderBy: { startDate: 'asc' },
    });

    return {
      student: {
        id: studentId,
        name: `${student.user?.firstName} ${student.user?.lastName}`,
        admissionNumber: student.admissionNumber,
      },
      totalExams: attempts.length,
      subjectProgress,
      classHistory: classHistory.map((h) => ({
        session: h.session.name,
        class: h.class.name,
        arm: h.arm?.name,
        startDate: h.startDate,
        endDate: h.endDate,
      })),
      recentAttempts: attempts.slice(0, 10).map((a) => {
        const defaultLimit =
          a.exam.perQuestionTimeSeconds ??
          (a.exam.durationSeconds > 0 && a.answers.length > 0
            ? Math.round(a.exam.durationSeconds / a.answers.length)
            : 30);
        const attemptQItems = a.answers.map((ans) => {
          const qLimit = ans.question?.timeLimitSeconds ?? defaultLimit;
          const qUsed =
            ans.isAnswered && ans.timeTakenSeconds !== null
              ? ans.timeTakenSeconds
              : ans.timedOut
                ? qLimit
                : (ans.timeTakenSeconds ?? qLimit);
          return {
            isAnswered: ans.isAnswered,
            isCorrect: ans.isCorrect,
            timedOut: ans.timedOut,
            timeUsed: qUsed,
            timeLimit: qLimit,
            marks: ans.question?.marks ?? 1,
            marksAwarded: ans.marksAwarded,
            speedBonusAwarded: ans.speedBonusAwarded,
            totalMarks: ans.question?.marks ?? 1,
          };
        });
        const agg = aggregatePeriodMetrics(attemptQItems);
        return {
          exam: a.exam.title,
          subject: a.exam.subject.name,
          term: a.exam.term.name,
          class: a.exam.class.name,
          date: a.submittedAt,
          accuracy:
            agg.accuracyPct !== null
              ? Math.round(agg.accuracyPct * 10) / 10
              : null,
          speedScore:
            agg.speedScore !== null
              ? Math.round(agg.speedScore * 10) / 10
              : null,
          consistency:
            agg.consistencyScore !== null
              ? Math.round(agg.consistencyScore * 10) / 10
              : null,
          fluency:
            agg.periodCfi !== null ? Math.round(agg.periodCfi * 10) / 10 : null,
          level: agg.fluencyLevel,
        };
      }),
    };
  }

  private generateTitle(
    type: ReportType,
    filters: Record<string, unknown>,
  ): string {
    const names = {
      [ReportType.SCHOOL]: 'School Performance Report',
      [ReportType.CLASS]: `Class ${filters.classId as string} Report`,
      [ReportType.ARM]: `Arm ${filters.armId as string} Report`,
      [ReportType.SUBJECT]: `Subject ${filters.subjectId as string} Report`,
      [ReportType.EXAM]: `Exam ${filters.examId as string} Report`,
      [ReportType.TEACHER]: `Teacher ${filters.teacherId as string} Report`,
      [ReportType.STUDENT]: `Student ${filters.studentId as string} Report`,
    };
    return names[type] ?? 'Report';
  }

  private generateNarrative(type: ReportType, data: unknown): string {
    const narratives: Record<ReportType, string> = {
      [ReportType.SCHOOL]: `This school report analyzes ${(data as { totals: { students: number } }).totals?.students ?? 0} students across ${(data as { totals: { classes: number } }).totals?.classes ?? 0} classes. The average cognitive fluency score is ${(data as { performance: { fluency: number } }).performance?.fluency ?? 0}.`,
      [ReportType.CLASS]: `This class report covers ${(data as { students: number }).students ?? 0} students with ${(data as { exams: number }).exams ?? 0} exams administered.`,
      [ReportType.ARM]: `This arm report covers ${(data as { students: number }).students ?? 0} students in the specific arm.`,
      [ReportType.SUBJECT]: `This subject report analyzes ${(data as { exams: { length: number } }).exams?.length ?? 0} exams and ${(data as { totalParticipants: number }).totalParticipants ?? 0} student participations.`,
      [ReportType.EXAM]: `This exam report covers ${(data as { stats: { participants: number } }).stats?.participants ?? 0} participants with an average accuracy of ${(data as { stats: { avgAccuracy: number } }).stats?.avgAccuracy ?? 0}%.`,
      [ReportType.TEACHER]: `This teacher report covers ${(data as { examsTaught: number }).examsTaught ?? 0} exams taught with ${(data as { totalAttempts: number }).totalAttempts ?? 0} student attempts.`,
      [ReportType.STUDENT]: `This student report covers ${(data as { totalExams: number }).totalExams ?? 0} completed exams across ${(data as { subjectProgress: { length: number } }).subjectProgress?.length ?? 0} subjects.`,
    };
    return narratives[type] ?? 'Report generated successfully.';
  }
}
