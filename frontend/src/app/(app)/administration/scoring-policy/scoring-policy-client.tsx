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

type ScoringStrategyType = 'MANUAL_LEGACY' | 'TCFA_STANDARD' | 'DYNAMIC_PERCENTAGE';
type StrategyVisibility = 'HIDDEN' | 'READ_ONLY' | 'TEACHER_CONFIGURABLE' | 'GLOBALLY_ENFORCED';
type GlobalPolicyMode = 'ALLOW_TEACHER_CHOICE' | 'ENFORCE_ONE_STRATEGY';

interface ScoringPolicyData {
  globalMode: GlobalPolicyMode;
  enforcedStrategy: ScoringStrategyType | null;
  manualVisibility: StrategyVisibility;
  tcfaVisibility: StrategyVisibility;
  dynamicVisibility: StrategyVisibility;
  tcfaNumberOfBands: number;
  tcfaBonusSequence: number[];
  tcfaKnowledgePct: number;
  tcfaSpeedPct: number;
  dynamicKnowledgePct: number;
  dynamicSpeedPct: number;
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

export function ScoringPolicyClient() {
  const { user } = useAuth();
  const roleCode = user?.roleCode ?? 'STUDENT';
  const isSuperAdmin = roleCode === 'SUPER_ADMIN';
  const isSchoolAdmin = roleCode === 'SCHOOL_ADMIN';
  const canEdit = isSuperAdmin || isSchoolAdmin;

  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form State
  const [globalMode, setGlobalMode] = useState<GlobalPolicyMode>('ALLOW_TEACHER_CHOICE');
  const [enforcedStrategy, setEnforcedStrategy] = useState<ScoringStrategyType>('TCFA_STANDARD');
  const [manualVisibility, setManualVisibility] = useState<StrategyVisibility>('TEACHER_CONFIGURABLE');
  const [tcfaVisibility, setTcfaVisibility] = useState<StrategyVisibility>('TEACHER_CONFIGURABLE');
  const [dynamicVisibility, setDynamicVisibility] = useState<StrategyVisibility>('TEACHER_CONFIGURABLE');

  // TCFA Parameters
  const [tcfaKnowledgePct, setTcfaKnowledgePct] = useState(50);
  const [tcfaSpeedPct, setTcfaSpeedPct] = useState(50);
  const [tcfaNumberOfBands, setTcfaNumberOfBands] = useState(5);
  const [tcfaBonusSequenceStr, setTcfaBonusSequenceStr] = useState('5,4,3,2,1');

  // Dynamic Parameters
  const [dynamicKnowledgePct, setDynamicKnowledgePct] = useState(50);
  const [dynamicSpeedPct, setDynamicSpeedPct] = useState(50);

  const applyData = useCallback((data: ScoringPolicyData | null) => {
    if (data) {
      setGlobalMode(data.globalMode ?? 'ALLOW_TEACHER_CHOICE');
      setEnforcedStrategy(data.enforcedStrategy ?? 'TCFA_STANDARD');
      setManualVisibility(data.manualVisibility ?? 'TEACHER_CONFIGURABLE');
      setTcfaVisibility(data.tcfaVisibility ?? 'TEACHER_CONFIGURABLE');
      setDynamicVisibility(data.dynamicVisibility ?? 'TEACHER_CONFIGURABLE');
      setTcfaKnowledgePct(data.tcfaKnowledgePct ?? 50);
      setTcfaSpeedPct(data.tcfaSpeedPct ?? 50);
      setTcfaNumberOfBands(data.tcfaNumberOfBands ?? 5);
      setTcfaBonusSequenceStr(
        Array.isArray(data.tcfaBonusSequence)
          ? data.tcfaBonusSequence.join(',')
          : '5,4,3,2,1',
      );
      setDynamicKnowledgePct(data.dynamicKnowledgePct ?? 50);
      setDynamicSpeedPct(data.dynamicSpeedPct ?? 50);
    }
  }, []);

  const loadData = useCallback(async (targetSchoolId?: string) => {
    setError('');
    try {
      const queryParam = targetSchoolId ? `?schoolId=${targetSchoolId}` : '';
      const data = await apiFetch<ScoringPolicyData>(`scoring/policy${queryParam}`);
      applyData(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load scoring policy');
    } finally {
      setLoading(false);
    }
  }, [applyData]);

  // Load schools list if Super Admin
  useEffect(() => {
    if (isSuperAdmin) {
      apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
        .then((data) => setSchools(data.items || []))
        .catch(() => setSchools([]));
    }
  }, [isSuperAdmin]);

  // Load policy data on mount and whenever selected school changes
  useEffect(() => {
    let active = true;
    const queryParam = selectedSchoolId ? `?schoolId=${selectedSchoolId}` : '';
    apiFetch<ScoringPolicyData>(`scoring/policy${queryParam}`)
      .then((data) => {
        if (!active) return;
        applyData(data);
      })
      .catch((e) => {
        if (active) setError(e instanceof ApiError ? e.message : 'Failed to load scoring policy');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyData, selectedSchoolId]);

  // Validation
  const tcfaValid = Math.abs(tcfaKnowledgePct + tcfaSpeedPct - 100) < 0.01;
  const parsedBonusSeq = tcfaBonusSequenceStr
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => !isNaN(n));
  const tcfaBandsValid = parsedBonusSeq.length === tcfaNumberOfBands;
  const dynValid = Math.abs(dynamicKnowledgePct + dynamicSpeedPct - 100) < 0.01;
  const isFormValid = tcfaValid && tcfaBandsValid && dynValid;

  const handleSave = async () => {
    if (!isFormValid) {
      setError('Please resolve all parameter validation warnings before saving.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      await apiFetch<ScoringPolicyData>('scoring/policy', {
        method: 'PUT',
        body: JSON.stringify({
          schoolId: selectedSchoolId || undefined,
          globalMode,
          enforcedStrategy: globalMode === 'ENFORCE_ONE_STRATEGY' ? enforcedStrategy : null,
          manualVisibility,
          tcfaVisibility,
          dynamicVisibility,
          tcfaKnowledgePct,
          tcfaSpeedPct,
          tcfaNumberOfBands,
          tcfaBonusSequence: parsedBonusSeq,
          dynamicKnowledgePct,
          dynamicSpeedPct,
        }),
      });
      const targetLabel = selectedSchoolId
        ? `School override for ${schools.find((s) => s.id === selectedSchoolId)?.name ?? 'selected school'}`
        : 'Global (All Schools) default policy';
      setSuccessMsg(`Successfully updated ${targetLabel}.`);
      await loadData(selectedSchoolId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save scoring policy');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Exam Scoring Strategy Governance"
          description="Loading scoring strategy policy parameters..."
        />
        <Card className="p-8">
          <LoadingRow label="Loading scoring strategies..." />
        </Card>
      </div>
    );
  }

  const currentSchool = schools.find((s) => s.id === selectedSchoolId);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl dark:from-zinc-950 dark:via-indigo-950 dark:to-zinc-900">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              CENTRALIZED EXAM SCORING ARCHITECTURE
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Exam Scoring Strategy Governance
            </h1>
            <p className="text-sm font-medium text-slate-300 leading-relaxed">
              Control the three examination scoring engines: TCFA Standard (50/50 speed bands), Dynamic Percentage (configurable linear decay), and Manual Legacy Bonus.
            </p>
          </div>
          {canEdit && (
            <button
              onClick={handleSave}
              disabled={!isFormValid || saving}
              className="rounded-xl bg-indigo-600 px-5 py-3 text-xs font-black text-white shadow-lg hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              {saving ? 'Saving Changes...' : '💾 Save Policy Changes'}
            </button>
          )}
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
                  {selectedSchoolId ? `School Override: ${currentSchool?.name ?? ''}` : '🌐 System-Wide (All Schools)'}
                </Badge>
              </div>
              <p className="text-xs text-zinc-600 dark:text-slate-300">
                {selectedSchoolId
                  ? `Configuring custom scoring policy for "${currentSchool?.name}". All other schools continue using the Global Policy.`
                  : 'Configuring Global System Baseline. Every school without a custom override will automatically use this policy.'}
              </p>
            </div>

            <div className="w-full sm:w-72">
              <select
                value={selectedSchoolId}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
                className="w-full rounded-xl border border-indigo-300 bg-white px-3.5 py-2.5 text-xs font-bold text-zinc-900 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-indigo-700 dark:bg-zinc-800 dark:text-slate-100"
              >
                <option value="">🌐 All Schools (Global Policy)</option>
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

      {/* SECTION 1: GLOBAL POLICY MODE */}
      <Card className="p-6 space-y-4">
        <div className="border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
            1. System-Wide Scoring Policy Mode
          </h2>
          <p className="text-xs text-zinc-600 dark:text-slate-300">
            Choose whether all newly created exams must strictly follow one enforced strategy or if teachers can choose among permitted strategies.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label
            className={`cursor-pointer rounded-2xl border p-4 transition-all ${
              globalMode === 'ALLOW_TEACHER_CHOICE'
                ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-700 dark:bg-indigo-950/40 shadow-sm'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
            }`}
          >
            <div className="flex items-center gap-3">
              <input
                type="radio"
                name="globalMode"
                value="ALLOW_TEACHER_CHOICE"
                checked={globalMode === 'ALLOW_TEACHER_CHOICE'}
                onChange={() => setGlobalMode('ALLOW_TEACHER_CHOICE')}
                disabled={!canEdit}
                className="h-4 w-4 text-indigo-600"
              />
              <div>
                <span className="text-sm font-bold text-zinc-900 dark:text-slate-100 block">
                  Allow Teacher Choice
                </span>
                <span className="text-xs text-zinc-500 dark:text-slate-400 block mt-0.5">
                  Teachers can select from any non-hidden strategies when authoring exams.
                </span>
              </div>
            </div>
          </label>

          <label
            className={`cursor-pointer rounded-2xl border p-4 transition-all ${
              globalMode === 'ENFORCE_ONE_STRATEGY'
                ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-700 dark:bg-indigo-950/40 shadow-sm'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
            }`}
          >
            <div className="flex items-center gap-3">
              <input
                type="radio"
                name="globalMode"
                value="ENFORCE_ONE_STRATEGY"
                checked={globalMode === 'ENFORCE_ONE_STRATEGY'}
                onChange={() => setGlobalMode('ENFORCE_ONE_STRATEGY')}
                disabled={!canEdit}
                className="h-4 w-4 text-indigo-600"
              />
              <div>
                <span className="text-sm font-bold text-zinc-900 dark:text-slate-100 block">
                  Enforce One Strategy Globally
                </span>
                <span className="text-xs text-zinc-500 dark:text-slate-400 block mt-0.5">
                  Every new exam automatically uses the enforced strategy. Teachers cannot override.
                </span>
              </div>
            </div>
          </label>
        </div>

        {globalMode === 'ENFORCE_ONE_STRATEGY' && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900 dark:bg-indigo-950/30 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                Globally Enforced Strategy:
              </span>
              <p className="text-xs text-zinc-600 dark:text-slate-300">
                All newly created exams will be automatically locked to this scoring model.
              </p>
            </div>
            <select
              value={enforcedStrategy}
              onChange={(e) => setEnforcedStrategy(e.target.value as ScoringStrategyType)}
              disabled={!canEdit}
              className="rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs font-bold text-indigo-900 shadow-sm dark:border-indigo-700 dark:bg-zinc-800 dark:text-indigo-200"
            >
              <option value="TCFA_STANDARD">TCFA Standard (Recommended)</option>
              <option value="DYNAMIC_PERCENTAGE">Dynamic Percentage</option>
              <option value="MANUAL_LEGACY">Manual / Legacy Speed Bonus</option>
            </select>
          </div>
        )}
      </Card>

      {/* SECTION 2: STRATEGY GOVERNANCE & VISIBILITY TABLE */}
      <Card className="p-6 space-y-4">
        <div className="border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
            2. Strategy Governance Matrix
          </h2>
          <p className="text-xs text-zinc-600 dark:text-slate-300">
            Configure permissions for each scoring strategy when teacher choice is permitted.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 font-bold uppercase">
                <th className="pb-3">Strategy</th>
                <th className="pb-3">Formula / Model</th>
                <th className="pb-3">Teacher Governance</th>
                <th className="pb-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {/* TCFA Standard */}
              <tr>
                <td className="py-4 font-bold text-zinc-900 dark:text-slate-100">
                  <span className="text-sm block">TCFA Standard</span>
                  <span className="text-[11px] text-zinc-500 font-normal">Automated 50/50 Speed Band Engine</span>
                </td>
                <td className="py-4 text-zinc-600 dark:text-slate-300">
                  <code>K = M/2, S = M/2, Kq = K/Q</code><br />
                  <code>SpeedPerQ = S/Q, Band relative weights</code>
                </td>
                <td className="py-4">
                  <select
                    value={tcfaVisibility}
                    onChange={(e) => setTcfaVisibility(e.target.value as StrategyVisibility)}
                    disabled={!canEdit}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-semibold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
                  >
                    <option value="TEACHER_CONFIGURABLE">Teacher Configurable</option>
                    <option value="READ_ONLY">Visible + Read Only (Uses Defaults)</option>
                    <option value="HIDDEN">Hidden</option>
                  </select>
                </td>
                <td className="py-4 text-right">
                  <Badge color="purple">Standard Model</Badge>
                </td>
              </tr>

              {/* Dynamic Percentage */}
              <tr>
                <td className="py-4 font-bold text-zinc-900 dark:text-slate-100">
                  <span className="text-sm block">Dynamic Percentage</span>
                  <span className="text-[11px] text-zinc-500 font-normal">Continuous Linear Decay Model</span>
                </td>
                <td className="py-4 text-zinc-600 dark:text-slate-300">
                  <code>B(t) = Bmax × (T−t)/(T−1)</code><br />
                  <code>Pk + Ps = 100%, Bmax = S/Q</code>
                </td>
                <td className="py-4">
                  <select
                    value={dynamicVisibility}
                    onChange={(e) => setDynamicVisibility(e.target.value as StrategyVisibility)}
                    disabled={!canEdit}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-semibold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
                  >
                    <option value="TEACHER_CONFIGURABLE">Teacher Configurable</option>
                    <option value="READ_ONLY">Visible + Read Only (Uses Defaults)</option>
                    <option value="HIDDEN">Hidden</option>
                  </select>
                </td>
                <td className="py-4 text-right">
                  <Badge color="green">Flexible Formula</Badge>
                </td>
              </tr>

              {/* Manual Legacy */}
              <tr>
                <td className="py-4 font-bold text-zinc-900 dark:text-slate-100">
                  <span className="text-sm block">Manual / Legacy Speed Bonus</span>
                  <span className="text-[11px] text-zinc-500 font-normal">Custom Teacher-Defined Tiers</span>
                </td>
                <td className="py-4 text-zinc-600 dark:text-slate-300">
                  <code>Existing step-threshold tier table</code><br />
                  <code>Zero changes to historical logic</code>
                </td>
                <td className="py-4">
                  <select
                    value={manualVisibility}
                    onChange={(e) => setManualVisibility(e.target.value as StrategyVisibility)}
                    disabled={!canEdit}
                    className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-semibold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
                  >
                    <option value="TEACHER_CONFIGURABLE">Teacher Configurable</option>
                    <option value="READ_ONLY">Visible + Read Only</option>
                    <option value="HIDDEN">Hidden</option>
                  </select>
                </td>
                <td className="py-4 text-right">
                  <Badge color="yellow">Legacy Backward-Compatible</Badge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      {/* SECTION 3: TCFA STANDARD DEFAULT CONFIGURATION */}
      <Card className="p-6 space-y-4">
        <div className="border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
            3. TCFA Standard Default Parameters
          </h2>
          <p className="text-xs text-zinc-600 dark:text-slate-300">
            Configure system default values for TCFA Standard exams. When enforced or in read-only mode, these parameters apply automatically.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
              Knowledge Pool Percentage (K%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={tcfaKnowledgePct}
              onChange={(e) => {
                const k = Number(e.target.value);
                setTcfaKnowledgePct(k);
                setTcfaSpeedPct(100 - k);
              }}
              disabled={!canEdit}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            />
            <span className="text-[11px] text-zinc-500">Default: 50%</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
              Speed Pool Percentage (S%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={tcfaSpeedPct}
              onChange={(e) => {
                const s = Number(e.target.value);
                setTcfaSpeedPct(s);
                setTcfaKnowledgePct(100 - s);
              }}
              disabled={!canEdit}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            />
            <span className="text-[11px] text-zinc-500">Default: 50%</span>
          </div>
        </div>

        {!tcfaValid && (
          <p className="text-xs font-bold text-red-600">
            ⚠ Error: Knowledge Pool % + Speed Pool % must equal exactly 100%.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
              Number of Speed Bands (Default: 5)
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={tcfaNumberOfBands}
              onChange={(e) => setTcfaNumberOfBands(Number(e.target.value))}
              disabled={!canEdit}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
              Bonus Sequence (Default: 5,4,3,2,1)
            </label>
            <input
              type="text"
              value={tcfaBonusSequenceStr}
              onChange={(e) => setTcfaBonusSequenceStr(e.target.value)}
              disabled={!canEdit}
              placeholder="5,4,3,2,1"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            />
            <span className="text-[11px] text-zinc-500">
              Comma-separated relative weights (Fastest band to slowest band). Must have exactly {tcfaNumberOfBands} numbers.
            </span>
          </div>
        </div>

        {!tcfaBandsValid && (
          <p className="text-xs font-bold text-red-600">
            ⚠ Error: Number of values in bonus sequence ({parsedBonusSeq.length}) does not match Number of Speed Bands ({tcfaNumberOfBands}).
          </p>
        )}
      </Card>

      {/* SECTION 4: DYNAMIC PERCENTAGE DEFAULT CONFIGURATION */}
      <Card className="p-6 space-y-4">
        <div className="border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-slate-100">
            4. Dynamic Percentage Default Parameters
          </h2>
          <p className="text-xs text-zinc-600 dark:text-slate-300">
            Configure system default parameters for Dynamic Percentage exams with linear continuous decay.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
              Default Knowledge Percentage (Pk)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={dynamicKnowledgePct}
              onChange={(e) => {
                const k = Number(e.target.value);
                setDynamicKnowledgePct(k);
                setDynamicSpeedPct(100 - k);
              }}
              disabled={!canEdit}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 dark:text-slate-300 mb-1">
              Default Speed Percentage (Ps)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={dynamicSpeedPct}
              onChange={(e) => {
                const s = Number(e.target.value);
                setDynamicSpeedPct(s);
                setDynamicKnowledgePct(100 - s);
              }}
              disabled={!canEdit}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-bold text-zinc-900 shadow-sm dark:border-zinc-700 dark:bg-zinc-800 dark:text-slate-100"
            />
          </div>
        </div>

        {!dynValid && (
          <p className="text-xs font-bold text-red-600">
            ⚠ Error: Knowledge Percentage + Speed Percentage must equal exactly 100%.
          </p>
        )}
      </Card>
    </div>
  );
}