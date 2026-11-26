<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, Link } from '@inertiajs/vue3';

interface EvaluationItem {
  id: string;
  studentName: string;
  questionPrompt: string;
  suggestedScore: number;
  finalScore: number | null;
  status: string;
  confidence: number;
  isOverridden: boolean;
  reviewerName: string;
  evaluatedAt: string;
}

defineProps<{
  evaluations: {
    data: EvaluationItem[];
    links: any[];
  };
  metrics: {
    pendingReview: number;
    aiEvaluated: number;
    teacherReviewed: number;
    teacherOverrides: number;
    failedEvaluations: number;
    activeProvider: string;
    averageLatencyMs: number;
  };
}>();
</script>

<template>
  <Head title="AI Essay Grading Hub - EduSphere" />

  <AppLayout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">AI Essay Grading Control Center</h1>
          <p class="text-sm text-slate-500">
            Platform governance of AI-assisted rubric evaluations and teacher finalization fidelity.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <span class="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
            🤖 Engine: {{ metrics.activeProvider }}
          </span>
        </div>
      </div>

      <!-- Golden Rule Notice -->
      <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-start gap-3">
        <span class="text-base">⚖️</span>
        <div>
          <strong class="font-bold block">EduSphere Constitution & AI Governance Rule:</strong>
          AI scores are provisional evaluation suggestions. No AI score becomes an official academic record until reviewed and finalized by the authorized subject teacher.
        </div>
      </div>

      <!-- Metrics Row -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div class="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span class="block text-xs font-bold uppercase text-slate-400">Total AI Evaluated</span>
          <span class="text-2xl font-black text-slate-900 mt-1 block">{{ metrics.aiEvaluated }}</span>
          <span class="text-[11px] text-slate-500 mt-1 block">Avg latency: {{ metrics.averageLatencyMs }}ms</span>
        </div>
        <div class="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span class="block text-xs font-bold uppercase text-amber-600">Pending Review</span>
          <span class="text-2xl font-black text-amber-700 mt-1 block">{{ metrics.pendingReview }}</span>
          <span class="text-[11px] text-amber-600/80 mt-1 block">Awaiting teacher sign-off</span>
        </div>
        <div class="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span class="block text-xs font-bold uppercase text-emerald-600">Teacher Finalized</span>
          <span class="text-2xl font-black text-emerald-700 mt-1 block">{{ metrics.teacherReviewed }}</span>
          <span class="text-[11px] text-emerald-600/80 mt-1 block">Published to CA/Exam</span>
        </div>
        <div class="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span class="block text-xs font-bold uppercase text-indigo-600">Teacher Overrides</span>
          <span class="text-2xl font-black text-indigo-700 mt-1 block">{{ metrics.teacherOverrides }}</span>
          <span class="text-[11px] text-indigo-600/80 mt-1 block">Human discretion applied</span>
        </div>
      </div>

      <!-- Evaluation Logs Table -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 class="text-sm font-bold text-slate-900">AI Evaluation Audit Stream</h2>
          <Link href="/grading/review" class="text-xs font-bold text-blue-600 hover:underline">
            Go to Teacher Review Queue →
          </Link>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-600">
            <thead class="bg-slate-50 text-slate-400 font-bold uppercase text-[10px]">
              <tr>
                <th class="px-6 py-3">Candidate</th>
                <th class="px-6 py-3">Essay Prompt</th>
                <th class="px-6 py-3 text-center">AI Suggestion</th>
                <th class="px-6 py-3 text-center">Confidence</th>
                <th class="px-6 py-3 text-center">Teacher Final</th>
                <th class="px-6 py-3 text-center">Status</th>
                <th class="px-6 py-3 text-right">Reviewer</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="item in evaluations.data" :key="item.id" class="hover:bg-slate-50/50">
                <td class="px-6 py-3.5 font-bold text-slate-900">{{ item.studentName }}</td>
                <td class="px-6 py-3.5 max-w-xs truncate text-slate-700">{{ item.questionPrompt }}</td>
                <td class="px-6 py-3.5 text-center font-mono font-bold text-indigo-600">{{ item.suggestedScore }} pts</td>
                <td class="px-6 py-3.5 text-center font-semibold text-slate-600">{{ item.confidence }}%</td>
                <td class="px-6 py-3.5 text-center font-bold" :class="item.isOverridden ? 'text-amber-600' : 'text-slate-900'">
                  {{ item.finalScore !== null ? `${item.finalScore} pts` : '—' }}
                </td>
                <td class="px-6 py-3.5 text-center">
                  <span
                    :class="item.status === 'REVIEWED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'"
                    class="px-2 py-0.5 rounded-full font-bold text-[10px]"
                  >
                    {{ item.status }}
                  </span>
                </td>
                <td class="px-6 py-3.5 text-right font-medium text-slate-700">
                  {{ item.reviewerName }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
