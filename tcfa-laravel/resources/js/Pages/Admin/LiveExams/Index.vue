<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, Link } from '@inertiajs/vue3';

interface Candidate {
  id: string;
  name: string;
  score: number;
  accuracy: number;
  fluency: number;
  status: string;
}

interface LiveExam {
  id: string;
  title: string;
  school: string;
  subject: string;
  class: string;
  durationMinutes: number;
  perQuestionSeconds: number | null;
  totalCandidates: number;
  started: number;
  submitted: number;
  inProgress: number;
  timeoutFlags: number;
  candidates: Candidate[];
}

defineProps<{
  liveExams: LiveExam[];
}>();
</script>

<template>
  <Head title="Live Examination Monitor - EduSphere" />

  <AppLayout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-rose-500 animate-ping"></span>
            <h1 class="text-2xl font-black text-slate-900 tracking-tight">Live Examination Telemetry</h1>
          </div>
          <p class="text-sm text-slate-500">Real-time supervision of active candidate sessions, timeouts, and cognitive throughput.</p>
        </div>
        <div class="flex items-center gap-2">
          <span class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold">
            Polling active sessions • Auto-refreshed
          </span>
        </div>
      </div>

      <!-- Live Exam Cards -->
      <div class="space-y-6">
        <div
          v-for="exam in liveExams"
          :key="exam.id"
          class="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-6"
        >
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-lg font-bold text-slate-900">{{ exam.title }}</h2>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  {{ exam.school }}
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-1">
                {{ exam.subject }} • Class: {{ exam.class }} • Duration: {{ exam.durationMinutes }}m •
                <span class="font-semibold text-slate-700">Strict Timers: {{ exam.perQuestionSeconds ? `${exam.perQuestionSeconds}s/q` : 'Overall' }}</span>
              </p>
            </div>

            <div class="flex items-center gap-3">
              <span class="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200 animate-pulse">
                ● In Progress
              </span>
            </div>
          </div>

          <!-- Metrics Row -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <span class="block text-[10px] font-bold uppercase text-slate-400">Total Enrolled</span>
              <span class="text-2xl font-black text-slate-900">{{ exam.totalCandidates }}</span>
            </div>
            <div class="p-4 rounded-2xl bg-amber-50/60 border border-amber-100">
              <span class="block text-[10px] font-bold uppercase text-amber-600">Active / In Progress</span>
              <span class="text-2xl font-black text-amber-800">{{ exam.inProgress }}</span>
            </div>
            <div class="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-100">
              <span class="block text-[10px] font-bold uppercase text-emerald-600">Completed & Submitted</span>
              <span class="text-2xl font-black text-emerald-800">{{ exam.submitted }}</span>
            </div>
            <div class="p-4 rounded-2xl bg-rose-50/60 border border-rose-100">
              <span class="block text-[10px] font-bold uppercase text-rose-600">Timeouts / Zero Flags</span>
              <span class="text-2xl font-black text-rose-800">{{ exam.timeoutFlags }}</span>
            </div>
          </div>

          <!-- Live Candidate Telemetry Table -->
          <div>
            <h3 class="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Live Candidate Stream</h3>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs text-slate-600">
                <thead class="bg-slate-50 text-slate-400 uppercase font-bold text-[10px]">
                  <tr>
                    <th class="px-4 py-2.5">Candidate</th>
                    <th class="px-4 py-2.5">Status</th>
                    <th class="px-4 py-2.5 text-center">Score</th>
                    <th class="px-4 py-2.5 text-center">Accuracy</th>
                    <th class="px-4 py-2.5 text-center">Fluency (TCFA)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  <tr v-for="c in exam.candidates" :key="c.id" class="hover:bg-slate-50/50">
                    <td class="px-4 py-2.5 font-bold text-slate-800">{{ c.name }}</td>
                    <td class="px-4 py-2.5">
                      <span :class="c.status === 'Submitted' ? 'text-emerald-700 bg-emerald-50' : 'text-amber-700 bg-amber-50'" class="px-2 py-0.5 rounded-full font-semibold">
                        {{ c.status }}
                      </span>
                    </td>
                    <td class="px-4 py-2.5 text-center font-bold text-slate-800">{{ c.score }} pts</td>
                    <td class="px-4 py-2.5 text-center font-semibold text-slate-700">{{ c.accuracy }}%</td>
                    <td class="px-4 py-2.5 text-center font-semibold text-indigo-600">{{ c.fluency }}/100</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div v-if="liveExams.length === 0" class="p-12 text-center bg-white rounded-3xl border border-slate-200 text-slate-400">
          No live CBT examinations are running at this moment across the platform.
        </div>
      </div>
    </div>
  </AppLayout>
</template>
