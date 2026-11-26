<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, Link, useForm } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

interface ClassArmItem {
  id: string;
  name: string;
}

interface ClassItem {
  id: string;
  name: string;
  arms?: ClassArmItem[];
}

interface SubjectItem {
  id: string;
  name: string;
  class_id: string;
}

interface SessionItem {
  id: string;
  name: string;
}

interface TermItem {
  id: string;
  name: string;
  session_id: string;
}

const props = defineProps<{
  classes: ClassItem[];
  subjects: SubjectItem[];
  sessions: SessionItem[];
  terms: TermItem[];
  assessmentTypes: string[];
  scoringModes: string[];
}>();

const ASSESSMENT_LABELS: Record<string, { title: string; desc: string; badge: string }> = {
  EXAMINATION: { title: 'Terminal Examination (Exam)', desc: 'Official terminal paper contributing to the final Exam weight', badge: 'Exam (70%)' },
  TEST: { title: 'Periodic / Class Test', desc: 'Classroom testing contributing to CA portfolio', badge: 'CA (15%)' },
  CONTINUOUS_ASSESSMENT: { title: 'Continuous Assessment (CA)', desc: 'Continuous assessment evaluation', badge: 'CA' },
  ASSIGNMENT: { title: 'Homework / Assignment', desc: 'Take-home or structured exercise', badge: 'Assignment' },
  QUIZ: { title: 'Quick Quiz', desc: 'Rapid diagnostic quiz with speed telemetry', badge: 'Quiz' },
  ESSAY: { title: 'Essay / Composition', desc: 'Subjective essay paper with AI rubric evaluation', badge: 'Essay' },
  PRACTICAL: { title: 'Practical / Lab Work', desc: 'Laboratory and hands-on assessment', badge: 'Lab' },
};

const form = useForm({
  title: '',
  subject_id: '',
  class_id: '',
  class_arm_id: '',
  session_id: props.sessions[0]?.id || '',
  term_id: props.terms[0]?.id || '',
  assessment_type: 'EXAMINATION',
  scoring_mode: 'HYBRID',
  duration_minutes: 45,
  per_question_timers: true,
  per_question_time_seconds: 30,
  pass_mark: 50,
  correct_score: 1,
  wrong_deduction: 0,
  timeout_score: 0,
  speed_bonus_enabled: false,
  shuffle_questions: true,
  shuffle_options: true,
  has_password: false,
  access_password: '',
  instructions: 'Answer all questions sequentially. One question at a time. Zero awarded on timeout. Backtracking is strictly disabled.',
  description: '',
});

const filteredSubjects = computed(() => {
  if (!form.class_id) return props.subjects;
  return props.subjects.filter((s) => s.class_id === form.class_id);
});

const selectedClassArms = computed(() => {
  if (!form.class_id) return [];
  const found = props.classes.find((c) => c.id === form.class_id);
  return found?.arms || [];
});

const submitExam = () => {
  form.transform((data) => ({
    ...data,
    duration_seconds: data.duration_minutes * 60,
    per_question_time_seconds: data.per_question_timers ? data.per_question_time_seconds : null,
    access_password: data.has_password ? data.access_password : null,
  })).post('/exams');
};
</script>

