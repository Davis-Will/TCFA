<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';
import type { PageProps } from '@/types';

const page = usePage<PageProps>();
const user = computed(() => page.props.auth?.user);
const flash = computed(() => page.props.flash);
</script>

<template>
  <div class="min-h-screen bg-slate-50 flex flex-col font-sans">
    <!-- Top Navigation Header -->
    <header class="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div class="flex items-center space-x-6">
          <Link href="/dashboard" class="flex items-center space-x-3">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-black text-lg shadow-md shadow-blue-500/20">
              E
            </div>
            <div>
              <span class="text-lg font-bold text-slate-900 tracking-tight block leading-none">
                EduSphere
              </span>
              <span class="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block mt-0.5">
                Academic Intelligence
              </span>
            </div>
          </Link>

          <span v-if="user?.school" class="hidden md:inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
            {{ user.school.name }}
          </span>
        </div>

        <!-- Navigation Scoped to User Role & Academic Pillars -->
        <nav class="hidden lg:flex items-center space-x-4 text-xs font-semibold text-slate-600">
          <!-- Super Admin / Platform Admin -->
          <template v-if="user?.isSuperAdmin || user?.role === 'SUPER_ADMIN'">
            <Link href="/admin/dashboard" class="hover:text-blue-600 transition">Control Center</Link>
            <Link href="/admin/schools" class="hover:text-blue-600 transition">Schools</Link>
            <Link href="/academics/classes" class="hover:text-blue-600 transition">Classes</Link>
            <Link href="/academics/subjects" class="hover:text-blue-600 transition">Subjects</Link>
            <Link href="/teachers" class="hover:text-blue-600 transition">Teachers</Link>
            <Link href="/students" class="hover:text-blue-600 transition">Students</Link>
            <Link href="/learning/materials" class="hover:text-blue-600 transition">LMS</Link>
            <Link href="/exams" class="hover:text-blue-600 transition">Exams</Link>
            <Link href="/admin/exams/live" class="hover:text-blue-600 transition flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
              Live
            </Link>
            <Link href="/grading/review" class="hover:text-blue-600 transition">Review Queue</Link>
            <Link href="/grading/results" class="hover:text-blue-600 transition">Results</Link>
            <Link href="/analytics" class="hover:text-blue-600 transition">Analytics</Link>
            <Link href="/admin/system-health" class="hover:text-blue-600 transition">System</Link>
            <Link href="/admin/audit-logs" class="hover:text-blue-600 transition">Audits</Link>
          </template>

          <!-- School Admin Navigation -->
          <template v-else-if="user?.isSchoolAdmin || user?.role === 'SCHOOL_ADMIN'">
            <Link href="/dashboard" class="hover:text-blue-600 transition">Dashboard</Link>
            <Link href="/academics/classes" class="hover:text-blue-600 transition">Classes</Link>
            <Link href="/academics/subjects" class="hover:text-blue-600 transition">Subjects</Link>
            <Link href="/teachers" class="hover:text-blue-600 transition">Teachers</Link>
            <Link href="/students" class="hover:text-blue-600 transition">Students</Link>
            <Link href="/learning/materials" class="hover:text-blue-600 transition">LMS</Link>
            <Link href="/exams" class="hover:text-blue-600 transition">Exams</Link>
            <Link href="/grading/review" class="hover:text-blue-600 transition">Review Queue</Link>
            <Link href="/grading/results" class="hover:text-blue-600 transition">Results</Link>
            <Link href="/analytics" class="hover:text-blue-600 transition">Analytics</Link>
          </template>

          <!-- Teacher Navigation -->
          <template v-else-if="user?.isTeacher || user?.role === 'TEACHER' || user?.role === 'FORM_TEACHER'">
            <Link href="/dashboard" class="hover:text-blue-600 transition">Dashboard</Link>
            <Link href="/learning/materials" class="hover:text-blue-600 transition">LMS Materials</Link>
            <Link href="/exams" class="hover:text-blue-600 transition">Assessments & Exams</Link>
            <Link href="/grading/review" class="hover:text-blue-600 transition">Review Queue</Link>
            <Link href="/grading/results" class="hover:text-blue-600 transition">Result Composition</Link>
            <Link href="/analytics" class="hover:text-blue-600 transition">Analytics</Link>
          </template>

          <!-- Student Navigation -->
          <template v-else>
            <Link href="/dashboard" class="hover:text-blue-600 transition">Dashboard</Link>
            <Link href="/learning/materials" class="hover:text-blue-600 transition">Learning Materials</Link>
            <Link href="/exams" class="hover:text-blue-600 transition">CBT Exams</Link>
            <Link href="/grading/results" class="hover:text-blue-600 transition">My Performance</Link>
          </template>
        </nav>

        <div class="flex items-center space-x-4">
          <div class="text-right hidden sm:block">
            <p class="text-xs font-bold text-slate-800">{{ user?.name }}</p>
            <p class="text-[11px] text-slate-500 capitalize">{{ user?.role?.toLowerCase().replace('_', ' ') }}</p>
          </div>
          <Link method="post" href="/logout" as="button" class="text-xs font-semibold text-rose-600 hover:text-rose-700 px-3 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 transition cursor-pointer">
            Log out
          </Link>
        </div>
      </div>
    </header>

    <!-- Flash Alerts -->
    <div v-if="flash?.success || flash?.error" class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-4 w-full">
      <div v-if="flash.success" class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium shadow-sm">
        {{ flash.success }}
      </div>
      <div v-if="flash?.error" class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium shadow-sm">
        {{ flash.error }}
      </div>
    </div>

    <!-- Main Content Area -->
    <main class="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <slot />
    </main>

    <!-- Footer -->
    <footer class="bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
      <strong>EduSphere</strong> • Integrated Learning, Assessment & Academic Intelligence Platform
    </footer>
  </div>
</template>
