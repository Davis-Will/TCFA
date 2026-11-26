'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/components/auth-provider';
import {
  Card,
  Badge,
  PageHeader,
  LoadingRow,
  ErrorBanner,
} from '@/components/ui';

interface GradingRule {
  grade: string;
  minScore: number;
  remark: string;
}

interface FluencyConfig {
  id: string;
  version: string;
  name: string;
  scope: 'GLOBAL' | 'SCHOOL';
  schoolId?: string | null;
  sessionId?: string | null;
  termId?: string | null;
  accuracyWeight: number;
  speedWeight: number;
  completionWeight?: number;
  consistencyWeight: number;
  gradingScale?: GradingRule[] | null;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  effectiveFrom: string;
  activatedAt?: string | null;
  createdAt: string;
  school?: { id: string; name: string } | null;
  session?: { id: string; name: string } | null;
  term?: { id: string; name: string } | null;
  creator?: { firstName: string; lastName: string; email: string } | null;
}

interface TermOption {
  id: string;
  name: string;
  session?: { id: string; name: string };
}

interface SessionOption {
  id: string;
  name: string;
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

const DEFAULT_GRADING_SCALE: GradingRule[] = [
  { grade: 'A1', minScore: 95, remark: 'Excellent' },
  { grade: 'B2', minScore: 90, remark: 'Very Good' },
  { grade: 'B3', minScore: 85, remark: 'Good' },
  { grade: 'C4', minScore: 80, remark: 'Upper Credit' },
  { grade: 'C5', minScore: 70, remark: 'Credit' },
  { grade: 'C6', minScore: 65, remark: 'Lower Credit' },
  { grade: 'D7', minScore: 60, remark: 'Pass' },
  { grade: 'E8', minScore: 50, remark: 'Fair' },
  { grade: 'F9', minScore: 0, remark: 'Fail' },
];

export function ScoringConfigClient() {
  const { user } = useAuth();
  const roleCode = user?.roleCode ?? 'STUDENT';
  const isSuperAdmin = roleCode === 'SUPER_ADMIN';
  const isSchoolAdmin = roleCode === 'SCHOOL_ADMIN';
  const canEdit = isSuperAdmin || isSchoolAdmin;

  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
  const [currentConfig, setCurrentConfig] = useState<FluencyConfig | null>(null);
  const [history, setHistory] = useState<FluencyConfig[]>([]);
  const [sessions, setSessions] = useState<SessionOption[]>([]);
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Editable Form State (Default: 50% Accuracy, 40% Speed, 10% Consistency)
  const [accuracyWeight, setAccuracyWeight] = useState<number>(50);
  const [speedWeight, setSpeedWeight] = useState<number>(40);
  const [consistencyWeight, setConsistencyWeight] = useState<number>(10);
  const [gradingScale, setGradingScale] = useState<GradingRule[]>(DEFAULT_GRADING_SCALE);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [configScope, setConfigScope] = useState<'GLOBAL' | 'SCHOOL'>('GLOBAL');

  // Live Simulator Inputs
  const [simAccuracy, setSimAccuracy] = useState<number>(80);
  const [simSpeedScore, setSimSpeedScore] = useState<number>(75);
  const [simConsistency, setSimConsistency] = useState<number>(85);

  // Modals
  const [showActivateModal, setShowActivateModal] = useState(false);
  const [configToActivate, setConfigToActivate] = useState<FluencyConfig | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const totalWeight =
    Number(accuracyWeight || 0) +
    Number(speedWeight || 0) +
    Number(consistencyWeight || 0);

  const isTotalValid = Math.abs(totalWeight - 100) < 0.001;

  const loadData = useCallback(async (targetSchoolId?: string) => {
    setError('');
    try {
      const schoolParam = targetSchoolId ? `?schoolId=${targetSchoolId}` : '';
      const [curr, hist, sess, trms] = await Promise.all([
        apiFetch<FluencyConfig>(`scoring/cognitive-fluency/current${schoolParam}`),
        apiFetch<FluencyConfig[]>(`scoring/cognitive-fluency/history${schoolParam}`),
        apiFetch<SessionOption[]>('academics/sessions').catch(() => []),
        apiFetch<TermOption[]>('academics/terms').catch(() => []),
      ]);

      setCurrentConfig(curr);
      setHistory(hist);
      setSessions(sess);
      setTerms(trms);

      if (curr) {
        setAccuracyWeight(curr.accuracyWeight);
        setSpeedWeight(curr.speedWeight);
        setConsistencyWeight(curr.consistencyWeight);
        const validScale =
          curr.gradingScale &&
          Array.isArray(curr.gradingScale) &&
          curr.gradingScale.length > 0 &&
          curr.gradingScale.every(
            (r) =>
              r &&
              typeof r === 'object' &&
              !Array.isArray(r) &&
              typeof r.grade === 'string' &&
              r.grade.trim().length > 0,
          )
            ? curr.gradingScale
            : DEFAULT_GRADING_SCALE;
        setGradingScale(validScale);
        if (curr.sessionId) setSelectedSessionId(curr.sessionId);
        if (curr.termId) setSelectedTermId(curr.termId);
        setConfigScope(curr.scope);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load scoring configuration');
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch schools list if Super Admin
  useEffect(() => {
    if (isSuperAdmin) {
      apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
        .then((data) => setSchools(data.items || []))
        .catch(() => setSchools([]));
    }
  }, [isSuperAdmin]);

  // Load configuration on mount and whenever selected school changes
  useEffect(() => {
    let active = true;
    const schoolParam = selectedSchoolId ? `?schoolId=${selectedSchoolId}` : '';
    Promise.all([
      apiFetch<FluencyConfig>(`scoring/cognitive-fluency/current${schoolParam}`),
      apiFetch<FluencyConfig[]>(`scoring/cognitive-fluency/history${schoolParam}`),
      apiFetch<SessionOption[]>('academics/sessions').catch(() => []),
      apiFetch<TermOption[]>('academics/terms').catch(() => []),
    ])
      .then(([curr, hist, sess, trms]) => {
        if (!active) return;
        setCurrentConfig(curr);
        setHistory(hist);
        setSessions(sess);
        setTerms(trms);
        if (curr) {
          setAccuracyWeight(curr.accuracyWeight);
          setSpeedWeight(curr.speedWeight);
          setConsistencyWeight(curr.consistencyWeight);
          const validScale =
            curr.gradingScale &&
            Array.isArray(curr.gradingScale) &&
            curr.gradingScale.length > 0 &&
            curr.gradingScale.every(
              (r) =>
                r &&
                typeof r === 'object' &&
                !Array.isArray(r) &&
                typeof r.grade === 'string' &&
                r.grade.trim().length > 0,
            )
              ? curr.gradingScale
              : DEFAULT_GRADING_SCALE;
          setGradingScale(validScale);
          if (curr.sessionId) setSelectedSessionId(curr.sessionId);
          if (curr.termId) setSelectedTermId(curr.termId);
          setConfigScope(curr.scope);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof ApiError ? e.message : 'Failed to load scoring configuration');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedSchoolId]);

  useEffect(() => {
    const url = selectedSessionId
      ? `academics/sessions/${selectedSessionId}/terms`
      : 'academics/terms';
    apiFetch<TermOption[]>(url)
      .then((trms) => {
        setTerms(trms);
        setSelectedTermId((prev) => (prev && !trms.some((t) => t.id === prev) ? '' : prev));
      })
      .catch(() => setTerms([]));
  }, [selectedSessionId]);

  // Handle Grade Scale Editing
  const handleGradeRuleChange = (index: number, field: keyof GradingRule, value: string | number) => {
    const next = [...gradingScale];
    if (field === 'minScore') {
      next[index] = { ...next[index], minScore: Math.max(0, Math.min(100, Number(value))) };
    } else if (field === 'grade') {
      next[index] = { ...next[index], grade: String(value) };
    } else if (field === 'remark') {
      next[index] = { ...next[index], remark: String(value) };
    }
    setGradingScale(next);
  };

  const handleAddGradeRule = () => {
    setGradingScale([...gradingScale, { grade: 'NEW', minScore: 50, remark: 'Credit' }]);
  };

  const handleRemoveGradeRule = (index: number) => {
    if (gradingScale.length <= 1) return;
    setGradingScale(gradingScale.filter((_, i) => i !== index));
  };

  const handleResetGradingScale = () => {
    setGradingScale(DEFAULT_GRADING_SCALE);
  };

  // Direct Save & Apply for Academic Grading Scale & Remarks
  const handleSaveAndApplyGradingScale = async () => {
    if (gradingScale.length === 0) {
      setError('Grading scale must contain at least one grade rule.');
      return;
    }
    const hasEmptyGrade = gradingScale.some((r) => !r.grade || !r.grade.trim());
    if (hasEmptyGrade) {
      setError('All grade rules must have a valid grade letter or code (e.g. A, B, C).');
      return;
    }
    if (!isTotalValid) {
      setError('The component weights must total exactly 100%.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const sortedRules = [...gradingScale].sort((a, b) => b.minScore - a.minScore);
      const gradeBands = sortedRules.map((rule, idx, arr) => ({
        from: rule.minScore,
        to: idx === 0 ? 100 : Number((arr[idx - 1].minScore - 0.01).toFixed(2)),
        grade: rule.grade,
        remark: rule.remark,
      }));

      // 1. Sync directly to Academic Policies for Report Cards & Broadsheets
      try {
        await apiFetch('academic-policies/grading-policy', {
          method: 'PUT',
          body: JSON.stringify({
            passMark: 50,
            gradeBands,
          }),
        });
      } catch {
        // Academic policy sync non-fatal if role scoped
      }

      // 2. Save & Activate Cognitive Fluency Config
      const payload = {
        scope: selectedSchoolId ? 'SCHOOL' : configScope,
        schoolId: selectedSchoolId || undefined,
        accuracyWeight,
        speedWeight,
        consistencyWeight,
        gradingScale,
        sessionId: selectedSessionId || undefined,
        termId: selectedTermId || undefined,
      };
      const created = await apiFetch<FluencyConfig>('scoring/cognitive-fluency', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await apiFetch<FluencyConfig>(`scoring/cognitive-fluency/${created.id}/activate`, { method: 'POST' });
      setSuccessMsg('Successfully saved and applied Global Academic Grading Scale & Remarks across all reports!');
      await loadData(selectedSchoolId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save grading scale configuration');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Save Draft Configuration
  const handleSaveDraft = async () => {
    if (!isTotalValid) {
      setError('The component weights must total exactly 100%.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const payload = {
        scope: selectedSchoolId ? 'SCHOOL' : configScope,
        schoolId: selectedSchoolId || undefined,
        accuracyWeight,
        speedWeight,
        consistencyWeight,
        gradingScale,
        sessionId: selectedSessionId || undefined,
        termId: selectedTermId || undefined,
      };
      const created = await apiFetch<FluencyConfig>('scoring/cognitive-fluency', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSuccessMsg(`Saved new configuration version ${created.version} as DRAFT.`);
      await loadData(selectedSchoolId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create configuration draft');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Activate Configuration
  const handleActivateConfirm = async () => {
    if (!configToActivate) return;
    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      // If modal configToActivate has no ID yet, create and activate
      if (!configToActivate.id) {
        const created = await apiFetch<FluencyConfig>('scoring/cognitive-fluency', {
          method: 'POST',
          body: JSON.stringify({
            scope: selectedSchoolId ? 'SCHOOL' : configScope,
            schoolId: selectedSchoolId || undefined,
            accuracyWeight,
            speedWeight,
            consistencyWeight,
            gradingScale,
            sessionId: selectedSessionId || undefined,
            termId: selectedTermId || undefined,
          }),
        });
        await apiFetch<FluencyConfig>(`scoring/cognitive-fluency/${created.id}/activate`, { method: 'POST' });
      } else {
        await apiFetch<FluencyConfig>(`scoring/cognitive-fluency/${configToActivate.id}/activate`, { method: 'POST' });
      }
      setSuccessMsg(`Successfully activated Cognitive Fluency & Grading Configuration!`);
      setShowActivateModal(false);
      setConfigToActivate(null);
      await loadData(selectedSchoolId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to activate configuration');
    } finally {
      setSubmitting(false);
    }
  };

  // Live Simulator Calculations
  const simAccuracyContrib = Math.round(simAccuracy * (accuracyWeight / 100) * 100) / 100;
  const simSpeedContrib = Math.round(simSpeedScore * (speedWeight / 100) * 100) / 100;
  const simConsistencyContrib = Math.round(simConsistency * (consistencyWeight / 100) * 100) / 100;
  const simFinalIndex = Math.round((simAccuracyContrib + simSpeedContrib + simConsistencyContrib) * 10) / 10;

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Scoring &amp; Cognitive Fluency Model Configuration" description="Loading system parameters..." />
        <Card className="p-8">
          <LoadingRow label="Loading scoring configuration..." />
        </Card>
      </div>
    );
  }

  const currentSchool = schools.find((s) => s.id === selectedSchoolId);

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl dark:from-zinc-950 dark:via-indigo-950 dark:to-zinc-900">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              GLOBAL SYSTEM SCORING &amp; GRADING CONTROL
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Scoring Model &amp; Global Grading Scale
            </h1>
            <p className="text-sm font-medium text-slate-300 leading-relaxed">
              Configure global academic grading thresholds, score weights, speed penalties, and Cognitive Fluency Index formulas.
            </p>
          </div>
        </div>
      </div>

      {/* SUPER ADMIN SCOPE SELECTOR */}
      {isSuperAdmin && (
        <Card className="p-5 border-2 border-indigo-200 bg-indigo-50/40 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-indigo-950 dark:text-indigo-200">
                  Target School Scope:
                </span>
                <Badge color={selectedSchoolId ? 'indigo' : 'purple'}>
                  {selectedSchoolId ? `School Override: ${currentSchool?.name ?? ''}` : '🌐 System-Wide (Global Baseline)'}
                </Badge>
              </div>
              <p className="text-xs text-zinc-600 dark:text-slate-300">
                {selectedSchoolId
                  ? `Configuring custom grading and fluency model for "${currentSchool?.name}". All other schools continue using the Global model.`
                  : 'Configuring Global System Baseline. Every school without a custom override will automatically use this model.'}
              </p>
            </div>

            <div className="w-full sm:w-72">
              <select
                value={selectedSchoolId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedSchoolId(id);
                  setConfigScope(id ? 'SCHOOL' : 'GLOBAL');
                }}
                className="w-full rounded-xl border border-indigo-300 bg-white px-3.5 py-2.5 text-xs font-bold text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-indigo-700 dark:bg-zinc-800 dark:text-slate-100"
              >
                <option value="">🌐 All Schools (Global Model)</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    🏫 {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>
      )}

      {error && <ErrorBanner message={error} />}
      {successMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
          ✓ {successMsg}
        </div>
      )}

      {!canEdit && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 flex items-center gap-2">
          <span className="font-bold">🔒 Read-Only Reference:</span>
          <span>Global academic grading scales and cognitive scoring models are centrally configured by School and System Administrators.</span>
        </div>
      )}

      {/* SECTION 1: CURRENT ACTIVE CONFIGURATION OVERVIEW */}
      <Card className="p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 sm:flex-row sm:items-center dark:border-zinc-800">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-extrabold text-zinc-900 dark:text-slate-100">
                {currentConfig?.name ?? 'TCFA Standard Cognitive Fluency Model'}
              </h2>
              <Badge color="green">ACTIVE</Badge>
              <Badge color="purple">{currentConfig?.version ?? 'v2.0'}</Badge>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-slate-300">
              Scope: <strong>{currentConfig?.scope ?? 'GLOBAL'}</strong> • Effective From:{' '}
              <strong>{currentConfig?.effectiveFrom ? new Date(currentConfig.effectiveFrom).toLocaleDateString() : 'System Inception'}</strong>
            </p>
          </div>
          {canEdit && (
            <button
              onClick={() => setConfigToActivate({
                id: '',
                version: `v2.${history.length + 1}`,
                name: `Fluency Model v2.${history.length + 1}`,
                scope: configScope,
                accuracyWeight,
                speedWeight,
                consistencyWeight,
                gradingScale,
                status: 'DRAFT',
                effectiveFrom: new Date().toISOString(),
                createdAt: new Date().toISOString(),
              })}
              disabled={!isTotalValid}
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow-md hover:bg-indigo-700 disabled:opacity-50"
            >
              🚀 Publish &amp; Activate Configuration
            </button>
          )}
        </div>

        {/* Current Weighting Component Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-center dark:border-indigo-900 dark:bg-indigo-950/30">
            <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">Accuracy Weight</span>
            <p className="text-3xl font-black text-indigo-700 dark:text-indigo-300">{currentConfig?.accuracyWeight ?? 50}%</p>
            <span className="text-[11px] text-zinc-600 dark:text-slate-400">Primary performance factor (Default: 50%)</span>
          </div>

          <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-4 text-center dark:border-purple-900 dark:bg-purple-950/30">
            <span className="text-xs font-bold text-purple-900 dark:text-purple-200">Speed Weight</span>
            <p className="text-3xl font-black text-purple-700 dark:text-purple-300">{currentConfig?.speedWeight ?? 40}%</p>
            <span className="text-[11px] text-zinc-600 dark:text-slate-400">Response efficiency score (Default: 40%)</span>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-center dark:border-amber-900 dark:bg-amber-950/30">
            <span className="text-xs font-bold text-amber-900 dark:text-amber-200">Consistency Weight</span>
            <p className="text-3xl font-black text-amber-700 dark:text-amber-300">{currentConfig?.consistencyWeight ?? 10}%</p>
            <span className="text-[11px] text-zinc-600 dark:text-slate-400">Timing stability index (Default: 10%)</span>
          </div>
        </div>
      </Card>

      {/* SECTION 2: GLOBAL ACADEMIC GRADING SCALE CONFIGURATION */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
              Global Academic Grading Scale &amp; Remarks Configuration
            </h3>
            <p className="text-xs text-zinc-600 dark:text-slate-300">
              Set how many minimum percentage marks yield each letter grade (e.g. 80 = A, 70 = B). Used globally across all report cards and broad sheets.
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetGradingScale}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-200"
              >
                ↺ Reset Defaults
              </button>
              <button
                type="button"
                onClick={handleAddGradeRule}
                className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
              >
                + Add Grade Level
              </button>
              <button
                type="button"
                disabled={submitting || !isTotalValid}
                onClick={handleSaveAndApplyGradingScale}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : '💾 Save Grading Scale'}
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {gradingScale.map((rule, idx) => (
            <div key={idx} className="rounded-xl border border-zinc-300 bg-zinc-50/80 p-3 shadow-sm dark:border-zinc-700 dark:bg-zinc-800/60">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-700">
                <span className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300 uppercase">
                  Grade Level #{idx + 1}
                </span>
                {canEdit && gradingScale.length > 1 && (
                  <button
                    onClick={() => handleRemoveGradeRule(idx)}
                    className="text-[11px] font-bold text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="font-bold text-zinc-700 dark:text-slate-300">Grade</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={rule.grade ?? ''}
                    onChange={(e) => handleGradeRuleChange(idx, 'grade', e.target.value)}
                    className="mt-1 w-full rounded-md border border-zinc-300 bg-white p-1.5 font-black text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 dark:text-slate-300">Min %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!canEdit}
                    value={rule.minScore ?? 0}
                    onChange={(e) => handleGradeRuleChange(idx, 'minScore', e.target.value)}
                    className="mt-1 w-full rounded-md border border-zinc-300 bg-white p-1.5 font-black text-indigo-700 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-indigo-300"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 dark:text-slate-300">Remark</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={rule.remark ?? ''}
                    onChange={(e) => handleGradeRuleChange(idx, 'remark', e.target.value)}
                    className="mt-1 w-full rounded-md border border-zinc-300 bg-white p-1.5 text-xs text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {canEdit && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-700 dark:bg-zinc-800/50">
            <p className="text-xs font-medium text-zinc-600 dark:text-slate-300">
              💡 <strong>Instant Apply:</strong> Saving the grading scale updates all academic reports, report cards, and broadsheets across the system.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={submitting || !isTotalValid}
                onClick={handleSaveDraft}
                className="rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-800 shadow-sm hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={submitting || !isTotalValid}
                onClick={handleSaveAndApplyGradingScale}
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : '💾 Save & Apply Grading Scale'}
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* SECTION 3: EDIT WEIGHTING & SCOPE CONFIGURATION */}
      {canEdit && (
        <Card className="p-6 space-y-5">
          <div className="border-b border-zinc-200 pb-3 dark:border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
              Cognitive Fluency Weights &amp; Scope Configuration
            </h3>
            <p className="text-xs text-zinc-600 dark:text-slate-300">
              Configure component weights (must sum to exactly 100%). Default: 50% Accuracy, 40% Speed, 10% Consistency.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Scope
              </label>
              <select
                disabled={!isSuperAdmin}
                value={configScope}
                onChange={(e) => setConfigScope(e.target.value as 'GLOBAL' | 'SCHOOL')}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none disabled:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              >
                <option value="GLOBAL">GLOBAL (Entire System)</option>
                <option value="SCHOOL">SCHOOL-SPECIFIC</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Applicable Academic Session (Optional)
              </label>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              >
                <option value="">All Sessions (Default)</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Applicable Term (Optional)
              </label>
              <select
                value={selectedTermId}
                onChange={(e) => setSelectedTermId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              >
                <option value="">All Terms (Active Session)</option>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Accuracy Weight (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={accuracyWeight ?? 50}
                onChange={(e) => setAccuracyWeight(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              />
              <span className="mt-1 block text-[11px] text-zinc-500">Measures percentage of correct answers (Default: 50%)</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Speed Weight (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={speedWeight ?? 40}
                onChange={(e) => setSpeedWeight(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              />
              <span className="mt-1 block text-[11px] text-zinc-500">Measures response time efficiency (Default: 40%)</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300">
                Consistency Weight (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                value={consistencyWeight ?? 10}
                onChange={(e) => setConsistencyWeight(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              />
              <span className="mt-1 block text-[11px] text-zinc-500">Measures response time variance consistency (Default: 10%)</span>
            </div>
          </div>

          {/* Total Weight Verification Banner */}
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
            isTotalValid
              ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/40'
              : 'border-red-300 bg-red-50/60 dark:border-red-800 dark:bg-red-950/40'
          }`}>
            <div className="flex items-center gap-3">
              <span className={`text-base font-black ${isTotalValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                TOTAL WEIGHT: {totalWeight}%
              </span>
              <span className="text-xs font-semibold">
                {isTotalValid ? (
                  <span className="text-emerald-800 dark:text-emerald-300">✓ Valid configuration. Total weight = 100%.</span>
                ) : (
                  <span className="text-red-800 dark:text-red-300">✕ ERROR: The component weights (Accuracy, Speed, Consistency) must total exactly 100%.</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!isTotalValid || submitting}
                onClick={handleSaveDraft}
                className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-bold text-zinc-800 shadow-sm hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={!isTotalValid || submitting}
                onClick={() => setConfigToActivate({
                  id: '',
                  version: `v2.${history.length + 1}`,
                  name: `Fluency Model v2.${history.length + 1}`,
                  scope: configScope,
                  accuracyWeight,
                  speedWeight,
                  consistencyWeight,
                  gradingScale,
                  status: 'DRAFT',
                  effectiveFrom: new Date().toISOString(),
                  createdAt: new Date().toISOString(),
                })}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
              >
                Publish &amp; Activate Model
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* SECTION 4: LIVE SIMULATOR */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <div>
            <h3 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
              Interactive Cognitive Fluency Score Simulator
            </h3>
            <p className="text-xs text-zinc-600 dark:text-slate-300">
              Simulate student performance values against current weightings ({accuracyWeight}% Accuracy, {speedWeight}% Speed, {consistencyWeight}% Consistency).
            </p>
          </div>
          <Badge color="purple">Interactive Test Bench</Badge>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
          <div>
            <label className="font-bold text-zinc-700 dark:text-slate-300">Accuracy (%): {simAccuracy}%</label>
            <input
              type="range"
              min="0"
              max="100"
              value={simAccuracy}
              onChange={(e) => setSimAccuracy(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-600"
            />
            <span className="text-[10px] text-zinc-500">Contributes {simAccuracyContrib} pts</span>
          </div>

          <div>
            <label className="font-bold text-zinc-700 dark:text-slate-300">Speed Score: {simSpeedScore}</label>
            <input
              type="range"
              min="0"
              max="100"
              value={simSpeedScore}
              onChange={(e) => setSimSpeedScore(Number(e.target.value))}
              className="mt-2 w-full accent-purple-600"
            />
            <span className="text-[10px] text-zinc-500">Contributes {simSpeedContrib} pts</span>
          </div>

          <div>
            <label className="font-bold text-zinc-700 dark:text-slate-300">Consistency (%): {simConsistency}%</label>
            <input
              type="range"
              min="0"
              max="100"
              value={simConsistency}
              onChange={(e) => setSimConsistency(Number(e.target.value))}
              className="mt-2 w-full accent-amber-600"
            />
            <span className="text-[10px] text-zinc-500">Contributes {simConsistencyContrib} pts</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/80 p-4 dark:border-indigo-900 dark:bg-indigo-950/40">
          <div>
            <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">Simulated Composite Fluency Index</span>
            <p className="text-xs text-zinc-600 dark:text-slate-300">
              Formula: ({simAccuracy} × {accuracyWeight}%) + ({simSpeedScore} × {speedWeight}%) + ({simConsistency} × {consistencyWeight}%)
            </p>
          </div>
          <div className="text-right">
            <span className="text-3xl font-black text-indigo-700 dark:text-indigo-300">{simFinalIndex} pts</span>
            <span className="block text-[11px] font-bold text-emerald-600">
              {simFinalIndex >= 85 ? 'HIGH FLUENCY (Fluent)' : simFinalIndex >= 65 ? 'MODERATE FLUENCY' : 'DEVELOPING FLUENCY'}
            </span>
          </div>
        </div>
      </Card>

      {/* CONFIRM ACTIVATION MODAL */}
      {showActivateModal && configToActivate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl dark:bg-zinc-900">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
              Activate Scoring &amp; Grading Configuration?
            </h3>
            <p className="text-xs text-zinc-600 dark:text-slate-300 leading-relaxed">
              Activating configuration <strong>{configToActivate.version}</strong> will apply these component weights and grading scale rules across all ongoing academic reports and fluency index calculations.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowActivateModal(false)}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                onClick={handleActivateConfirm}
                disabled={submitting}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                {submitting ? 'Activating...' : 'Confirm Activation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
