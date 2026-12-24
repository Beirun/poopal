<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { toast } from 'vue-sonner'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { attempt, isWrongPassword } from '@/features/auth/attempt'
import { useSessionStore } from '@/features/auth/session'
import { services } from '@/lib/services'

const NAME_MAX = 60
const PASSWORD_MIN = 8
const PASSWORD_MAX = 128
const OFFLINE = 'No connection. Check your connection and try again.'

const router = useRouter()
const session = useSessionStore()

// --- Display name -------------------------------------------------------------------------------------
const name = ref(session.user?.name ?? '')
const nameError = ref('')
const nameBusy = ref(false)

async function saveName() {
  nameError.value = ''
  const next = name.value.trim()
  if (next === '') {
    nameError.value = 'Enter your name.'
    return
  }
  if (next.length > NAME_MAX) {
    nameError.value = `Keep your name to ${NAME_MAX} characters or fewer.`
    return
  }
  if (next === session.user?.name) return
  nameBusy.value = true
  try {
    const result = await attempt(() => services().auth.updateUser({ name: next }))
    if (result.ok) {
      session.setName(next)
      name.value = next
      toast.success('Your name was saved.')
    } else nameError.value = result.offline ? OFFLINE : 'Could not save your name. Try again.'
  } finally {
    nameBusy.value = false
  }
}

// --- Password -----------------------------------------------------------------------------------------
const password = reactive({ current: '', next: '', again: '' })
const passwordError = ref('')
const passwordBusy = ref(false)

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

// --- Deleting the account -----------------------------------------------------------------------------
const confirming = ref(false)
const deletePassword = ref('')
const deleteError = ref('')
const deleting = ref(false)

// What was typed is forgotten whenever the dialog closes.
watch(confirming, (open) => {
  if (!open) {
    deletePassword.value = ''
    deleteError.value = ''
  }
})

async function deleteAccount() {
  deleteError.value = ''
  if (deletePassword.value === '') {
    deleteError.value = 'Enter your password to delete your account.'
    return
  }
  deleting.value = true
  try {
    const result = await attempt(() =>
      services().auth.deleteUser({ password: deletePassword.value }),
    )
    if (result.ok) {
      confirming.value = false
      await session.finishAccountDeletion()
      toast.success('Your account was deleted.')
      await router.push('/dashboard')
    } else if (result.offline)
      deleteError.value = 'Could not delete your account. Check your connection and try again.'
    else if (isWrongPassword(result)) deleteError.value = 'That password is wrong.'
    else deleteError.value = 'Could not delete your account. Try again.'
  } finally {
    deleting.value = false
  }
}

/** Admin accounts are removed by the team, not in the app (FR-075). */
const canDelete = computed(() => !session.isAdmin)
</script>

<template>
  <section class="pb-tabbar flex flex-col gap-8 px-4 pt-safe">
    <header class="flex items-center gap-2 pt-4">
      <RouterLink
        to="/settings"
        class="touch-target flex items-center justify-center rounded-full"
        aria-label="Back to Settings"
      >
        <ArrowLeft class="size-5" aria-hidden="true" />
      </RouterLink>
      <h1 class="text-lg font-semibold">Account settings</h1>
    </header>

    <form class="flex flex-col gap-3" novalidate @submit.prevent="saveName">
      <h2 class="text-base font-semibold">Profile</h2>
      <p class="text-sm text-muted-foreground">{{ session.user?.email }}</p>
      <div class="flex flex-col gap-2">
        <Label for="display-name">Display name</Label>
        <Input id="display-name" v-model="name" name="name" autocomplete="name" />
      </div>
      <p v-if="nameError" role="alert" class="text-sm text-destructive">{{ nameError }}</p>
      <Button type="submit" class="touch-target w-full" :disabled="nameBusy">Save name</Button>
    </form>

    <form class="flex flex-col gap-3" novalidate @submit.prevent="changePassword">
      <h2 class="text-base font-semibold">Password</h2>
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

    <div v-if="canDelete" class="flex flex-col gap-3">
      <h2 class="text-base font-semibold">Delete account</h2>
      <p class="text-sm text-muted-foreground">
        Removes your entries and personal details for good. Toilets you suggested stay on the map
        without your name.
      </p>
      <Button
        type="button"
        variant="destructive"
        class="touch-target w-full"
        @click="confirming = true"
      >
        Delete account
      </Button>
    </div>

    <AlertDialog v-if="canDelete" v-model:open="confirming">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription>
            Your entries and personal details will be removed permanently, and you will be signed
            out. Locations you suggested stay in place with no name attached. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form class="flex flex-col gap-2" novalidate @submit.prevent="deleteAccount">
          <Label for="delete-password">Password</Label>
          <Input
            id="delete-password"
            v-model="deletePassword"
            type="password"
            autocomplete="current-password"
          />
          <p v-if="deleteError" role="alert" class="text-sm text-destructive">{{ deleteError }}</p>
        </form>
        <AlertDialogFooter>
          <Button type="button" variant="outline" :disabled="deleting" @click="confirming = false">
            Cancel
          </Button>
          <Button type="button" variant="destructive" :disabled="deleting" @click="deleteAccount">
            Delete my account
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>
</template>
