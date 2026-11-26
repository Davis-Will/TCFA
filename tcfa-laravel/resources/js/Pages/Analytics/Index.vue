<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

defineProps<{
  cohortAverages: {
    avgAccuracy: number;
    avgSpeed: number;
    avgFluency: number;
    totalEvaluated: number;
  };
  recentAttempts: Array<{
    id: string;
    studentName: string;
    examTitle: string;
    subject: string;
    accuracy: number;
    speedScore: number;
    fluencyScore: number;
    submittedAt: string;
  }>;
  fluencyDistribution: Array<{
    fluency_level: string;
    count: number;
  }>;
}>();
</script>

<template>
  <AppLayout>
    <Head title="Cognitive Fluency Analytics" />

    <div class="space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Cognitive Fluency Intelligence</h1>
        <p class="text-sm text-slate-500">Post-exam evaluation analytics, accuracy metrics, latency measurements, and cohort distributions.</p>
      </div>

      <!-- Overview Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cohort Accuracy</span>
          <p class="text-3xl font-bold text-blue-600 mt-2">{{ cohortAverages.avgAccuracy }}%</p>
          <p class="text-xs text-slate-400 mt-1">Mean accuracy across all submissions</p>
        </div>

        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cognitive Speed Score</span>
          <p class="text-3xl font-bold text-indigo-600 mt-2">{{ cohortAverages.avgSpeed }} / 100</p>
          <p class="text-xs text-slate-400 mt-1">Normalized latency efficiency</p>
        </div>

        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Composite Fluency Index</span>
          <p class="text-3xl font-bold text-emerald-600 mt-2">{{ cohortAverages.avgFluency }}</p>
          <p class="text-xs text-slate-400 mt-1">Weighted fluency model v2.0</p>
        </div>

        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Scored Attempts</span>
          <p class="text-3xl font-bold text-slate-900 mt-2">{{ cohortAverages.totalEvaluated }}</p>
          <p class="text-xs text-slate-400 mt-1">Scored through pipeline</p>
        </div>
      </div>

      <!-- Recent Scored Submissions -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-6 border-b border-slate-200">
          <h2 class="text-lg font-bold text-slate-900">Recent Post-Exam Scored Attempts</h2>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th class="py-3.5 px-6">Student</th>
                <th class="py-3.5 px-6">Assessment</th>
                <th class="py-3.5 px-6">Accuracy</th>
                <th class="py-3.5 px-6">Speed Score</th>
                <th class="py-3.5 px-6">Fluency Score</th>
                <th class="py-3.5 px-6 text-right">Submitted</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 text-slate-700">
              <tr v-for="att in recentAttempts" :key="att.id" class="hover:bg-slate-50/80 transition">
                <td class="py-4 px-6 font-medium text-slate-900">{{ att.studentName }}</td>
                <td class="py-4 px-6">
                  <span class="font-medium text-slate-800">{{ att.examTitle }}</span>
                  <span class="text-xs text-slate-400 block">{{ att.subject }}</span>
                </td>
                <td class="py-4 px-6">
                  <span class="font-semibold text-blue-600">{{ att.accuracy }}%</span>
                </td>
                <td class="py-4 px-6">
                  <span class="font-semibold text-indigo-600">{{ att.speedScore }}</span>
                </td>
                <td class="py-4 px-6">
                  <span class="font-bold text-emerald-600">{{ att.fluencyScore }}</span>
                </td>
                <td class="py-4 px-6 text-right text-xs text-slate-400">{{ att.submittedAt }}</td>
              </tr>
              <tr v-if="recentAttempts.length === 0">
                <td colspan="6" class="py-8 text-center text-slate-400">
                  No submissions evaluated yet.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
