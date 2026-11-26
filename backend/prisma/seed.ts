import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import {
  AcademicSessionStatus,
  AnswerKey,
  AttemptStatus,
  DifficultyLevel,
  ExamStatus,
  FluencyLevel,
  RoleCode,
  TermStatus,
  UserStatus,
} from '../src/generated/prisma/enums';

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  }),
});

const DEFAULT_ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  SUPER_ADMIN: [
    'system:manage',
    'school:manage',
    'user:manage',
    'role:manage',
    'settings:manage',
    'audit:read',
    'analytics:read',
    'report:generate',
  ],
  SCHOOL_ADMIN: [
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
  FORM_TEACHER: [
    'exam:manage',
    'question:manage',
    'analytics:read',
    'report:generate',
    'student:read',
    'result:read',
    'attendance:manage',
    'remark:manage',
    'class:manage',
  ],
  TEACHER: [
    'exam:manage',
    'question:manage',
    'analytics:read',
    'report:generate',
    'student:read',
    'result:read',
  ],
  STUDENT: ['exam:take', 'result:read', 'analytics:self'],
};

const ROLE_NAMES: Record<RoleCode, string> = {
  SUPER_ADMIN: 'Super Administrator',
  SCHOOL_ADMIN: 'School Administrator',
  FORM_TEACHER: 'Form Teacher',
  TEACHER: 'Teacher',
  STUDENT: 'Student',
};

async function seedRoles() {
  for (const code of Object.values(RoleCode)) {
    await prisma.role.upsert({
      where: { code },
      create: {
        code,
        name: ROLE_NAMES[code],
        permissions: DEFAULT_ROLE_PERMISSIONS[code],
        isSystem: true,
        isActive: true,
      },
      update: {},
    });
  }
  console.log('Roles seeded');
}

async function seedSuperAdmin() {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL ?? 'superadmin@spip.local';
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD ?? 'SuperAdmin@123';
  const role = await prisma.role.findUnique({
    where: { code: RoleCode.SUPER_ADMIN },
  });
  if (!role) throw new Error('Super admin role not found');

  await prisma.user.upsert({
    where: { email },
    create: {
      firstName: 'System',
      lastName: 'Administrator',
      email,
      username: 'superadmin',
      passwordHash: await bcrypt.hash(password, 12),
      roleId: role.id,
      schoolId: null,
      status: UserStatus.ACTIVE,
      isActive: true,
      mustChangePassword: true,
    },
    update: {},
  });
  console.log(`Super admin ready: ${email}`);
}

