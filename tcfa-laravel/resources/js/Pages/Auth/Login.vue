<script setup lang="ts">
import { useForm, Head } from '@inertiajs/vue3';

const form = useForm({
  login: '',
  password: '',
  remember: false,
});

const submit = () => {
  form.post('/login', {
    onFinish: () => form.reset('password'),
  });
};
</script>

<template>
  <Head title="Sign In - EduSphere" />

  <div class="min-h-screen bg-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
    <div class="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-3">
      <div class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-black text-2xl shadow-xl shadow-blue-500/30 mb-1">
        E
      </div>
      <h2 class="text-3xl font-extrabold text-white tracking-tight">EduSphere</h2>
      <p class="text-sm text-slate-400 max-w-xs mx-auto">
        Integrated Learning, Assessment & Academic Intelligence
      </p>
    </div>

    <div class="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
      <div class="bg-slate-800/80 backdrop-blur py-8 px-6 shadow-2xl border border-slate-700/80 sm:rounded-2xl sm:px-10">
        <form @submit.prevent="submit" class="space-y-5">
          <div>
            <label for="login" class="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Email / Admission No / Username
            </label>
            <div class="mt-2">
              <input
                id="login"
                v-model="form.login"
                type="text"
                required
                autofocus
                placeholder="e.g. HA/2026/001 or teacher@spip.local"
                class="block w-full rounded-xl border border-slate-600 bg-slate-900/60 px-4 py-3 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 text-sm outline-none transition"
              />
              <span v-if="form.errors.login" class="text-xs text-rose-400 mt-1 block">
                {{ form.errors.login }}
              </span>
            </div>
          </div>

          <div>
            <label for="password" class="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Password
            </label>
            <div class="mt-2">
              <input
                id="password"
                v-model="form.password"
                type="password"
                required
                autocomplete="current-password"
                placeholder="••••••••••••"
                class="block w-full rounded-xl border border-slate-600 bg-slate-900/60 px-4 py-3 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 text-sm outline-none transition"
              />
              <span v-if="form.errors.password" class="text-xs text-rose-400 mt-1 block">
                {{ form.errors.password }}
              </span>
            </div>
          </div>

          <div class="flex items-center justify-between">
            <div class="flex items-center">
              <input
                id="remember"
                v-model="form.remember"
                type="checkbox"
                class="h-4 w-4 rounded border-slate-600 bg-slate-900 text-blue-600 focus:ring-blue-500"
              />
              <label for="remember" class="ml-2 block text-xs text-slate-400">
                Remember me
              </label>
            </div>
          </div>

          <div>
            <button
              type="submit"
              :disabled="form.processing"
              class="w-full flex justify-center py-3 px-4 rounded-xl shadow-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition cursor-pointer"
            >
              {{ form.processing ? 'Authenticating...' : 'Sign In to EduSphere' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