<template>
  <Head title="Configure Assessment & Exam - EduSphere" />

  <AppLayout>
    <div class="max-w-4xl mx-auto space-y-6">
      <!-- Header -->
      <div class="flex items-center justify-between">
        <div>
          <Link href="/exams" class="text-xs font-bold text-blue-600 hover:underline mb-1 inline-block">
            ← Back to Assessments Bank
          </Link>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">Configure Assessment / CBT Examination</h1>
          <p class="text-sm text-slate-500">Full TCFA assessment configuration: timers, scoring parameters, access protection & rules.</p>
        </div>
      </div>

      <form @submit.prevent="submitExam" class="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-8">
        <!-- 1. Basic Meta -->
        <div class="space-y-4">
          <h2 class="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
            1. Target Class, Subject & Period
          </h2>

          <div>
            <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Assessment / Exam Title</label>
            <input
              v-model="form.title"
              type="text"
              placeholder="e.g. JSS2 Mathematics First Term Examination 2026/27"
              class="w-full px-4 py-3 border border-slate-300 rounded-2xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
              required
            />
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Target Class</label>
              <select
                v-model="form.class_id"
                class="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white"
                required
              >
                <option value="" disabled>Select Target Class</option>
                <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Class Arm (Optional)</label>
              <select
                v-model="form.class_arm_id"
                class="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white"
              >
                <option value="">All Class Arms</option>
                <option v-for="a in selectedClassArms" :key="a.id" :value="a.id">Arm {{ a.name }}</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Subject</label>
              <select
                v-model="form.subject_id"
                class="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white"
                required
              >
                <option value="" disabled>Select Subject</option>
                <option v-for="s in filteredSubjects" :key="s.id" :value="s.id">{{ s.name }}</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Academic Session</label>
              <select v-model="form.session_id" class="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white" required>
                <option v-for="s in sessions" :key="s.id" :value="s.id">{{ s.name }}</option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Academic Term</label>
              <select v-model="form.term_id" class="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm bg-white" required>
                <option v-for="t in terms" :key="t.id" :value="t.id">{{ t.name }}</option>
              </select>
            </div>
          </div>
        </div>

        <!-- 2. Assessment Modality -->
        <div class="space-y-4">
          <h2 class="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
            2. Assessment Modality & Category
          </h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            <label
              v-for="type in (assessmentTypes.length ? assessmentTypes : ['EXAMINATION', 'TEST', 'CONTINUOUS_ASSESSMENT', 'ASSIGNMENT', 'QUIZ', 'ESSAY'])"
              :key="type"
              :class="form.assessment_type === type ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20' : 'border-slate-200'"
              class="p-4 rounded-2xl border-2 flex flex-col justify-between cursor-pointer transition text-xs space-y-2 hover:border-slate-300"
            >
              <div class="flex items-start justify-between">
                <input type="radio" :value="type" v-model="form.assessment_type" class="mt-0.5" />
                <span class="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700">
                  {{ ASSESSMENT_LABELS[type]?.badge || type }}
                </span>
              </div>
              <div>
                <span class="text-xs font-bold text-slate-900 block">{{ ASSESSMENT_LABELS[type]?.title || type }}</span>
                <span class="text-[11px] text-slate-500 mt-0.5 block">{{ ASSESSMENT_LABELS[type]?.desc || 'Assessment category' }}</span>
              </div>
            </label>
          </div>
        </div>

        <!-- 3. Timing & CBT Integrity Rules -->
        <div class="space-y-4">
          <h2 class="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
            3. Timing & Strict Per-Question Rules
          </h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Total Overall Duration (Minutes)</label>
              <input
                v-model.number="form.duration_minutes"
                type="number"
                min="1"
                max="300"
                class="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm"
                required
              />
            </div>

            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <label class="text-xs font-bold text-slate-700 uppercase">Strict Per-Question Timer</label>
                <label class="flex items-center gap-2 text-xs font-semibold text-blue-600 cursor-pointer">
                  <input type="checkbox" v-model="form.per_question_timers" class="rounded text-blue-600" />
                  <span>Enable Per-Question Countdown</span>
                </label>
              </div>
              <div class="flex items-center gap-3">
                <input
                  v-model.number="form.per_question_time_seconds"
                  type="number"
                  min="5"
                  max="600"
                  :disabled="!form.per_question_timers"
                  class="w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm disabled:bg-slate-100"
                />
                <span class="text-xs font-bold text-slate-500 whitespace-nowrap">seconds/question</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 4. Scoring Parameters & Bonus Tiers -->
        <div class="space-y-4">
          <h2 class="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
            4. Scoring Parameters & Pass Marks
          </h2>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Pass Mark (%)</label>
              <input v-model.number="form.pass_mark" type="number" min="0" max="100" class="w-full px-3 py-2 border border-slate-300 rounded-xl" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Correct Score Multiplier</label>
              <input v-model.number="form.correct_score" type="number" step="0.5" min="0" class="w-full px-3 py-2 border border-slate-300 rounded-xl" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Wrong Deduction</label>
              <input v-model.number="form.wrong_deduction" type="number" step="0.25" min="0" class="w-full px-3 py-2 border border-slate-300 rounded-xl" />
            </div>
            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Timeout Score</label>
              <input v-model.number="form.timeout_score" type="number" min="0" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-slate-500" readonly />
            </div>
          </div>
        </div>

        <!-- 5. Access Security & Randomization -->
        <div class="space-y-4">
          <h2 class="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
            5. Access Password & Randomization
          </h2>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="space-y-3">
              <label class="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input type="checkbox" v-model="form.has_password" class="rounded text-blue-600" />
                <span>Require Password to Access Exam</span>
              </label>
              <input
                v-if="form.has_password"
                v-model="form.access_password"
                type="text"
                placeholder="Enter access passcode (e.g. EXAM-2026)"
                class="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono"
                required
              />
            </div>

            <div class="space-y-2 text-xs">
              <label class="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input type="checkbox" v-model="form.shuffle_questions" class="rounded text-blue-600" />
                <span>Shuffle Questions Order</span>
              </label>
              <label class="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input type="checkbox" v-model="form.shuffle_options" class="rounded text-blue-600" />
                <span>Shuffle Multiple Choice Options (A/B/C/D)</span>
              </label>
            </div>
          </div>
        </div>

        <!-- 6. Instructions -->
        <div class="space-y-3">
          <h2 class="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-100 pb-2">
            6. Candidate Examination Instructions
          </h2>
          <textarea
            v-model="form.instructions"
            rows="3"
            class="w-full px-4 py-3 border border-slate-300 rounded-2xl text-xs"
          ></textarea>
        </div>

        <!-- Submit Bar -->
        <div class="flex items-center justify-end gap-4 pt-4 border-t border-slate-100">
          <Link href="/exams" class="px-5 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-800">
            Cancel
          </Link>
          <button
            type="submit"
            :disabled="form.processing"
            class="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-500/20 transition cursor-pointer"
          >
            Create Assessment & Proceed to Question Authoring →
          </button>
        </div>
      </form>
    </div>
  </AppLayout>
</template>