async function seedSchool() {
  const school = await prisma.school.upsert({
    where: { code: 'HAVEN' },
    create: {
      name: 'Haven Academy',
      code: 'HAVEN',
      address: '12 Excellence Road, Abuja',
      phone: '+2348000000000',
      email: 'haven@cfap.local',
      motto: 'Think quickly, think accurately',
      isActive: true,
    },
    update: {},
  });

  const adminRole = await prisma.role.findUnique({
    where: { code: RoleCode.SCHOOL_ADMIN },
  });
  if (adminRole) {
    const admin = await prisma.user.upsert({
      where: { email: 'schooladmin@spip.local' },
      create: {
        firstName: 'Hannah',
        lastName: 'Eze',
        email: 'schooladmin@spip.local',
        username: 'schooladmin',
        passwordHash: await bcrypt.hash('SchoolAdmin@123', 12),
        roleId: adminRole.id,
        schoolId: school.id,
        status: UserStatus.ACTIVE,
        isActive: true,
      },
      update: {},
    });
    await prisma.schoolUser.upsert({
      where: { schoolId_userId: { schoolId: school.id, userId: admin.id } },
      create: { schoolId: school.id, userId: admin.id },
      update: {},
    });
  }

  // Sessions: one completed, one current (2026/2027).
  const oldSession = await prisma.academicSession.upsert({
    where: {
      schoolId_name: { schoolId: school.id, name: '2025/2026' },
    },
    create: {
      schoolId: school.id,
      name: '2025/2026',
      startDate: new Date('2025-09-15'),
      endDate: new Date('2026-07-17'),
      status: AcademicSessionStatus.COMPLETED,
      isCurrent: false,
    },
    update: {},
  });

  const currentSession = await prisma.academicSession.upsert({
    where: {
      schoolId_name: { schoolId: school.id, name: '2026/2027' },
    },
    create: {
      schoolId: school.id,
      name: '2026/2027',
      startDate: new Date('2026-09-14'),
      endDate: new Date('2027-07-16'),
      status: AcademicSessionStatus.ACTIVE,
      isCurrent: true,
    },
    update: {},
  });

  const oldTerms = [
    { name: 'First Term', sequence: 1, start: '2025-09-15', end: '2025-12-19' },
    { name: 'Second Term', sequence: 2, start: '2026-01-05', end: '2026-04-03' },
    { name: 'Third Term', sequence: 3, start: '2026-04-20', end: '2026-07-17' },
  ];
  for (let i = 0; i < oldTerms.length; i++) {
    const t = oldTerms[i];
    await prisma.term.upsert({
      where: {
        sessionId_name: { sessionId: oldSession.id, name: t.name },
      },
      create: {
        sessionId: oldSession.id,
        schoolId: school.id,
        name: t.name,
        sequence: t.sequence,
        startDate: new Date(t.start),
        endDate: new Date(t.end),
        status: TermStatus.COMPLETED,
        isCurrent: false,
      },
      update: {},
    });
  }

  const newTerms = [
    { name: 'First Term', sequence: 1, start: '2026-09-14', end: '2026-12-18', current: true },
    { name: 'Second Term', sequence: 2, start: '2027-01-04', end: '2027-04-02', current: false },
    { name: 'Third Term', sequence: 3, start: '2027-04-19', end: '2027-07-16', current: false },
  ];
  for (const t of newTerms) {
    await prisma.term.upsert({
      where: {
        sessionId_name: { sessionId: currentSession.id, name: t.name },
      },
      create: {
        sessionId: currentSession.id,
        schoolId: school.id,
        name: t.name,
        sequence: t.sequence,
        startDate: new Date(t.start),
        endDate: new Date(t.end),
        status: t.current ? TermStatus.ACTIVE : TermStatus.UPCOMING,
        isCurrent: t.current,
      },
      update: {},
    });
  }

  // Classes + arms
  const classes = ['JSS1', 'JSS2', 'JSS3'];
  const classMap: Record<string, string> = {};
  for (let i = 0; i < classes.length; i++) {
    const cls = await prisma.class.upsert({
      where: { schoolId_name: { schoolId: school.id, name: classes[i] } },
      create: { schoolId: school.id, name: classes[i], levelOrder: i + 1 },
      update: {},
    });
    classMap[classes[i]] = cls.id;
    for (const armName of ['A', 'B']) {
      await prisma.classArm.upsert({
        where: { classId_name: { classId: cls.id, name: armName } },
        create: { classId: cls.id, name: armName },
        update: {},
      });
    }
  }

  // Subjects belong to classes.
  const subjectSets: Record<string, string[]> = {
    JSS1: ['Mathematics', 'English Language', 'Basic Science'],
    JSS2: ['Mathematics', 'English Language', 'Basic Science'],
    JSS3: ['Mathematics', 'English Language'],
  };
  const subjectMap: Record<string, string> = {};
  for (const [className, names] of Object.entries(subjectSets)) {
    for (const name of names) {
      const sub = await prisma.subject.upsert({
        where: {
          classId_name: { classId: classMap[className], name },
        },
        create: {
          schoolId: school.id,
          classId: classMap[className],
          name,
        },
        update: {},
      });
      subjectMap[`${className}:${name}`] = sub.id;
    }
  }

  // Teacher
  const teacherRole = await prisma.role.findUnique({
    where: { code: RoleCode.TEACHER },
  });
  const teacher = await prisma.user.upsert({
    where: { email: 'teacher@spip.local' },
    create: {
      firstName: 'John',
      lastName: 'Adeyemi',
      email: 'teacher@spip.local',
      username: 'teacher1',
      passwordHash: await bcrypt.hash('Teacher@123', 12),
      roleId: teacherRole!.id,
      schoolId: school.id,
      status: UserStatus.ACTIVE,
      isActive: true,
    },
    update: {},
  });
  await prisma.teacher.upsert({
    where: { userId: teacher.id },
    create: { userId: teacher.id, schoolId: school.id },
    update: { schoolId: school.id },
  });

  // Teacher assignment: JSS1 / Arm A / Mathematics
  const jss1ArmA = await prisma.classArm.findFirstOrThrow({
    where: { classId: classMap['JSS1'], name: 'A' },
  });
  await prisma.teacherAssignment.upsert({
    where: {
      teacherId_subjectId_classId_armId: {
        teacherId: teacher.id,
        subjectId: subjectMap['JSS1:Mathematics'],
        classId: classMap['JSS1'],
        armId: jss1ArmA.id,
      },
    },
    create: {
      schoolId: school.id,
      teacherId: teacher.id,
      subjectId: subjectMap['JSS1:Mathematics'],
      classId: classMap['JSS1'],
      armId: jss1ArmA.id,
      sessionId: currentSession.id,
    },
    update: {},
  });

  // Students
  const studentRole = await prisma.role.findUnique({
    where: { code: RoleCode.STUDENT },
  });
  const studentData = [
    { firstName: 'Chidera', lastName: 'Bello', username: 'student1', email: 'student@spip.local', admission: 'STU-2026-0001' },
    { firstName: 'Tunde', lastName: 'Bakare', username: 'student2', email: 'student2@spip.local', admission: 'STU-2026-0002' },
    { firstName: 'Zainab', lastName: 'Musa', username: 'student3', email: 'student3@spip.local', admission: 'STU-2026-0003' },
    { firstName: 'Kelvin', lastName: 'Obi', username: 'student4', email: 'student4@spip.local', admission: 'STU-2026-0004' },
  ];
  const studentIds: string[] = [];
  for (const s of studentData) {
    const user = await prisma.user.upsert({
      where: { email: s.email },
      create: {
        firstName: s.firstName,
        lastName: s.lastName,
        email: s.email,
        username: s.username,
        passwordHash: await bcrypt.hash('Student@123', 12),
        roleId: studentRole!.id,
        schoolId: school.id,
        admissionNumber: s.admission,
        status: UserStatus.ACTIVE,
        isActive: true,
      },
      update: {},
    });
    await prisma.student.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        schoolId: school.id,
        classId: classMap['JSS1'],
        armId: jss1ArmA.id,
        admissionNumber: s.admission,
      },
      update: { schoolId: school.id, classId: classMap['JSS1'], armId: jss1ArmA.id },
    });
    await prisma.studentClassHistory.create({
      data: {
        studentId: user.id,
        schoolId: school.id,
        sessionId: currentSession.id,
        classId: classMap['JSS1'],
        armId: jss1ArmA.id,
        startDate: currentSession.startDate,
      },
    });
    studentIds.push(user.id);
  }

  return { school, currentSession, teacher, studentIds, classMap, subjectMap };
}

