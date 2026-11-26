<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import { ref, watch } from 'vue';

interface TermData {
  id: string;
  name: string;
  sequence: number;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  status: string;
}

interface SessionData {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  status: string;
  terms: TermData[];
}

interface ClassArmData {
  id: string;
  name: string;
  classTeacherId?: string | null;
  classTeacher?: string | null;
  isActive: boolean;
}

interface ClassData {
  id: string;
  name: string;
  levelOrder: number;
  description: string | null;
  formTeacherId?: string | null;
  formTeacher?: string | null;
  isActive: boolean;
  arms: ClassArmData[];
}

interface SchoolDetails {
  id: string;
  name: string;
  code: string;
  email: string;
  phone: string | null;
  address: string | null;
  motto: string | null;
  section: string | null;
  logoUrl: string | null;
  isActive: boolean;
  studentsCount: number;
  teachersCount: number;
  classesCount: number;
  examsCount: number;
  sessions: SessionData[];
  classes: ClassData[];
}

interface SchoolBasic {
  id: string;
  name: string;
  code: string;
  email: string;
  phone: string | null;
  address: string | null;
  motto: string | null;
  section: string | null;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

interface TeacherOption {
  id: string;
  name: string;
  email: string;
}

const props = defineProps<{
  schools: SchoolBasic[];
  teachers: TeacherOption[];
  selectedSchool: SchoolDetails | null;
  selectedSchoolId: string | null;
}>();

const activeTab = ref<'sessions' | 'classes' | 'profile' | 'all-schools'>('sessions');
const searchFilter = ref('');
const expandedSessionIds = ref<Record<string, boolean>>({});

// Initialize expanded sessions
const initExpanded = () => {
  if (props.selectedSchool?.sessions) {
    props.selectedSchool.sessions.forEach((s) => {
      if (s.isCurrent) expandedSessionIds.value[s.id] = true;
    });
  }
};
initExpanded();

const toggleTerms = (sessionId: string) => {
  expandedSessionIds.value[sessionId] = !expandedSessionIds.value[sessionId];
};

const selectSchool = (schoolId: string) => {
  router.get('/admin/schools', { school_id: schoolId }, { preserveState: true });
};

// ==================== MODALS STATE ====================
// 1. School Modals
const showProvisionModal = ref(false);
const showEditSchoolModal = ref(false);
const showDeleteSchoolModal = ref(false);
const schoolToDelete = ref<SchoolBasic | SchoolDetails | null>(null);

// 2. Session Modals
const showNewSessionModal = ref(false);
const showEditSessionModal = ref(false);
const showDeleteSessionModal = ref(false);
const sessionToEdit = ref<SessionData | null>(null);
const sessionToDelete = ref<SessionData | null>(null);

// 3. Term Modals
const showNewTermModal = ref(false);
const showEditTermModal = ref(false);
const showDeleteTermModal = ref(false);
const targetSessionId = ref<string | null>(null);
const targetSessionName = ref<string>('');
const termToEdit = ref<TermData | null>(null);
const termToDelete = ref<TermData | null>(null);

// 4. Class Modals
const showNewClassModal = ref(false);
const showEditClassModal = ref(false);
const showDeleteClassModal = ref(false);
const classToEdit = ref<ClassData | null>(null);
const classToDelete = ref<ClassData | null>(null);

// 5. Arm Modals
const showNewArmModal = ref(false);
const showEditArmModal = ref(false);
const showDeleteArmModal = ref(false);
const targetClassId = ref<string | null>(null);
const targetClassName = ref<string>('');
const armToEdit = ref<ClassArmData | null>(null);
const armToDelete = ref<ClassArmData | null>(null);

// ==================== FORMS ====================
const provisionForm = useForm({
  name: '',
  code: '',
  email: '',
  phone: '',
  address: '',
  motto: '',
  section: '',
  logo_url: '',
  admin_first_name: '',
  admin_last_name: '',
  admin_email: '',
  admin_password: 'Password@123',
});

const editSchoolForm = useForm({
  name: '',
  code: '',
  email: '',
  phone: '',
  address: '',
  motto: '',
  section: '',
  logo_url: '',
});

const sessionForm = useForm({
  name: '',
  start_date: '',
  end_date: '',
  is_current: false,
});

const termForm = useForm({
  name: '',
  start_date: '',
  end_date: '',
  is_current: false,
});

const classForm = useForm({
  name: '',
  level_order: 1,
  description: '',
  form_teacher_id: '',
  is_active: true,
});

const armForm = useForm({
  name: '',
  class_teacher_id: '',
  is_active: true,
});

const profileForm = useForm({
  name: props.selectedSchool?.name ?? '',
  code: props.selectedSchool?.code ?? '',
  section: props.selectedSchool?.section ?? '',
  motto: props.selectedSchool?.motto ?? '',
  phone: props.selectedSchool?.phone ?? '',
  email: props.selectedSchool?.email ?? '',
  address: props.selectedSchool?.address ?? '',
  logo_url: props.selectedSchool?.logoUrl ?? '',
});

// Update profileForm when selectedSchool changes
watch(
  () => props.selectedSchool,
  (newVal) => {
    if (newVal) {
      profileForm.name = newVal.name;
      profileForm.code = newVal.code;
      profileForm.section = newVal.section ?? '';
      profileForm.motto = newVal.motto ?? '';
      profileForm.phone = newVal.phone ?? '';
      profileForm.email = newVal.email;
      profileForm.address = newVal.address ?? '';
      profileForm.logo_url = newVal.logoUrl ?? '';
      initExpanded();
    }
  }
);

// ==================== ACTIONS: SCHOOL ====================
const submitProvisionSchool = () => {
  provisionForm.post('/admin/schools', {
    onSuccess: () => {
      showProvisionModal.value = false;
      provisionForm.reset();
    },
  });
};

const openEditSchoolModal = (school: SchoolBasic | SchoolDetails) => {
  editSchoolForm.name = school.name;
  editSchoolForm.code = school.code;
  editSchoolForm.email = school.email;
  editSchoolForm.phone = school.phone ?? '';
  editSchoolForm.address = school.address ?? '';
  editSchoolForm.motto = school.motto ?? '';
  editSchoolForm.section = school.section ?? '';
  editSchoolForm.logo_url = school.logoUrl ?? '';
  showEditSchoolModal.value = true;
};

const submitEditSchool = () => {
  if (!props.selectedSchool) return;
  editSchoolForm.patch(`/admin/schools/${props.selectedSchool.id}`, {
    onSuccess: () => {
      showEditSchoolModal.value = false;
    },
  });
};

const confirmDeleteSchool = (school: SchoolBasic | SchoolDetails) => {
  schoolToDelete.value = school;
  showDeleteSchoolModal.value = true;
};

const submitDeleteSchool = () => {
  if (!schoolToDelete.value) return;
  router.delete(`/admin/schools/${schoolToDelete.value.id}`, {
    onSuccess: () => {
      showDeleteSchoolModal.value = false;
      schoolToDelete.value = null;
    },
  });
};

const submitUpdateProfile = () => {
  if (!props.selectedSchool) return;
  profileForm.patch(`/admin/schools/${props.selectedSchool.id}`, {
    preserveScroll: true,
  });
};

// ==================== ACTIONS: SESSIONS ====================
const openNewSessionModal = () => {
  sessionForm.reset();
  showNewSessionModal.value = true;
};

const submitCreateSession = () => {
  if (!props.selectedSchool) return;
  sessionForm.post(`/admin/schools/${props.selectedSchool.id}/sessions`, {
    onSuccess: () => {
      showNewSessionModal.value = false;
      sessionForm.reset();
    },
  });
};

const openEditSessionModal = (session: SessionData) => {
  sessionToEdit.value = session;
  sessionForm.name = session.name;
  sessionForm.start_date = session.startDate ?? '';
  sessionForm.end_date = session.endDate ?? '';
  sessionForm.is_current = session.isCurrent;
  showEditSessionModal.value = true;
};

const submitUpdateSession = () => {
  if (!props.selectedSchool || !sessionToEdit.value) return;
  sessionForm.patch(`/admin/schools/${props.selectedSchool.id}/sessions/${sessionToEdit.value.id}`, {
    onSuccess: () => {
      showEditSessionModal.value = false;
      sessionToEdit.value = null;
    },
  });
};

const confirmDeleteSession = (session: SessionData) => {
  sessionToDelete.value = session;
  showDeleteSessionModal.value = true;
};

const submitDeleteSession = () => {
  if (!props.selectedSchool || !sessionToDelete.value) return;
  router.delete(`/admin/schools/${props.selectedSchool.id}/sessions/${sessionToDelete.value.id}`, {
    onSuccess: () => {
      showDeleteSessionModal.value = false;
      sessionToDelete.value = null;
    },
  });
};

const activateSession = (sessionId: string) => {
  if (!props.selectedSchool) return;
  router.post(`/admin/schools/${props.selectedSchool.id}/sessions/${sessionId}/activate`);
};

// ==================== ACTIONS: TERMS ====================
const openNewTermModal = (session: SessionData) => {
  targetSessionId.value = session.id;
  targetSessionName.value = session.name;
  termForm.reset();
  showNewTermModal.value = true;
};

const submitCreateTerm = () => {
  if (!props.selectedSchool || !targetSessionId.value) return;
  termForm.post(`/admin/schools/${props.selectedSchool.id}/sessions/${targetSessionId.value}/terms`, {
    onSuccess: () => {
      showNewTermModal.value = false;
      termForm.reset();
    },
  });
};

const openEditTermModal = (term: TermData) => {
  termToEdit.value = term;
  termForm.name = term.name;
  termForm.start_date = term.startDate ?? '';
  termForm.end_date = term.endDate ?? '';
  termForm.is_current = term.isCurrent;
  showEditTermModal.value = true;
};

const submitUpdateTerm = () => {
  if (!props.selectedSchool || !termToEdit.value) return;
  termForm.patch(`/admin/schools/${props.selectedSchool.id}/terms/${termToEdit.value.id}`, {
    onSuccess: () => {
      showEditTermModal.value = false;
      termToEdit.value = null;
    },
  });
};

const confirmDeleteTerm = (term: TermData) => {
  termToDelete.value = term;
  showDeleteTermModal.value = true;
};

const submitDeleteTerm = () => {
  if (!props.selectedSchool || !termToDelete.value) return;
  router.delete(`/admin/schools/${props.selectedSchool.id}/terms/${termToDelete.value.id}`, {
    onSuccess: () => {
      showDeleteTermModal.value = false;
      termToDelete.value = null;
    },
  });
};

const activateTerm = (termId: string) => {
  if (!props.selectedSchool) return;
  router.post(`/admin/schools/${props.selectedSchool.id}/terms/${termId}/activate`);
};

// ==================== ACTIONS: CLASSES ====================
const openNewClassModal = () => {
  classForm.reset();
  classForm.level_order = (props.selectedSchool?.classes.length ?? 0) + 1;
  showNewClassModal.value = true;
};

const submitCreateClass = () => {
  if (!props.selectedSchool) return;
  classForm.post(`/admin/schools/${props.selectedSchool.id}/classes`, {
    onSuccess: () => {
      showNewClassModal.value = false;
      classForm.reset();
    },
  });
};

const openEditClassModal = (cls: ClassData) => {
  classToEdit.value = cls;
  classForm.name = cls.name;
  classForm.level_order = cls.levelOrder;
  classForm.description = cls.description ?? '';
  classForm.form_teacher_id = cls.formTeacherId ?? '';
  classForm.is_active = cls.isActive;
  showEditClassModal.value = true;
};

const submitUpdateClass = () => {
  if (!props.selectedSchool || !classToEdit.value) return;
  classForm.patch(`/admin/schools/${props.selectedSchool.id}/classes/${classToEdit.value.id}`, {
    onSuccess: () => {
      showEditClassModal.value = false;
      classToEdit.value = null;
    },
  });
};

const confirmDeleteClass = (cls: ClassData) => {
  classToDelete.value = cls;
  showDeleteClassModal.value = true;
};

const submitDeleteClass = () => {
  if (!props.selectedSchool || !classToDelete.value) return;
  router.delete(`/admin/schools/${props.selectedSchool.id}/classes/${classToDelete.value.id}`, {
    onSuccess: () => {
      showDeleteClassModal.value = false;
      classToDelete.value = null;
    },
  });
};

// ==================== ACTIONS: CLASS ARMS ====================
const openNewArmModal = (cls: ClassData) => {
  targetClassId.value = cls.id;
  targetClassName.value = cls.name;
  armForm.reset();
  showNewArmModal.value = true;
};

const submitCreateArm = () => {
  if (!props.selectedSchool || !targetClassId.value) return;
  armForm.post(`/admin/schools/${props.selectedSchool.id}/classes/${targetClassId.value}/arms`, {
    onSuccess: () => {
      showNewArmModal.value = false;
      armForm.reset();
    },
  });
};

const openEditArmModal = (arm: ClassArmData, cls: ClassData) => {
  targetClassName.value = cls.name;
  armToEdit.value = arm;
  armForm.name = arm.name;
  armForm.class_teacher_id = arm.classTeacherId ?? '';
  armForm.is_active = arm.isActive;
  showEditArmModal.value = true;
};

const submitUpdateArm = () => {
  if (!props.selectedSchool || !armToEdit.value) return;
  armForm.patch(`/admin/schools/${props.selectedSchool.id}/arms/${armToEdit.value.id}`, {
    onSuccess: () => {
      showEditArmModal.value = false;
      armToEdit.value = null;
    },
  });
};

const confirmDeleteArm = (arm: ClassArmData) => {
  armToDelete.value = arm;
  showDeleteArmModal.value = true;
};

const submitDeleteArm = () => {
  if (!props.selectedSchool || !armToDelete.value) return;
  router.delete(`/admin/schools/${props.selectedSchool.id}/arms/${armToDelete.value.id}`, {
    onSuccess: () => {
      showDeleteArmModal.value = false;
      armToDelete.value = null;
    },
  });
};
</script>

<template>
  <Head title="School Academics & Multi-Tenancy Management - EduSphere" />

