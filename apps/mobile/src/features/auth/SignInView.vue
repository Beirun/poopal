<script setup lang="ts">
import { SignInSchema } from '@poopal/shared'
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSessionStore } from './session'

const router = useRouter()
const route = useRoute()
const session = useSessionStore()

const form = reactive({ email: '', password: '' })
const errors = ref<Partial<Record<'email' | 'password', string>>>({})
const failure = ref('')
const busy = ref(false)

async function submit() {
  failure.value = ''
  const parsed = SignInSchema.safeParse(form)
  if (!parsed.success) {
    errors.value = Object.fromEntries(
      parsed.error.issues.map((issue) => [issue.path[0], issue.message]),
    )
    return
  }
  errors.value = {}
  busy.value = true
  try {
    const result = await session.signIn(parsed.data.email, parsed.data.password)
    if (result.ok)
      await router.push(
        typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard',
      )
    else failure.value = result.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-8 pt-safe pb-safe"
  >
    <h1 class="text-2xl font-semibold">Sign in</h1>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <div class="flex flex-col gap-2">
        <Label for="email">Email</Label>
        <Input
          id="email"
          v-model="form.email"
          name="email"
          type="email"
          autocomplete="email"
          inputmode="email"
        />
        <p v-if="errors.email" role="alert" class="text-sm text-destructive">{{ errors.email }}</p>
      </div>
      <div class="flex flex-col gap-2">
        <Label for="password">Password</Label>
        <Input
          id="password"
          v-model="form.password"
          name="password"
          type="password"
          autocomplete="current-password"
        />
        <p v-if="errors.password" role="alert" class="text-sm text-destructive">
          {{ errors.password }}
        </p>
      </div>
      <p v-if="failure" role="alert" class="text-sm text-destructive">{{ failure }}</p>
      <Button type="submit" class="touch-target w-full" :disabled="busy">Sign in</Button>
    </form>
    <div class="flex flex-col gap-2 text-center text-sm">
      <RouterLink to="/forgot-password" class="touch-target underline">Forgot password?</RouterLink>
      <RouterLink to="/sign-up" class="touch-target underline">Create an account</RouterLink>
      <RouterLink to="/dashboard" class="touch-target text-muted-foreground"
        >Keep using Poopal without an account</RouterLink
      >
    </div>
  </section>
</template>
