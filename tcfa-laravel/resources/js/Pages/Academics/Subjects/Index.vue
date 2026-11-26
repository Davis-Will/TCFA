<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, router, useForm } from '@inertiajs/vue3';
import { ref, computed } from 'vue';

interface TeacherAssignmentData {
  id: string;
  isActive: boolean;
  teacher: {
    id: string;
    firstName: string;
    lastName: string;
    name: string;
    email: string;
  } | null;
  class: {
    id: string;
    name: string;
  } | null;
  arm: {
    id: string;
    name: string;
  } | null;
}

interface SubjectData {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  class: {
    id: string;
    name: string;
    levelOrder: number;
  } | null;
  examsCount: number;
  teacherAssignments: TeacherAssignmentData[];
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

interface ArmOption {
  id: string;
  name: string;
}

interface ClassOption {
  id: string;
  name: string;
  levelOrder: number;
  arms: ArmOption[];
}

interface TeacherOption {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
}

const props = defineProps<{
  subjects: SubjectData[];
  schools: SchoolOption[];
  classes: ClassOption[];
  teachers: TeacherOption[];
  filters: {
    school_id: string;
    class_id: string;
    search: string;
  };
}>();

const selectedSchoolId = ref(props.filters.school_id || props.schools[0]?.id || '');
const selectedClassId = ref(props.filters.class_id || '');
const search = ref(props.filters.search || '');
const expandedSubjectIds = ref<Record<string, boolean>>({});

// Track open state of teacher allocation accordions
const toggleAllocations = (subjectId: string) => {
  expandedSubjectIds.value[subjectId] = !expandedSubjectIds.value[subjectId];
};

const applyFilters = () => {
  router.get(
    '/academics/subjects',
    {
      school_id: selectedSchoolId.value,
      class_id: selectedClassId.value || undefined,
      search: search.value.trim() || undefined,
    },
    { preserveState: true, replace: true }
  );
};

const onSchoolChange = () => {
  selectedClassId.value = '';
  applyFilters();
};

// ==================== MODALS STATE ====================
const showNewSubjectModal = ref(false);
const showEditSubjectModal = ref(false);
const showDeleteSubjectModal = ref(false);
const subjectToEdit = ref<SubjectData | null>(null);
const subjectToDelete = ref<SubjectData | null>(null);

// ==================== FORMS ====================
const newSubjectForm = useForm({
  school_id: props.filters.school_id || '',
  class_id: props.classes[0]?.id || '',
  name: '',
  description: '',
  teacher_id: '',
});

const editSubjectForm = useForm({
  name: '',
  class_id: '',
  description: '',
  is_active: true,
});

// Inline assign teacher forms tracked per subject
const assignTeacherForms = ref<Record<string, { teacher_id: string; class_id: string; arm_id: string; submitting: boolean }>>({});

const getAssignForm = (sub: SubjectData) => {
  if (!assignTeacherForms.value[sub.id]) {
    assignTeacherForms.value[sub.id] = {
      teacher_id: '',
      class_id: sub.class?.id || props.classes[0]?.id || '',
      arm_id: '',
      submitting: false,
    };
  }
  return assignTeacherForms.value[sub.id];
};

// ==================== ACTIONS ====================
const openNewSubjectModal = () => {
  newSubjectForm.school_id = selectedSchoolId.value;
  newSubjectForm.class_id = selectedClassId.value || props.classes[0]?.id || '';
  newSubjectForm.name = '';
  newSubjectForm.description = '';
  newSubjectForm.teacher_id = '';
  showNewSubjectModal.value = true;
};

const submitCreateSubject = () => {
  newSubjectForm.post('/academics/subjects', {
    onSuccess: () => {
      showNewSubjectModal.value = false;
      newSubjectForm.reset();
    },
  });
};

const openEditSubjectModal = (sub: SubjectData) => {
  subjectToEdit.value = sub;
  editSubjectForm.name = sub.name;
  editSubjectForm.class_id = sub.class?.id || '';
  editSubjectForm.description = sub.description ?? '';
  editSubjectForm.is_active = sub.isActive;
  showEditSubjectModal.value = true;
};

const submitUpdateSubject = () => {
  if (!subjectToEdit.value) return;
  editSubjectForm.patch(`/academics/subjects/${subjectToEdit.value.id}`, {
    onSuccess: () => {
      showEditSubjectModal.value = false;
      subjectToEdit.value = null;
    },
  });
};

const confirmDeleteSubject = (sub: SubjectData) => {
  subjectToDelete.value = sub;
  showDeleteSubjectModal.value = true;
};

const submitDeleteSubject = () => {
  if (!subjectToDelete.value) return;
  router.delete(`/academics/subjects/${subjectToDelete.value.id}`, {
    onSuccess: () => {
      showDeleteSubjectModal.value = false;
      subjectToDelete.value = null;
    },
  });
};

const toggleActive = (sub: SubjectData) => {
  router.post(`/academics/subjects/${sub.id}/toggle-active`, {}, { preserveScroll: true });
};

const submitAssignTeacher = (sub: SubjectData) => {
  const form = getAssignForm(sub);
  if (!form.teacher_id || !form.class_id) return;

  form.submitting = true;
  router.post(
    `/academics/subjects/${sub.id}/assign-teacher`,
    {
      teacher_id: form.teacher_id,
      class_id: form.class_id,
      arm_id: form.arm_id || null,
    },
    {
      preserveScroll: true,
      onFinish: () => {
        form.submitting = false;
        form.teacher_id = '';
      },
    }
  );
};

const unassignTeacher = (assignmentId: string) => {
  router.delete(`/academics/subjects/assignments/${assignmentId}`, {
    preserveScroll: true,
  });
};

// Selected class's arms for the assignment dropdown
const getArmsForClass = (classId: string) => {
  const cls = props.classes.find((c) => c.id === classId);
  return cls ? cls.arms : [];
};
</script>

<template>
  <Head title="Subject Directory & Curriculum Allocations - EduSphere" />