  <AppLayout>
    <div class="space-y-6 max-w-7xl mx-auto">
      <!-- Header Bar -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <span class="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-xs uppercase tracking-wider">SuperAdmin Control</span>
            <span class="text-xs text-slate-400">· Multi-Tenancy Management</span>
          </div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">Schools & Academics Governance</h1>
          <p class="text-sm text-slate-500 mt-0.5">Manage sessions, terms, classes, arms, and multi-tenant parameters per school.</p>
        </div>
        <div class="flex items-center gap-3">
          <button
            @click="showProvisionModal = true"
            class="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-500/20 transition flex items-center gap-2 cursor-pointer"
          >
            <span>+</span> Provision New School
          </button>
        </div>
      </div>

      <!-- School Selector & Stat Banner -->
      <div class="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white p-6 rounded-3xl shadow-xl border border-slate-700/50">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div class="space-y-2">
            <label class="text-xs font-bold uppercase tracking-wider text-slate-400 block">Selected School Instance</label>
            <div class="relative min-w-[320px] max-w-md">
              <select
                :value="selectedSchoolId"
                @change="selectSchool(($event.target as HTMLSelectElement).value)"
                class="w-full bg-slate-800/90 text-white font-bold text-base px-4 py-3 rounded-2xl border border-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-inner"
              >
                <option v-for="sch in schools" :key="sch.id" :value="sch.id">
                  {{ sch.name }} ({{ sch.code }}) {{ sch.isActive ? '' : '— [Suspended]' }}
                </option>
              </select>
            </div>
            <div v-if="selectedSchool" class="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-300">
              <span class="inline-block w-2 h-2 rounded-full" :class="selectedSchool.isActive ? 'bg-emerald-400' : 'bg-rose-400'"></span>
              <span>Code: <code class="bg-slate-800 px-2 py-0.5 rounded text-amber-300 font-mono">{{ selectedSchool.code }}</code></span>
              <span v-if="selectedSchool.section">· {{ selectedSchool.section }}</span>
              <button
                @click="openEditSchoolModal(selectedSchool)"
                class="ml-2 text-xs text-blue-400 hover:text-blue-300 underline font-semibold cursor-pointer"
              >
                Edit School Profile
              </button>
            </div>
          </div>

