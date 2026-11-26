<script setup lang="ts">
import { ref } from 'vue';
import { Head, router, useForm } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

const props = defineProps<{
  classes: Array<{ id: string; name: string }>;
  subjects: Array<{ id: string; name: string; class_id: string }>;
  terms: Array<{ id: string; name: string }>;
  selectedClassId: string | null;
  selectedSubjectId: string | null;
  selectedTermId: string | null;
  results: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
    caScore: number;
    caWeight: number;
    examScore: number;
    examWeight: number;
    totalScore: number;
    grade: string;
    remark: string;
    position: number;
  }>;
  policy: {
    ca_weight: number;
    exam_weight: number;
    pass_mark: number;
    grade_bands: Array<{ from: number; to: number; grade: string; remark: string }>;
  };
}>();

const showPolicyModal = ref(false);

const policyForm = useForm({
  ca_weight: props.policy?.ca_weight ?? 30,
  exam_weight: props.policy?.exam_weight ?? 70,
  pass_mark: props.policy?.pass_mark ?? 50,
  grade_bands: props.policy?.grade_bands ?? [],
});

const filterResults = (classId: string, subjectId: string, termId: string) => {
  router.get('/grading/results', {
    class_id: classId,
    subject_id: subjectId,
    term_id: termId,
  }, { preserveState: true });
};

const savePolicy = () => {
  policyForm.post('/grading/policy', {
    onSuccess: () => { showPolicyModal.value = false; }
  });
};
</script>

<template>
  <AppLayout>
    <Head title="Result Composition Engine" />

    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Result Composition Engine</h1>
          <p class="text-sm text-slate-500">Official formula-based grading combining Continuous Assessment (CA) and Examinations.</p>
        </div>

        <button
          type="button"
          @click="showPolicyModal = true"
          class="px-5 py-2.5 rounded-xl text-sm font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow transition"
        >
          ⚙ Configure Grading Formula (CA {{ policy.ca_weight }}% / Exam {{ policy.exam_weight }}%)
        </button>
      </div>

      <!-- Filters Row -->
      <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label class="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Class</label>
          <select
            :value="selectedClassId"
            @change="(e: any) => filterResults(e.target.value, selectedSubjectId!, selectedTermId!)"
            class="block w-full rounded-xl border border-slate-300 p-2 text-sm"
          >
            <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>

        <div>
          <label class="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Subject</label>
          <select
            :value="selectedSubjectId"
            @change="(e: any) => filterResults(selectedClassId!, e.target.value, selectedTermId!)"
            class="block w-full rounded-xl border border-slate-300 p-2 text-sm"
          >
            <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
          </select>
        </div>

        <div>
          <label class="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Academic Term</label>
          <select
            :value="selectedTermId"
            @change="(e: any) => filterResults(selectedClassId!, selectedSubjectId!, e.target.value)"
            class="block w-full rounded-xl border border-slate-300 p-2 text-sm"
          >
            <option v-for="t in terms" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
        </div>
      </div>

      <!-- Official Score Sheet Table -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-6 border-b border-slate-200 flex items-center justify-between">
          <h2 class="text-base font-bold text-slate-900">Official Terminal Score Sheet</h2>
          <span class="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            Formula: CA ({{ policy.ca_weight }}%) + Exam ({{ policy.exam_weight }}%) = 100%
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-sm">
            <thead>
              <tr class="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th class="py-3.5 px-6">Pos</th>
                <th class="py-3.5 px-6">Student</th>
                <th class="py-3.5 px-6">Adm No</th>
                <th class="py-3.5 px-6">CA ({{ policy.ca_weight }}%)</th>
                <th class="py-3.5 px-6">Exam ({{ policy.exam_weight }}%)</th>
                <th class="py-3.5 px-6 font-bold text-slate-900">Total (100%)</th>
                <th class="py-3.5 px-6">Grade</th>
                <th class="py-3.5 px-6">Remark</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 text-slate-700">
              <tr v-for="res in results" :key="res.studentId" class="hover:bg-slate-50/80 transition">
                <td class="py-4 px-6 font-bold text-slate-900">#{{ res.position }}</td>
                <td class="py-4 px-6 font-semibold text-slate-800">{{ res.studentName }}</td>
                <td class="py-4 px-6 text-xs text-slate-400 font-mono">{{ res.admissionNumber }}</td>
                <td class="py-4 px-6 text-blue-600 font-medium">{{ res.caScore }}</td>
                <td class="py-4 px-6 text-indigo-600 font-medium">{{ res.examScore }}</td>
                <td class="py-4 px-6 font-extrabold text-slate-900">{{ res.totalScore }}%</td>
                <td class="py-4 px-6">
                  <span class="px-2.5 py-0.5 rounded text-xs font-black bg-slate-100 text-slate-800 border border-slate-200">
                    {{ res.grade }}
                  </span>
                </td>
                <td class="py-4 px-6 text-xs font-medium text-slate-600">{{ res.remark }}</td>
              </tr>
              <tr v-if="results.length === 0">
                <td colspan="8" class="py-10 text-center text-slate-400">
                  No calculated assessment results found for the selected filter.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Policy Formula Modal -->
      <div v-if="showPolicyModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-8 shadow-2xl space-y-6">
          <div class="flex items-center justify-between border-b pb-4">
            <h2 class="text-lg font-bold text-slate-900">Result Formula & Weighting</h2>
            <button @click="showPolicyModal = false" class="text-slate-400 hover:text-slate-600">✕</button>
          </div>

          <form @submit.prevent="savePolicy" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">CA Total Weight (%)</label>
                <input v-model="policyForm.ca_weight" type="number" min="0" max="100" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Exam Weight (%)</label>
                <input v-model="policyForm.exam_weight" type="number" min="0" max="100" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
            </div>

            <div class="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
              Formula check: CA ({{ policyForm.ca_weight }}%) + Exam ({{ policyForm.exam_weight }}%) = {{ Number(policyForm.ca_weight) + Number(policyForm.exam_weight) }}%
            </div>

            <div class="flex justify-end space-x-3 pt-4 border-t">
              <button type="button" @click="showPolicyModal = false" class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
              <button type="submit" :disabled="policyForm.processing" class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow">Save Policy</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