  <AppLayout>
    <div class="space-y-6 max-w-7xl mx-auto">
      <!-- Executive Hero Banner -->
      <div class="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div class="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl"></div>
        <div class="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div class="space-y-2 max-w-2xl">
            <div class="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
              <span class="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
              ACADEMIC SUBJECT MANAGEMENT ENGINE
            </div>
            <h1 class="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Subject Directory &amp; Allocations
            </h1>
            <p class="text-sm font-medium text-slate-300 leading-relaxed">
              Class-scoped subjects, curriculum organization, question bank mapping, and specialist teacher allocations.
            </p>
          </div>

          <button
            @click="openNewSubjectModal"
            class="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 text-white px-5 py-3 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer self-start md:self-auto"
          >
            <span>+</span> New Subject
          </button>
        </div>
      </div>

      <!-- Filter Controls Card -->
      <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 class="text-xl font-black text-slate-900">Subject Directory</h2>
            <p class="text-xs text-slate-500 mt-0.5">Filter subjects by school and class to view curriculum items.</p>
          </div>

          <!-- Filter Controls -->
          <div class="flex flex-wrap items-center gap-3">
            <!-- School Selector (SuperAdmin) -->
            <div v-if="schools.length > 0" class="min-w-[220px]">
              <select
                v-model="selectedSchoolId"
                @change="onSchoolChange"
                class="w-full bg-slate-50 text-slate-800 font-bold text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option v-for="sch in schools" :key="sch.id" :value="sch.id">
                  {{ sch.name }} ({{ sch.code }})
                </option>
              </select>
            </div>

            <!-- Class Filter -->
            <div class="min-w-[160px]">
              <select
                v-model="selectedClassId"
                @change="applyFilters"
                class="w-full bg-slate-50 text-slate-800 font-bold text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="">All Classes</option>
                <option v-for="c in classes" :key="c.id" :value="c.id">
                  {{ c.name }}
                </option>
              </select>
            </div>

            <!-- Search input -->
            <div class="relative min-w-[200px]">
              <input
                v-model="search"
                @keyup.enter="applyFilters"
                type="text"
                placeholder="Search subject..."
                class="w-full bg-slate-50 text-slate-800 text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <button
              @click="applyFilters"
              class="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
            >
              Filter
            </button>
          </div>
        </div>

        <!-- Subjects List -->
        <div v-if="subjects.length === 0" class="py-16 text-center rounded-2xl border-2 border-dashed border-slate-200">
          <span class="text-4xl block mb-2">📚</span>
          <p class="text-sm font-bold text-slate-700">No curriculum subjects found</p>
          <p class="text-xs text-slate-400 mt-1">Adjust your school/class filters or click "+ New Subject" to register curriculum items.</p>
        </div>