interface SeedContext {
  school: { id: string };
  currentSession: { id: string };
  teacher: { id: string };
  studentIds: string[];
  classMap: Record<string, string>;
  subjectMap: Record<string, string>;
}

async function seedExams(ctx: SeedContext) {
  const { school, currentSession, teacher, classMap, subjectMap } = ctx;
  const term = await prisma.term.findFirstOrThrow({
    where: { sessionId: currentSession.id, isCurrent: true },
  });
  const arm = await prisma.classArm.findFirstOrThrow({
    where: { classId: classMap['JSS1'], name: 'A' },
  });

  const mathSubjectId = subjectMap['JSS1:Mathematics'];
  const engSubjectId = subjectMap['JSS1:English Language'];

  const examDefs = [
    {
      key: 'MATH1',
      title: 'First Term Assessment 1',
      subjectId: mathSubjectId,
      status: ExamStatus.LIVE,
      questions: [
        { q: 'What is 12 + 7?', a: '18', b: '19', c: '20', d: '17', correct: AnswerKey.B, difficulty: DifficultyLevel.EASY, time: 15 },
        { q: 'What is 25 - 9?', a: '14', b: '15', c: '16', d: '17', correct: AnswerKey.C, difficulty: DifficultyLevel.EASY, time: 15 },
        { q: 'What is 6 x 8?', a: '42', b: '46', c: '48', d: '54', correct: AnswerKey.C, difficulty: DifficultyLevel.MEDIUM, time: 20 },
        { q: 'What is 100 / 5?', a: '20', b: '25', c: '15', d: '5', correct: AnswerKey.A, difficulty: DifficultyLevel.MEDIUM, time: 20 },
        { q: 'Which number is the largest?', a: '345', b: '354', c: '435', d: '534', correct: AnswerKey.D, difficulty: DifficultyLevel.HARD, time: 15 },
      ],
    },
    {
      key: 'ENG1',
      title: 'First Term Assessment 1',
      subjectId: engSubjectId,
      status: ExamStatus.DRAFT,
      questions: [
        { q: 'Choose the correct spelling.', a: 'Recieve', b: 'Receive', c: 'Receeve', d: 'Receve', correct: AnswerKey.B, difficulty: DifficultyLevel.EASY, time: 15 },
        { q: 'What is a noun?', a: 'A doing word', b: 'A naming word', c: 'A describing word', d: 'A joining word', correct: AnswerKey.B, difficulty: DifficultyLevel.MEDIUM, time: 20 },
        { q: 'Pick the past tense of "go".', a: 'Goed', b: 'Gone', c: 'Went', d: 'Going', correct: AnswerKey.C, difficulty: DifficultyLevel.MEDIUM, time: 15 },
      ],
    },
  ];

  const examIdByKey: Record<string, string> = {};
  for (const def of examDefs) {
    const existing = await prisma.exam.findFirst({
      where: { schoolId: school.id, subjectId: def.subjectId, title: def.title },
    });
    const exam = existing
      ? existing
      : await prisma.exam.create({
          data: {
            schoolId: school.id,
            subjectId: def.subjectId,
            classId: classMap['JSS1'],
            armId: arm.id,
            teacherId: teacher.id,
            sessionId: currentSession.id,
            termId: term.id,
            title: def.title,
            description: 'Fluency assessment for First Term',
            status: def.status,
            examDate: new Date(),
            durationSeconds: 900,
            perQuestionTimeSeconds: 20,
            shuffleOptions: true,
            passMark: 50,
            totalMarks: def.questions.reduce((sum, q) => sum + 1, 0),
            createdById: teacher.id,
          },
        });
    examIdByKey[def.key] = exam.id;

    const qCount = await prisma.question.count({ where: { examId: exam.id } });
    if (qCount === 0) {
      for (let i = 0; i < def.questions.length; i++) {
        const q = def.questions[i];
        await prisma.question.create({
          data: {
            examId: exam.id,
            questionText: q.q,
            optionA: q.a,
            optionB: q.b,
            optionC: q.c,
            optionD: q.d,
            correctAnswer: q.correct,
            difficultyLevel: q.difficulty,
            marks: 1,
            timeLimitSeconds: q.time,
            createdById: teacher.id,
          },
        });
      }
    }
  }

  return examIdByKey;
}