          <!-- Quick Stats Cards -->
          <div v-if="selectedSchool" class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="bg-slate-800/60 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-3 text-center">
              <span class="text-xs font-bold text-slate-400 block uppercase">Students</span>
              <span class="text-xl font-black text-white">{{ selectedSchool.studentsCount }}</span>
            </div>
            <div class="bg-slate-800/60 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-3 text-center">
              <span class="text-xs font-bold text-slate-400 block uppercase">Faculty</span>
              <span class="text-xl font-black text-white">{{ selectedSchool.teachersCount }}</span>
            </div>
            <div class="bg-slate-800/60 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-3 text-center">
              <span class="text-xs font-bold text-slate-400 block uppercase">Classes</span>
              <span class="text-xl font-black text-white">{{ selectedSchool.classesCount }}</span>
            </div>
            <div class="bg-slate-800/60 backdrop-blur-sm border border-slate-700/60 rounded-2xl p-3 text-center">
              <span class="text-xs font-bold text-slate-400 block uppercase">Assessments</span>
              <span class="text-xl font-black text-white">{{ selectedSchool.examsCount }}</span>
            </div>
          </div>
        </div>

        <!-- Navigation Sub-tabs -->
        <div class="flex items-center gap-2 mt-6 pt-4 border-t border-slate-700/70 overflow-x-auto text-sm font-bold">
          <button
            @click="activeTab = 'sessions'"
            class="px-4 py-2 rounded-xl transition cursor-pointer flex items-center gap-2"
            :class="activeTab === 'sessions' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-300 hover:text-white hover:bg-slate-800/80'"
          >
            <span>📅</span> Sessions & Terms
          </button>
          <button
            @click="activeTab = 'classes'"
            class="px-4 py-2 rounded-xl transition cursor-pointer flex items-center gap-2"
            :class="activeTab === 'classes' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-300 hover:text-white hover:bg-slate-800/80'"
          >
            <span>🏫</span> Classes & Arms
          </button>
          <button
            @click="activeTab = 'profile'"
            class="px-4 py-2 rounded-xl transition cursor-pointer flex items-center gap-2"
            :class="activeTab === 'profile' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-300 hover:text-white hover:bg-slate-800/80'"
          >
            <span>⚙️</span> School Profile & Branding
          </button>
          <button
            @click="activeTab = 'all-schools'"
            class="px-4 py-2 rounded-xl transition cursor-pointer flex items-center gap-2"
            :class="activeTab === 'all-schools' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-300 hover:text-white hover:bg-slate-800/80'"
          >
            <span>🏢</span> All Registered Schools
          </button>
        </div>
      </div>

