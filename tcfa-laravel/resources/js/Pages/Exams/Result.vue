<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

defineProps<{
  attempt: {
    id: string;
    total_marks_obtained: number;
    total_marks: number;
    accuracy_score: number;
    speed_score: number;
    efficiency_score: number;
    fluency_score: number;
    total_answered: number;
    total_correct: number;
    total_timeouts: number;
  };
  exam: {
    title: string;
    subject?: { name: string };
  };
  cognitiveResult?: {
    fluency_level: string;
    speed_seconds: number;
    accuracy: number;
    consistency: number;
  };
}>();
</script>

<template>
  <AppLayout>
    <Head title="Exam Result & Fluency Breakdown" />

    <div class="max-w-4xl mx-auto space-y-8">
      <!-- Title Card -->
      <div class="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 uppercase">
            {{ exam.subject?.name ?? 'Subject' }}
          </span>
          <h1 class="text-2xl font-bold text-slate-900 mt-2">{{ exam.title }}</h1>
          <p class="text-sm text-slate-500">Assessment & Cognitive Fluency Summary</p>
        </div>

        <div class="text-right">
          <span class="text-xs text-slate-400 block font-medium">Total Score</span>
          <span class="text-3xl font-extrabold text-blue-600">
            {{ attempt.total_marks_obtained }} / {{ attempt.total_marks }}
          </span>
        </div>
      </div>

      <!-- Cognitive Fluency Badge -->
      <div v-if="cognitiveResult" class="bg-gradient-to-r from-indigo-900 via-blue-900 to-slate-900 text-white p-8 rounded-2xl shadow-xl space-y-6">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-lg font-bold text-indigo-200">Cognitive Fluency Assessment</h2>
            <p class="text-xs text-indigo-300">Composite metric evaluating accuracy, response latency, and cognitive speed.</p>
          </div>
          <span class="px-4 py-1.5 rounded-full text-xs font-extrabold tracking-wide uppercase bg-blue-500/30 border border-blue-400 text-blue-200">
            {{ cognitiveResult.fluency_level }} Fluency
          </span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div class="bg-white/10 backdrop-blur rounded-xl p-4 border border-white/10">
            <span class="text-xs text-indigo-200 block">Accuracy</span>
            <span class="text-2xl font-bold text-white">{{ Math.round(cognitiveResult.accuracy) }}%</span>
          </div>
          <div class="bg-white/10 backdrop-blur rounded-xl p-4 border border-white/10">
            <span class="text-xs text-indigo-200 block">Avg Speed</span>
            <span class="text-2xl font-bold text-white">{{ cognitiveResult.speed_seconds.toFixed(1) }}s</span>
          </div>
          <div class="bg-white/10 backdrop-blur rounded-xl p-4 border border-white/10">
            <span class="text-xs text-indigo-200 block">Efficiency</span>
            <span class="text-2xl font-bold text-white">{{ Math.round(attempt.efficiency_score) }}%</span>
          </div>
          <div class="bg-white/10 backdrop-blur rounded-xl p-4 border border-white/10">
            <span class="text-xs text-indigo-200 block">Fluency Score</span>
            <span class="text-2xl font-bold text-amber-300">{{ Math.round(attempt.fluency_score) }}</span>
          </div>
        </div>
      </div>

      <!-- Performance Metrics Breakdown -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <p class="text-xs font-medium text-slate-500">Correct Answers</p>
          <p class="text-2xl font-bold text-emerald-600 mt-1">{{ attempt.total_correct }}</p>
        </div>
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <p class="text-xs font-medium text-slate-500">Timeouts (0 marks)</p>
          <p class="text-2xl font-bold text-rose-600 mt-1">{{ attempt.total_timeouts }}</p>
        </div>
        <div class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <p class="text-xs font-medium text-slate-500">Answered Questions</p>
          <p class="text-2xl font-bold text-slate-800 mt-1">{{ attempt.total_answered }}</p>
        </div>
      </div>

      <div class="flex justify-end space-x-4">
        <Link href="/dashboard" class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 transition">
          Back to Dashboard
        </Link>
      </div>
    </div>
  </AppLayout>
</template>
