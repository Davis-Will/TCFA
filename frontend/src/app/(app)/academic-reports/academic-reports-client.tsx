'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/components/auth-provider';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingRow,
  Select,
  useToast,
} from '@/components/ui';

export interface AssessmentColumnConfig {
  key: string;
  name: string;
  weight: number;
  assessmentType?: string;
}

export interface GradeBandItem {
  from: number;
  to: number;
  grade: string;
  remark: string;
}

export interface AutoCommentRule {
  averageFrom: number;
  averageTo: number;
  comment: string;
}

export interface RatingScaleItem {
  value: number;
  label: string;
}

export const DEFAULT_ASSESSMENT_COLUMNS: AssessmentColumnConfig[] = [
  { key: 'ASGN1', name: 'ASGN1(5)', weight: 5, assessmentType: 'ASSIGNMENT' },
  { key: 'ASGN2', name: 'ASGN2(5)', weight: 5, assessmentType: 'ASSIGNMENT' },
  { key: 'TEST1', name: 'TEST1(15)', weight: 15, assessmentType: 'TEST' },
  { key: 'TEST2', name: 'TEST2(15)', weight: 15, assessmentType: 'TEST' },
  { key: 'EXAMS', name: 'Exams (60)', weight: 60, assessmentType: 'EXAMINATION' },
];

export interface AcademicGradingPolicy {
  schoolId: string | null;
  caWeight: number;
  examWeight: number;
  passMark: number;
  gradeBands: GradeBandItem[];
  assessmentColumns?: AssessmentColumnConfig[];
}

export interface ReportConfiguration {
  schoolId: string | null;
  intelligenceMode: 'STANDARD' | 'TCFA_ENHANCED';
  tcfaDetailLevel: 'NONE' | 'SUMMARY' | 'DETAILED';
  showClassPosition: boolean;
  showSubjectPosition: boolean;
  showPassportPhoto: boolean;
  autoComments: AutoCommentRule[];
  behavioralTraits?: string[];
  ratingScale?: RatingScaleItem[];
}

export const DEFAULT_FORM_TEACHER_TRAITS = [
  'Quality of Hand writing',
  'Grammatical Expression',
  'Organization of Ideas',
  'Team Work / Team Leading',
  'Physical Dexterity / Sport',
  'Artistic and Musical Skills',
  'Behavior in class / Punctuality',
  'Attentiveness in class',
  'Class Assignment / project',
  'Neatness and self control',
  'Relationship with teachers / Others',
  'Sense of responsibility / Politeness',
  'Attendance in class',
  'Honesty and reliability',
  'Labs and workshop',
];

export interface StudentReportCardData {
  school: {
    id: string;
    name: string;
    subtitle?: string;
    code: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    logoUrl: string | null;
    motto: string | null;
  };
  student: {
    id: string;
    name: string;
    admissionNumber: string | null;
    gender: string | null;
    class: string;
    formTeacher?: string;
  };
  session: { id: string; name: string };
  term: {
    id: string;
    name: string;
    termEnds: string;
    nextTermBegins: string;
  };
  attendance: {
    timesOpen: number;
    timesPresent: number;
    timesAbsent: number;
  };
  gradingPolicy: {
    caWeight: number;
    examWeight: number;
    passMark: number;
    gradeBands: GradeBandItem[];
    assessmentColumns: AssessmentColumnConfig[];
  };
  config: {
    showClassPosition: boolean;
    showSubjectPosition: boolean;
    showPassportPhoto: boolean;
    intelligenceMode: string;
    tcfaDetailLevel: string;
    behavioralTraits: string[];
    ratingScale: RatingScaleItem[];
  };
  subjectResults: Array<{
    subjectId: string;
    subjectName: string;
    columns: Record<string, number>;
    totalScore: number;
    grade: string;
    position: string;
    outOf: number;
    lowInClass: number;
    highInClass: number;
    average: number;
    remark: string;
  }>;
  summary: {
    subjectsCount: number;
    totalScore: number;
    totalPossiblePoints: number;
    averageScore: number;
    finalGrade: string;
    position: string;
    noInClass: number;
    lowestAvgInClass: number;
    highestAvgInClass: number;
    classAverage: number;
    finalRemark: string;
    status: 'PASSED' | 'FAILED';
  };
  behavioralRatings: Record<string, number>;
  termSummaries: Array<{
    termId: string;
    termName: string;
    sequence: number;
    studentAverage: number;
    classAverage: number;
  }>;
  cognitiveIntelligence?: {
    fluencyScore: number;
    accuracyScore: number;
    speedScore: number;
    efficiencyScore: number;
    fluencyLevel: string;
    detailLevel: string;
    summaryRemark: string;
  } | null;
  signatures?: {
    formTeacherSignatureUrl?: string | null;
    principalSignatureUrl?: string | null;
  };
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
  logoUrl?: string | null;
  motto?: string | null;
  address?: string | null;
  phone?: string | null;
  section?: string | null;
}

interface ClassOption {
  id: string;
  name: string;
  arms: Array<{ id: string; name: string }>;
}

interface StudentOption {
  id: string;
  userId: string;
  admissionNumber: string | null;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
}

interface SessionOption {
  id: string;
  name: string;
  terms: Array<{ id: string; name: string }>;
}