      <!-- ==================== TAB 1: SESSIONS & TERMS ==================== -->
      <div v-if="activeTab === 'sessions'" class="space-y-6">
        <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-xl font-black text-slate-900">Academic Sessions & Terms</h2>
                <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold font-mono">
                  {{ selectedSchool?.name }}
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-1">
                Manage academic sessions and their nested terms. Active session and term govern exam schedules and terminal report calculations.
              </p>
            </div>
            <button
              @click="openNewSessionModal"
              class="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer self-start sm:self-auto"
            >
              <span>+</span> New Session
            </button>
          </div>

          <!-- Sessions List -->
          <div v-if="!selectedSchool?.sessions || selectedSchool.sessions.length === 0" class="py-12 text-center">
            <span class="text-4xl block mb-2">🗓️</span>
            <p class="text-sm font-bold text-slate-700">No academic sessions registered for this school.</p>
            <p class="text-xs text-slate-400 mt-1">Click "+ New Session" to create the first academic year.</p>
          </div>

          <div v-else class="space-y-4 mt-6">
            <div
              v-for="session in selectedSchool.sessions"
              :key="session.id"
              class="border rounded-2xl p-5 transition bg-white"
              :class="session.isCurrent ? 'border-blue-400 bg-blue-50/20 shadow-sm' : 'border-slate-200 hover:border-slate-300'"
            >
              <!-- Session Header Row -->
              <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div class="space-y-1">
                  <div class="flex items-center gap-3">
                    <span class="text-lg font-black text-slate-900 tracking-tight">{{ session.name }}</span>
                    <span
                      v-if="session.isCurrent"
                      class="px-2.5 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-black uppercase tracking-wider shadow-xs"
                    >
                      Current
                    </span>
                    <span
                      :class="session.isCurrent ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'"
                      class="px-2 py-0.5 rounded text-[11px] font-bold"
                    >
                      {{ session.status }}
                    </span>
                  </div>
                  <p class="text-xs text-slate-500 flex items-center gap-2">
                    <span>📅 {{ session.startDate ?? 'Unset' }} → {{ session.endDate ?? 'Unset' }}</span>
                    <span>·</span>
                    <span class="font-semibold text-slate-700">{{ session.terms.length }} terms</span>
                  </p>
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    @click="toggleTerms(session.id)"
                    class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer flex items-center gap-1.5"
                  >
                    <span>{{ expandedSessionIds[session.id] ? '▲ Hide terms' : '▼ Show terms' }}</span>
                    <span class="px-1.5 py-0.2 bg-slate-100 rounded-full text-[10px]">{{ session.terms.length }}</span>
                  </button>

                  <button
                    v-if="!session.isCurrent"
                    @click="activateSession(session.id)"
                    class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    Set Current
                  </button>

                  <button
                    @click="openEditSessionModal(session)"
                    class="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold transition cursor-pointer"
                  >
                    Edit
                  </button>

                  <button
                    @click="openNewTermModal(session)"
                    class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1"
                  >
                    <span>+</span> Term
                  </button>

                  <button
                    @click="confirmDeleteSession(session)"
                    class="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold transition cursor-pointer"
                    title="Delete Session"
                  >
                    🗑️
                  </button>
                </div>
              </div>

              <!-- Expanded Terms Area -->
              <div v-if="expandedSessionIds[session.id]" class="mt-4 pt-4 border-t border-slate-100">
                <div class="flex items-center justify-between mb-3">
                  <h4 class="text-xs font-bold text-slate-400 uppercase tracking-wider">Terms in {{ session.name }}</h4>
                  <button
                    @click="openNewTermModal(session)"
                    class="text-xs font-bold text-blue-600 hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <span>+ Add Term</span>
                  </button>
                </div>

