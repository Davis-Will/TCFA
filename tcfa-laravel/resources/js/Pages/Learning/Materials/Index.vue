<script setup lang="ts">
import { ref } from 'vue';
import { Head, useForm, usePage } from '@inertiajs/vue3';
import AppLayout from '@/Layouts/AppLayout.vue';
import type { PageProps } from '@/types';

const page = usePage<PageProps>();
const user = page.props.auth?.user;

const props = defineProps<{
  materials: {
    data: Array<{
      id: string;
      title: string;
      description: string | null;
      folder: string;
      materialType: string;
      subject: string;
      class: string;
      arm: string | null;
      author: string;
      version: number;
      createdAt: string;
    }>;
  };
  classes: Array<{ id: string; name: string }>;
  subjects: Array<{ id: string; name: string; class_id: string }>;
  materialTypes: string[];
}>();

const showUploadModal = ref(false);

const form = useForm({
  title: '',
  description: '',
  folder: 'General',
  material_type: 'DOCUMENT',
  class_id: '',
  subject_id: '',
  content: '',
  file: null as File | null,
});

const submitMaterial = () => {
  form.post('/learning/materials', {
    onSuccess: () => {
      form.reset();
      showUploadModal.value = false;
    },
  });
};
</script>

<template>
  <AppLayout>
    <Head title="Learning Management - Materials" />

    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">Curriculum & Learning Materials</h1>
          <p class="text-sm text-slate-500">Access and organize lecture notes, slide presentations, video lessons, and documents.</p>
        </div>

        <button
          v-if="user?.role !== 'STUDENT'"
          type="button"
          @click="showUploadModal = true"
          class="px-5 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-lg transition"
        >
          + Upload Material
        </button>
      </div>

      <!-- Materials Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div
          v-for="mat in materials.data"
          :key="mat.id"
          class="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between space-y-4 hover:border-blue-300 transition"
        >
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                {{ mat.materialType }}
              </span>
              <span class="text-xs text-slate-400">v{{ mat.version }}</span>
            </div>

            <h3 class="text-base font-bold text-slate-900 leading-snug">{{ mat.title }}</h3>
            <p v-if="mat.description" class="text-xs text-slate-500 line-clamp-2">{{ mat.description }}</p>
          </div>

          <div class="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <div>
              <span class="font-semibold text-slate-700">{{ mat.subject }}</span>
              <span class="block text-[11px] text-slate-400">{{ mat.class }} {{ mat.arm ? `(${mat.arm})` : '' }}</span>
            </div>

            <span class="font-medium text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">
              Authorized Access
            </span>
          </div>
        </div>

        <div v-if="materials.data.length === 0" class="col-span-full bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400">
          No learning materials available in your enrolled curriculum.
        </div>
      </div>

      <!-- Upload Modal -->
      <div v-if="showUploadModal" class="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-8 shadow-2xl space-y-6">
          <div class="flex items-center justify-between border-b pb-4">
            <h2 class="text-lg font-bold text-slate-900">Upload Learning Resource</h2>
            <button @click="showUploadModal = false" class="text-slate-400 hover:text-slate-600">✕</button>
          </div>

          <form @submit.prevent="submitMaterial" class="space-y-4">
            <div>
              <label class="block text-xs font-semibold text-slate-700 uppercase">Title</label>
              <input v-model="form.title" required type="text" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" placeholder="e.g. Chapter 3: Organic Compounds Slide Deck" />
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Class Scope</label>
                <select v-model="form.class_id" required class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm">
                  <option value="" disabled>Select Class</option>
                  <option v-for="c in classes" :key="c.id" :value="c.id">{{ c.name }}</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Subject</label>
                <select v-model="form.subject_id" required class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm">
                  <option value="" disabled>Select Subject</option>
                  <option v-for="s in subjects" :key="s.id" :value="s.id">{{ s.name }}</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Format</label>
                <select v-model="form.material_type" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm">
                  <option v-for="t in materialTypes" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-semibold text-slate-700 uppercase">Topic / Folder</label>
                <input v-model="form.folder" type="text" class="mt-1 block w-full rounded-xl border border-slate-300 p-2.5 text-sm" placeholder="General" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-slate-700 uppercase">Attach File (PDF, DOCX, PPTX, Video)</label>
              <input
                type="file"
                @change="(e: any) => form.file = e.target.files[0]"
                class="mt-1 block w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>

            <div class="flex justify-end space-x-3 pt-6 border-t">
              <button type="button" @click="showUploadModal = false" class="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
              <button type="submit" :disabled="form.processing" class="px-6 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow">Publish Material</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
