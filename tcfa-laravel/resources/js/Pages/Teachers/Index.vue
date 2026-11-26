<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, useForm } from '@inertiajs/vue3';
import { ref } from 'vue';

interface TeacherItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  roleCode: string;
  status: string;
  formTeacherClasses: string[];
  classTeacherArms: string[];
  subjectAssignments: string[];
  createdAt: string;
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

interface SubjectItem {
  id: string;
  name: string;
  class_id: string;
}

const props = defineProps<{
  teachers: {
    data: TeacherItem[];
    links: any[];
  };
  classes: ClassItem[];
  subjects: SubjectItem[];
}>();

const showCreateModal = ref(false);
const showFormTeacherModal = ref(false);
const showSubjectModal = ref(false);
const selectedTeacherId = ref('');

const teacherForm = useForm({
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  role_code: 'TEACHER',
  password: 'Password@123',
});

const formTeacherForm = useForm({
  teacher_id: '',
  class_id: '',
  arm_id: '',
});

const subjectForm = useForm({
  teacher_id: '',
  subject_id: '',
  class_id: '',
  arm_id: '',
});

const submitTeacher = () => {
  teacherForm.post('/teachers', {
    onSuccess: () => {
      showCreateModal.value = false;
      teacherForm.reset();
    },
  });
};

const openFormTeacherModal = (teacherId: string) => {
  selectedTeacherId.value = teacherId;
  formTeacherForm.teacher_id = teacherId;
  showFormTeacherModal.value = true;
};

const openSubjectModal = (teacherId: string) => {
  selectedTeacherId.value = teacherId;
  subjectForm.teacher_id = teacherId;
  showSubjectModal.value = true;
};

const submitFormTeacher = () => {
  formTeacherForm.post('/teachers/assign-form-teacher', {
    onSuccess: () => {
      showFormTeacherModal.value = false;
      formTeacherForm.reset();
    },
  });
};

const submitSubject = () => {
  subjectForm.post('/teachers/assign-subject', {
    onSuccess: () => {
      showSubjectModal.value = false;
      subjectForm.reset();
    },
  });
};
</script>