async function seedAttempts(ctx: SeedContext, examIdByKey: Record<string, string>) {
  const mathExam = await prisma.exam.findUniqueOrThrow({
    where: { id: examIdByKey['MATH1'] },
    include: { questions: { orderBy: { createdAt: 'asc' } } },
  });
  const questions = mathExam.questions;
  if (questions.length === 0) return;

  const term = await prisma.term.findFirstOrThrow({
    where: { sessionId: ctx.currentSession.id, isCurrent: true },
  });

  // Completed attempt for student1 with per-question answer logs.
  const student1 = ctx.studentIds[0];
  const now = new Date();
  const startedAt = new Date(now.getTime() - 90 * 1000);
  const attempt = await prisma.examAttempt.findUnique({
    where: { examId_studentId: { examId: mathExam.id, studentId: student1 } },
  });
  if (!attempt) {
    const times = [9, 12, 18, 21, 11]; // seconds
    const correct = [true, true, true, false, true];
    let totalCorrect = 0;
    let totalTimeouts = 0;
    let totalTime = 0;
    let answered = 0;

    const created = await prisma.examAttempt.create({
      data: {
        examId: mathExam.id,
        studentId: student1,
        status: AttemptStatus.COMPLETED,
        startedAt,
        submittedAt: now,
        totalMarks: questions.length,
        ipAddress: '127.0.0.1',
      },
    });

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const timedOut = times[i] > (q.timeLimitSeconds ?? 20);
      const isCorrect = !timedOut && correct[i];
      if (isCorrect) totalCorrect++;
      if (timedOut) totalTimeouts++;
      if (!timedOut) answered++;
      totalTime += timedOut ? (q.timeLimitSeconds ?? 20) : times[i];

      await prisma.studentAnswer.create({
        data: {
          attemptId: created.id,
          questionId: q.id,
          selectedAnswer: timedOut ? null : q.correctAnswer,
          isAnswered: !timedOut,
          isCorrect,
          timedOut,
          timeTakenSeconds: timedOut ? null : times[i],
          responseTimeMs: (timedOut ? q.timeLimitSeconds ?? 20 : times[i]) * 1000,
          sequenceOrder: i + 1,
          questionStartedAt: new Date(startedAt.getTime() + i * 18000),
          answeredAt: new Date(startedAt.getTime() + i * 18000 + (timedOut ? (q.timeLimitSeconds ?? 20) : times[i]) * 1000),
        },
      });
    }

    await prisma.examAttempt.update({
      where: { id: created.id },
      data: {
        status: AttemptStatus.COMPLETED,
        totalAnswered: answered,
        totalCorrect,
        totalTimeouts,
        totalMarksObtained: totalCorrect,
        accuracyScore: 80,
        speedScore: 53,
        efficiencyScore: 70,
        fluencyScore: 70,
        totalTimeSpentSeconds: totalTime,
      },
    });

    await prisma.cognitiveResult.create({
      data: {
        attemptId: created.id,
        studentId: student1,
        examId: mathExam.id,
        accuracy: 80,
        speedSeconds: 13.5,
        speedScore: 53,
        consistency: 72,
        efficiency: 70,
        fluencyScore: 70,
        fluencyLevel: FluencyLevel.HIGH,
      },
    });

    await prisma.studentProgressHistory.upsert({
      where: {
        studentId_sessionId_termId_subjectId: {
          studentId: student1,
          sessionId: ctx.currentSession.id,
          termId: term.id,
          subjectId: mathExam.subjectId,
        },
      },
      create: {
        studentId: student1,
        schoolId: ctx.school.id,
        sessionId: ctx.currentSession.id,
        termId: term.id,
        classId: mathExam.classId,
        subjectId: mathExam.subjectId,
        examCount: 1,
        accuracyAverage: 80,
        speedAverageSeconds: 13.5,
        efficiencyAverage: 70,
        fluencyScore: 70,
      },
      update: {},
    });

    await prisma.studentTermSummary.upsert({
      where: { studentId_termId: { studentId: student1, termId: term.id } },
      create: {
        studentId: student1,
        termId: term.id,
        schoolId: ctx.school.id,
        totalExams: 1,
        averageAccuracy: 80,
        averageResponseSeconds: 13.5,
        averageEfficiency: 70,
        fluencyScore: 70,
        bestSubjectId: mathExam.subjectId,
        weakestSubjectId: mathExam.subjectId,
        totalQuestionsAnswered: answered,
        totalTimeouts,
      },
      update: {},
    });

    await prisma.studentTimeline.upsert({
      where: {
        studentId_termId_subjectId: {
          studentId: student1,
          termId: term.id,
          subjectId: mathExam.subjectId,
        },
      },
      create: {
        studentId: student1,
        schoolId: ctx.school.id,
        sessionId: ctx.currentSession.id,
        termId: term.id,
        subjectId: mathExam.subjectId,
        examCount: 1,
        avgAccuracy: 80,
        avgSpeedSeconds: 13.5,
        avgEfficiency: 70,
        fluencyScore: 70,
        improvement: 0,
      },
      update: {},
    });

    console.log('Demo attempt + cognitive analysis seeded');
  }
}

