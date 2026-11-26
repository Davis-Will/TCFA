<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, Link, useForm, router } from '@inertiajs/vue3';
import { ref, watch } from 'vue';

interface StudentItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  admissionNumber: string;
  gender: string;
  phone: string;
  class: string;
  classId: string;
  arm: string;
  status: string;
  enrolledAt: string;
}

interface ClassArmItem {
  id: string;
  name: string;
}

interface ClassItem {
  id: string;
  name: string;
  arms: ClassArmItem[];
}

const props = defineProps<{
  students: {
    data: StudentItem[];
    links: any[];
  };
  classes: ClassItem[];
  filters: {
    class_id?: string;
    search?: string;
  };
}>();

const showCreateModal = ref(false);
const search = ref(props.filters.search || '');
const selectedClass = ref(props.filters.class_id || '');

const form = useForm({
  first_name: '',
  last_name: '',
  email: '',
  admission_number: '',
  gender: 'MALE',
  phone: '',
  class_id: '',
  arm_id: '',
  password: 'Password@123',
});

const handleFilter = () => {
  router.get('/students', {
    class_id: selectedClass.value || undefined,
    search: search.value || undefined,
  }, {
    preserveState: true,
    replace: true,
  });
};

const submitStudent = () => {
  form.post('/students', {
    onSuccess: () => {
      showCreateModal.value = false;
      form.reset();
    },
  });
};
</script>

<template>
  <Head title="Student Roster & Enrollment - EduSphere" />

  <AppLayout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">Student Directory & Profiles</h1>
          <p class="text-sm text-slate-500">Manage learner enrollments, class arm placements, and generate terminal report cards.</p>
        </div>
        <button
          @click="showCreateModal = true"
          class="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-500/20 transition flex items-center gap-1.5 cursor-pointer"
        >
          <span>+</span> Enroll Student
        </button>
      </div>

      <!-- Filters & Search Bar -->
      <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div class="flex flex-1 items-center gap-3 w-full">
          <input
            v-model="search"
            @keyup.enter="handleFilter"
            type="text"
            placeholder="Search by name, admission number, or email..."
            class="px-4 py-2 border border-slate-300 rounded-xl text-xs w-full max-w-sm focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
          />
          <select
            v-model="selectedClass"
            @change="handleFilter"
            class="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
          >
            <option value="">All Classes</option>
            <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <button @click="handleFilter" class="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer">
            Filter
          </button>
        </div>
      </div>

      <!-- Students Table Card -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm text-slate-600">
            <thead class="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-400 uppercase tracking-wider">
              <tr>
                <th class="px-6 py-4">Student Profile</th>
                <th class="px-6 py-4">Admission No.</th>
                <th class="px-6 py-4">Gender</th>
                <th class="px-6 py-4">Class & Arm</th>
                <th class="px-6 py-4 text-center">Status</th>
                <th class="px-6 py-4 text-right">Academic Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="student in students.data" :key="student.id" class="hover:bg-slate-50/70 transition">
                <td class="px-6 py-4">
                  <div class="font-bold text-slate-900">{{ student.name }}</div>
                  <div class="text-xs text-slate-500">{{ student.email }} • {{ student.phone }}</div>
                </td>
                <td class="px-6 py-4 font-mono text-xs font-bold text-slate-800">
                  <span class="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                    {{ student.admissionNumber }}
                  </span>
                </td>
                <td class="px-6 py-4 text-xs font-medium capitalize text-slate-700">
                  {{ student.gender.toLowerCase() }}
                </td>
                <td class="px-6 py-4 text-xs font-semibold text-slate-800">
                  {{ student.class }} <span class="text-slate-400 font-normal">({{ student.arm }})</span>
                </td>
                <td class="px-6 py-4 text-center">
                  <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    ● {{ student.status }}
                  </span>
                </td>
                <td class="px-6 py-4 text-right">
                  <Link
                    :href="`/reports/students/${student.userId}/terminal-report`"
                    class="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-lg border border-blue-200 transition inline-flex items-center gap-1"
                  >
                    📄 Terminal Report Card →
                  </Link>
                </td>
              </tr>
              <tr v-if="students.data.length === 0">
                <td colspan="6" class="px-6 py-12 text-center text-slate-400 text-sm">
                  No students found for the selected filter.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Enroll Student Modal -->
      <div v-if="showCreateModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        <div class="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-base font-extrabold text-slate-900">Enroll New Student</h3>
            <button @click="showCreateModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitStudent" class="space-y-4 mt-4 text-xs">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">First Name</label>
                <input v-model="form.first_name" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl" required />
              </div>
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">Last Name</label>
                <input v-model="form.last_name" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl" required />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">Admission Number</label>
                <input v-model="form.admission_number" type="text" placeholder="e.g. HA/2026/042" class="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono" required />
              </div>
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">Gender</label>
                <select v-model="form.gender" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">Student Email</label>
                <input v-model="form.email" type="email" placeholder="student@spip.local" class="w-full px-3 py-2 border border-slate-300 rounded-xl" required />
              </div>
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">Parent / Contact Phone</label>
                <input v-model="form.phone" type="text" placeholder="+234 800 000 0000" class="w-full px-3 py-2 border border-slate-300 rounded-xl" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">Class</label>
                <select v-model="form.class_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white" required>
                  <option value="" disabled>Select Class</option>
                  <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </div>
              <div v-if="form.class_id">
                <label class="block font-bold text-slate-700 uppercase mb-1">Class Arm</label>
                <select v-model="form.arm_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                  <option value="">Main Class</option>
                  <option v-for="a in classes.find(c => c.id === form.class_id)?.arms" :key="a.id" :value="a.id">
                    Arm: {{ a.name }}
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Initial Password</label>
              <input v-model="form.password" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl font-mono" required />
            </div>

            <div class="flex justify-end gap-2 pt-4 border-t border-slate-100">
              <button type="button" @click="showCreateModal = false" class="px-4 py-2 font-bold text-slate-500 cursor-pointer">Cancel</button>
              <button type="submit" :disabled="form.processing" class="px-5 py-2 bg-blue-600 text-white font-bold rounded-xl shadow-md cursor-pointer">
                Enroll Student
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