                <div v-if="session.terms.length === 0" class="p-4 rounded-xl bg-slate-50 text-center text-xs text-slate-500">
                  No terms created under this session yet. Click "+ Term" to add First Term, Second Term, etc.
                </div>

                <div v-else class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <div
                    v-for="term in session.terms"
                    :key="term.id"
                    class="p-4 rounded-xl border transition flex flex-col justify-between"
                    :class="term.isCurrent ? 'border-emerald-400 bg-emerald-50/40 shadow-xs' : 'border-slate-200 bg-slate-50/60'"
                  >
                    <div>
                      <div class="flex items-center justify-between gap-2 mb-1.5">
                        <span class="font-bold text-sm text-slate-900">{{ term.name }}</span>
                        <span
                          v-if="term.isCurrent"
                          class="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider"
                        >
                          Active
                        </span>
                        <span v-else class="text-[10px] font-semibold text-slate-400 uppercase">
                          Seq {{ term.sequence }}
                        </span>
                      </div>
                      <p class="text-xs text-slate-500">
                        {{ term.startDate ?? 'No start' }} → {{ term.endDate ?? 'No end' }}
                      </p>
                    </div>

                    <div class="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between gap-2">
                      <div class="flex items-center gap-1">
                        <button
                          @click="openEditTermModal(term)"
                          class="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Edit
                        </button>
                        <span class="text-slate-300">·</span>
                        <button
                          @click="confirmDeleteTerm(term)"
                          class="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>

                      <button
                        v-if="!term.isCurrent"
                        @click="activateTerm(term.id)"
                        class="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                      >
                        Set Active
                      </button>
                      <span v-else class="text-xs font-bold text-emerald-700 flex items-center gap-1">
                        ✓ Active Term
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== TAB 2: CLASSES & ARMS ==================== -->
      <div v-if="activeTab === 'classes'" class="space-y-6">
        <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-xl font-black text-slate-900">Academic Classes & Arms Structure</h2>
                <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold font-mono">
                  {{ selectedSchool?.name }}
                </span>
              </div>
              <p class="text-xs text-slate-500 mt-1">
                Configure grade levels, streams, arms, and assign Form / Class Teachers for {{ selectedSchool?.name }}.
              </p>
            </div>
            <button
              @click="openNewClassModal"
              class="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer self-start sm:self-auto"
            >
              <span>+</span> New Class
            </button>
          </div>

          <div v-if="!selectedSchool?.classes || selectedSchool.classes.length === 0" class="py-12 text-center">
            <span class="text-4xl block mb-2">🏫</span>
            <p class="text-sm font-bold text-slate-700">No classes configured for this school yet.</p>
            <p class="text-xs text-slate-400 mt-1">Click "+ New Class" to create primary or secondary class levels.</p>
          </div>

          <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
            <div
              v-for="cls in selectedSchool.classes"
              :key="cls.id"
              class="border rounded-2xl p-5 bg-white shadow-xs space-y-4"
              :class="cls.isActive ? 'border-slate-200 hover:border-slate-300' : 'border-rose-200 bg-rose-50/10'"
            >
              <!-- Class Header -->
              <div class="flex items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 bg-slate-100 text-slate-800 font-mono text-xs font-black rounded">
                      Level {{ cls.levelOrder }}
                    </span>
                    <h3 class="text-lg font-black text-slate-900">{{ cls.name }}</h3>
                    <span v-if="!cls.isActive" class="px-2 py-0.5 bg-rose-100 text-rose-700 text-[10px] font-bold rounded">
                      Inactive
                    </span>
                  </div>
                  <p v-if="cls.description" class="text-xs text-slate-500 mt-1">{{ cls.description }}</p>
                  <p class="text-xs mt-1.5">
                    <span class="text-slate-400 font-semibold">Form Teacher: </span>
                    <span :class="cls.formTeacher ? 'text-blue-600 font-bold' : 'text-slate-400 italic'">
                      {{ cls.formTeacher ?? 'Unassigned' }}
                    </span>
                  </p>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    @click="openNewArmModal(cls)"
                    class="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg transition cursor-pointer flex items-center gap-1"
                  >
                    <span>+ Arm</span>
                  </button>
                  <button
                    @click="openEditClassModal(cls)"
                    class="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    @click="confirmDeleteClass(cls)"
                    class="px-2 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold rounded-lg transition cursor-pointer"
                    title="Delete Class"
                  >
                    🗑️
                  </button>
                </div>
              </div>

              <!-- Arms List -->
              <div class="pt-3 border-t border-slate-100 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Class Arms ({{ cls.arms.length }})
                  </span>
                </div>

                <div v-if="cls.arms.length === 0" class="text-xs text-slate-400 italic py-1">
                  No subdivision arms yet (e.g. Gold, Diamond, A, B).
                </div>
                <div v-else class="flex flex-wrap gap-2">
                  <div
                    v-for="arm in cls.arms"
                    :key="arm.id"
                    class="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center gap-2 group"
                  >
                    <span class="font-bold text-slate-800">{{ cls.name }} {{ arm.name }}</span>
                    <span v-if="arm.classTeacher" class="text-[10px] text-slate-600 font-medium bg-white px-1.5 py-0.5 rounded border border-slate-200">
                      {{ arm.classTeacher }}
                    </span>
                    <button
                      @click="openEditArmModal(arm, cls)"
                      class="text-slate-400 hover:text-slate-700 cursor-pointer text-xs"
                      title="Edit Arm"
                    >
                      ✏️
                    </button>
                    <button
                      @click="confirmDeleteArm(arm)"
                      class="text-rose-400 hover:text-rose-700 cursor-pointer text-xs"
                      title="Delete Arm"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ==================== TAB 3: SCHOOL PROFILE & BRANDING ==================== -->
      <div v-if="activeTab === 'profile'" class="space-y-6">
        <div class="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm max-w-3xl">
          <div class="flex items-center justify-between pb-5 border-b border-slate-100">
            <div>
              <h2 class="text-xl font-black text-slate-900">Institutional Profile & Custom Branding</h2>
              <p class="text-xs text-slate-500 mt-1">Customize school name, tenant code, motto, header details, and logo watermark.</p>
            </div>
            <button
              v-if="selectedSchool"
              @click="confirmDeleteSchool(selectedSchool)"
              class="px-3 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-1.5"
            >
              <span>🗑️ Delete School</span>
            </button>
          </div>