<template>
  <Head title="Staff Directory & Form Teachers - EduSphere" />

  <AppLayout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">Staff Directory & Form Teachers</h1>
          <p class="text-sm text-slate-500">Manage educators, allocate Form Teachers to classrooms, and assign subject specialists.</p>
        </div>
        <div class="flex items-center gap-3">
          <button
            @click="showCreateModal = true"
            class="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-500/20 transition flex items-center gap-1.5 cursor-pointer"
          >
            <span>+</span> Onboard Educator
          </button>
        </div>
      </div>

      <!-- Teachers Roster Table Card -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm text-slate-600">
            <thead class="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-400 uppercase tracking-wider">
              <tr>
                <th class="px-6 py-4">Educator Profile</th>
                <th class="px-6 py-4">Primary Role</th>
                <th class="px-6 py-4">Form Teacher Of</th>
                <th class="px-6 py-4">Subject Allocations</th>
                <th class="px-6 py-4 text-center">Status</th>
                <th class="px-6 py-4 text-right">Assign Roles</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="teacher in teachers.data" :key="teacher.id" class="hover:bg-slate-50/70 transition">
                <td class="px-6 py-4">
                  <div class="font-bold text-slate-900">{{ teacher.name }}</div>
                  <div class="text-xs text-slate-500">{{ teacher.email }} • {{ teacher.phone }}</div>
                </td>
                <td class="px-6 py-4">
                  <span
                    :class="teacher.roleCode === 'FORM_TEACHER' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-blue-50 text-blue-700 border-blue-200'"
                    class="px-2.5 py-1 rounded-md text-xs font-bold border"
                  >
                    {{ teacher.role }}
                  </span>
                </td>
                <td class="px-6 py-4 text-xs">
                  <div v-if="teacher.formTeacherClasses.length || teacher.classTeacherArms.length" class="space-y-1">
                    <span v-for="c in teacher.formTeacherClasses" :key="c" class="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold mr-1">
                      {{ c }} (Class Lead)
                    </span>
                    <span v-for="a in teacher.classTeacherArms" :key="a" class="inline-block px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold mr-1">
                      {{ a }}
                    </span>
                  </div>
                  <span v-else class="text-slate-400 italic">None assigned</span>
                </td>
                <td class="px-6 py-4 text-xs">
                  <div v-if="teacher.subjectAssignments.length" class="flex flex-wrap gap-1">
                    <span v-for="s in teacher.subjectAssignments" :key="s" class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                      {{ s }}
                    </span>
                  </div>
                  <span v-else class="text-slate-400 italic">Unallocated</span>
                </td>
                <td class="px-6 py-4 text-center">
                  <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    ● {{ teacher.status }}
                  </span>
                </td>
                <td class="px-6 py-4 text-right">
                  <div class="flex items-center justify-end gap-2">
                    <button
                      @click="openFormTeacherModal(teacher.id)"
                      class="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-lg border border-indigo-200 transition cursor-pointer"
                    >
                      + Form Teacher
                    </button>
                    <button
                      @click="openSubjectModal(teacher.id)"
                      class="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-lg border border-emerald-200 transition cursor-pointer"
                    >
                      + Subject
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Onboard Teacher Modal -->
      <div v-if="showCreateModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-base font-extrabold text-slate-900">Onboard New Educator</h3>
            <button @click="showCreateModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitTeacher" class="space-y-4 mt-4 text-xs">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">First Name</label>
                <input v-model="teacherForm.first_name" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl" required />
              </div>
              <div>
                <label class="block font-bold text-slate-700 uppercase mb-1">Last Name</label>
                <input v-model="teacherForm.last_name" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl" required />
              </div>
            </div>

            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Official Academic Email</label>
              <input v-model="teacherForm.email" type="email" placeholder="teacher@spip.local" class="w-full px-3 py-2 border border-slate-300 rounded-xl" required />
            </div>

            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Phone</label>
              <input v-model="teacherForm.phone" type="text" placeholder="+234 800 000 0000" class="w-full px-3 py-2 border border-slate-300 rounded-xl" />
            </div>

            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Initial Role</label>
              <select v-model="teacherForm.role_code" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                <option value="TEACHER">Subject Teacher / Specialist</option>
                <option value="FORM_TEACHER">Form Teacher (Class Lead)</option>
              </select>
            </div>

            <div class="flex justify-end gap-2 pt-4 border-t border-slate-100">
              <button type="button" @click="showCreateModal = false" class="px-4 py-2 font-bold text-slate-500 cursor-pointer">Cancel</button>
              <button type="submit" :disabled="teacherForm.processing" class="px-4 py-2 bg-blue-600 text-white font-bold rounded-xl shadow-md cursor-pointer">
                Register Educator
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Assign Form Teacher Modal -->
      <div v-if="showFormTeacherModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-base font-extrabold text-slate-900">Assign as Form Teacher</h3>
            <button @click="showFormTeacherModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitFormTeacher" class="space-y-4 mt-4 text-xs">
            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Target Class</label>
              <select v-model="formTeacherForm.class_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white" required>
                <option value="" disabled>Select Class</option>
                <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>

            <div v-if="formTeacherForm.class_id">
              <label class="block font-bold text-slate-700 uppercase mb-1">Specific Class Arm (Optional)</label>
              <select v-model="formTeacherForm.arm_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white">
                <option value="">Whole Class Level</option>
                <option v-for="a in classes.find(c => c.id === formTeacherForm.class_id)?.arms" :key="a.id" :value="a.id">
                  Arm: {{ a.name }}
                </option>
              </select>
            </div>

            <p class="text-[11px] text-slate-500 italic">
              Form Teachers have responsibility for class attendance, terminal remarks, and 15 behavioral trait evaluations on report cards.
            </p>

            <div class="flex justify-end gap-2 pt-4 border-t border-slate-100">
              <button type="button" @click="showFormTeacherModal = false" class="px-4 py-2 font-bold text-slate-500 cursor-pointer">Cancel</button>
              <button type="submit" :disabled="formTeacherForm.processing" class="px-4 py-2 bg-indigo-600 text-white font-bold rounded-xl shadow-md cursor-pointer">
                Assign Form Teacher
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Assign Subject Modal -->
      <div v-if="showSubjectModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-base font-extrabold text-slate-900">Allocate Subject Specialist</h3>
            <button @click="showSubjectModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitSubject" class="space-y-4 mt-4 text-xs">
            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Target Class</label>
              <select v-model="subjectForm.class_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white" required>
                <option value="" disabled>Select Class</option>
                <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>

            <div>
              <label class="block font-bold text-slate-700 uppercase mb-1">Subject</label>
              <select v-model="subjectForm.subject_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white" required>
                <option value="" disabled>Select Subject</option>
                <option v-for="s in subjects.filter(s => !subjectForm.class_id || s.class_id === subjectForm.class_id)" :key="s.id" :value="s.id">
                  {{ s.name }}
                </option>
              </select>
            </div>

            <div class="flex justify-end gap-2 pt-4 border-t border-slate-100">
              <button type="button" @click="showSubjectModal = false" class="px-4 py-2 font-bold text-slate-500 cursor-pointer">Cancel</button>
              <button type="submit" :disabled="subjectForm.processing" class="px-4 py-2 bg-emerald-600 text-white font-bold rounded-xl shadow-md cursor-pointer">
                Allocate Subject
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
