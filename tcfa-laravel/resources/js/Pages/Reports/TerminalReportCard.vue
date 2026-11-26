<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';

defineProps<{
  student: {
    id: string;
    name: string;
    admissionNumber: string;
    class: string;
    arm: string;
  };
  school: {
    name: string;
    motto: string | null;
    address: string | null;
    phone: string | null;
  };
  term: {
    name: string;
    session: string;
  };
  subjectResults: Array<{
    subjectName: string;
    caScore: number;
    examScore: number;
    totalScore: number;
    grade: string;
    remark: string;
    position: string | number;
  }>;
  summary: {
    totalAggregate: number;
    averagePercentage: number;
    cognitiveFluency?: {
      fluencyLevel: string;
      accuracy: number;
      speedSeconds: number;
    } | null;
  };
}>();

const printReport = () => {
  window.print();
};
</script>

<template>
  <Head :title="`Report Card - ${student.name}`" />

  <div class="min-h-screen bg-slate-100 p-4 sm:p-8 print:p-0 print:bg-white flex flex-col items-center">
    <!-- Top Action Bar (hidden when printing) -->
    <div class="max-w-4xl w-full mb-4 flex items-center justify-between print:hidden">
      <Link href="/grading/results" class="text-xs font-semibold text-blue-600 hover:underline">← Back to Score Sheet</Link>
      <button
        type="button"
        @click="printReport"
        class="px-5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white shadow"
      >
        🖨 Print / Export Official PDF
      </button>
    </div>

    <!-- Official Report Card Sheet (A4 format) -->
    <div class="max-w-4xl w-full bg-white rounded-2xl border border-slate-300 print:border-0 shadow-xl p-8 sm:p-12 space-y-8 text-slate-800">
      <!-- School Header -->
      <div class="text-center border-b-2 border-slate-900 pb-6 space-y-1">
        <h1 class="text-3xl font-black uppercase tracking-tight text-slate-900">{{ school.name }}</h1>
        <p v-if="school.motto" class="text-xs font-serif italic text-slate-600">"{{ school.motto }}"</p>
        <p class="text-xs text-slate-500">{{ school.address }} • {{ school.phone }}</p>
        <div class="inline-block px-4 py-1 mt-2 rounded-full bg-slate-900 text-white text-xs font-bold uppercase tracking-widest">
          Official Terminal Academic & Cognitive Performance Report
        </div>
      </div>

      <!-- Student Metadata Card -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
        <div>
          <span class="text-slate-400 block uppercase font-semibold">Student Name</span>
          <span class="font-bold text-slate-900 text-sm">{{ student.name }}</span>
        </div>
        <div>
          <span class="text-slate-400 block uppercase font-semibold">Admission Number</span>
          <span class="font-bold text-blue-600 font-mono text-sm">{{ student.admissionNumber }}</span>
        </div>
        <div>
          <span class="text-slate-400 block uppercase font-semibold">Class Section</span>
          <span class="font-bold text-slate-900">{{ student.class }} (Arm {{ student.arm }})</span>
        </div>
        <div>
          <span class="text-slate-400 block uppercase font-semibold">Academic Term</span>
          <span class="font-bold text-slate-900">{{ term.name }} • {{ term.session }}</span>
        </div>
      </div>

      <!-- Subject Performance Table -->
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse text-xs border border-slate-300">
          <thead>
            <tr class="bg-slate-900 text-white font-bold uppercase text-[10px] tracking-wider">
              <th class="py-2.5 px-3 border border-slate-700">Subject</th>
              <th class="py-2.5 px-3 border border-slate-700 text-center">CA (30%)</th>
              <th class="py-2.5 px-3 border border-slate-700 text-center">Exam (70%)</th>
              <th class="py-2.5 px-3 border border-slate-700 text-center">Total (100%)</th>
              <th class="py-2.5 px-3 border border-slate-700 text-center">Grade</th>
              <th class="py-2.5 px-3 border border-slate-700 text-center">Pos</th>
              <th class="py-2.5 px-3 border border-slate-700">Remark</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200 text-slate-800 font-medium">
            <tr v-for="sub in subjectResults" :key="sub.subjectName" class="even:bg-slate-50">
              <td class="py-2.5 px-3 border border-slate-300 font-bold">{{ sub.subjectName }}</td>
              <td class="py-2.5 px-3 border border-slate-300 text-center text-blue-600 font-mono">{{ sub.caScore }}</td>
              <td class="py-2.5 px-3 border border-slate-300 text-center text-indigo-600 font-mono">{{ sub.examScore }}</td>
              <td class="py-2.5 px-3 border border-slate-300 text-center font-bold text-slate-900 font-mono">{{ sub.totalScore }}%</td>
              <td class="py-2.5 px-3 border border-slate-300 text-center font-black">{{ sub.grade }}</td>
              <td class="py-2.5 px-3 border border-slate-300 text-center text-slate-500">#{{ sub.position }}</td>
              <td class="py-2.5 px-3 border border-slate-300 text-[11px]">{{ sub.remark }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Academic Summary & Cognitive Profile -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
        <!-- Academic Aggregate -->
        <div class="p-4 rounded-xl border border-slate-300 space-y-2 text-xs">
          <h3 class="font-bold text-slate-900 uppercase text-[11px] border-b pb-1">Academic Summary</h3>
          <div class="flex justify-between py-1 border-b border-slate-100">
            <span class="text-slate-500">Cumulative Aggregate Marks:</span>
            <span class="font-bold text-slate-900">{{ summary.totalAggregate }}</span>
          </div>
          <div class="flex justify-between py-1">
            <span class="text-slate-500">Term Average Percentage:</span>
            <span class="font-black text-blue-600 text-sm">{{ summary.averagePercentage }}%</span>
          </div>
        </div>

        <!-- Cognitive Fluency Profile -->
        <div class="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2 text-xs">
          <h3 class="font-bold text-indigo-900 uppercase text-[11px] border-b border-indigo-200 pb-1">Cognitive Fluency Assessment (TCFA)</h3>
          <div v-if="summary.cognitiveFluency" class="space-y-1.5">
            <div class="flex justify-between">
              <span class="text-indigo-800">Fluency Classification:</span>
              <span class="font-bold text-indigo-900 uppercase">{{ summary.cognitiveFluency.fluencyLevel }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-indigo-800">Mean Accuracy:</span>
              <span class="font-bold text-slate-900">{{ summary.cognitiveFluency.accuracy }}%</span>
            </div>
            <div class="flex justify-between">
              <span class="text-indigo-800">Average Response Latency:</span>
              <span class="font-bold text-slate-900">{{ summary.cognitiveFluency.speedSeconds }}s</span>
            </div>
          </div>
          <div v-else class="text-slate-400 italic py-2">
            No timed assessments recorded for this period.
          </div>
        </div>
      </div>

      <!-- Signatures Block -->
      <div class="pt-8 border-t border-slate-300 grid grid-cols-2 gap-12 text-center text-xs">
        <div class="space-y-6">
          <div class="h-10 border-b border-slate-400"></div>
          <span class="font-bold text-slate-700 block">Form Teacher's Signature & Date</span>
        </div>

        <div class="space-y-6">
          <div class="h-10 border-b border-slate-400"></div>
          <span class="font-bold text-slate-700 block">Principal / Head of School Signature & Stamp</span>
        </div>
      </div>
    </div>
  </div>
</template>