        <div v-else class="space-y-3 pt-2">
          <div
            v-for="sub in subjects"
            :key="sub.id"
            class="rounded-2xl border transition bg-white shadow-xs p-5"
            :class="sub.isActive ? 'border-slate-200 hover:border-slate-300' : 'border-rose-200 bg-rose-50/10'"
          >
            <!-- Subject Header Row -->
            <div class="flex flex-wrap items-center justify-between gap-4">
              <!-- Left: Name & Badges -->
              <div
                @click="toggleAllocations(sub.id)"
                class="min-w-0 flex-1 space-y-1 cursor-pointer group"
              >
                <div class="flex items-center gap-2.5">
                  <h3 class="text-lg font-black tracking-tight text-slate-900 group-hover:text-indigo-600 transition-colors">
                    {{ sub.name }}
                  </h3>
                  <span
                    v-if="sub.class"
                    class="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700 border border-indigo-200"
                  >
                    {{ sub.class.name }}
                  </span>
                  <span
                    v-if="!sub.isActive"
                    class="rounded-md bg-rose-100 text-rose-700 text-[10px] font-black px-2 py-0.5 uppercase"
                  >
                    Inactive
                  </span>
                </div>
                <p class="text-xs text-slate-500">
                  <span v-if="sub.description">{{ sub.description }}</span>
                  <span v-else class="italic text-slate-400">No subject description provided</span>
                </p>
              </div>

              <!-- Right: Count & Actions -->
              <div class="flex items-center gap-3 shrink-0">
                <span class="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                  {{ sub.examsCount }} exam{{ sub.examsCount === 1 ? '' : 's' }}
                </span>

                <button
                  @click="toggleAllocations(sub.id)"
                  class="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>{{ expandedSubjectIds[sub.id] ? 'Hide Allocations ▴' : 'Show Allocations ▾' }}</span>
                </button>

                <button
                  @click="openEditSubjectModal(sub)"
                  class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Edit
                </button>

                <button
                  @click="toggleActive(sub)"
                  class="px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border"
                  :class="sub.isActive ? 'border-rose-200 text-rose-600 hover:bg-rose-50' : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'"
                >
                  {{ sub.isActive ? 'Deactivate' : 'Activate' }}
                </button>

                <button
                  @click="confirmDeleteSubject(sub)"
                  class="px-2.5 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold rounded-lg transition cursor-pointer"
                  title="Delete Subject"
                >
                  🗑️
                </button>
              </div>
            </div>

            <!-- Expanded Teacher Allocations Section -->
            <div v-if="expandedSubjectIds[sub.id]" class="mt-4 pt-4 border-t border-slate-100">
              <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                <!-- Section Header -->
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2">
                    <span class="text-base">👨‍🏫</span>
                    <h4 class="text-xs font-black uppercase tracking-wider text-slate-800">
                      Teacher Allocations ({{ sub.teacherAssignments.length }})
                    </h4>
                  </div>
                  <span class="rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-bold text-indigo-700 border border-indigo-200">
                    {{ sub.name }} · {{ sub.class?.name ?? 'General' }}
                  </span>
                </div>

                <!-- Teacher Allocations List -->
                <div v-if="sub.teacherAssignments.length === 0" class="rounded-xl border border-dashed border-slate-300 p-4 text-center">
                  <p class="text-xs font-semibold text-slate-500">
                    No teachers assigned to teach {{ sub.name }} in {{ sub.class?.name ?? 'this class' }} yet.
                  </p>
                </div>

                <div v-else class="space-y-2">
                  <div
                    v-for="assignment in sub.teacherAssignments"
                    :key="assignment.id"
                    class="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-black text-xs text-indigo-700 border border-indigo-200 uppercase">
                        {{ assignment.teacher?.firstName?.[0] ?? 'T' }}{{ assignment.teacher?.lastName?.[0] ?? 'C' }}
                      </div>
                      <div class="min-w-0">
                        <p class="text-sm font-black text-slate-900 truncate">
                          {{ assignment.teacher?.name ?? 'Assigned Faculty' }}
                        </p>
                        <div class="flex items-center gap-2 mt-0.5 text-xs">
                          <span class="rounded bg-slate-100 px-2 py-0.5 font-bold text-slate-700 font-mono text-[11px]">
                            {{ assignment.class?.name ?? sub.class?.name }}
                            {{ assignment.arm ? `· Arm ${assignment.arm.name}` : '' }}
                          </span>
                          <span class="font-bold text-emerald-600 text-[11px]">
                            ● Active
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      @click="unassignTeacher(assignment.id)"
                      class="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <!-- Assign Teacher Box -->
                <div class="rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 p-4 space-y-3">
                  <p class="text-xs font-black uppercase tracking-wider text-indigo-900">
                    + Assign Teacher to {{ sub.name }}
                  </p>
                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label class="block text-[11px] font-bold text-slate-700 uppercase mb-1">Teacher</label>
                      <select
                        v-model="getAssignForm(sub).teacher_id"
                        class="w-full bg-white text-xs font-bold px-3 py-2 border border-slate-300 rounded-xl"
                      >
                        <option value="">-- Select Teacher --</option>
                        <option v-for="t in teachers" :key="t.id" :value="t.id">
                          {{ t.name }} ({{ t.email }})
                        </option>
                      </select>
                    </div>