export function AcademicReportsClient() {
  const { user } = useAuth();
  const { notify } = useToast();

  const isStaff = user?.roleCode !== 'STUDENT';

  const [activeTab, setActiveTab] = useState<'CARDS' | 'FORM_TEACHER' | 'POLICY' | 'CONFIG'>('CARDS');

  // Metadata for report card selection
  const [schoolsList, setSchoolsList] = useState<SchoolOption[]>([]);
  const [sessionsList, setSessionsList] = useState<SessionOption[]>([]);
  const [classesList, setClassesList] = useState<ClassOption[]>([]);
  const [studentsList, setStudentsList] = useState<StudentOption[]>([]);

  // Selection states
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');

  // Form Teacher Portal State
  const [formTeacherAttendance, setFormTeacherAttendance] = useState({
    timesOpen: 144,
    timesPresent: 144,
    timesAbsent: 0,
  });
  const [formTeacherRatings, setFormTeacherRatings] = useState<Record<string, number>>({});
  const [formTeacherRemark, setFormTeacherRemark] = useState('');
  const [formTeacherSig, setFormTeacherSig] = useState<string | null>(null);
  const [principalSig, setPrincipalSig] = useState<string | null>(null);
  const [savingFormTeacher, setSavingFormTeacher] = useState(false);
  const [loadingFormTeacher, setLoadingFormTeacher] = useState(false);

  // Report Card State
  const [reportCard, setReportCard] = useState<StudentReportCardData | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportReloadTrigger, setReportReloadTrigger] = useState(0);

  // Policy Form State (Dynamic Assessment Columns & Grade Bands)
  const [assessmentColumns, setAssessmentColumns] = useState<AssessmentColumnConfig[]>([
    { key: 'ASGN1', name: 'ASGN1(5)', weight: 5, assessmentType: 'ASSIGNMENT' },
    { key: 'ASGN2', name: 'ASGN2(5)', weight: 5, assessmentType: 'ASSIGNMENT' },
    { key: 'TEST1', name: 'TEST1(15)', weight: 15, assessmentType: 'TEST' },
    { key: 'TEST2', name: 'TEST2(15)', weight: 15, assessmentType: 'TEST' },
    { key: 'EXAMS', name: 'Exams (60)', weight: 60, assessmentType: 'EXAMINATION' },
  ]);
  const [passMark, setPassMark] = useState(50);
  const [gradeBands, setGradeBands] = useState<GradeBandItem[]>([
    { from: 95, to: 100, grade: 'A1', remark: 'Excellent' },
    { from: 90, to: 94.99, grade: 'B2', remark: 'Very Good' },
    { from: 85, to: 89.99, grade: 'B3', remark: 'Good' },
    { from: 80, to: 84.99, grade: 'C4', remark: 'Upper Credit' },
    { from: 70, to: 79.99, grade: 'C5', remark: 'Credit' },
    { from: 65, to: 69.99, grade: 'C6', remark: 'Lower Credit' },
    { from: 60, to: 64.99, grade: 'D7', remark: 'Pass' },
    { from: 50, to: 59.99, grade: 'E8', remark: 'Fair' },
    { from: 0, to: 49.99, grade: 'F9', remark: 'Fail' },
  ]);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Config Form State
  const [intelligenceMode, setIntelligenceMode] = useState<'STANDARD' | 'TCFA_ENHANCED'>('STANDARD');
  const [tcfaDetailLevel, setTcfaDetailLevel] = useState<'NONE' | 'SUMMARY' | 'DETAILED'>('NONE');
  const [showClassPosition, setShowClassPosition] = useState(true);
  const [showSubjectPosition, setShowSubjectPosition] = useState(true);
  const [showPassportPhoto, setShowPassportPhoto] = useState(true);
  const [autoComments, setAutoComments] = useState<AutoCommentRule[]>([
    { averageFrom: 80, averageTo: 100, comment: 'Outstanding academic performance. Demonstrates exemplary dedication.' },
    { averageFrom: 70, averageTo: 79.99, comment: 'Very good academic result. Maintain this commendable effort.' },
    { averageFrom: 60, averageTo: 69.99, comment: 'Good overall performance with notable potential for higher honors.' },
    { averageFrom: 50, averageTo: 59.99, comment: 'Satisfactory progress. Needs to focus more on key subject concepts.' },
    { averageFrom: 0, averageTo: 49.99, comment: 'Below expected academic standards. Urgent remedial attention required.' },
  ]);
  const [savingConfig, setSavingConfig] = useState(false);

  // 1. Load Schools List
  useEffect(() => {
    async function loadSchools() {
      try {
        const res = await apiFetch<SchoolOption[] | { items: SchoolOption[] }>('/schools?limit=100');
        const list = Array.isArray(res) ? res : res?.items ?? [];
        setSchoolsList(list);
        if (list.length > 0) {
          const userSchool = list.find((s) => s.id === user?.schoolId);
          setSelectedSchoolId(userSchool ? userSchool.id : list[0].id);
        }
      } catch {
        // Non-fatal
      }
    }
    loadSchools();
  }, [user?.schoolId]);

  // 2. Load Sessions and Classes when Selected School changes
  useEffect(() => {
    async function loadMeta() {
      try {
        const schoolParam = selectedSchoolId ? `&schoolId=${selectedSchoolId}` : '';
        const [sessRes, classRes] = await Promise.all([
          apiFetch<SessionOption[] | { items: SessionOption[] }>(`/academics/sessions?limit=50${schoolParam}`),
          apiFetch<ClassOption[] | { items: ClassOption[] }>(`/classes?limit=100${schoolParam}`),
        ]);

        const sessions = Array.isArray(sessRes) ? sessRes : sessRes?.items ?? [];
        const classes = Array.isArray(classRes) ? classRes : classRes?.items ?? [];

        setSessionsList(sessions);
        if (sessions.length > 0) {
          setSelectedSessionId(sessions[0].id);
          if (sessions[0].terms?.length > 0) {
            setSelectedTermId(sessions[0].terms[0].id);
          } else {
            setSelectedTermId('');
          }
        } else {
          setSelectedSessionId('');
          setSelectedTermId('');
        }

        setClassesList(classes);
        if (classes.length > 0) {
          setSelectedClassId(classes[0].id);
        } else {
          setSelectedClassId('');
          setStudentsList([]);
          setSelectedStudentId('');
        }
      } catch {
        // Non-fatal
      }
    }
    loadMeta();
  }, [selectedSchoolId]);

  // 3. Load Students when Class or School changes
  useEffect(() => {
    let ignore = false;
    async function loadStudents() {
      if (!selectedClassId) {
        setStudentsList([]);
        setSelectedStudentId('');
        return;
      }
      try {
        const schoolParam = selectedSchoolId ? `&schoolId=${selectedSchoolId}` : '';
        const res = await apiFetch<StudentOption[] | { items: StudentOption[] }>(
          `/students?classId=${selectedClassId}&limit=100${schoolParam}`
        );
        if (ignore) return;
        const students = Array.isArray(res) ? res : res?.items ?? [];
        setStudentsList(students);
        if (students.length > 0) {
          setSelectedStudentId(students[0].user?.id || students[0].userId || students[0].id);
        } else {
          setSelectedStudentId('');
        }
      } catch {
        if (!ignore) setStudentsList([]);
      }
    }
    loadStudents();
    return () => {
      ignore = true;
    };
  }, [selectedClassId, selectedSchoolId]);

  // 4. Load Policy & Config when School changes
  const [configReloadTrigger, setConfigReloadTrigger] = useState(0);

  useEffect(() => {
    let ignore = false;
    async function loadPolicyAndConfig() {
      try {
        const schoolParam = selectedSchoolId ? `?schoolId=${selectedSchoolId}` : '';
        const [polRes, confRes] = await Promise.all([
          apiFetch<AcademicGradingPolicy>(`/academic-policies/grading-policy${schoolParam}`),
          apiFetch<ReportConfiguration>(`/academic-policies/report-config${schoolParam}`),
        ]);

        if (!ignore && polRes) {
          setPassMark(polRes.passMark);
          if (Array.isArray(polRes.gradeBands) && polRes.gradeBands.length > 0) {
            setGradeBands(polRes.gradeBands);
          }
          if (Array.isArray(polRes.assessmentColumns) && polRes.assessmentColumns.length > 0) {
            setAssessmentColumns(polRes.assessmentColumns);
          }
        }

        if (!ignore && confRes) {
          setIntelligenceMode(confRes.intelligenceMode);
          setTcfaDetailLevel(confRes.tcfaDetailLevel);
          setShowClassPosition(confRes.showClassPosition);
          setShowSubjectPosition(confRes.showSubjectPosition);
          setShowPassportPhoto(confRes.showPassportPhoto);
          if (Array.isArray(confRes.autoComments)) setAutoComments(confRes.autoComments);
        }
      } catch {
        // Non-fatal
      }
    }
    loadPolicyAndConfig();
    return () => {
      ignore = true;
    };
  }, [selectedSchoolId, configReloadTrigger]);

  // 5. Load Form Teacher Evaluation for selected student
  useEffect(() => {
    if (!selectedStudentId || !selectedSessionId || !selectedTermId) return;
    let ignore = false;
    async function loadEval() {
      setLoadingFormTeacher(true);
      try {
        const res = await apiFetch<{
          attendance?: { timesOpen: number; timesPresent: number; timesAbsent: number };
          behavioralRatings?: Record<string, number>;
          formTeacherRemark?: string;
          formTeacherSignatureUrl?: string | null;
          principalSignatureUrl?: string | null;
        }>(
          `/academic-policies/form-teacher-evaluation?studentId=${selectedStudentId}&sessionId=${selectedSessionId}&termId=${selectedTermId}`
        );
        if (!ignore && res) {
          if (res.attendance) setFormTeacherAttendance(res.attendance);
          if (res.behavioralRatings && Object.keys(res.behavioralRatings).length > 0) {
            setFormTeacherRatings(res.behavioralRatings);
          } else {
            const initial: Record<string, number> = {};
            DEFAULT_FORM_TEACHER_TRAITS.forEach((t, i) => {
              initial[t] = i % 5 === 0 ? 2 : 1;
            });
            setFormTeacherRatings(initial);
          }
          if (res.formTeacherRemark) setFormTeacherRemark(res.formTeacherRemark);
          if (res.formTeacherSignatureUrl) setFormTeacherSig(res.formTeacherSignatureUrl);
          if (res.principalSignatureUrl) setPrincipalSig(res.principalSignatureUrl);
        }
      } catch {
        // Fallback
      } finally {
        if (!ignore) setLoadingFormTeacher(false);
      }
    }
    loadEval();
    return () => {
      ignore = true;
    };
  }, [selectedStudentId, selectedSessionId, selectedTermId]);

  // 6. Load Student Report Card
  useEffect(() => {
    let ignore = false;
    async function fetchReportCard() {
      const studentToFetch = isStaff ? selectedStudentId : user?.id;
      if (!studentToFetch || !selectedSessionId || !selectedTermId) return;

      setLoadingReport(true);
      setReportError(null);
      try {
        const res = await apiFetch<StudentReportCardData>(
          `/academic-policies/student-report-card?studentId=${studentToFetch}&sessionId=${selectedSessionId}&termId=${selectedTermId}`
        );
        if (!ignore && res) {
          setReportCard(res);
        }
      } catch (err) {
        if (!ignore) {
          const msg = err instanceof ApiError ? err.message : 'Failed to generate report card.';
          setReportError(msg);
          setReportCard(null);
        }
      } finally {
        if (!ignore) {
          setLoadingReport(false);
        }
      }
    }

    if ((isStaff ? selectedStudentId : user?.id) && selectedSessionId && selectedTermId) {
      fetchReportCard();
    }

    return () => {
      ignore = true;
    };
  }, [isStaff, user, selectedStudentId, selectedSessionId, selectedTermId, reportReloadTrigger]);

  function handleTraitRatingChange(trait: string, rating: number) {
    setFormTeacherRatings((prev) => ({ ...prev, [trait]: rating }));
  }

  function handleGenerateAiRemark() {
    const currentStudentObj = studentsList.find(
      (s) => (s.user?.id || s.userId || s.id) === selectedStudentId
    );
    const firstName = currentStudentObj?.user?.firstName || 'The student';
    const score = reportCard?.summary?.averageScore ?? 75;
    let comment = '';
    if (score >= 80) {
      comment = `${firstName} has demonstrated outstanding academic mastery, exceptional diligence, and commendable character in all classroom activities. Excellent effort!`;
    } else if (score >= 65) {
      comment = `${firstName} is a focused and hardworking pupil with solid comprehension across core subjects. With continuous practice in vocabulary and problem solving, distinction will be attained.`;
    } else if (score >= 50) {
      comment = `${firstName} exhibits fair academic progress and good classroom conduct. Needs closer supervision in assignments and continuous revision to strengthen key subjects.`;
    } else {
      comment = `${firstName} is currently performing below expected class standards. Urgent remedial attention, focused study routines, and active participation in class are strongly advised.`;
    }
    setFormTeacherRemark(comment);
    notify('Smart personalized remark generated!', 'success');
  }

  function handleSignatureUpload(e: React.ChangeEvent<HTMLInputElement>, target: 'TEACHER' | 'PRINCIPAL') {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      if (target === 'TEACHER') {
        setFormTeacherSig(dataUrl);
      } else {
        setPrincipalSig(dataUrl);
      }
      notify(`${target === 'TEACHER' ? 'Form Teacher' : 'Principal'} signature attached!`, 'success');
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveFormTeacherEvaluation(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudentId || !selectedSessionId || !selectedTermId) {
      notify('Please select session, term, class, and student first.', 'error');
      return;
    }
    setSavingFormTeacher(true);
    try {
      await apiFetch('/academic-policies/form-teacher-evaluation', {
        method: 'POST',
        body: JSON.stringify({
          studentId: selectedStudentId,
          sessionId: selectedSessionId,
          termId: selectedTermId,
          classId: selectedClassId,
          attendance: formTeacherAttendance,
          behavioralRatings: formTeacherRatings,
          formTeacherRemark,
          formTeacherSignatureUrl: formTeacherSig || undefined,
          principalSignatureUrl: principalSig || undefined,
        }),
      });
      notify('Form teacher evaluation, 15 traits, attendance & remarks saved successfully!', 'success');
      setReportReloadTrigger((p) => p + 1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save evaluation.';
      notify(msg, 'error');
    } finally {
      setSavingFormTeacher(false);
    }
  }

  // Column weight calculations
  const totalColumnWeight = assessmentColumns.reduce((sum, col) => sum + Number(col.weight || 0), 0);

  function handleAddColumn() {
    const nextIdx = assessmentColumns.length + 1;
    setAssessmentColumns([
      ...assessmentColumns,
      {
        key: `CA${nextIdx}`,
        name: `CA ${nextIdx}`,
        weight: 10,
        assessmentType: 'CONTINUOUS_ASSESSMENT',
      },
    ]);
  }

  function handleRemoveColumn(index: number) {
    setAssessmentColumns(assessmentColumns.filter((_, i) => i !== index));
  }

  function handleUpdateColumn(index: number, field: keyof AssessmentColumnConfig, value: string | number) {
    const next = [...assessmentColumns];
    next[index] = { ...next[index], [field]: value };
    setAssessmentColumns(next);
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    if (totalColumnWeight !== 100) {
      notify(`Total assessment column marks must sum to exactly 100. Current sum: ${totalColumnWeight}`, 'error');
      return;
    }

    setSavingPolicy(true);
    try {
      const schoolParam = selectedSchoolId ? `?schoolId=${selectedSchoolId}` : '';
      await apiFetch(`/academic-policies/grading-policy${schoolParam}`, {
        method: 'PUT',
        body: JSON.stringify({
          schoolId: selectedSchoolId || undefined,
          passMark,
          gradeBands,
          assessmentColumns,
        }),
      });
      notify('Grading policy & dynamic assessment columns saved successfully!', 'success');
      setConfigReloadTrigger((p) => p + 1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save policy.';
      notify(msg, 'error');
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const schoolParam = selectedSchoolId ? `?schoolId=${selectedSchoolId}` : '';
      await apiFetch(`/academic-policies/report-config${schoolParam}`, {
        method: 'PUT',
        body: JSON.stringify({
          schoolId: selectedSchoolId || undefined,
          intelligenceMode,
          tcfaDetailLevel,
          showClassPosition,
          showSubjectPosition,
          showPassportPhoto,
          autoComments,
        }),
      });
      notify('Report card layout & intelligence configuration saved!', 'success');
      setConfigReloadTrigger((p) => p + 1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to save config.';
      notify(msg, 'error');
    } finally {
      setSavingConfig(false);
    }
  }

  function handleAddGradeBand() {
    setGradeBands([...gradeBands, { from: 0, to: 0, grade: 'NEW', remark: 'Pass' }]);
  }

  function handleRemoveGradeBand(index: number) {
    setGradeBands(gradeBands.filter((_, i) => i !== index));
  }

  function handleUpdateGradeBand(index: number, field: keyof GradeBandItem, value: string | number) {
    const next = [...gradeBands];
    next[index] = { ...next[index], [field]: value };
    setGradeBands(next);
  }

  const role = user?.roleCode || '';
  const isSuperOrSchoolAdmin = role === 'SUPER_ADMIN' || role === 'SCHOOL_ADMIN';
  const isFormTeacher = role === 'FORM_TEACHER';
  const isSubjectTeacher = role === 'TEACHER';

  const selectedSchoolObj = schoolsList.find((s) => s.id === (selectedSchoolId || reportCard?.school?.id));
  const selectedSessionData = sessionsList.find((s) => s.id === selectedSessionId);

  if (isSubjectTeacher) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-zinc-950 dark:text-slate-100">
            Academic Reports &amp; Results
          </h1>
          <p className="text-sm font-semibold text-zinc-700 dark:text-slate-300 mt-1">
            Subject Teacher Portal · Assessment records and grading operations.
          </p>
        </div>

        <Card className="p-8 text-center space-y-4 max-w-2xl mx-auto border-indigo-100 bg-indigo-50/50 dark:border-indigo-900/50 dark:bg-indigo-950/30">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-3xl text-white shadow-md">
            📚
          </div>
          <div className="space-y-2">
            <h2 className="text-lg font-black text-zinc-950 dark:text-white">
              Subject Teacher Assessment Workspace
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-md mx-auto">
              Terminal broad sheets, form teacher remarks, attendance, and school-wide grading policies are managed by <strong>Form Teachers</strong> and <strong>School Administrators</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 text-left">
            <Link
              href="/exams"
              className="rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-indigo-500 hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span className="text-xl">📝</span>
              <p className="mt-1 font-bold text-xs text-zinc-900 dark:text-white">Manage Exams</p>
              <p className="text-[11px] text-zinc-500">Create &amp; schedule assessments</p>
            </Link>
            <Link
              href="/grading"
              className="rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-indigo-500 hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span className="text-xl">✍️</span>
              <p className="mt-1 font-bold text-xs text-zinc-900 dark:text-white">Essay Grading</p>
              <p className="text-[11px] text-zinc-500">Grade written assessments</p>
            </Link>
            <Link
              href="/reports"
              className="rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-indigo-500 hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span className="text-xl">📊</span>
              <p className="mt-1 font-bold text-xs text-zinc-900 dark:text-white">Class Reports</p>
              <p className="text-[11px] text-zinc-500">View subject performance</p>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-zinc-950 dark:text-slate-100">
            Academic Reports &amp; Results
          </h1>
          <p className="text-sm font-semibold text-zinc-700 dark:text-slate-300 mt-1">
            Generate terminal report cards, manage form teacher behavioral ratings and attendance, and configure grading policies.
          </p>
        </div>

        {isStaff && (
          <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-1 print:hidden flex-wrap">
            {(isFormTeacher || isSuperOrSchoolAdmin) && (
              <button
                onClick={() => setActiveTab('CARDS')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                  activeTab === 'CARDS'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                📊 Report Cards
              </button>
            )}
            {(isFormTeacher || isSuperOrSchoolAdmin) && (
              <button
                onClick={() => setActiveTab('FORM_TEACHER')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                  activeTab === 'FORM_TEACHER'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                ✍️ Form Teacher Portal
              </button>
            )}
            {isSuperOrSchoolAdmin && (
              <button
                onClick={() => setActiveTab('POLICY')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                  activeTab === 'POLICY'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                ⚖️ Grading Weights
              </button>
            )}
            {isSuperOrSchoolAdmin && (
              <button
                onClick={() => setActiveTab('CONFIG')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                  activeTab === 'CONFIG'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-zinc-600 dark:text-slate-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                ⚙️ Layout &amp; Report Settings
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tab 1: Terminal Report Card Generator & Printable View */}
      {activeTab === 'CARDS' && (
        <div className="space-y-6">
          {/* Selector Bar */}
          <Card className="p-4 print:hidden shadow-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {isStaff && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    School
                  </label>
                  <Select
                    value={selectedSchoolId}
                    onChange={(e) => setSelectedSchoolId(e.target.value)}
                  >
                    {schoolsList.length === 0 && <option value="">No Schools Available</option>}
                    {schoolsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.code ? `(${s.code})` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  Academic Session
                </label>
                <Select
                  value={selectedSessionId}
                  onChange={(e) => {
                    setSelectedSessionId(e.target.value);
                    const sess = sessionsList.find((s) => s.id === e.target.value);
                    if (sess?.terms?.length) {
                      setSelectedTermId(sess.terms[0].id);
                    } else {
                      setSelectedTermId('');
                    }
                  }}
                >
                  {sessionsList.length === 0 && <option value="">No Sessions Available</option>}
                  {sessionsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  Term
                </label>
                <Select
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value)}
                >
                  {(!selectedSessionData?.terms || selectedSessionData.terms.length === 0) && (
                    <option value="">No Terms Available</option>
                  )}
                  {selectedSessionData?.terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </div>

              {isStaff && (
                <>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                      Class
                    </label>
                    <Select
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                    >
                      {classesList.length === 0 && <option value="">No Classes Available</option>}
                      {classesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                      Student
                    </label>
                    <Select
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                    >
                      {studentsList.length === 0 && <option value="">No Students in this Class</option>}
                      {studentsList.map((st) => (
                        <option key={st.id} value={st.user?.id || st.userId}>
                          {st.user?.firstName} {st.user?.lastName} ({st.admissionNumber || 'No Adm No'})
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-between pt-4 mt-4 border-t border-zinc-100 dark:border-zinc-800">
              <span className="text-xs text-zinc-500 font-medium">
                Official Report Card generated dynamically from student assessment logs and term policy.
              </span>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => window.print()}>
                  🖨️ Print / Save as PDF
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setReportReloadTrigger((p) => p + 1)}
                >
                  Regenerate
                </Button>
              </div>
            </div>
          </Card>

          {reportError && <ErrorBanner message={reportError} />}

          {/* Report Card Sheet */}
          {loadingReport ? (
            <Card className="p-12">
              <LoadingRow label="Generating student terminal report card..." />
            </Card>
          ) : !reportCard ? (
            <EmptyState
              title="No Report Card Data"
              description="Select a school, academic session, term, class, and student to render the official terminal report card."
            />
          ) : (
            <div className="bg-white text-zinc-950 border border-zinc-300 rounded-xl p-3.5 sm:p-5 md:p-6 space-y-5 shadow-sm print:border-none print:shadow-none print:p-0 print:m-0 font-sans w-full max-w-full overflow-hidden">
              {/* Header block with Logo & Address */}
              <div className="border-b-2 border-zinc-900 pb-3 text-center relative">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-1.5">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg bg-indigo-900 text-white flex items-center justify-center font-black text-2xl shadow-sm flex-shrink-0 overflow-hidden border border-zinc-300">
                    {reportCard.school?.logoUrl || selectedSchoolObj?.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={reportCard.school?.logoUrl || selectedSchoolObj?.logoUrl || ''}
                        alt="Logo"
                        className="w-full h-full object-contain p-0.5"
                      />
                    ) : (
                      <span className="text-2xl">🏛️</span>
                    )}
                  </div>
                  <div className="text-center sm:text-left">
                    <h2 className="text-base sm:text-xl font-black uppercase tracking-tight text-zinc-950 leading-tight">
                      {reportCard.school?.name || selectedSchoolObj?.name || 'HAVEN OF HOPE ACADEMY'}
                    </h2>
                    <p className="text-[11px] sm:text-xs font-bold uppercase tracking-wide text-zinc-800 leading-snug">
                      {reportCard.school?.subtitle || selectedSchoolObj?.section || 'LOWER MIDDLE SCHOOL (EBCM)'}
                    </p>
                    <p className="text-[10px] sm:text-[11px] font-semibold text-zinc-600 leading-tight">
                      {reportCard.school?.address || selectedSchoolObj?.address || 'Kwang-Rayfield, Jos, Plateau State'}
                      {(reportCard.school?.phone || selectedSchoolObj?.phone) && (
                        <span> &bull; Head of Section / Tel: {reportCard.school?.phone || selectedSchoolObj?.phone}</span>
                      )}
                    </p>
                    {(reportCard.school?.motto || selectedSchoolObj?.motto) && (
                      <p className="text-[9.5px] sm:text-[10px] italic font-medium text-zinc-500 leading-tight">
                        Motto: {reportCard.school?.motto || selectedSchoolObj?.motto}
                      </p>
                    )}
                  </div>
                </div>
                <div className="inline-block px-3.5 py-0.5 bg-zinc-900 text-white font-black text-[10px] sm:text-[11px] uppercase tracking-widest rounded mt-0.5">
                  END OF TERM REPORT SHEET
                </div>
              </div>

              {/* Student Metadata Table Grid (2-column layout matching user format) */}
              <div className="border border-zinc-900 rounded text-[10px] sm:text-[10.5px] leading-tight">
                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-900">
                  {/* Left Column */}
                  <div className="divide-y divide-zinc-300">
                    <div className="grid grid-cols-3 px-2 py-1">
                      <span className="font-bold text-zinc-600">Students Name:</span>
                      <span className="col-span-2 font-black text-zinc-950 uppercase">{reportCard.student?.name || '—'}</span>
                    </div>
                    <div className="grid grid-cols-3 px-2 py-1">
                      <span className="font-bold text-zinc-600">Admission No:</span>
                      <span className="col-span-2 font-bold text-zinc-900">{reportCard.student?.admissionNumber || '—'}</span>
                    </div>
                    <div className="grid grid-cols-3 px-2 py-1">
                      <span className="font-bold text-zinc-600">Gender:</span>
                      <span className="col-span-2 font-bold text-zinc-900 uppercase">{reportCard.student?.gender || '—'}</span>
                    </div>
                    <div className="grid grid-cols-3 px-2 py-1">
                      <span className="font-bold text-zinc-600">Class:</span>
                      <span className="col-span-2 font-bold text-zinc-900">{reportCard.student?.class || '—'}</span>
                    </div>
                    <div className="grid grid-cols-3 px-2 py-1">
                      <span className="font-bold text-zinc-600">Term:</span>
                      <span className="col-span-2 font-bold text-zinc-900">{reportCard.term?.name || '—'}</span>
                    </div>
                    <div className="grid grid-cols-3 px-2 py-1">
                      <span className="font-bold text-zinc-600">Session:</span>
                      <span className="col-span-2 font-bold text-zinc-900">{reportCard.session?.name || '—'}</span>
                    </div>
                    <div className="grid grid-cols-3 px-2 py-1">
                      <span className="font-bold text-zinc-600">Class/Form Teacher:</span>
                      <span className="col-span-2 font-bold text-zinc-900">{reportCard.student?.formTeacher || 'JENNIFER MACKENZIE'}</span>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="divide-y divide-zinc-300">
                    <div className="grid grid-cols-4 px-2 py-1">
                      <span className="font-bold text-zinc-600">Term Ends:</span>
                      <span className="font-bold text-zinc-900">{reportCard.term?.termEnds || '2026-01-12'}</span>
                      <span className="font-bold text-zinc-600">Total Score:</span>
                      <span className="font-black text-zinc-950">{reportCard.summary?.totalScore ?? 0}</span>
                    </div>
                    <div className="grid grid-cols-4 px-2 py-1">
                      <span className="font-bold text-zinc-600">Next Term Begins:</span>
                      <span className="font-bold text-zinc-900">{reportCard.term?.nextTermBegins || '2026-04-02'}</span>
                      <span className="font-bold text-zinc-600">Average Score:</span>
                      <span className="font-black text-zinc-950">{reportCard.summary?.averageScore ?? 0}</span>
                    </div>
                    <div className="grid grid-cols-4 px-2 py-1">
                      <span className="font-bold text-zinc-600">Times Open:</span>
                      <span className="font-bold text-zinc-900">{reportCard.attendance?.timesOpen ?? 144}</span>
                      <span className="font-bold text-zinc-600">Lowest Avg in Class:</span>
                      <span className="font-bold text-zinc-900">{reportCard.summary?.lowestAvgInClass ?? 0}</span>
                    </div>
                    <div className="grid grid-cols-4 px-2 py-1">
                      <span className="font-bold text-zinc-600">Times Present:</span>
                      <span className="font-bold text-zinc-900">{reportCard.attendance?.timesPresent ?? 144}</span>
                      <span className="font-bold text-zinc-600">Highest Avg in Class:</span>
                      <span className="font-bold text-zinc-900">{reportCard.summary?.highestAvgInClass ?? 0}</span>
                    </div>
                    <div className="grid grid-cols-4 px-2 py-1">
                      <span className="font-bold text-zinc-600">Times Absent:</span>
                      <span className="font-bold text-zinc-900">{reportCard.attendance?.timesAbsent ?? 0}</span>
                      <span className="font-bold text-zinc-600">Class Average:</span>
                      <span className="font-bold text-zinc-900">{reportCard.summary?.classAverage ?? 0}</span>
                    </div>
                    <div className="grid grid-cols-4 px-2 py-1">
                      <span className="font-bold text-zinc-600">No in Class:</span>
                      <span className="font-bold text-zinc-900">{reportCard.summary?.noInClass ?? 0}</span>
                      <span className="font-bold text-zinc-600">Final Grade:</span>
                      <span className="font-black text-indigo-700">{reportCard.summary?.finalGrade ?? '—'}</span>
                    </div>
                    <div className="grid grid-cols-4 px-2 py-1 bg-zinc-100 font-bold">
                      <span className="font-bold text-zinc-700">Position:</span>
                      <span className="col-span-3 font-black text-zinc-950">{reportCard.summary?.position ?? '—'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 1: ACADEMIC RECORDS */}
              {(() => {
                const activeColumns =
                  reportCard.gradingPolicy?.assessmentColumns &&
                  reportCard.gradingPolicy.assessmentColumns.length > 0
                    ? reportCard.gradingPolicy.assessmentColumns
                    : DEFAULT_ASSESSMENT_COLUMNS;

                return (
                  <div>
                    <div className="bg-zinc-900 text-white px-2.5 py-1 font-black text-xs uppercase tracking-wider mb-1">
                      ACADEMIC RECORDS
                    </div>
                    <div className="w-full border border-zinc-900 overflow-hidden">
                      <table className="w-full text-left text-[10px] sm:text-[11px] leading-tight border-collapse">
                        <thead className="bg-zinc-100 text-zinc-900 font-black border-b border-zinc-900">
                          <tr>
                            <th className="p-1 sm:p-1.5 border-r border-zinc-900 text-left font-black">
                              Subjects
                            </th>
                            {activeColumns.map((col) => {
                              const title = col.name.includes('(')
                                ? col.name
                                : `${col.name}(${col.weight})`;
                              return (
                                <th
                                  key={col.key}
                                  className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-bold"
                                >
                                  {title}
                                </th>
                              );
                            })}
                            <th className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-black bg-zinc-200">
                              Total(100)
                            </th>
                            <th className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-black">Grade</th>
                            <th className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-bold">Position</th>
                            <th className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-bold">Out of</th>
                            <th className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-bold">Low in Class</th>
                            <th className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-bold">High in Class</th>
                            <th className="p-1 sm:p-1.5 text-center border-r border-zinc-900 font-bold">Average</th>
                            <th className="p-1 sm:p-1.5 border-zinc-900 font-bold text-left">Remark</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-300">
                          {(reportCard.subjectResults || []).map((sub, i) => (
                            <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-zinc-50'}>
                              <td className="p-1 sm:p-1.5 font-bold text-zinc-950 border-r border-zinc-300 text-left">
                                {sub.subjectName}
                              </td>
                              {activeColumns.map((col) => {
                                const scoreVal =
                                  sub.columns?.[col.key] ??
                                  sub.columns?.[col.key.toLowerCase()] ??
                                  sub.columns?.[col.name] ??
                                  (sub.totalScore > 0
                                    ? parseFloat(
                                        ((sub.totalScore * col.weight) / 100).toFixed(1)
                                      )
                                    : '—');

                                return (
                                  <td
                                    key={col.key}
                                    className="p-1 sm:p-1.5 text-center border-r border-zinc-300 font-semibold"
                                  >
                                    {scoreVal}
                                  </td>
                                );
                              })}
                              <td className="p-1 sm:p-1.5 text-center border-r border-zinc-300 font-black text-zinc-950 bg-zinc-100">
                                {sub.totalScore}
                              </td>
                              <td className="p-1 sm:p-1.5 text-center border-r border-zinc-300 font-black text-indigo-900">
                                {sub.grade}
                              </td>
                              <td className="p-1 sm:p-1.5 text-center border-r border-zinc-300 font-bold text-zinc-800">
                                {sub.position}
                              </td>
                              <td className="p-1 sm:p-1.5 text-center border-r border-zinc-300 text-zinc-700">
                                {sub.outOf}
                              </td>
                              <td className="p-1 sm:p-1.5 text-center border-r border-zinc-300 text-zinc-700">
                                {sub.lowInClass}
                              </td>
                              <td className="p-1 sm:p-1.5 text-center border-r border-zinc-300 text-zinc-700">
                                {sub.highInClass}
                              </td>
                              <td className="p-1 sm:p-1.5 text-center border-r border-zinc-300 font-semibold text-zinc-800">
                                {sub.average}
                              </td>
                              <td className="p-1 sm:p-1.5 text-zinc-800 font-medium text-left">
                                {sub.remark}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* Section 2: BEHAVIORAL AND ACTIVITIES RATINGS (3-column grid) */}
              <div>
                <div className="bg-zinc-900 text-white px-2.5 py-1 font-black text-xs uppercase tracking-wider mb-1">
                  BEHAVIORAL AND ACTIVITIES RATINGS
                </div>
                <div className="border border-zinc-900 p-2 text-[10px] sm:text-[10.5px] leading-tight">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-x-5 gap-y-1 divide-y md:divide-y-0">
                    {(reportCard.config?.behavioralTraits || DEFAULT_FORM_TEACHER_TRAITS).map((trait, idx) => {
                      const rating = reportCard.behavioralRatings?.[trait] || 1;
                      return (
                        <div key={idx} className="flex justify-between items-center py-0.5 border-b border-zinc-200">
                          <span className="font-semibold text-zinc-800">{trait}</span>
                          <span className="font-black px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-950 border border-zinc-300 text-[10px]">
                            {rating}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Rating Key */}
                  <div className="mt-2 pt-1.5 border-t border-zinc-400 flex items-center justify-between text-[10px] text-zinc-700">
                    <span className="font-bold text-zinc-900">Keys to Ratings:</span>
                    <div className="flex gap-3">
                      {(reportCard.config?.ratingScale || [
                        { value: 1, label: 'Excellent' },
                        { value: 2, label: 'Fair' },
                        { value: 3, label: 'Poor' },
                      ]).map((s) => (
                        <span key={s.value} className="font-medium">
                          <strong>{s.value}</strong> - {s.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: FINAL REMARK / COMMENT & SIGNATURES */}
              <div className="border border-zinc-900 rounded p-3 text-[10px] sm:text-[10.5px] space-y-2">
                <span className="font-black uppercase tracking-wider text-zinc-900 block text-xs">
                  Final Remark / Comment
                </span>
                <p className="text-zinc-800 font-medium leading-relaxed italic bg-zinc-50 p-2.5 rounded border border-zinc-200">
                  &ldquo;{reportCard.summary?.finalRemark || 'Student demonstrated commendable performance this term.'}&rdquo;
                </p>

                <div className="grid grid-cols-2 gap-6 pt-2">
                  <div>
                    <span className="block text-zinc-500 mb-1 text-[10px]">Form Teacher Signature:</span>
                    {reportCard.signatures?.formTeacherSignatureUrl ? (
                      <div className="h-9 flex items-center mb-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={reportCard.signatures.formTeacherSignatureUrl}
                          alt="Teacher Signature"
                          className="max-h-8 max-w-[130px] object-contain"
                        />
                      </div>
                    ) : (
                      <div className="h-5" />
                    )}
                    <div className="border-b border-zinc-400 w-4/5 pb-0.5 font-bold text-zinc-800">
                      {reportCard.student?.formTeacher || 'JENNIFER MACKENZIE'}
                    </div>
                  </div>
                  <div>
                    <span className="block text-zinc-500 mb-1 text-[10px]">Principal&apos;s Signature &amp; Stamp:</span>
                    {reportCard.signatures?.principalSignatureUrl ? (
                      <div className="h-9 flex items-center mb-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={reportCard.signatures.principalSignatureUrl}
                          alt="Principal Signature"
                          className="max-h-8 max-w-[130px] object-contain"
                        />
                      </div>
                    ) : (
                      <div className="h-5" />
                    )}
                    <div className="border-b border-zinc-400 w-4/5 pb-0.5 font-bold text-zinc-800">
                      Authorized Signatory
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 4: PROGRESS CHARTS */}
              <div className="space-y-5 pt-3 border-t-2 border-zinc-300">
                {/* Current Term Subject Mastery vs Class Average */}
                <div className="p-3.5 border border-zinc-300 rounded-xl bg-zinc-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-black text-xs uppercase tracking-wider text-zinc-900 block">
                        REPORT CHART FOR {(reportCard.term?.name || 'TERM').toUpperCase()}
                      </span>
                      <span className="text-[10px] font-semibold text-zinc-500">
                        Student Subject Score (Indigo) vs Class Average (Slate)
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] font-bold">
                      <span className="flex items-center gap-1 text-indigo-700">
                        <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" /> Student
                      </span>
                      <span className="flex items-center gap-1 text-zinc-600">
                        <span className="w-2.5 h-2.5 rounded-sm bg-zinc-400 inline-block" /> Class Avg
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2.5 pt-1">
                    {(reportCard.subjectResults || []).map((sub, i) => (
                      <div key={i} className="space-y-1 bg-white p-2 rounded-lg border border-zinc-200">
                        <div className="flex justify-between text-[11px] font-bold text-zinc-800">
                          <span className="truncate max-w-[180px]">{sub.subjectName}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-indigo-700">{sub.totalScore}%</span>
                            <span className="text-zinc-500 text-[10px]">({sub.average}% avg)</span>
                          </div>
                        </div>
                        <div className="w-full bg-zinc-100 h-2.5 rounded-full overflow-hidden flex relative">
                          <div
                            className="bg-indigo-600 h-full rounded-full transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, sub.totalScore))}%` }}
                          />
                          <div
                            className="absolute top-0 bottom-0 w-0.5 bg-zinc-800 z-10"
                            style={{ left: `${Math.min(100, Math.max(0, sub.average))}%` }}
                            title={`Class Average: ${sub.average}%`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Multi-Term Trend Chart (Visual SVG Progression Curve) */}
                <div className="p-3.5 border border-zinc-300 rounded-xl bg-zinc-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-black text-xs uppercase tracking-wider text-zinc-900 block">
                        REPORT CHART FOR 1ST, 2ND AND 3RD TERM
                      </span>
                      <span className="text-[10px] font-semibold text-zinc-500">
                        Cumulative Term-over-Term Progression
                      </span>
                    </div>
                  </div>

                  {/* SVG Trajectory Chart */}
                  <div className="bg-white p-3 rounded-lg border border-zinc-200">
                    <div className="h-28 w-full relative flex items-end">
                      <svg className="w-full h-full overflow-visible" viewBox="0 0 300 100" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id="termGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.25" />
                            <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.0" />
                          </linearGradient>
                        </defs>
                        {(() => {
                          const summaries = reportCard.termSummaries || [];
                          if (summaries.length === 0) return null;
                          const points = summaries.map((s, idx) => {
                            const x = (idx / Math.max(1, summaries.length - 1)) * 260 + 20;
                            const y = 90 - (Math.min(100, Math.max(0, s.studentAverage)) / 100) * 80;
                            return { x, y, score: s.studentAverage, name: s.termName };
                          });
                          const pathD = points.reduce((acc, p, idx) => (idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`), '');
                          const areaD = summaries.length > 1 ? `${pathD} L ${points[points.length - 1].x} 95 L ${points[0].x} 95 Z` : '';

                          return (
                            <>
                              {areaD && <path d={areaD} fill="url(#termGrad)" />}
                              <path d={pathD} fill="none" stroke="#4f46e5" strokeWidth="3" strokeLinecap="round" />
                              {points.map((p, idx) => (
                                <g key={idx}>
                                  <circle cx={p.x} cy={p.y} r="5" fill="#4f46e5" stroke="#ffffff" strokeWidth="2" />
                                  <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9" fontWeight="bold" fill="#312e81">
                                    {p.score}%
                                  </text>
                                </g>
                              ))}
                            </>
                          );
                        })()}
                      </svg>
                    </div>

                    <div className="grid grid-cols-3 gap-3 pt-2 mt-2 border-t border-zinc-100">
                      {(reportCard.termSummaries || []).map((ts, idx) => (
                        <div key={idx} className="text-center p-1.5 rounded bg-zinc-50 border border-zinc-200">
                          <span className="text-[10px] font-black text-zinc-700 block uppercase">{ts.termName}</span>
                          <span className="text-base font-black text-indigo-700">{ts.studentAverage}%</span>
                          <span className="text-[9px] text-zinc-500 block">Class Avg: <strong>{ts.classAverage}%</strong></span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: FORM TEACHER PORTAL */}
      {activeTab === 'FORM_TEACHER' && isStaff && (
        <Card className="p-6 shadow-sm space-y-8">
          <form onSubmit={handleSaveFormTeacherEvaluation} className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <h3 className="text-lg font-black text-zinc-950 dark:text-slate-100">
                  ✍️ Form Teacher Class Assessments &amp; Ratings Portal
                </h3>
                <p className="text-xs font-semibold text-zinc-600 dark:text-slate-400 mt-0.5">
                  Record terminal attendance, evaluate the 15 behavioral and activities traits (1 - Excellent, 2 - Fair, 3 - Poor), attach personalized remarks, and upload signatures.
                </p>
              </div>

              {schoolsList.length > 0 && (
                <div className="w-full sm:w-64">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    School
                  </label>
                  <Select
                    value={selectedSchoolId}
                    onChange={(e) => setSelectedSchoolId(e.target.value)}
                  >
                    {schoolsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.code ? `(${s.code})` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            {/* Selector Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-zinc-50 dark:bg-zinc-800/60 rounded-xl border border-zinc-200 dark:border-zinc-700">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  Session
                </label>
                <Select
                  value={selectedSessionId}
                  onChange={(e) => {
                    setSelectedSessionId(e.target.value);
                    const sess = sessionsList.find((s) => s.id === e.target.value);
                    if (sess?.terms?.length) setSelectedTermId(sess.terms[0].id);
                  }}
                >
                  {sessionsList.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  Term
                </label>
                <Select
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value)}
                >
                  {selectedSessionData?.terms.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  Class
                </label>
                <Select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                >
                  {classesList.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                  Student Under Evaluation *
                </label>
                <Select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                >
                  {studentsList.map((st) => (
                    <option key={st.id} value={st.user?.id || st.userId}>
                      {st.user?.firstName} {st.user?.lastName} ({st.admissionNumber || 'No Adm No'})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {loadingFormTeacher ? (
              <LoadingRow label="Loading student evaluation records..." />
            ) : (
              <div className="space-y-6">
                {/* 1. Terminal Attendance Record */}
                <div className="space-y-3 p-5 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
                  <span className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 block">
                    1. Terminal Attendance Record
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
                        Times School Opened
                      </label>
                      <Input
                        type="number"
                        min="0"
                        value={formTeacherAttendance.timesOpen}
                        onChange={(e) =>
                          setFormTeacherAttendance((prev) => ({
                            ...prev,
                            timesOpen: Number(e.target.value),
                          }))
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
                        Times Present
                      </label>
                      <Input
                        type="number"
                        min="0"
                        value={formTeacherAttendance.timesPresent}
                        onChange={(e) =>
                          setFormTeacherAttendance((prev) => ({
                            ...prev,
                            timesPresent: Number(e.target.value),
                          }))
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
                        Times Absent
                      </label>
                      <Input
                        type="number"
                        min="0"
                        value={formTeacherAttendance.timesAbsent}
                        onChange={(e) =>
                          setFormTeacherAttendance((prev) => ({
                            ...prev,
                            timesAbsent: Number(e.target.value),
                          }))
                        }
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* 2. 15 Behavioral & Activities Ratings (1 - Excellent, 2 - Fair, 3 - Poor) */}
                <div className="space-y-4 p-5 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 block">
                        2. Behavioral &amp; Activities Ratings (15 Standard Items)
                      </span>
                      <span className="text-xs text-zinc-500">
                        Select rating for each trait (1 – Excellent, 2 – Fair, 3 – Poor).
                      </span>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 rounded border border-zinc-300 dark:border-zinc-700">
                      Keys: <strong>1: Excellent</strong> | <strong>2: Fair</strong> | <strong>3: Poor</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    {DEFAULT_FORM_TEACHER_TRAITS.map((trait, idx) => {
                      const currentVal = formTeacherRatings[trait] || 1;
                      return (
                        <div
                          key={idx}
                          className="p-3 bg-zinc-50 dark:bg-zinc-800/60 rounded-lg border border-zinc-200 dark:border-zinc-700 space-y-2"
                        >
                          <span className="text-xs font-bold text-zinc-900 dark:text-slate-100 block">
                            {idx + 1}. {trait}
                          </span>
                          <div className="grid grid-cols-3 gap-1 text-[11px]">
                            {[
                              { val: 1, label: '1 - Excellent' },
                              { val: 2, label: '2 - Fair' },
                              { val: 3, label: '3 - Poor' },
                            ].map((opt) => (
                              <button
                                key={opt.val}
                                type="button"
                                onClick={() => handleTraitRatingChange(trait, opt.val)}
                                className={`py-1 rounded font-bold transition-all text-center ${
                                  currentVal === opt.val
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'bg-white dark:bg-zinc-700 text-zinc-700 dark:text-slate-200 border border-zinc-200 dark:border-zinc-600 hover:bg-zinc-100'
                                }`}
                              >
                                {opt.val}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Form Teacher Remarks & Signatures */}
                <div className="space-y-4 p-5 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 block">
                      3. Form Teacher Final Remark / Comment
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleGenerateAiRemark}
                    >
                      ✨ Generate Smart AI / System Remark
                    </Button>
                  </div>

                  <textarea
                    rows={3}
                    value={formTeacherRemark}
                    onChange={(e) => setFormTeacherRemark(e.target.value)}
                    placeholder="Enter personalized form teacher comment for the terminal report sheet..."
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 p-3 text-xs text-zinc-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 bg-white dark:bg-zinc-800"
                    required
                  />

                  {/* Signatures Upload Area */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <div className="space-y-2">
                      <span className="block text-xs font-bold text-zinc-800 dark:text-slate-200">
                        Form Teacher Signature Image (PNG with transparency supported)
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleSignatureUpload(e, 'TEACHER')}
                        className="text-xs text-zinc-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                      />
                      {formTeacherSig && (
                        <div className="flex items-center gap-3 p-2 bg-zinc-50 dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={formTeacherSig} alt="Sig" className="h-8 object-contain" />
                          <button
                            type="button"
                            onClick={() => setFormTeacherSig(null)}
                            className="text-[11px] font-bold text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <span className="block text-xs font-bold text-zinc-800 dark:text-slate-200">
                        Principal&apos;s Signature / Official Stamp Image
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleSignatureUpload(e, 'PRINCIPAL')}
                        className="text-xs text-zinc-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                      />
                      {principalSig && (
                        <div className="flex items-center gap-3 p-2 bg-zinc-50 dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={principalSig} alt="Sig" className="h-8 object-contain" />
                          <button
                            type="button"
                            onClick={() => setPrincipalSig(null)}
                            className="text-[11px] font-bold text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" loading={savingFormTeacher}>
                    💾 Save &amp; Apply Student Evaluation
                  </Button>
                </div>
              </div>
            )}
          </form>
        </Card>
      )}

      {/* Tab 2: Grading Policy & Dynamic Assessment Columns Configuration */}
      {activeTab === 'POLICY' && (
        <Card className="p-6 shadow-sm space-y-8">
          <form onSubmit={handleSavePolicy} className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-zinc-950 dark:text-slate-100">
                  School Grading Policy &amp; Dynamic Assessment Columns
                </h3>
                <p className="text-xs font-semibold text-zinc-600 dark:text-slate-400 mt-0.5">
                  Configure the assessment columns shown on student terminal report cards (e.g. ASGN1 (5), ASGN2 (5), TEST1 (15), TEST2 (15), Exams (60)) and define the grade bands.
                </p>
              </div>

              {isStaff && schoolsList.length > 0 && (
                <div className="w-full sm:w-64">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    Select School
                  </label>
                  <Select
                    value={selectedSchoolId}
                    onChange={(e) => setSelectedSchoolId(e.target.value)}
                  >
                    {schoolsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.code ? `(${s.code})` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            {/* Assessment Columns Builder */}
            <div className="space-y-4 p-5 bg-zinc-50 dark:bg-zinc-800/60 rounded-xl border border-zinc-200 dark:border-zinc-700">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-black uppercase tracking-wider text-zinc-900 dark:text-slate-100 block">
                    Assessment Columns &amp; Headings Breakdown
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-slate-400">
                    Total marks must sum to exactly 100. Current total:{' '}
                    <strong className={totalColumnWeight === 100 ? 'text-emerald-600' : 'text-red-600'}>
                      {totalColumnWeight}%
                    </strong>
                  </span>
                </div>
                <Button type="button" variant="secondary" size="sm" onClick={handleAddColumn}>
                  + Add Assessment Column
                </Button>
              </div>

              <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-700 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-slate-200 font-bold uppercase">
                    <tr>
                      <th className="px-3 py-2">Column Key / Code</th>
                      <th className="px-3 py-2">Display Heading Name</th>
                      <th className="px-3 py-2">Max Mark (Weight)</th>
                      <th className="px-3 py-2">Assessment Type</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-700">
                    {assessmentColumns.map((col, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-1.5">
                          <Input
                            value={col.key}
                            onChange={(e) => handleUpdateColumn(idx, 'key', e.target.value)}
                            className="py-1 text-xs uppercase"
                            placeholder="e.g. ASGN1"
                            required
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input
                            value={col.name}
                            onChange={(e) => handleUpdateColumn(idx, 'name', e.target.value)}
                            className="py-1 text-xs"
                            placeholder="e.g. ASGN1"
                            required
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input
                            type="number"
                            min="1"
                            max="100"
                            value={col.weight}
                            onChange={(e) => handleUpdateColumn(idx, 'weight', Number(e.target.value))}
                            className="py-1 text-xs font-bold"
                            required
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <Select
                            value={col.assessmentType || 'OTHER'}
                            onChange={(e) => handleUpdateColumn(idx, 'assessmentType', e.target.value)}
                          >
                            <option value="ASSIGNMENT">Assignment</option>
                            <option value="TEST">Continuous Test</option>
                            <option value="EXAMINATION">Terminal Exam</option>
                            <option value="CONTINUOUS_ASSESSMENT">General CA</option>
                            <option value="QUIZ">Quiz</option>
                            <option value="PRACTICAL">Practical</option>
                            <option value="OTHER">Other Component</option>
                          </Select>
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => handleRemoveColumn(idx)}
                            disabled={assessmentColumns.length <= 1}
                          >
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pass Mark */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Pass Mark Threshold % *
              </label>
              <Input
                type="number"
                min="0"
                max="100"
                value={passMark}
                onChange={(e) => setPassMark(Number(e.target.value))}
                required
                className="max-w-xs"
              />
            </div>

            {/* Grade Bands Table */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200">
                  Grade Bands &amp; Remarks Legend (e.g. A1, B2, B3, C4, C5, C6, D7, E8, F9)
                </span>
                <Button type="button" variant="secondary" size="sm" onClick={handleAddGradeBand}>
                  + Add Grade Band
                </Button>
              </div>

              <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-slate-200 font-bold uppercase">
                    <tr>
                      <th className="px-3 py-2">Score Range (From)</th>
                      <th className="px-3 py-2">Score Range (To)</th>
                      <th className="px-3 py-2">Letter Grade</th>
                      <th className="px-3 py-2">Teacher Remark</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {gradeBands.map((band, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-1.5">
                          <Input
                            type="number"
                            value={band.from}
                            onChange={(e) => handleUpdateGradeBand(idx, 'from', Number(e.target.value))}
                            className="py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input
                            type="number"
                            value={band.to}
                            onChange={(e) => handleUpdateGradeBand(idx, 'to', Number(e.target.value))}
                            className="py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input
                            value={band.grade}
                            onChange={(e) => handleUpdateGradeBand(idx, 'grade', e.target.value)}
                            className="py-1 text-xs font-bold"
                          />
                        </td>
                        <td className="px-3 py-1.5">
                          <Input
                            value={band.remark}
                            onChange={(e) => handleUpdateGradeBand(idx, 'remark', e.target.value)}
                            className="py-1 text-xs"
                          />
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            onClick={() => handleRemoveGradeBand(idx)}
                          >
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <Button type="submit" variant="primary" loading={savingPolicy}>
                Save Grading Policy
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Tab 3: Layout & TCFA Intelligence Configuration */}
      {activeTab === 'CONFIG' && (
        <Card className="p-6 shadow-sm">
          <form onSubmit={handleSaveConfig} className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-zinc-950 dark:text-slate-100">
                  Report Card Template &amp; Cognitive Intelligence
                </h3>
                <p className="text-xs font-semibold text-zinc-600 dark:text-slate-400 mt-0.5">
                  Customize report card components, ranking visibility, and decide if and how TCFA cognitive intelligence is printed on official report cards.
                </p>
              </div>

              {isStaff && schoolsList.length > 0 && (
                <div className="w-full sm:w-64">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-300 mb-1">
                    Select School
                  </label>
                  <Select
                    value={selectedSchoolId}
                    onChange={(e) => setSelectedSchoolId(e.target.value)}
                  >
                    {schoolsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.code ? `(${s.code})` : ''}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                  Report Intelligence Mode
                </label>
                <Select
                  value={intelligenceMode}
                  onChange={(e) => setIntelligenceMode(e.target.value as 'STANDARD' | 'TCFA_ENHANCED')}
                >
                  <option value="STANDARD">Standard Conventional Academic Results</option>
                  <option value="TCFA_ENHANCED">TCFA Enhanced (Academic + Cognitive Intelligence)</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                  TCFA Cognitive Detail Level
                </label>
                <Select
                  value={tcfaDetailLevel}
                  onChange={(e) => setTcfaDetailLevel(e.target.value as 'NONE' | 'SUMMARY' | 'DETAILED')}
                >
                  <option value="NONE">None (Do not print cognitive metrics)</option>
                  <option value="SUMMARY">Summary Badge &amp; Agility Score</option>
                  <option value="DETAILED">Detailed Fluency Breakdown (Speed, Accuracy, Efficiency)</option>
                </Select>
              </div>
            </div>

            {/* Visibility Checkboxes */}
            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/60 rounded-xl space-y-3 border border-zinc-200 dark:border-zinc-700 text-xs">
              <span className="font-bold uppercase tracking-wider text-zinc-700 dark:text-slate-300 block">
                Visibility Preferences
              </span>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-zinc-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={showClassPosition}
                  onChange={(e) => setShowClassPosition(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                Show Overall Class Position (e.g. 13th of 17)
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-zinc-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={showSubjectPosition}
                  onChange={(e) => setShowSubjectPosition(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                Show Subject-Level Position Rankings
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-zinc-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={showPassportPhoto}
                  onChange={(e) => setShowPassportPhoto(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                Include Student Passport Photograph on Printed Report
              </label>
            </div>

            <div className="flex justify-end pt-4">
              <Button type="submit" variant="primary" loading={savingConfig}>
                Save Layout Configuration
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
