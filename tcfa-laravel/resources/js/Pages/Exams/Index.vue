<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

defineProps<{
  exams: {
    data: Array<{
      id: string;
      title: string;
      subject: string;
      class: string;
      status: string;
      totalMarks: number;
      durationMinutes: number;
      perQuestionTimeSeconds: number | null;
      questionsCount: number;
      attemptsCount: number;
      createdAt: string;
    }>;
  };
}>();
</script>

<template>
  <AppLayout>
    <Head title="Exams & Assessments" />

    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Examinations & Assessments</h1>
          <p class="text-sm text-slate-500">Create, schedule, and administer timed cognitive fluency assessments.</p>
        </div>

        <Link
          href="/exams/create"
          class="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-lg transition"
        >
          + Create New Exam
        </Link>
      </div>

      <!-- Exam List Table -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th class="py-3.5 px-6">Assessment Title</th>
                <th class="py-3.5 px-6">Subject & Class</th>
                <th class="py-3.5 px-6">Status</th>
                <th class="py-3.5 px-6">Timing Rule</th>
                <th class="py-3.5 px-6">Questions</th>
                <th class="py-3.5 px-6">Attempts</th>
                <th class="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 text-slate-700">
              <tr v-for="exam in exams.data" :key="exam.id" class="hover:bg-slate-50/80 transition">
                <td class="py-4 px-6 font-medium text-slate-900">{{ exam.title }}</td>
                <td class="py-4 px-6">
                  <span class="font-medium text-slate-800">{{ exam.subject }}</span>
                  <span class="text-xs text-slate-400 block">{{ exam.class }}</span>
                </td>
                <td class="py-4 px-6">
                  <span
                    :class="[
                      'px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider',
                      exam.status === 'ACTIVE' || exam.status === 'PUBLISHED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    ]"
                  >
                    {{ exam.status }}
                  </span>
                </td>
                <td class="py-4 px-6 text-xs text-slate-600">
                  <span v-if="exam.perQuestionTimeSeconds" class="font-semibold text-blue-600">
                    {{ exam.perQuestionTimeSeconds }}s / question
                  </span>
                  <span v-else>{{ exam.durationMinutes }} mins total</span>
                </td>
                <td class="py-4 px-6">{{ exam.questionsCount }} Qs</td>
                <td class="py-4 px-6">{{ exam.attemptsCount }} Submissions</td>
                <td class="py-4 px-6 text-right space-x-3">
                  <Link
                    :href="`/exams/${exam.id}/questions`"
                    class="text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Questions
                  </Link>
                  <Link
                    :href="`/exams/${exam.id}/start`"
                    class="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                  >
                    Test Run
                  </Link>
                </td>
              </tr>
              <tr v-if="exams.data.length === 0">
                <td colspan="7" class="py-10 text-center text-slate-400">
                  No exams created yet. Click "Create New Exam" above to get started.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
