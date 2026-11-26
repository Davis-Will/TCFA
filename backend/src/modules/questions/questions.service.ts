import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ExamStatus,
  QuestionType,
  RoleCode,
} from '../../generated/prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';
import {
  requireSchoolScope,
  resolveTeacherScope,
} from '../../common/helpers/access';
import {
  BulkCreateQuestionsDto,
  CreateQuestionDto,
  ImportQuestionsDto,
  QueryQuestionsDto,
  ReorderQuestionsDto,
  UpdateQuestionDto,
} from './dto/question.dto';

@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listByExam(examId: string, actor: AuthenticatedUser) {
    await this.assertCanManageExam(examId, actor);

    const examContext = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        title: true,
        totalMarks: true,
        status: true,
        school: { select: { id: true, name: true, code: true } },
        session: { select: { id: true, name: true } },
        term: { select: { id: true, name: true } },
        class: { select: { id: true, name: true } },
        arm: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true } },
      },
    });

    const questions = await this.prisma.question.findMany({
      where: { examId, isActive: true },
      include: { createdBy: { select: { firstName: true, lastName: true } } },
      orderBy: [{ sequenceOrder: 'asc' }, { createdAt: 'asc' }],
    });

    return {
      exam: examContext,
      totalMarks: examContext?.totalMarks ?? 0,
      questions,
    };
  }

  async list(query: QueryQuestionsDto, actor: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const where: Record<string, unknown> = { isActive: true };

    if (query.examId) where['examId'] = query.examId;
    if (query.search) {
      where['questionText'] = { contains: query.search, mode: 'insensitive' };
    }

    if (actor.roleCode === RoleCode.SUPER_ADMIN) {
      if (query.schoolId) where['exam'] = { schoolId: query.schoolId };
    } else if (actor.roleCode === RoleCode.SCHOOL_ADMIN) {
      where['exam'] = { schoolId: requireSchoolScope(actor) };
    } else if (actor.roleCode === RoleCode.TEACHER) {
      const teacherScope = await resolveTeacherScope(this.prisma, actor);
      if (!teacherScope || teacherScope.subjectIds.length === 0) {
        return {
          items: [],
          pagination: { page: 1, limit, total: 0, totalPages: 0 },
        };
      }
      where['exam'] = {
        subjectId: { in: teacherScope.subjectIds },
      };
    }

    const [total, questions] = await this.prisma.$transaction([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        include: {
          exam: {
            select: {
              id: true,
              title: true,
              status: true,
              school: { select: { id: true, name: true, code: true } },
              session: { select: { id: true, name: true } },
              term: { select: { id: true, name: true } },
              class: { select: { id: true, name: true } },
              arm: { select: { id: true, name: true } },
              subject: { select: { id: true, name: true } },
            },
          },
          createdBy: { select: { firstName: true, lastName: true } },
        },
        orderBy: [
          { examId: 'asc' },
          { sequenceOrder: 'asc' },
          { createdAt: 'desc' },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: questions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async create(
    examId: string,
    dto: CreateQuestionDto,
    actor: AuthenticatedUser,
  ) {
    const exam = await this.assertCanManageExam(examId, actor);
    if (exam.status !== ExamStatus.DRAFT) {
      throw new BadRequestException(
        'Questions can only be added to DRAFT exams',
      );
    }

    const existingCount = await this.prisma.question.count({
      where: { examId, isActive: true },
    });

    const marks = dto.marks ?? 1;
    const qType = dto.questionType ?? QuestionType.OBJECTIVE;

    const question = await this.prisma.question.create({
      data: {
        examId,
        questionType: qType,
        questionText: dto.questionText,
        optionA: qType === QuestionType.OBJECTIVE ? (dto.optionA ?? '') : null,
        optionB: qType === QuestionType.OBJECTIVE ? (dto.optionB ?? '') : null,
        optionC: qType === QuestionType.OBJECTIVE ? (dto.optionC ?? '') : null,
        optionD: qType === QuestionType.OBJECTIVE ? (dto.optionD ?? '') : null,
        correctAnswer:
          qType === QuestionType.OBJECTIVE ? dto.correctAnswer : null,
        expectedAnswer: dto.expectedAnswer,
        rubric: dto.rubric,
        markingGuidance: dto.markingGuidance,
        difficultyLevel: dto.difficultyLevel,
        marks,
        timeLimitSeconds: dto.timeLimitSeconds,
        explanation: dto.explanation,
        sequenceOrder: existingCount + 1,
        createdById: actor.id,
      },
    });

    await this.syncExamMetrics(examId);

    return question;
  }

  async bulkCreate(
    examId: string,
    dto: BulkCreateQuestionsDto,
    actor: AuthenticatedUser,
  ) {
    const exam = await this.assertCanManageExam(examId, actor);
    const nonEditableStatuses: ExamStatus[] = [
      ExamStatus.COMPLETED,
      ExamStatus.CLOSED,
      ExamStatus.ARCHIVED,
      ExamStatus.CANCELLED,
    ];
    if (nonEditableStatuses.includes(exam.status)) {
      throw new BadRequestException(
        'Questions cannot be added to completed, closed, or cancelled exams',
      );
    }

    const existingCount = await this.prisma.question.count({
      where: { examId, isActive: true },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const rows = [];
      let idx = existingCount + 1;
      for (const q of dto.questions) {
        const qType = q.questionType ?? QuestionType.OBJECTIVE;
        const question = await tx.question.create({
          data: {
            examId,
            questionType: qType,
            questionText: q.questionText,
            optionA:
              qType === QuestionType.OBJECTIVE ? (q.optionA ?? '') : null,
            optionB:
              qType === QuestionType.OBJECTIVE ? (q.optionB ?? '') : null,
            optionC:
              qType === QuestionType.OBJECTIVE ? (q.optionC ?? '') : null,
            optionD:
              qType === QuestionType.OBJECTIVE ? (q.optionD ?? '') : null,
            correctAnswer:
              qType === QuestionType.OBJECTIVE ? q.correctAnswer : null,
            expectedAnswer: q.expectedAnswer,
            rubric: q.rubric,
            markingGuidance: q.markingGuidance,
            difficultyLevel: q.difficultyLevel,
            marks: q.marks ?? 1,
            timeLimitSeconds: q.timeLimitSeconds,
            explanation: q.explanation,
            sequenceOrder: idx++,
            createdById: actor.id,
          },
        });
        rows.push(question);
      }
      return rows;
    });

    await this.syncExamMetrics(examId);

    return { count: created.length, questions: created };
  }

  async reorder(
    examId: string,
    dto: ReorderQuestionsDto,
    actor: AuthenticatedUser,
  ) {
    const exam = await this.assertCanManageExam(examId, actor);
    const nonEditableStatuses: ExamStatus[] = [
      ExamStatus.COMPLETED,
      ExamStatus.CLOSED,
      ExamStatus.ARCHIVED,
      ExamStatus.CANCELLED,
    ];
    if (nonEditableStatuses.includes(exam.status)) {
      throw new BadRequestException(
        'Question order cannot be changed in completed, closed, or cancelled exams',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (let i = 0; i < dto.questionIds.length; i++) {
        await tx.question.updateMany({
          where: { id: dto.questionIds[i], examId },
          data: { sequenceOrder: i + 1 },
        });
      }
    });

    return this.listByExam(examId, actor);
  }

  async update(id: string, dto: UpdateQuestionDto, actor: AuthenticatedUser) {
    const question = await this.loadQuestion(id);
    const exam = await this.assertCanManageExam(question.examId, actor);
    const nonEditableStatuses: ExamStatus[] = [
      ExamStatus.COMPLETED,
      ExamStatus.CLOSED,
      ExamStatus.ARCHIVED,
      ExamStatus.CANCELLED,
    ];
    if (nonEditableStatuses.includes(exam.status)) {
      throw new BadRequestException(
        'Questions cannot be edited in completed, closed, or cancelled exams',
      );
    }

    const oldMarks = question.marks;
    const newMarks = dto.marks ?? oldMarks;

    const updated = await this.prisma.question.update({
      where: { id },
      data: { ...dto, marks: newMarks },
    });

    await this.syncExamMetrics(question.examId);

    return updated;
  }

  async remove(id: string, actor: AuthenticatedUser) {
    const question = await this.loadQuestion(id);
    const exam = await this.assertCanManageExam(question.examId, actor);
    const nonEditableStatuses: ExamStatus[] = [
      ExamStatus.COMPLETED,
      ExamStatus.CLOSED,
      ExamStatus.ARCHIVED,
      ExamStatus.CANCELLED,
    ];
    if (nonEditableStatuses.includes(exam.status)) {
      throw new BadRequestException(
        'Questions cannot be removed from completed, closed, or cancelled exams',
      );
    }

    const answersCount = await this.prisma.studentAnswer.count({
      where: { questionId: id },
    });

    if (answersCount > 0) {
      // Soft-delete to preserve historical attempt records
      await this.prisma.question.update({
        where: { id },
        data: { isActive: false },
      });
    } else {
      // Hard-delete if never attempted
      await this.prisma.question.delete({ where: { id } });
    }

    await this.syncExamMetrics(question.examId);

    return { id, deleted: true, softDeleted: answersCount > 0 };
  }

  async importQuestions(dto: ImportQuestionsDto, actor: AuthenticatedUser) {
    if (dto.sourceExamId === dto.targetExamId) {
      throw new BadRequestException(
        'Source and target exams must be different',
      );
    }

    const [source, target] = await Promise.all([
      this.prisma.exam.findUnique({ where: { id: dto.sourceExamId } }),
      this.prisma.exam.findUnique({ where: { id: dto.targetExamId } }),
    ]);
    if (!source) throw new NotFoundException('Source exam not found');
    if (!target) throw new NotFoundException('Target exam not found');

    if (
      source.schoolId !== target.schoolId &&
      actor.roleCode !== RoleCode.SUPER_ADMIN
    ) {
      throw new BadRequestException(
        'Exams must belong to your authorized school',
      );
    }

    await this.assertCanManageExam(dto.sourceExamId, actor);
    await this.assertCanManageExam(dto.targetExamId, actor);

    if (target.status !== ExamStatus.DRAFT) {
      throw new BadRequestException(
        'Questions can only be imported into DRAFT exams',
      );
    }

    const where: { examId: string; isActive: boolean; id?: { in: string[] } } =
      {
        examId: dto.sourceExamId,
        isActive: true,
      };
    if (dto.questionIds?.length) {
      where.id = { in: dto.questionIds };
    }

    const questions = await this.prisma.question.findMany({
      where,
      orderBy: [{ sequenceOrder: 'asc' }, { createdAt: 'asc' }],
    });
    if (questions.length === 0) {
      throw new BadRequestException('No questions found to import');
    }

    const targetExistingCount = await this.prisma.question.count({
      where: { examId: dto.targetExamId, isActive: true },
    });

    const copies = await this.prisma.$transaction(async (tx) => {
      const created = [];
      let seqIdx = targetExistingCount + 1;
      for (const q of questions) {
        const copy = await tx.question.create({
          data: {
            examId: dto.targetExamId,
            questionType: q.questionType,
            questionText: q.questionText,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            correctAnswer: q.correctAnswer,
            expectedAnswer: q.expectedAnswer,
            rubric: q.rubric ?? undefined,
            markingGuidance: q.markingGuidance,
            difficultyLevel: q.difficultyLevel,
            marks: q.marks,
            timeLimitSeconds: q.timeLimitSeconds,
            explanation: q.explanation,
            sequenceOrder: seqIdx++,
            sourceQuestionId: q.id,
            createdById: actor.id,
          },
        });
        created.push(copy);
      }
      return created;
    });

    await this.syncExamMetrics(dto.targetExamId);

    return { count: copies.length, questions: copies };
  }

  private async syncExamMetrics(examId: string) {
    const questions = await this.prisma.question.findMany({
      where: { examId, isActive: true },
      select: { marks: true },
    });
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: {
        durationSeconds: true,
        correctScore: true,
        scoringSnapshot: true,
      },
    });

    const totalMarks = questions.reduce((sum, q) => {
      const qMark = Number(q.marks);
      if (qMark && qMark !== 1) return sum + qMark;
      return sum + Number(exam?.correctScore ?? qMark ?? 1);
    }, 0);
    const count = questions.length;

    const perQuestionTimeSeconds =
      count > 0 && exam?.durationSeconds && exam.durationSeconds > 0
        ? Math.max(5, Math.round(exam.durationSeconds / count))
        : undefined;

    let updatedSnapshot = exam?.scoringSnapshot;
    if (
      updatedSnapshot &&
      typeof updatedSnapshot === 'object' &&
      !Array.isArray(updatedSnapshot)
    ) {
      updatedSnapshot = {
        ...(updatedSnapshot as Record<string, unknown>),
        totalMarks,
        totalQuestions: count,
      };
    }

    await this.prisma.exam.update({
      where: { id: examId },
      data: {
        totalMarks,
        ...(perQuestionTimeSeconds !== undefined
          ? { perQuestionTimeSeconds }
          : {}),
        ...(updatedSnapshot
          ? {
              scoringSnapshot: updatedSnapshot,
            }
          : {}),
      },
    });
  }

  private async loadQuestion(id: string) {
    const question = await this.prisma.question.findUnique({ where: { id } });
    if (!question) throw new NotFoundException('Question not found');
    return question;
  }

  /**
   * Loads an exam and enforces access:
   * - super admins pass
   * - school admins pass if school matches
   * - teachers must be the exam owner OR assigned to its class/arm/subject
   */
  private async assertCanManageExam(examId: string, actor: AuthenticatedUser) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        schoolId: true,
        teacherId: true,
        subjectId: true,
        classId: true,
        armId: true,
        status: true,
        totalMarks: true,
      },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    if (actor.roleCode === RoleCode.SUPER_ADMIN) return exam;
    if (!actor.schoolId || actor.schoolId !== exam.schoolId) {
      throw new NotFoundException('Exam not found');
    }
    if (actor.roleCode === RoleCode.SCHOOL_ADMIN) return exam;
    if (actor.roleCode === RoleCode.TEACHER) {
      const scope = await resolveTeacherScope(this.prisma, actor);
      if (scope && scope.subjectIds.includes(exam.subjectId)) {
        return exam;
      }
      throw new ForbiddenException(
        'You do not have permission to manage questions for this exam',
      );
    }
    throw new ForbiddenException('You do not have access to this exam');
  }
}