                    <div>
                      <label class="block text-[11px] font-bold text-slate-700 uppercase mb-1">Class Scope</label>
                      <select
                        v-model="getAssignForm(sub).class_id"
                        class="w-full bg-white text-xs font-bold px-3 py-2 border border-slate-300 rounded-xl"
                      >
                        <option v-for="c in classes" :key="c.id" :value="c.id">
                          {{ c.name }}
                        </option>
                      </select>
                    </div>

                    <div>
                      <button
                        @click="submitAssignTeacher(sub)"
                        :disabled="!getAssignForm(sub).teacher_id || !getAssignForm(sub).class_id || getAssignForm(sub).submitting"
                        class="w-full py-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-300 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
                      >
                        {{ getAssignForm(sub).submitting ? 'Assigning...' : 'Assign Teacher' }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== MODAL: NEW SUBJECT ==================== -->
      <div v-if="showNewSubjectModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-extrabold text-slate-900">Add New Subject</h3>
            <button @click="showNewSubjectModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitCreateSubject" class="space-y-4 mt-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Class Level</label>
              <select v-model="newSubjectForm.class_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white" required>
                <option value="">Select class level</option>
                <option v-for="c in classes" :key="c.id" :value="c.id">
                  {{ c.name }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Subject Name</label>
              <input v-model="newSubjectForm.name" type="text" placeholder="e.g. Basic Science, Mathematics" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Assign Initial Specialist Teacher (Optional)</label>
              <select v-model="newSubjectForm.teacher_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                <option value="">-- No initial teacher --</option>
                <option v-for="t in teachers" :key="t.id" :value="t.id">
                  {{ t.name }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Description (Optional)</label>
              <textarea v-model="newSubjectForm.description" rows="2" placeholder="e.g. Junior secondary basic sciences & fundamentals" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"></textarea>
            </div>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showNewSubjectModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="newSubjectForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                Create Subject
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- ==================== MODAL: EDIT SUBJECT ==================== -->
      <div v-if="showEditSubjectModal && subjectToEdit" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-extrabold text-slate-900">Edit Subject · {{ subjectToEdit.name }}</h3>
            <button @click="showEditSubjectModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitUpdateSubject" class="space-y-4 mt-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Subject Name</label>
              <input v-model="editSubjectForm.name" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Class Level</label>
              <select v-model="editSubjectForm.class_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white" required>
                <option v-for="c in classes" :key="c.id" :value="c.id">
                  {{ c.name }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Description</label>
              <textarea v-model="editSubjectForm.description" rows="2" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"></textarea>
            </div>

            <label class="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-2">
              <input v-model="editSubjectForm.is_active" type="checkbox" class="w-4 h-4 text-blue-600 rounded" />
              <span class="font-semibold">Active Curriculum Subject</span>
            </label>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showEditSubjectModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="editSubjectForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- ==================== MODAL: DELETE SUBJECT CONFIRMATION ==================== -->
      <div v-if="showDeleteSubjectModal && subjectToDelete" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-3xl">⚠️</span>
            <div>
              <h3 class="text-lg font-black text-rose-600">Delete Subject</h3>
              <p class="text-xs text-slate-500">Permanent Action</p>
            </div>
          </div>
          <p class="text-sm text-slate-700 leading-relaxed mb-4">
            Are you sure you want to delete <strong class="text-slate-900">"{{ subjectToDelete.name }}"</strong> for {{ subjectToDelete.class?.name }}?
            This will remove all teacher allocations, exam links, and question bank associations for this subject.
          </p>
          <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button @click="showDeleteSubjectModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
            <button @click="submitDeleteSubject" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
              Yes, Delete Subject
            </button>
          </div>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
