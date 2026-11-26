<script setup lang="ts">
import { ref } from 'vue';
import { Head, useForm } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';

const props = defineProps<{
  classes: Array<{
    id: string;
    name: string;
    levelOrder: number;
    description: string | null;
    formTeacher: string | null;
    studentsCount: number;
    subjectsCount: number;
    arms: Array<{
      id: string;
      name: string;
      room: string | null;
      capacity: number | null;
      classTeacher: string | null;
    }>;
  }>;
  teachers: Array<{ id: string; name: string }>;
}>();

const showAddClassModal = ref(false);
const activeClassForArm = ref<any | null>(null);

const classForm = useForm({
  name: '',
  level_order: (props.classes.length + 1),
  description: '',
  form_teacher_id: '',
  arms: ['A', 'B'],
});

const armForm = useForm({
  name: '',
  room: '',
  capacity: 35,
  class_teacher_id: '',
});

const submitClass = () => {
  classForm.post('/academics/classes', {
    onSuccess: () => {
      classForm.reset();
      showAddClassModal.value = false;
    }
  });
};

const submitArm = () => {
  if (!activeClassForArm.value) return;
  armForm.post(`/academics/classes/${activeClassForArm.value.id}/arms`, {
    onSuccess: () => {
      armForm.reset();
      activeClassForArm.value = null;
    }
  });
};
</script>

<template>
  <AppLayout>
    <Head title="Class Structure & Arms Management" />

    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Academic Classes & Arms</h1>
          <p class="text-sm text-slate-500">Configure grade levels, section arms, form teacher assignments, and classroom capacities.</p>
        </div>

        <button
          type="button"
          @click="showAddClassModal = true"
          class="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-lg transition"
        >
          + Add New Class Level
        </button>
      </div>

      <!-- Classes Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div
          v-for="cls in classes"
          :key="cls.id"
          class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 hover:border-blue-300 transition"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center space-x-3">
              <span class="w-10 h-10 rounded-xl bg-blue-600 text-white font-extrabold flex items-center justify-center text-base shadow-sm">
                {{ cls.levelOrder }}
              </span>
              <div>
                <h2 class="text-lg font-bold text-slate-900 leading-tight">{{ cls.name }}</h2>
                <span class="text-xs text-slate-400">Level Order: {{ cls.levelOrder }}</span>
              </div>
            </div>

            <button
              type="button"
              @click="activeClassForArm = cls"
              class="px-3 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
            >
              + Add Arm
            </button>
          </div>

          <div class="p-3 bg-slate-50 rounded-xl space-y-1 text-xs text-slate-600">
            <div class="flex justify-between">
              <span>Form Teacher:</span>
              <span class="font-semibold text-slate-800">{{ cls.formTeacher ?? 'Unassigned' }}</span>
            </div>
            <div class="flex justify-between">
              <span>Enrolled Students:</span>
              <span class="font-semibold text-slate-800">{{ cls.studentsCount }}</span>
            </div>
            <div class="flex justify-between">
              <span>Active Subjects:</span>
              <span class="font-semibold text-slate-800">{{ cls.subjectsCount }}</span>
            </div>
          </div>

          <!-- Arms List -->
          <div>
            <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Class Arms</span>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="arm in cls.arms"
                :key="arm.id"
                class="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 shadow-2xs flex items-center gap-2"
              >
                <span>Arm {{ arm.name }}</span>
                <span v-if="arm.room" class="text-[10px] text-slate-400 font-normal">({{ arm.room }})</span>
              </span>
              <span v-if="cls.arms.length === 0" class="text-xs text-slate-400 italic">No arms configured</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Add Class Modal -->
      <div v-if="showAddClassModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-8 shadow-2xl space-y-6">
          <div class="flex items-center justify-between border-b pb-4">
            <h2 class="text-lg font-bold text-slate-900">Create New Class Level</h2>
            <button @click="showAddClassModal = false" class="text-slate-400 hover:text-slate-600">✕</button>
          </div>

          <form @submit.prevent="submitClass" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-700 uppercase">Class Name</label>
              <input v-model="classForm.name" required type="text" placeholder="e.g. SS1, JSS3, Primary 5" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Level Order</label>
                <input v-model="classForm.level_order" required type="number" min="1" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Form Teacher</label>
                <select v-model="classForm.form_teacher_id" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm">
                  <option value="">None / Unassigned</option>
                  <option v-for="t in teachers" :key="t.id" :value="t.id">{{ t.name }}</option>
                </select>
              </div>
            </div>

            <div class="flex justify-end space-x-3 pt-6 border-t">
              <button type="button" @click="showAddClassModal = false" class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
              <button type="submit" :disabled="classForm.processing" class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow">Save Class</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Add Arm Modal -->
      <div v-if="activeClassForArm" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-8 shadow-2xl space-y-6">
          <div class="flex items-center justify-between border-b pb-4">
            <h2 class="text-lg font-bold text-slate-900">Add Arm to {{ activeClassForArm.name }}</h2>
            <button @click="activeClassForArm = null" class="text-slate-400 hover:text-slate-600">✕</button>
          </div>

          <form @submit.prevent="submitArm" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Arm Label</label>
                <input v-model="armForm.name" required type="text" placeholder="e.g. C, Gold, Blue" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Room / Block</label>
                <input v-model="armForm.room" type="text" placeholder="e.g. Block B Room 4" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" />
              </div>
            </div>

            <div class="flex justify-end space-x-3 pt-6 border-t">
              <button type="button" @click="activeClassForArm = null" class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
              <button type="submit" :disabled="armForm.processing" class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow">Add Arm</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
