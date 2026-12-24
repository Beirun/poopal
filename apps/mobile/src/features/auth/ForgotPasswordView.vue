<script setup lang="ts">
import { z } from 'zod'
import { ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { API_BASE_URL, services } from '@/lib/services'
import { attempt } from './attempt'

const route = useRoute()
const email = ref('')
const error = ref('')
const sent = ref(false)
const busy = ref(false)
/** Arrived from a reset link that was used or has expired. */
const expired = route.query.expired === '1'

const OFFLINE = "Can't send the request without a connection. Try again when you are online."

async function submit() {
  if (busy.value) return
  error.value = ''
  const parsed = z.email().max(254).safeParse(email.value.trim())
  if (!parsed.success) {
    error.value = 'Enter the email address you signed up with.'
    return
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    error.value = OFFLINE
    return
  }
  busy.value = true
  try {
    const result = await attempt(() =>
      services().auth.requestPasswordReset({
        email: parsed.data,
        // The emailed link ends on a page the API hosts, where the new password is chosen.
        redirectTo: `${API_BASE_URL}/reset-password`,
      }),
    )
    // Whatever the server answered, the message is the same, so it never reveals whether an account exists
    // (FR-073). Only a request that never got an answer is different, because nothing was asked.
    if (!result.ok && result.offline) error.value = OFFLINE
    else sent.value = true
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-8 pt-safe pb-safe"
  >
    <h1 class="text-2xl font-semibold">Forgot password</h1>

    <p v-if="expired" data-testid="reset-expired" role="status" class="text-sm">
      That reset link is no longer valid. Reset links work once and expire after an hour. Enter your
      email below to get a new one.
    </p>

    <p v-if="sent" data-testid="reset-sent" role="status" class="text-sm">
      If an account exists for that address, we sent an email with a reset link. It works once and
      expires after an hour.
    </p>

    <form v-else class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <p class="text-sm text-muted-foreground">
        Enter your email and we will send you a link to choose a new password.
      </p>
      <div class="flex flex-col gap-2">
        <Label for="email">Email</Label>
        <Input
          id="email"
          v-model="email"
          name="email"
          type="email"
          autocomplete="email"
          inputmode="email"
        />
      </div>
      <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
      <Button type="submit" class="touch-target w-full" :disabled="busy">Send reset link</Button>
    </form>

    <RouterLink to="/sign-in" class="touch-target text-center text-sm underline">
      Back to sign in
    </RouterLink>
  </section>
</template>