          <form @submit.prevent="submitUpdateProfile" class="space-y-4 mt-6">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">School Full Name</label>
                <input v-model="profileForm.name" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tenant Code</label>
                <input v-model="profileForm.code" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase" required />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Section / Sub-Division</label>
                <input v-model="profileForm.section" type="text" placeholder="e.g. UPPER MIDDLE SCHOOL (EBCM)" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">School Motto</label>
                <input v-model="profileForm.motto" type="text" placeholder="e.g. Excellence with Godly Virtues" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Official Email</label>
                <input v-model="profileForm.email" type="email" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Phone / Contact</label>
                <input v-model="profileForm.phone" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Campus Physical Address</label>
              <input v-model="profileForm.address" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">School Logo URL / Header Badge</label>
              <input v-model="profileForm.logo_url" type="text" placeholder="https://..." class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              <p class="text-[11px] text-slate-400 mt-1">Logo appears on official terminal report cards and assessment sheets.</p>
            </div>

            <div class="flex justify-end pt-4 border-t border-slate-100">
              <button
                type="submit"
                :disabled="profileForm.processing"
                class="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer"
              >
                Save Institutional Profile
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- ==================== TAB 4: ALL REGISTERED SCHOOLS ==================== -->
      <div v-if="activeTab === 'all-schools'" class="space-y-6">
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div class="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 class="text-lg font-black text-slate-900">All Registered Institutional Tenants</h2>
              <p class="text-xs text-slate-500">Overview of all active and suspended school instances across EduSphere.</p>
            </div>
            <input
              v-model="searchFilter"
              type="text"
              placeholder="Filter by school name or code..."
              class="px-3 py-2 border border-slate-300 rounded-xl text-xs w-64"
            />
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm text-slate-600">
              <thead class="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th class="px-6 py-4">School Profile</th>
                  <th class="px-6 py-4">Tenant Code</th>
                  <th class="px-6 py-4">Contact</th>
                  <th class="px-6 py-4 text-center">Status</th>
                  <th class="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                <tr
                  v-for="sch in schools.filter(s => !searchFilter || s.name.toLowerCase().includes(searchFilter.toLowerCase()) || s.code.toLowerCase().includes(searchFilter.toLowerCase()))"
                  :key="sch.id"
                  class="hover:bg-slate-50/80 transition"
                >
                  <td class="px-6 py-4 font-bold text-slate-900">
                    <div class="flex items-center gap-2">
                      <span>{{ sch.name }}</span>
                      <span v-if="sch.id === selectedSchoolId" class="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded">Selected</span>
                    </div>
                    <div class="text-xs font-normal text-slate-400 mt-0.5">{{ sch.section ?? sch.address ?? 'No address' }}</div>
                  </td>
                  <td class="px-6 py-4">
                    <span class="px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 font-mono text-xs font-bold">
                      {{ sch.code }}
                    </span>
                  </td>
                  <td class="px-6 py-4 text-xs">
                    <div class="text-slate-800 font-medium">{{ sch.email }}</div>
                    <div class="text-slate-400">{{ sch.phone ?? '—' }}</div>
                  </td>
                  <td class="px-6 py-4 text-center">
                    <span
                      :class="sch.isActive ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'"
                      class="px-2.5 py-1 rounded-full text-xs font-bold border"
                    >
                      {{ sch.isActive ? '● Active' : 'Suspended' }}
                    </span>
                  </td>
                  <td class="px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      @click="selectSchool(sch.id); activeTab = 'sessions';"
                      class="text-xs font-bold px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition cursor-pointer"
                    >
                      Academics
                    </button>
                    <button
                      @click="selectSchool(sch.id); openEditSchoolModal(sch);"
                      class="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                    >
                      Edit
                    </button>
                    <Link
                      :href="`/admin/schools/${sch.id}/toggle-status`"
                      method="post"
                      as="button"
                      class="text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition cursor-pointer"
                      :class="sch.isActive ? 'border-rose-200 text-rose-600 hover:bg-rose-50' : 'border-emerald-200 text-emerald-600 hover:bg-emerald-50'"
                    >
                      {{ sch.isActive ? 'Suspend' : 'Activate' }}
                    </Link>
                    <button
                      @click="confirmDeleteSchool(sch)"
                      class="text-xs font-bold px-2 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Delete School"
                    >
                      🗑️
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- ==================== MODALS ==================== -->

