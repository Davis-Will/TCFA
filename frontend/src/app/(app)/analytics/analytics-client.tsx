'use client';

import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { Button, EmptyState, ErrorBanner } from '@/components/ui';
import { SubView, SelectOption, AnalyticsData } from './components/types';
import { OverviewView } from './components/subviews/overview-view';
import { PerformanceView } from './components/subviews/performance-view';
import { AssessmentView } from './components/subviews/assessment-view';
import { QuestionView } from './components/subviews/question-view';
import { StudentView } from './components/subviews/student-view';
import { TeacherView } from './components/subviews/teacher-view';
import { ClassView } from './components/subviews/class-view';
import { SubjectView } from './components/subviews/subject-view';
import { SchoolView } from './components/subviews/school-view';
import { AttendanceView } from './components/subviews/attendance-view';
import { TimeView } from './components/subviews/time-view';
import { TrendView } from './components/subviews/trend-view';
import { RankingView } from './components/subviews/ranking-view';
import { ProgressView } from './components/subviews/progress-view';
import { ReportsExportView } from './components/subviews/reports-export-view';
import { FormulaSimulatorView } from './components/subviews/formula-simulator-view';
import { formatSubjectName, formatClassName, formatTermName, toTitleCase } from '@/lib/formatters';

interface ClassArmOption {
  id: string;
  name: string;
}

interface ClassOption {
  id: string;
  name: string;
  arms?: ClassArmOption[];
}

