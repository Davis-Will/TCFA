<script setup lang="ts">
import AppLayout from '@/Layouts/AppLayout.vue';
import { Head } from '@inertiajs/vue3';

interface AuditLogItem {
  id: string;
  actor: string;
  role: string;
  action: string;
  resource: string;
  details: string;
  ipAddress: string;
  timestamp: string;
}

defineProps<{
  logs: AuditLogItem[];
}>();
</script>

<template>
  <Head title="Audit Logs & Governance - EduSphere" />

  <AppLayout>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-black text-slate-900 tracking-tight">Governance & Security Audit Logs</h1>
          <p class="text-sm text-slate-500">Immutable chronological audit trail of administrative and academic events.</p>
        </div>
        <div>
          <span class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold">
            🔒 Audit Integrity Enforced
          </span>
        </div>
      </div>

      <!-- Audit Stream Table Card -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs text-slate-600">
            <thead class="bg-slate-50 border-b border-slate-200 text-slate-400 font-bold uppercase text-[10px]">
              <tr>
                <th class="px-6 py-4">Timestamp</th>
                <th class="px-6 py-4">Actor</th>
                <th class="px-6 py-4">Action</th>
                <th class="px-6 py-4">Resource Target</th>
                <th class="px-6 py-4">Event Details</th>
                <th class="px-6 py-4 text-right">IP Address</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="log in logs" :key="log.id" class="hover:bg-slate-50/50">
                <td class="px-6 py-4 whitespace-nowrap font-mono text-slate-400">
                  {{ log.timestamp }}
                </td>
                <td class="px-6 py-4">
                  <div class="font-bold text-slate-900">{{ log.actor }}</div>
                  <span class="text-[10px] uppercase font-bold text-slate-400">{{ log.role }}</span>
                </td>
                <td class="px-6 py-4">
                  <span class="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-mono text-[10px] font-bold border border-blue-100">
                    {{ log.action }}
                  </span>
                </td>
                <td class="px-6 py-4 font-semibold text-slate-800">
                  {{ log.resource }}
                </td>
                <td class="px-6 py-4 text-slate-600 max-w-sm">
                  {{ log.details }}
                </td>
                <td class="px-6 py-4 text-right font-mono text-slate-400">
                  {{ log.ipAddress }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