      <!-- MODAL: PROVISION NEW SCHOOL -->
      <div v-if="showProvisionModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        <div class="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-extrabold text-slate-900">Provision New School Tenant</h3>
            <button @click="showProvisionModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitProvisionSchool" class="space-y-4 mt-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">School Name</label>
                <input v-model="provisionForm.name" type="text" placeholder="e.g. Apex High School" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tenant Code</label>
                <input v-model="provisionForm.code" type="text" placeholder="e.g. APEX_HIGH" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase" required />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Official Email</label>
                <input v-model="provisionForm.email" type="email" placeholder="contact@apexhigh.edu" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Phone Number</label>
                <input v-model="provisionForm.phone" type="text" placeholder="+234 800 000 0000" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Section</label>
                <input v-model="provisionForm.section" type="text" placeholder="e.g. HIGH SCHOOL" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Motto</label>
                <input v-model="provisionForm.motto" type="text" placeholder="e.g. Excellence First" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Campus Address</label>
              <input v-model="provisionForm.address" type="text" placeholder="12 Academic Blvd, Lagos" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
            </div>

            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <h4 class="text-xs font-bold text-slate-800 uppercase tracking-wider">Primary School Administrator Account</h4>
              <div class="grid grid-cols-2 gap-3">
                <input v-model="provisionForm.admin_first_name" type="text" placeholder="First Name" class="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white" required />
                <input v-model="provisionForm.admin_last_name" type="text" placeholder="Last Name" class="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white" required />
              </div>
              <input v-model="provisionForm.admin_email" type="email" placeholder="Admin Email (e.g. principal@apexhigh.edu)" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white" required />
            </div>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showProvisionModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="provisionForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                Provision School Tenant
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MODAL: EDIT SCHOOL -->
      <div v-if="showEditSchoolModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        <div class="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-extrabold text-slate-900">Edit School Profile</h3>
            <button @click="showEditSchoolModal = false" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="submitEditSchool" class="space-y-4 mt-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">School Name</label>
                <input v-model="editSchoolForm.name" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tenant Code</label>
                <input v-model="editSchoolForm.code" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono uppercase" required />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Official Email</label>
                <input v-model="editSchoolForm.email" type="email" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Phone</label>
                <input v-model="editSchoolForm.phone" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Section</label>
                <input v-model="editSchoolForm.section" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Motto</label>
                <input v-model="editSchoolForm.motto" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Campus Address</label>
              <input v-model="editSchoolForm.address" type="text" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Logo URL</label>
              <input v-model="editSchoolForm.logo_url" type="text" placeholder="https://..." class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
            </div>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showEditSchoolModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="editSchoolForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MODAL: DELETE SCHOOL CONFIRMATION -->
      <div v-if="showDeleteSchoolModal && schoolToDelete" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-3xl">⚠️</span>
            <div>
              <h3 class="text-lg font-black text-rose-600">Delete School Tenant</h3>
              <p class="text-xs text-slate-500">Permanent Action</p>
            </div>
          </div>
          <p class="text-sm text-slate-700 leading-relaxed mb-4">
            Are you sure you want to permanently delete <strong class="text-slate-900">"{{ schoolToDelete.name }}"</strong> ({{ schoolToDelete.code }})?
            This will permanently erase all students, teachers, classes, exams, attempts, and historical report cards associated with this school.
          </p>
          <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button @click="showDeleteSchoolModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
            <button @click="submitDeleteSchool" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
              Yes, Delete School
            </button>
          </div>
        </div>
      </div>