export function AnalyticsClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const isSchoolAdmin = roleCode === 'SCHOOL_ADMIN';
  const isTeacher = roleCode === 'TEACHER';
  const isStudent = roleCode === 'STUDENT';

  const [activeView, setActiveView] = useState<SubView>('dashboard');
  const [schools, setSchools] = useState<SelectOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<SelectOption[]>([]);
  const [terms, setTerms] = useState<
    Array<{ id: string; name: string; isCurrent?: boolean; session?: { name: string } }>
  >([]);
  const [activeSessionName, setActiveSessionName] = useState<string>('');
  const [schoolId, setSchoolId] = useState('');
  const [classId, setClassId] = useState('');
  const [armId, setArmId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<AnalyticsData | null>(null);

  const allArms: Array<{
    id: string;
    classId: string;
    className: string;
    armName: string;
    displayName: string;
  }> = classes.flatMap((c) =>
    (c.arms ?? []).map((a) => ({
      id: a.id,
      classId: c.id,
      className: c.name,
      armName: a.name,
      displayName: `${formatClassName(c.name)} - ${toTitleCase(a.name) || a.name}`,
    })),
  );

  const filteredArms = classId
    ? allArms.filter((a) => a.classId === classId)
    : allArms;

  function handleViewChange(view: SubView) {
    setActiveView(view);
    if (view !== 'formula-reference') {
      setLoading(true);
    }
  }

  function handleSchoolChange(val: string) {
    setSchoolId(val);
    setClassId('');
    setArmId('');
    setSubjectId('');
    setTermId('');
    setLoading(true);
  }

  function handleClassChange(val: string) {
    setClassId(val);
    setArmId('');
    setSubjectId('');
    setLoading(true);
  }

  function handleArmChange(val: string) {
    setArmId(val);
    if (val) {
      const found = allArms.find((a) => a.id === val);
      if (found && found.classId !== classId) {
        setClassId(found.classId);
      }
    }
    setSubjectId('');
    setLoading(true);
  }

  function handleSubjectChange(val: string) {
    setSubjectId(val);
    setLoading(true);
  }

  function handleTermChange(val: string) {
    setTermId(val);
    setLoading(true);
  }

  // Load Filter Options
  useEffect(() => {
    if (isSuper) {
      apiFetch<SelectOption[] | { items: SelectOption[] }>('schools')
        .then((r) => setSchools(Array.isArray(r) ? r : r?.items ?? []))
        .catch(() => {});
    }

    const classQuery = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<ClassOption[]>(`classes${classQuery}`)
      .then(setClasses)
      .catch(() => {});

    const subjectParams = new URLSearchParams();
    if (schoolId) subjectParams.set('schoolId', schoolId);
    if (classId) subjectParams.set('classId', classId);
    apiFetch<SelectOption[]>(`subjects?${subjectParams}`)
      .then(setSubjects)
      .catch(() => {});

    const termParams = new URLSearchParams();
    if (schoolId) termParams.set('schoolId', schoolId);
    apiFetch<
      Array<{ id: string; name: string; isCurrent?: boolean; session?: { name: string } }>
    >(`academics/terms?${termParams}`)
      .then((res) => {
        const termsList = Array.isArray(res) ? res : [];
        setTerms(termsList);
        setTermId((prev) => (prev && !termsList.some((t) => t.id === prev) ? '' : prev));
        if (termsList[0]?.session?.name) {
          setActiveSessionName(termsList[0].session.name);
        }
      })
      .catch(() => setTerms([]));
  }, [isSuper, schoolId, classId]);

  // Load Analytics Data for Selected SubView
  useEffect(() => {
    if (activeView === 'formula-reference') {
      return;
    }

    let ignore = false;
    const params = new URLSearchParams();
    if (schoolId) params.set('schoolId', schoolId);
    if (classId) params.set('classId', classId);
    if (armId) params.set('armId', armId);
    if (subjectId) params.set('subjectId', subjectId);
    if (termId) params.set('termId', termId);

    const endpoints: Record<SubView, string> = {
      dashboard: 'analytics/overview',
      performance: 'analytics/performance',
      assessment: 'analytics/assessment',
      question: 'analytics/question',
      student: 'analytics/students',
      teacher: 'analytics/teachers',
      class: 'analytics/classes',
      'class-arm': 'analytics/class-arms',
      subject: 'analytics/subjects',
      school: 'analytics/schools',
      attendance: 'analytics/attendance',
      time: 'analytics/time',
      trend: 'analytics/trends',
      ranking: 'analytics/rankings',
      progress: 'analytics/progress',
      'reports-export': 'analytics/reports-export',
      'formula-reference': 'analytics/scoring-formula',
    };

    apiFetch<AnalyticsData>(`${endpoints[activeView]}?${params}`)
      .then((res) => {
        if (!ignore) {
          setData(res);
          setError('');
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Failed to retrieve educational analytics'
          );
          setData(null);
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [activeView, schoolId, classId, armId, subjectId, termId]);

  const navItems: Array<{ id: SubView; label: string; icon: string; hidden?: boolean }> = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'performance', label: 'Performance', icon: '🎯' },
    { id: 'assessment', label: 'Assessments', icon: '📝' },
    { id: 'question', label: 'Questions', icon: '❓' },
    { id: 'student', label: 'Students', icon: '🎓' },
    { id: 'teacher', label: 'Teachers', icon: '👨‍🏫', hidden: isStudent || isTeacher },
    { id: 'class', label: 'Classes', icon: '🏫', hidden: isStudent || isTeacher },
    { id: 'class-arm', label: 'Class Arms', icon: '🏛️', hidden: isStudent },
    { id: 'subject', label: 'Subjects', icon: '📚' },
    { id: 'school', label: 'Schools', icon: '🏢', hidden: !isSuper && !isSchoolAdmin },
    { id: 'attendance', label: 'Attendance', icon: '⏱️' },
    { id: 'time', label: 'Time & Pacing', icon: '⚡' },
    { id: 'trend', label: 'Trends', icon: '📈' },
    { id: 'ranking', label: 'Rankings', icon: '🏆' },
    { id: 'progress', label: 'Progress', icon: '🚀' },
    { id: 'reports-export', label: 'Reports Export', icon: '📄' },
    { id: 'formula-reference', label: 'Formula & Simulator', icon: '🧮' },
  ];

  function downloadCSV() {
    if (!data?.rows?.length) return;
    const headers = Object.keys(data.rows[0]).join(',');
    const csv =
      'data:text/csv;charset=utf-8,' +
      [
        headers,
        ...data.rows.map((r) =>
          Object.values(r)
            .map((v) => `"${v}"`)
            .join(',')
        ),
      ].join('\n');
    const encodedUri = encodeURI(csv);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `tcfa_analytics_export_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const selectedSchoolName = schools.find((s) => s.id === schoolId)?.name;
  const selectedClassName = classes.find((c) => c.id === classId)?.name;
  const selectedArmName = allArms.find((a) => a.id === armId)?.displayName;
  const selectedSubjectName = subjects.find((s) => s.id === subjectId)?.name;

  const activeScopeLabel = isTeacher
    ? `${selectedArmName ?? 'All Assigned Class Arms'} → ${selectedSubjectName ?? 'All Subjects'}`
    : `${selectedSchoolName ?? 'All Schools'} → ${selectedArmName ?? (selectedClassName ?? 'All Classes')} → ${selectedSubjectName ?? 'All Subjects'}`;

  return (
    <div className="space-y-6">
      {/* Dedicated Print-Only Official Report Header */}
      <div className="hidden print:block mb-6 border-b-2 border-zinc-900 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black text-zinc-900">
              TCFA Analytics Report
            </h1>
            <p className="text-xs text-zinc-600 mt-1 font-semibold">
              Timed Cognitive Fluency Assessment · Official Intelligence Report
            </p>
            <p className="text-xs text-zinc-500 mt-0.5">
              Scope: {activeScopeLabel}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-black uppercase tracking-widest text-indigo-700">
              TCFA INTELLIGENCE ENGINE
            </p>
            <p className="text-[10px] text-zinc-500">
              Generated: {new Date().toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Screen Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl print:hidden">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-10 bottom-0 h-48 w-48 rounded-full bg-purple-500/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              TCFA | Timed Cognitive Fluency Assessment
            </div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              Educational Analytics &amp; Intelligence
            </h1>
            <p className="text-sm font-medium text-slate-300">
              Filtering Scope:{' '}
              <strong className="text-indigo-200">
                {activeScopeLabel}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {(schoolId || classId || armId || subjectId || termId) && (
              <button
                onClick={() => {
                  setSchoolId('');
                  setClassId('');
                  setArmId('');
                  setSubjectId('');
                  setTermId('');
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2.5 text-xs font-extrabold transition-all"
              >
                🔄 Reset Filters
              </button>
            )}
            <button
              onClick={downloadCSV}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 px-5 py-2.5 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02]"
            >
              📥 Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* Scope Filter & Print Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs print:hidden dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-3">
          {isSuper && (
            <select
              value={schoolId}
              onChange={(e) => handleSchoolChange(e.target.value)}
              className="rounded-xl border border-zinc-300 bg-zinc-50/60 px-3 py-2 text-xs font-extrabold text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            >
              <option value="">All Schools</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          {/* For Admins / Super Admins: Whole Classes dropdown */}
          {!isStudent && !isTeacher && (
            <select
              value={classId}
              onChange={(e) => handleClassChange(e.target.value)}
              className="rounded-xl border border-zinc-300 bg-zinc-50/60 px-3 py-2 text-xs font-extrabold text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatClassName(c.name)}
                </option>
              ))}
            </select>
          )}

          {/* For Teachers & Admins: Class Arms dropdown */}
          {!isStudent && (
            <select
              value={armId}
              onChange={(e) => handleArmChange(e.target.value)}
              className="rounded-xl border border-zinc-300 bg-zinc-50/60 px-3 py-2 text-xs font-extrabold text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            >
              <option value="">{isTeacher ? 'All Assigned Class Arms' : 'All Class Arms'}</option>
              {filteredArms.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName}
                </option>
              ))}
            </select>
          )}

          <select
            value={subjectId}
            onChange={(e) => handleSubjectChange(e.target.value)}
            className="rounded-xl border border-zinc-300 bg-zinc-50/60 px-3 py-2 text-xs font-extrabold text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {(s as unknown as { class?: { name: string } }).class?.name
                  ? `${formatSubjectName(s.name)} (${formatClassName((s as unknown as { class?: { name: string } }).class?.name || '')})`
                  : formatSubjectName(s.name)}
              </option>
            ))}
          </select>

          <select
            value={termId}
            onChange={(e) => handleTermChange(e.target.value)}
            className="rounded-xl border border-zinc-300 bg-zinc-50/60 px-3 py-2 text-xs font-extrabold text-zinc-900 focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
          >
            <option value="">All Terms (Active Session)</option>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {formatTermName(t.name)}
              </option>
            ))}
          </select>

          {activeSessionName && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1.5 text-[11px] font-black text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Session: {activeSessionName}
            </span>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => window.print()}
          className="gap-2"
        >
          🖨️ Print Dashboard
        </Button>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white p-2 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 print:hidden [scrollbar-width:thin]">
        <div className="flex items-center gap-1.5 min-w-max">
          {navItems
            .filter((i) => !i.hidden)
            .map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleViewChange(item.id)}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/30'
                      : 'text-zinc-700 hover:bg-zinc-100 dark:text-slate-200 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Main Analytics Content */}
      <main className="space-y-6">
        {error && <ErrorBanner message={error} />}

        {loading ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
            <span className="text-xs font-semibold text-zinc-600 dark:text-slate-300">
              Processing TCFA Cognitive Intelligence Telemetry...
            </span>
          </div>
        ) : activeView === 'formula-reference' ? (
          <FormulaSimulatorView />
        ) : !data ? (
          <EmptyState
            title="No Analytics Telemetry Available"
            description="No response records matching your current filter criteria were found."
          />
        ) : (
          <>
            {activeView === 'dashboard' && (
              <OverviewView data={data} onNavigate={setActiveView} />
            )}
            {activeView === 'performance' && (
              <PerformanceView
                data={data}
                onSelectSubject={(subj) => {
                  const match = subjects.find((s) => s.name === subj);
                  if (match) setSubjectId(match.id);
                  setActiveView('assessment');
                }}
              />
            )}
            {activeView === 'assessment' && <AssessmentView data={data} />}
            {activeView === 'question' && <QuestionView data={data} />}
            {activeView === 'student' && <StudentView data={data} />}
            {activeView === 'teacher' && <TeacherView data={data} />}
            {activeView === 'class' && (
              <ClassView
                data={data}
                onSelectClass={(id) => {
                  setClassId(id);
                  setActiveView('class-arm');
                }}
              />
            )}
            {activeView === 'class-arm' && (
              <ClassView
                data={data}
                isArmView
                onSelectArm={(id) => {
                  setArmId(id);
                  setActiveView('subject');
                }}
              />
            )}
            {activeView === 'subject' && (
              <SubjectView
                data={data}
                onSelectSubject={(subj) => {
                  const match = subjects.find((s) => s.name === subj);
                  if (match) setSubjectId(match.id);
                  setActiveView('assessment');
                }}
              />
            )}
            {activeView === 'school' && (
              <SchoolView
                data={data}
                onSelectSchool={(id) => {
                  setSchoolId(id);
                  setActiveView('class');
                }}
              />
            )}
            {activeView === 'attendance' && <AttendanceView data={data} />}
            {activeView === 'time' && <TimeView data={data} />}
            {activeView === 'trend' && <TrendView data={data} />}
            {activeView === 'ranking' && <RankingView data={data} />}
            {activeView === 'progress' && <ProgressView data={data} />}
            {activeView === 'reports-export' && (
              <ReportsExportView data={data} onDownloadCSV={downloadCSV} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
