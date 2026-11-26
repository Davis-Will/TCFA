<script setup lang="ts">
import { ref } from 'vue';
import { Head, Link, useForm, router } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

const props = defineProps<{
  exam: {
    id: string;
    title: string;
    subject: string;
    class: string;
    status: string;
    perQuestionTimeSeconds: number | null;
  };
  questions: Array<{
    id: string;
    sequenceOrder: number;
    text: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctAnswer: string;
    difficulty: string;
    marks: number;
    timeLimitSeconds: number | null;
  }>;
  difficultyLevels: string[];
}>();

const showAddModal = ref(false);

const form = useForm({
  question_text: '',
  option_a: '',
  option_b: '',
  option_c: '',
  option_d: '',
  correct_answer: 'A',
  difficulty_level: 'MEDIUM',
  marks: 2,
  time_limit_seconds: props.exam.perQuestionTimeSeconds ?? 45,
});

const submitQuestion = () => {
  form.post(`/exams/${props.exam.id}/questions`, {
    onSuccess: () => {
      form.reset();
      showAddModal.value = false;
    },
  });
};

const deleteQuestion = (id: string) => {
  if (confirm('Are you sure you want to remove this question?')) {
    router.delete(`/questions/${id}`);
  }
};

const publishExam = () => {
  router.post(`/exams/${props.exam.id}/publish`);
};
</script>

<template>
  <AppLayout>
    <Head :title="`Questions - ${exam.title}`" />

    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div class="flex items-center space-x-3">
            <Link href="/exams" class="text-xs text-blue-600 hover:underline">← Back to Exams</Link>
            <span class="text-xs text-slate-400">•</span>
            <span class="text-xs font-semibold text-slate-500 uppercase">{{ exam.subject }} ({{ exam.class }})</span>
          </div>
          <h1 class="text-2xl font-bold text-slate-900 mt-1">{{ exam.title }}</h1>
        </div>

        <div class="flex items-center space-x-3">
          <button
            type="button"
            @click="showAddModal = true"
            class="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow transition"
          >
            + Add Question
          </button>
          <button
            v-if="exam.status !== 'ACTIVE'"
            type="button"
            @click="publishExam"
            :disabled="questions.length === 0"
            class="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-lg disabled:opacity-50 transition"
          >
            Publish Exam
          </button>
        </div>
      </div>

      <!-- Question Cards -->
      <div class="space-y-4">
        <div
          v-for="q in questions"
          :key="q.id"
          class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
        >
          <div class="flex items-start justify-between">
            <div class="flex items-center space-x-3">
              <span class="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-bold text-sm flex items-center justify-center border border-blue-200">
                #{{ q.sequenceOrder }}
              </span>
              <span class="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                {{ q.difficulty }}
              </span>
              <span class="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                {{ q.marks }} Marks
              </span>
              <span v-if="q.timeLimitSeconds" class="text-xs text-slate-400">
                ⏱ {{ q.timeLimitSeconds }}s
              </span>
            </div>

            <button
              type="button"
              @click="deleteQuestion(q.id)"
              class="text-xs font-semibold text-rose-600 hover:text-rose-700"
            >
              Delete
            </button>
          </div>

          <p class="text-base font-medium text-slate-800">{{ q.text }}</p>

          <!-- Options Grid -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div
              v-for="(opt, k) in { A: q.optionA, B: q.optionB, C: q.optionC, D: q.optionD }"
              :key="k"
              :class="[
                'p-3 rounded-xl border text-sm flex items-center',
                q.correctAnswer === k
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-medium'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              ]"
            >
              <span class="font-bold mr-2 text-xs w-5">{{ k }}.</span>
              <span>{{ opt }}</span>
              <span v-if="q.correctAnswer === k" class="ml-auto text-xs font-bold text-emerald-700">✓ Correct</span>
            </div>
          </div>
        </div>

        <div v-if="questions.length === 0" class="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400">
          No questions created for this examination yet. Click "+ Add Question" to start building your assessment bank.
        </div>
      </div>

      <!-- Add Question Modal -->
      <div v-if="showAddModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between border-b pb-4">
            <h2 class="text-lg font-bold text-slate-900">Add New Assessment Question</h2>
            <button @click="showAddModal = false" class="text-slate-400 hover:text-slate-600">✕</button>
          </div>

          <form @submit.prevent="submitQuestion" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-700 uppercase">Question Text</label>
              <textarea
                v-model="form.question_text"
                required
                rows="3"
                class="mt-1 block w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-blue-500 outline-none"
                placeholder="Enter question statement..."
              ></textarea>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700">Option A</label>
                <input v-model="form.option_a" required type="text" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700">Option B</label>
                <input v-model="form.option_b" required type="text" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700">Option C</label>
                <input v-model="form.option_c" required type="text" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700">Option D</label>
                <input v-model="form.option_d" required type="text" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label class="block text-xs font-semibold text-slate-700">Correct Answer</label>
                <select v-model="form.correct_answer" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm">
                  <option value="A">Option A</option>
                  <option value="B">Option B</option>
                  <option value="C">Option C</option>
                  <option value="D">Option D</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700">Marks</label>
                <input v-model="form.marks" type="number" step="0.5" min="0.5" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700">Time Limit (Seconds)</label>
                <input v-model="form.time_limit_seconds" type="number" min="5" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
            </div>

            <div class="flex justify-end space-x-3 pt-6 border-t">
              <button
                type="button"
                @click="showAddModal = false"
                class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                :disabled="form.processing"
                class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow"
              >
                Save Question
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
