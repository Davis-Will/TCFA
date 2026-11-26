<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { router, Head } from '@inertiajs/vue3';

interface Question {
  id: string;
  text: string;
  question_type: 'OBJECTIVE' | 'ESSAY';
  option_a: string | null;
  option_b: string | null;
  option_c: string | null;
  option_d: string | null;
  marks: number;
}

const props = defineProps<{
  attempt: { id: string };
  exam: { id: string; title: string; instructions: string | null };
  currentQuestion: Question;
  questionIndex: number;
  totalQuestions: number;
  durationSeconds: number;
}>();

const selectedOption = ref<string | null>(null);
const essayText = ref('');
const timeLeft = ref(props.durationSeconds);
const isSubmitting = ref(false);
let timerInterval: ReturnType<typeof setInterval> | null = null;

const progressPercentage = computed(() => {
  return Math.round((props.questionIndex / props.totalQuestions) * 100);
});

const isEssay = computed(() => props.currentQuestion.question_type === 'ESSAY');

const canSubmit = computed(() => {
  if (isEssay.value) {
    return essayText.value.trim().length > 0;
  }
  return selectedOption.value !== null;
});

const submitAnswer = (isTimeout = false) => {
  if (isSubmitting.value) return;
  isSubmitting.value = true;
  
  if (timerInterval) clearInterval(timerInterval);

  router.post(`/exams/attempts/${props.attempt.id}/submit-question`, {
    question_id: props.currentQuestion.id,
    selected_answer: isTimeout ? null : selectedOption.value,
    essay_text: isTimeout ? null : essayText.value,
    is_timeout: isTimeout,
  }, {
    preserveScroll: true,
    onFinish: () => {
      isSubmitting.value = false;
      selectedOption.value = null;
      essayText.value = '';
    }
  });
};

const handleKeyDown = (e: KeyboardEvent) => {
  // If typing in essay textarea, don't trigger hotkeys
  if (isEssay.value && document.activeElement?.tagName === 'TEXTAREA') {
    return;
  }

  const key = e.key.toUpperCase();
  if (['A', 'B', 'C', 'D'].includes(key)) {
    selectedOption.value = key;
  } else if (key === '1') selectedOption.value = 'A';
  else if (key === '2') selectedOption.value = 'B';
  else if (key === '3') selectedOption.value = 'C';
  else if (key === '4') selectedOption.value = 'D';
  else if (e.key === 'Enter' && canSubmit.value) {
    submitAnswer(false);
  }
};

onMounted(() => {
  timeLeft.value = props.durationSeconds;
  window.addEventListener('keydown', handleKeyDown);

  timerInterval = setInterval(() => {
    if (timeLeft.value > 0) {
      timeLeft.value--;
    } else {
      // Zero on timeout strictly enforced immediately
      submitAnswer(true);
    }
  }, 1000);
});

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval);
  window.removeEventListener('keydown', handleKeyDown);
});

const options = computed(() => [
  { key: 'A', text: props.currentQuestion.option_a },
  { key: 'B', text: props.currentQuestion.option_b },
  { key: 'C', text: props.currentQuestion.option_c },
  { key: 'D', text: props.currentQuestion.option_d },
].filter(o => o.text !== null));
</script>