      <!-- MODAL: NEW / EDIT ACADEMIC SESSION -->
      <div v-if="showNewSessionModal || showEditSessionModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-extrabold text-slate-900">
              {{ showEditSessionModal ? 'Edit Academic Session' : 'Create Academic Session' }}
            </h3>
            <button @click="showNewSessionModal = false; showEditSessionModal = false;" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="showEditSessionModal ? submitUpdateSession() : submitCreateSession()" class="space-y-4 mt-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Session Name</label>
              <input v-model="sessionForm.name" type="text" placeholder="e.g. 2025/2026 or 2026/2027" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Start Date</label>
                <input v-model="sessionForm.start_date" type="date" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">End Date</label>
                <input v-model="sessionForm.end_date" type="date" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <label class="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-2">
              <input v-model="sessionForm.is_current" type="checkbox" class="w-4 h-4 text-blue-600 rounded" />
              <span class="font-semibold">Set as current working session</span>
            </label>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showNewSessionModal = false; showEditSessionModal = false;" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="sessionForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                {{ showEditSessionModal ? 'Update Session' : 'Create Session' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MODAL: DELETE SESSION CONFIRMATION -->
      <div v-if="showDeleteSessionModal && sessionToDelete" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-3xl">⚠️</span>
            <div>
              <h3 class="text-lg font-black text-rose-600">Delete Academic Session</h3>
              <p class="text-xs text-slate-500">Cascade delete all terms under this session</p>
            </div>
          </div>
          <p class="text-sm text-slate-700 leading-relaxed mb-4">
            Are you sure you want to delete session <strong class="text-slate-900">"{{ sessionToDelete.name }}"</strong>?
          </p>
          <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button @click="showDeleteSessionModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
            <button @click="submitDeleteSession" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
              Yes, Delete Session
            </button>
          </div>
        </div>
      </div>

      <!-- MODAL: NEW / EDIT ACADEMIC TERM -->
      <div v-if="showNewTermModal || showEditTermModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 class="text-lg font-extrabold text-slate-900">
                {{ showEditTermModal ? 'Edit Academic Term' : 'Add Academic Term' }}
              </h3>
              <p v-if="!showEditTermModal" class="text-xs text-slate-500">Under session: <span class="font-bold text-slate-800">{{ targetSessionName }}</span></p>
            </div>
            <button @click="showNewTermModal = false; showEditTermModal = false;" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="showEditTermModal ? submitUpdateTerm() : submitCreateTerm()" class="space-y-4 mt-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Term Name</label>
              <input v-model="termForm.name" type="text" placeholder="e.g. First Term, Second Term, Third Term" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Start Date</label>
                <input v-model="termForm.start_date" type="date" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">End Date</label>
                <input v-model="termForm.end_date" type="date" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
            </div>

            <label class="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-2">
              <input v-model="termForm.is_current" type="checkbox" class="w-4 h-4 text-blue-600 rounded" />
              <span class="font-semibold">Set as active current working term</span>
            </label>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showNewTermModal = false; showEditTermModal = false;" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="termForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                {{ showEditTermModal ? 'Update Term' : 'Create Term' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MODAL: DELETE TERM CONFIRMATION -->
      <div v-if="showDeleteTermModal && termToDelete" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-3xl">⚠️</span>
            <div>
              <h3 class="text-lg font-black text-rose-600">Delete Academic Term</h3>
              <p class="text-xs text-slate-500">Permanent Action</p>
            </div>
          </div>
          <p class="text-sm text-slate-700 leading-relaxed mb-4">
            Are you sure you want to delete <strong class="text-slate-900">"{{ termToDelete.name }}"</strong>?
          </p>
          <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button @click="showDeleteTermModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
            <button @click="submitDeleteTerm" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
              Yes, Delete Term
            </button>
          </div>
        </div>
      </div>

      <!-- MODAL: NEW / EDIT CLASS -->
      <div v-if="showNewClassModal || showEditClassModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-extrabold text-slate-900">
              {{ showEditClassModal ? 'Edit Class Level' : 'Add New Class Level' }}
            </h3>
            <button @click="showNewClassModal = false; showEditClassModal = false;" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="showEditClassModal ? submitUpdateClass() : submitCreateClass()" class="space-y-4 mt-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Class Name</label>
              <input v-model="classForm.name" type="text" placeholder="e.g. Primary 1, JSS 1, SS 1" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Level Order (1 - 50)</label>
              <input v-model="classForm.level_order" type="number" min="1" max="50" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Form Teacher</label>
              <select v-model="classForm.form_teacher_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                <option value="">-- No Form Teacher Assigned --</option>
                <option v-for="t in teachers" :key="t.id" :value="t.id">
                  {{ t.name }} ({{ t.email }})
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Description (Optional)</label>
              <textarea v-model="classForm.description" rows="2" placeholder="e.g. Junior Secondary Level 1" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"></textarea>
            </div>

            <label v-if="showEditClassModal" class="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-2">
              <input v-model="classForm.is_active" type="checkbox" class="w-4 h-4 text-blue-600 rounded" />
              <span class="font-semibold">Active Class Level</span>
            </label>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showNewClassModal = false; showEditClassModal = false;" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="classForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                {{ showEditClassModal ? 'Update Class' : 'Create Class' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MODAL: DELETE CLASS CONFIRMATION -->
      <div v-if="showDeleteClassModal && classToDelete" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-3xl">⚠️</span>
            <div>
              <h3 class="text-lg font-black text-rose-600">Delete Class</h3>
              <p class="text-xs text-slate-500">Cascade delete all arms and linked records</p>
            </div>
          </div>
          <p class="text-sm text-slate-700 leading-relaxed mb-4">
            Are you sure you want to delete class <strong class="text-slate-900">"{{ classToDelete.name }}"</strong>?
          </p>
          <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button @click="showDeleteClassModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
            <button @click="submitDeleteClass" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
              Yes, Delete Class
            </button>
          </div>
        </div>
      </div>

      <!-- MODAL: NEW / EDIT CLASS ARM -->
      <div v-if="showNewArmModal || showEditArmModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 class="text-lg font-extrabold text-slate-900">
                {{ showEditArmModal ? 'Edit Class Arm' : 'Add Class Arm' }}
              </h3>
              <p class="text-xs text-slate-500">For class: <span class="font-bold text-slate-800">{{ targetClassName }}</span></p>
            </div>
            <button @click="showNewArmModal = false; showEditArmModal = false;" class="text-slate-400 hover:text-slate-600 text-lg cursor-pointer">✕</button>
          </div>

          <form @submit.prevent="showEditArmModal ? submitUpdateArm() : submitCreateArm()" class="space-y-4 mt-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Arm Name</label>
              <input v-model="armForm.name" type="text" placeholder="e.g. Gold, Diamond, Blue, A, B" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" required />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Class Teacher</label>
              <select v-model="armForm.class_teacher_id" class="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                <option value="">-- No Class Teacher Assigned --</option>
                <option v-for="t in teachers" :key="t.id" :value="t.id">
                  {{ t.name }} ({{ t.email }})
                </option>
              </select>
            </div>

            <label v-if="showEditArmModal" class="flex items-center gap-2 text-sm text-slate-700 cursor-pointer pt-2">
              <input v-model="armForm.is_active" type="checkbox" class="w-4 h-4 text-blue-600 rounded" />
              <span class="font-semibold">Active Arm</span>
            </label>

            <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button type="button" @click="showNewArmModal = false; showEditArmModal = false;" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
                Cancel
              </button>
              <button type="submit" :disabled="armForm.processing" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
                {{ showEditArmModal ? 'Update Arm' : 'Add Arm' }}
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- MODAL: DELETE CLASS ARM CONFIRMATION -->
      <div v-if="showDeleteArmModal && armToDelete" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
          <div class="flex items-center gap-3 mb-3">
            <span class="text-3xl">⚠️</span>
            <div>
              <h3 class="text-lg font-black text-rose-600">Delete Class Arm</h3>
              <p class="text-xs text-slate-500">Permanent Action</p>
            </div>
          </div>
          <p class="text-sm text-slate-700 leading-relaxed mb-4">
            Are you sure you want to delete arm <strong class="text-slate-900">"{{ armToDelete.name }}"</strong>?
          </p>
          <div class="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button @click="showDeleteArmModal = false" class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer">
              Cancel
            </button>
            <button @click="submitDeleteArm" class="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer">
              Yes, Delete Arm
            </button>
          </div>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
