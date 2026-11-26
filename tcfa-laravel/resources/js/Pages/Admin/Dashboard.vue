<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, Link } from '@inertiajs/vue3';

interface SchoolItem {
  id: string;
  name: string;
  code: string;
  studentsCount: number;
  teachersCount: number;
  classesCount: number;
  examsCount: number;
  isActive: boolean;
  storageUsed: string;
  createdAt: string;
}

interface LiveExamItem {
  id: string;
  title: string;
  schoolName: string;
  subject: string;
  class: string;
  candidatesCount: number;
  inProgressCount: number;
  submittedCount: number;
  status: string;
}

defineProps<{
  kpis: {
    totalSchools: number;
    activeSchools: number;
    totalStudents: number;
    totalTeachers: number;
    totalAssessments: number;
    liveExaminations: number;
    completedAttempts: number;
    aiGradingPending: number;
    publishedResults: number;
  };
  schools: SchoolItem[];
  liveExams: LiveExamItem[];
  systemHealth: Record<string, string>;
}>();
</script>

<template>
  <Head title="Super Admin Control Center - EduSphere" />

  <AppLayout>
    <div class="space-y-8">
      <!-- Header Banner -->
      <div class="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        <div class="absolute -right-12 -top-12 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div class="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div class="flex items-center space-x-2">
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                ● Ecosystem Operational
              </span>
              <span class="text-xs text-slate-400 font-medium">Platform-Wide Governance</span>
            </div>
            <h1 class="text-3xl font-extrabold tracking-tight mt-2 text-white">Super Admin Control Center</h1>
            <p class="text-slate-300 text-sm mt-1 max-w-2xl">
              Oversee multi-school tenancy, monitor live exam sessions, inspect AI essay evaluations, and track system health.
            </p>
          </div>
          <div class="flex flex-wrap gap-3">
            <Link href="/admin/schools" class="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-600/30 transition">
              + Manage Schools
            </Link>
            <Link href="/admin/exams/live" class="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold rounded-xl transition">
              🔴 Live Exams Monitor
            </Link>
          </div>
        </div>
      </div>

      <!-- Top KPI Cards Grid -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-300 transition">
          <p class="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Schools</p>
          <div class="flex items-baseline justify-between mt-2">
            <p class="text-2xl font-black text-slate-900">{{ kpis.totalSchools }}</p>
            <span class="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              {{ kpis.activeSchools }} Active
            </span>
          </div>
          <Link href="/admin/schools" class="text-[11px] font-semibold text-blue-600 hover:underline mt-2 inline-block">
            View directory →
          </Link>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-300 transition">
          <p class="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Students</p>
          <div class="flex items-baseline justify-between mt-2">
            <p class="text-2xl font-black text-slate-900">{{ kpis.totalStudents }}</p>
            <span class="text-xs font-medium text-slate-400">Enrolled</span>
          </div>
          <Link href="/students" class="text-[11px] font-semibold text-blue-600 hover:underline mt-2 inline-block">
            Student roster →
          </Link>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-300 transition">
          <p class="text-xs font-bold text-slate-400 uppercase tracking-wider">Staff & Teachers</p>
          <div class="flex items-baseline justify-between mt-2">
            <p class="text-2xl font-black text-slate-900">{{ kpis.totalTeachers }}</p>
            <span class="text-xs font-medium text-slate-400">Educators</span>
          </div>
          <Link href="/teachers" class="text-[11px] font-semibold text-blue-600 hover:underline mt-2 inline-block">
            Staff roster →
          </Link>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-300 transition">
          <p class="text-xs font-bold text-slate-400 uppercase tracking-wider">Live Examinations</p>
          <div class="flex items-baseline justify-between mt-2">
            <p class="text-2xl font-black text-rose-600">{{ kpis.liveExaminations }}</p>
            <span class="text-xs font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full animate-pulse">
              Live
            </span>
          </div>
          <Link href="/admin/exams/live" class="text-[11px] font-semibold text-rose-600 hover:underline mt-2 inline-block">
            Realtime telemetry →
          </Link>
        </div>

        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:border-blue-300 transition">
          <p class="text-xs font-bold text-slate-400 uppercase tracking-wider">AI Essay Reviews</p>
          <div class="flex items-baseline justify-between mt-2">
            <p class="text-2xl font-black text-indigo-600">{{ kpis.aiGradingPending }}</p>
            <span class="text-xs font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
              In Queue
            </span>
          </div>
          <Link href="/admin/ai-grading" class="text-[11px] font-semibold text-indigo-600 hover:underline mt-2 inline-block">
            AI grading hub →
          </Link>
        </div>
      </div>

      <!-- Main Columns: Live Exam Monitor & Schools Overview -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <!-- Live Examinations Monitor -->
        <div class="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 class="text-lg font-bold text-slate-900 flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
                Active CBT Exam Sessions
              </h2>
              <p class="text-xs text-slate-500">Live platform candidate activity across schools</p>
            </div>
            <Link href="/admin/exams/live" class="text-xs font-bold text-blue-600 hover:text-blue-700">
              Detailed Monitor →
            </Link>
          </div>

          <div class="divide-y divide-slate-100 mt-4">
            <div v-for="exam in liveExams" :key="exam.id" class="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-sm font-bold text-slate-800">{{ exam.title }}</h3>
                  <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">
                    {{ exam.schoolName }}
                  </span>
                </div>
                <p class="text-xs text-slate-500 mt-0.5">{{ exam.subject }} • Class: {{ exam.class }}</p>
              </div>

              <div class="flex items-center gap-4 text-xs font-medium">
                <div class="text-center">
                  <span class="block text-slate-400 text-[10px] uppercase font-bold">Candidates</span>
                  <span class="font-bold text-slate-800">{{ exam.candidatesCount }}</span>
                </div>
                <div class="text-center">
                  <span class="block text-amber-500 text-[10px] uppercase font-bold">In Progress</span>
                  <span class="font-bold text-amber-700">{{ exam.inProgressCount }}</span>
                </div>
                <div class="text-center">
                  <span class="block text-emerald-500 text-[10px] uppercase font-bold">Submitted</span>
                  <span class="font-bold text-emerald-700">{{ exam.submittedCount }}</span>
                </div>
                <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-600 border border-rose-100">
                  ● Live
                </span>
              </div>
            </div>

            <div v-if="liveExams.length === 0" class="py-12 text-center text-slate-400 text-sm">
              No active exams conducting currently.
            </div>
          </div>
        </div>

        <!-- System Health Widget -->
        <div class="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div class="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 class="text-base font-bold text-slate-900">System Status</h2>
              <p class="text-xs text-slate-500">Core Infrastructure Health</p>
            </div>
            <Link href="/admin/system-health" class="text-xs font-bold text-blue-600 hover:text-blue-700">
              Details →
            </Link>
          </div>

          <div class="space-y-3 text-xs font-medium">
            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span class="text-slate-700 font-semibold">Laravel API Engine</span>
              <span class="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-bold text-[11px]">● Operational</span>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span class="text-slate-700 font-semibold">Database (PostgreSQL / SQLite)</span>
              <span class="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-bold text-[11px]">● Operational</span>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span class="text-slate-700 font-semibold">Async Scoring Queue</span>
              <span class="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-bold text-[11px]">● Operational</span>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span class="text-slate-700 font-semibold">AI Essay Evaluator</span>
              <span class="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-bold text-[11px]">● Operational</span>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span class="text-slate-700 font-semibold">TCFA Cognitive Engine</span>
              <span class="text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-bold text-[11px]">● Operational</span>
            </div>
          </div>

          <div class="pt-2 border-t border-slate-100">
            <Link href="/admin/audit-logs" class="w-full block py-2.5 text-center text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition">
              🛡️ View Governance & Security Audit Logs
            </Link>
          </div>
        </div>
      </div>

      <!-- Schools Directory Preview -->
      <div class="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
        <div class="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 class="text-lg font-bold text-slate-900">Provisioned Schools</h2>
            <p class="text-xs text-slate-500">Multi-tenant institutional instances in EduSphere</p>
          </div>
          <Link href="/admin/schools" class="text-xs font-bold text-blue-600 hover:text-blue-700">
            All Schools ({{ kpis.totalSchools }}) →
          </Link>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
          <div v-for="school in schools" :key="school.id" class="p-5 rounded-2xl border border-slate-200 hover:border-blue-400 transition bg-slate-50/50">
            <div class="flex items-start justify-between">
              <div>
                <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Code: {{ school.code }}</span>
                <h3 class="text-base font-bold text-slate-900 mt-0.5">{{ school.name }}</h3>
              </div>
              <span :class="school.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'" class="text-[11px] font-bold px-2 py-0.5 rounded-full">
                {{ school.isActive ? '● Active' : 'Suspended' }}
              </span>
            </div>

            <div class="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-200/60 text-xs">
              <div>
                <span class="block text-slate-400 text-[10px] font-semibold uppercase">Students</span>
                <span class="font-bold text-slate-800">{{ school.studentsCount }}</span>
              </div>
              <div>
                <span class="block text-slate-400 text-[10px] font-semibold uppercase">Teachers</span>
                <span class="font-bold text-slate-800">{{ school.teachersCount }}</span>
              </div>
              <div>
                <span class="block text-slate-400 text-[10px] font-semibold uppercase">Storage</span>
                <span class="font-bold text-slate-800">{{ school.storageUsed }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
