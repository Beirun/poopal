<script setup lang="ts">
import { reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { attempt, isWrongPassword } from '@/features/auth/attempt'
import { services } from '@/lib/services'
import SubPageHeader from './SubPageHeader.vue'

const PASSWORD_MIN = 8
const PASSWORD_MAX = 128
const OFFLINE = 'No connection. Check your connection and try again.'

const password = reactive({ current: '', next: '', again: '' })
const passwordError = ref('')
const passwordBusy = ref(false)

/** Changes the password only when the current one is right and the two new ones match (FR-074d). */
async function changePassword() {
  passwordError.value = ''
  if (password.current === '') passwordError.value = 'Enter your current password.'
  else if (password.next.length < PASSWORD_MIN)
    passwordError.value = `Use at least ${PASSWORD_MIN} characters for the new password.`
  else if (password.next.length > PASSWORD_MAX)
    passwordError.value = `Use ${PASSWORD_MAX} characters or fewer for the new password.`
  else if (password.next !== password.again) passwordError.value = 'The new passwords do not match.'
  if (passwordError.value) return

  passwordBusy.value = true
  try {
    const result = await attempt(() =>
      services().auth.changePassword({
        currentPassword: password.current,
        newPassword: password.next,
        revokeOtherSessions: false,
      }),
    )
    if (result.ok) {
      password.current = password.next = password.again = ''
      toast.success('Your password was changed.')
    } else if (result.offline) passwordError.value = OFFLINE
    else if (isWrongPassword(result)) passwordError.value = 'Your current password is wrong.'
    else passwordError.value = 'Could not change your password. Try again.'
  } finally {
    passwordBusy.value = false
  }
}
</script>

<template>
  <section class="pb-tabbar flex flex-col gap-6 px-4 pt-safe">
    <SubPageHeader
      title="Change Password"
      back="/settings/account"
      back-label="Back to Account Settings"
    />
    <form class="flex flex-col gap-3" novalidate @submit.prevent="changePassword">
      <div class="flex flex-col gap-2">
        <Label for="current-password">Current password</Label>
        <Input
          id="current-password"
          v-model="password.current"
          type="password"
          autocomplete="current-password"
        />
      </div>
      <div class="flex flex-col gap-2">
        <Label for="new-password">New password</Label>
        <Input
          id="new-password"
          v-model="password.next"
          type="password"
          autocomplete="new-password"
        />
      </div>
      <div class="flex flex-col gap-2">
        <Label for="confirm-password">Confirm new password</Label>
        <Input
          id="confirm-password"
          v-model="password.again"
          type="password"
          autocomplete="new-password"
        />
      </div>
      <p v-if="passwordError" role="alert" class="text-sm text-destructive">{{ passwordError }}</p>
      <Button type="submit" class="touch-target w-full" :disabled="passwordBusy">
        Change password
      </Button>
    </form>
  </section>
</template>
