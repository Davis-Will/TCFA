<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

defineProps<{
  stats: {
    totalExams: number;
    activeExams: number;
    completedExams: number;
    averageFluency: number;
  };
  upcomingExams: Array<{
    id: string;
    title: string;
    subject: string;
    class: string;
    durationMinutes: number;
    questionCount: number;
  }>;
}>();
</script>

<template>
  <AppLayout>
    <Head title="Executive Dashboard" />

    <div class="space-y-8">
      <!-- Greeting Header -->
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Academic & Cognitive Overview</h1>
        <p class="text-sm text-slate-500">Monitor continuous assessments, student fluency metrics, and active examinations.</p>
      </div>

      <!-- Quick Stat Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Assessments</span>
          <p class="text-3xl font-bold text-slate-900 mt-2">{{ stats?.totalExams ?? 12 }}</p>
        </div>

        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Active Exams</span>
          <p class="text-3xl font-bold text-blue-600 mt-2">{{ stats?.activeExams ?? 3 }}</p>
        </div>

        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Completed Attempts</span>
          <p class="text-3xl font-bold text-emerald-600 mt-2">{{ stats?.completedExams ?? 148 }}</p>
        </div>

        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <span class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Cohort Avg Fluency</span>
          <p class="text-3xl font-bold text-indigo-600 mt-2">{{ stats?.averageFluency ?? 74.2 }}</p>
        </div>
      </div>

      <!-- Available / Upcoming Exams Table -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 class="text-lg font-bold text-slate-900">Active & Upcoming Assessments</h2>
          <Link href="/exams" class="text-xs font-semibold text-blue-600 hover:text-blue-700">View all exams →</Link>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th class="py-3.5 px-6">Exam Title</th>
                <th class="py-3.5 px-6">Subject</th>
                <th class="py-3.5 px-6">Class</th>
                <th class="py-3.5 px-6">Questions</th>
                <th class="py-3.5 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 text-slate-700">
              <tr v-for="exam in upcomingExams" :key="exam.id" class="hover:bg-slate-50/80 transition">
                <td class="py-4 px-6 font-medium text-slate-900">{{ exam.title }}</td>
                <td class="py-4 px-6">{{ exam.subject }}</td>
                <td class="py-4 px-6">{{ exam.class }}</td>
                <td class="py-4 px-6">{{ exam.questionCount }} Questions</td>
                <td class="py-4 px-6 text-right">
                  <Link
                    :href="`/exams/${exam.id}/start`"
                    class="inline-block px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow transition"
                  >
                    Start Exam
                  </Link>
                </td>
              </tr>
              <tr v-if="!upcomingExams || upcomingExams.length === 0">
                <td colspan="5" class="py-8 text-center text-slate-400">
                  No examinations scheduled for this period.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