async function seedSecondSchool() {
  const school = await prisma.school.upsert({
    where: { code: 'CREST' },
    create: {
      name: 'Crestwood Academy',
      code: 'CREST',
      address: '45 Pinnacle Way, Lagos',
      phone: '+2348111111111',
      email: 'crestwood@cfap.local',
      motto: 'Excellence and Integrity',
      isActive: true,
    },
    update: {},
  });

  const adminRole = await prisma.role.findUnique({
    where: { code: RoleCode.SCHOOL_ADMIN },
  });
  if (adminRole) {
    const admin = await prisma.user.upsert({
      where: { email: 'schooladminB@spip.local' },
      create: {
        firstName: 'Barnabas',
        lastName: 'Okonkwo',
        email: 'schooladminB@spip.local',
        username: 'schooladminB',
        passwordHash: await bcrypt.hash('SchoolAdmin@123', 12),
        roleId: adminRole.id,
        schoolId: school.id,
        status: UserStatus.ACTIVE,
        isActive: true,
      },
      update: {},
    });
    await prisma.schoolUser.upsert({
      where: { schoolId_userId: { schoolId: school.id, userId: admin.id } },
      create: { schoolId: school.id, userId: admin.id },
      update: {},
    });
  }

  const session = await prisma.academicSession.upsert({
    where: { schoolId_name: { schoolId: school.id, name: '2026/2027' } },
    create: {
      schoolId: school.id,
      name: '2026/2027',
      startDate: new Date('2026-09-14'),
      endDate: new Date('2027-07-16'),
      status: AcademicSessionStatus.ACTIVE,
      isCurrent: true,
    },
    update: {},
  });

  await prisma.term.upsert({
    where: { sessionId_name: { sessionId: session.id, name: 'First Term' } },
    create: {
      sessionId: session.id,
      schoolId: school.id,
      name: 'First Term',
      sequence: 1,
      startDate: new Date('2026-09-14'),
      endDate: new Date('2026-12-18'),
      status: TermStatus.ACTIVE,
      isCurrent: true,
    },
    update: {},
  });

  const cls = await prisma.class.upsert({
    where: { schoolId_name: { schoolId: school.id, name: 'JSS1' } },
    create: { schoolId: school.id, name: 'JSS1', levelOrder: 1 },
    update: {},
  });

  const arm = await prisma.classArm.upsert({
    where: { classId_name: { classId: cls.id, name: 'A' } },
    create: { classId: cls.id, name: 'A' },
    update: {},
  });

  const teacherRole = await prisma.role.findUnique({
    where: { code: RoleCode.TEACHER },
  });
  const teacherB = await prisma.user.upsert({
    where: { email: 'teacherB@spip.local' },
    create: {
      firstName: 'Bisi',
      lastName: 'Adebowale',
      email: 'teacherB@spip.local',
      username: 'teacherB',
      passwordHash: await bcrypt.hash('Teacher@123', 12),
      roleId: teacherRole!.id,
      schoolId: school.id,
      status: UserStatus.ACTIVE,
      isActive: true,
    },
    update: {},
  });
  await prisma.teacher.upsert({
    where: { userId: teacherB.id },
    create: { userId: teacherB.id, schoolId: school.id },
    update: { schoolId: school.id },
  });

  const studentRole = await prisma.role.findUnique({
    where: { code: RoleCode.STUDENT },
  });
  const studentB = await prisma.user.upsert({
    where: { email: 'studentB@spip.local' },
    create: {
      firstName: 'Babajide',
      lastName: 'Sowore',
      email: 'studentB@spip.local',
      username: 'studentB',
      passwordHash: await bcrypt.hash('Student@123', 12),
      roleId: studentRole!.id,
      schoolId: school.id,
      admissionNumber: 'STU-B-2026-0001',
      status: UserStatus.ACTIVE,
      isActive: true,
    },
    update: {},
  });
  await prisma.student.upsert({
    where: { userId: studentB.id },
    create: {
      userId: studentB.id,
      schoolId: school.id,
      classId: cls.id,
      armId: arm.id,
      admissionNumber: 'STU-B-2026-0001',
    },
    update: { schoolId: school.id, classId: cls.id, armId: arm.id },
  });
}

async function main() {
  console.log('Seeding TCFA database...');
  await seedRoles();
  await seedSuperAdmin();
  const ctx = await seedSchool();
  await seedSecondSchool();
  const examIdByKey = await seedExams(ctx);
  await seedAttempts(ctx, examIdByKey);
  console.log('Seed complete.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
