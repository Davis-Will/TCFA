<script setup lang="ts">
import { ref } from 'vue';
import { Head, router, useForm } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

defineProps<{
  answers: {
    data: Array<{
      id: string;
      studentName: string;
      examTitle: string;
      questionText: string;
      maxMarks: number;
      essayText: string;
      wordCount: number;
      gradingStatus: string;
      teacherScore: number | null;
      teacherFeedback: string | null;
      aiEvaluation?: {
        suggestedScore: number;
        explanation: string;
        strengths: string[];
        weaknesses: string[];
        missingConcepts: string[];
      } | null;
    }>;
  };
}>();

const reviewingAnswer = ref<any | null>(null);

const reviewForm = useForm({
  score: 0,
  feedback: '',
  is_override: false,
  override_reason: '',
});

const openReview = (ans: any) => {
  reviewingAnswer.value = ans;
  reviewForm.score = ans.aiEvaluation?.suggestedScore ?? ans.teacherScore ?? 0;
  reviewForm.feedback = ans.teacherFeedback ?? '';
};

const triggerAiEvaluation = (answerId: string) => {
  router.post(`/grading/essay/${answerId}/ai-evaluate`);
};

const submitReview = () => {
  if (!reviewingAnswer.value) return;
  reviewForm.post(`/grading/essay/${reviewingAnswer.value.id}/review`, {
    onSuccess: () => {
      reviewingAnswer.value = null;
    }
  });
};
</script>

<template>
  <AppLayout>
    <Head title="Teacher Review Queue - Intelligent Essay Grading" />

    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-slate-900">Subjective Essay Grading & Review Queue</h1>
        <p class="text-sm text-slate-500">
          Teacher-defined criteria standard • AI-assisted rubric evaluation • Teacher retains final grading authority.
        </p>
      </div>

      <div class="space-y-4">
        <div
          v-for="ans in answers.data"
          :key="ans.id"
          class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
        >
          <div class="flex items-start justify-between">
            <div>
              <span class="text-xs font-semibold px-2.5 py-1 rounded bg-slate-100 text-slate-700">
                {{ ans.examTitle }}
              </span>
              <span class="ml-2 text-xs font-bold text-slate-900">{{ ans.studentName }}</span>
            </div>

            <span
              :class="[
                'px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider',
                ans.gradingStatus === 'FINALIZED'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              ]"
            >
              {{ ans.gradingStatus.replace('_', ' ') }}
            </span>
          </div>

          <!-- Question & Student Response -->
          <div class="space-y-2">
            <p class="text-sm font-bold text-slate-900">Q: {{ ans.questionText }} ({{ ans.maxMarks }} Marks)</p>
            <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed">
              {{ ans.essayText }}
            </div>
            <span class="text-[11px] text-slate-400 block">{{ ans.wordCount }} words</span>
          </div>

          <!-- AI Suggested Evaluation (Context-Bound against Teacher Rubric) -->
          <div v-if="ans.aiEvaluation" class="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                ✦ AI Rubric Suggestion: {{ ans.aiEvaluation.suggestedScore }} / {{ ans.maxMarks }} Marks
              </span>
              <span class="text-[11px] text-indigo-600 italic">Evaluated against teacher model answer</span>
            </div>
            <p class="text-xs text-indigo-800">{{ ans.aiEvaluation.explanation }}</p>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
              <div>
                <span class="font-bold text-emerald-700 block">Strengths:</span>
                <ul class="list-disc list-inside text-slate-600 text-[11px]">
                  <li v-for="s in ans.aiEvaluation.strengths" :key="s">{{ s }}</li>
                </ul>
              </div>
              <div>
                <span class="font-bold text-amber-700 block">Missing Concepts:</span>
                <ul class="list-disc list-inside text-slate-600 text-[11px]">
                  <li v-for="m in ans.aiEvaluation.missingConcepts" :key="m">{{ m }}</li>
                </ul>
              </div>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="pt-2 flex items-center justify-end space-x-3">
            <button
              v-if="!ans.aiEvaluation"
              type="button"
              @click="triggerAiEvaluation(ans.id)"
              class="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition"
            >
              ⚡ Run AI Evaluation
            </button>
            <button
              type="button"
              @click="openReview(ans)"
              class="px-5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow transition"
            >
              Review & Finalize Score
            </button>
          </div>
        </div>

        <div v-if="answers.data.length === 0" class="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400">
          No subjective essays awaiting review in your queue.
        </div>
      </div>

      <!-- Review & Override Modal -->
      <div v-if="reviewingAnswer" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-8 shadow-2xl space-y-6">
          <div class="flex items-center justify-between border-b pb-4">
            <h2 class="text-lg font-bold text-slate-900">Finalize Assessment Mark</h2>
            <button @click="reviewingAnswer = null" class="text-slate-400 hover:text-slate-600">✕</button>
          </div>

          <form @submit.prevent="submitReview" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-700 uppercase">Awarded Mark (Max: {{ reviewingAnswer.maxMarks }})</label>
              <input v-model="reviewForm.score" type="number" step="0.5" min="0" :max="reviewingAnswer.maxMarks" required class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm font-bold text-blue-600" />
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 uppercase">Teacher Feedback to Student</label>
              <textarea v-model="reviewForm.feedback" rows="3" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" placeholder="Provide constructive feedback..."></textarea>
            </div>

            <div class="flex items-center space-x-2 pt-2">
              <input id="override" v-model="reviewForm.is_override" type="checkbox" class="rounded border-slate-300 text-blue-600" />
              <label for="override" class="text-xs text-slate-600 font-medium">Record this score as a teacher override of AI suggestion</label>
            </div>

            <div class="flex justify-end space-x-3 pt-6 border-t">
              <button type="button" @click="reviewingAnswer = null" class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
              <button type="submit" :disabled="reviewForm.processing" class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow">Finalize Official Score</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