<template>
  <Head :title="`Question ${questionIndex} - ${exam.title}`" />

  <div class="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between select-none">
    <!-- Header with Progress & Timer -->
    <header class="bg-slate-900/90 backdrop-blur border-b border-slate-800 px-6 py-4 sticky top-0 z-30 shadow-md">
      <div class="max-w-5xl mx-auto flex items-center justify-between">
        <div>
          <span class="text-[11px] font-bold text-blue-400 uppercase tracking-widest block">{{ exam.title }}</span>
          <p class="text-xl font-black text-white mt-0.5">Question {{ questionIndex }} <span class="text-slate-500 font-normal">of {{ totalQuestions }}</span></p>
        </div>

        <!-- Strict Per-Question Countdown Timer -->
        <div class="flex items-center space-x-3 bg-slate-900 border border-slate-700/80 px-5 py-2.5 rounded-2xl shadow-inner">
          <div class="text-right">
            <span class="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">Per-Question Timer</span>
            <span :class="['text-2xl font-mono font-black', timeLeft <= 5 ? 'text-rose-400 animate-ping' : timeLeft <= 10 ? 'text-rose-400 animate-pulse' : 'text-emerald-400']">
              {{ String(Math.floor(timeLeft / 60)).padStart(2, '0') }}:{{ String(timeLeft % 60).padStart(2, '0') }}
            </span>
          </div>
        </div>
      </div>

      <!-- Question Progress Bar -->
      <div class="max-w-5xl mx-auto mt-3 h-2 w-full bg-slate-800 rounded-full overflow-hidden">
        <div class="h-full bg-gradient-to-r from-blue-600 to-indigo-500 transition-all duration-300" :style="{ width: `${progressPercentage}%` }"></div>
      </div>
    </header>

    <!-- Question Body -->
    <main class="max-w-4xl mx-auto w-full px-6 py-8 flex-1 flex flex-col justify-center">
      <div class="bg-slate-900/80 border border-slate-800 p-8 rounded-3xl shadow-2xl space-y-6">
        <!-- Question Text & Marks Badge -->
        <div class="space-y-3">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold px-3 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/30">
              {{ currentQuestion.marks }} Mark{{ currentQuestion.marks > 1 ? 's' : '' }}
            </span>
            <span class="text-xs font-semibold text-slate-400">
              Type: {{ isEssay ? 'Essay / Long Answer' : 'Multiple Choice' }}
            </span>
          </div>
          <h2 class="text-xl sm:text-2xl font-medium text-white leading-relaxed pt-1">
            {{ currentQuestion.text }}
          </h2>
        </div>

        <!-- Multiple Choice Options -->
        <div v-if="!isEssay" class="grid grid-cols-1 gap-3 pt-2">
          <button
            v-for="opt in options"
            :key="opt.key"
            type="button"
            @click="selectedOption = opt.key"
            :disabled="isSubmitting"
            :class="[
              'flex items-center p-4 rounded-2xl border text-left transition-all cursor-pointer',
              selectedOption === opt.key
                ? 'bg-blue-600/20 border-blue-500 text-white shadow-lg ring-2 ring-blue-500/50'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-600 text-slate-200 hover:bg-slate-800/40'
            ]"
          >
            <span :class="[
              'w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm mr-4 shrink-0 transition',
              selectedOption === opt.key ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-800 text-slate-400'
            ]">
              {{ opt.key }}
            </span>
            <span class="text-base font-normal leading-normal">{{ opt.text }}</span>
          </button>

          <p class="text-[11px] text-slate-500 text-center pt-2">
            Tip: Press <kbd class="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-slate-300">A</kbd>, <kbd class="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-slate-300">B</kbd>, <kbd class="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-slate-300">C</kbd>, <kbd class="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-slate-300">D</kbd> or <kbd class="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-slate-300">1-4</kbd> on your keyboard, then <kbd class="px-1.5 py-0.5 bg-slate-800 rounded font-mono text-slate-300">Enter</kbd> to submit.
          </p>
        </div>

        <!-- Essay Response Area -->
        <div v-else class="space-y-3 pt-2">
          <textarea
            v-model="essayText"
            rows="7"
            class="w-full bg-slate-950/90 border border-slate-700 rounded-2xl p-4 text-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            placeholder="Type your essay response here. AI will assist your teacher in grading your submission post-exam..."
          ></textarea>
          <div class="flex justify-between text-xs text-slate-400">
            <span>Word count: {{ essayText.trim() ? essayText.trim().split(/\s+/).length : 0 }} words</span>
            <span>{{ essayText.length }} characters</span>
          </div>
        </div>
      </div>
    </main>

    <!-- Bottom Action Bar -->
    <footer class="bg-slate-900/90 border-t border-slate-800 px-6 py-4 shadow-xl">
      <div class="max-w-4xl mx-auto flex items-center justify-between">
        <p class="text-xs text-slate-400 italic">
          ⚖️ Strict Policy: Zero on timeout • No backtracking or review permitted.
        </p>

        <button
          type="button"
          @click="submitAnswer(false)"
          :disabled="isSubmitting || !canSubmit"
          class="px-8 py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
        >
          {{ questionIndex === totalQuestions ? 'Submit Exam' : 'Next Question →' }}
        </button>
      </div>
    </footer>
  </div>
</template>
