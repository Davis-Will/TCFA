<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head } from '@inertiajs/vue3';

interface ServiceItem {
  name: string;
  status: string;
  latency: string;
  type: string;
}

defineProps<{
  services: ServiceItem[];
  queueStats: {
    pendingJobs: number;
    failedJobs: number;
    processedToday: number;
    queueWorkersRunning: number;
  };
  serverUptime: string;
  environment: string;
  phpVersion: string;
  laravelVersion: string;
}>();
</script>

<template>
  <Head title="System Health & Infrastructure - EduSphere" />

  <AppLayout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">System Infrastructure & Health</h1>
          <p class="text-sm text-slate-500">Live operational diagnostics across the EduSphere multi-tenant platform.</p>
        </div>
        <div class="flex items-center gap-3">
          <span class="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            ● Platform Operational ({{ serverUptime }} Uptime)
          </span>
        </div>
      </div>

      <!-- Environment Overview -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div class="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <span class="block text-[10px] font-bold uppercase text-slate-400">Environment</span>
          <span class="text-base font-bold text-slate-900 capitalize">{{ environment }}</span>
        </div>
        <div class="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <span class="block text-[10px] font-bold uppercase text-slate-400">PHP Runtime</span>
          <span class="text-base font-bold text-slate-900">{{ phpVersion }}</span>
        </div>
        <div class="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <span class="block text-[10px] font-bold uppercase text-slate-400">Laravel Framework</span>
          <span class="text-base font-bold text-slate-900">{{ laravelVersion }}</span>
        </div>
        <div class="p-4 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <span class="block text-[10px] font-bold uppercase text-slate-400">Active Queue Workers</span>
          <span class="text-base font-bold text-slate-900">{{ queueStats.queueWorkersRunning }} Workers</span>
        </div>
      </div>

      <!-- Microservices Status Table -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-100">
          <h2 class="text-sm font-bold text-slate-900">Core Subsystems & Connectors</h2>
        </div>

        <div class="divide-y divide-slate-100">
          <div v-for="service in services" :key="service.name" class="px-6 py-4 flex items-center justify-between">
            <div>
              <h3 class="text-sm font-bold text-slate-800">{{ service.name }}</h3>
              <p class="text-xs text-slate-400">Component: {{ service.type }}</p>
            </div>
            <div class="flex items-center gap-6">
              <span class="text-xs font-mono text-slate-500">{{ service.latency }}</span>
              <span
                :class="service.status === 'Operational' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'"
                class="px-3 py-1 rounded-full text-xs font-bold border"
              >
                ● {{ service.status }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Queue Telemetry Card -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h2 class="text-sm font-bold text-slate-900">Asynchronous Job Processing Pipeline</h2>
        <div class="grid grid-cols-3 gap-4 text-center">
          <div class="p-4 rounded-xl bg-slate-50">
            <span class="block text-xs font-semibold text-slate-400">Pending Jobs</span>
            <span class="text-2xl font-black text-slate-800 mt-1 block">{{ queueStats.pendingJobs }}</span>
          </div>
          <div class="p-4 rounded-xl bg-emerald-50">
            <span class="block text-xs font-semibold text-emerald-600">Processed Today</span>
            <span class="text-2xl font-black text-emerald-800 mt-1 block">{{ queueStats.processedToday }}</span>
          </div>
          <div class="p-4 rounded-xl bg-slate-50">
            <span class="block text-xs font-semibold text-slate-400">Failed Jobs</span>
            <span class="text-2xl font-black text-slate-800 mt-1 block">{{ queueStats.failedJobs }}</span>
          </div>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
