<script setup lang="ts">
import { ArrowLeft, ChevronRight } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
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

const router = useRouter()
const session = useSessionStore()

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
      <h1 class="text-lg font-semibold">Account Settings</h1>
    </header>

    <!-- Grouped like the reference screenshot: a title and a line under it, then a rounded card of rows with
         a chevron, divided by thin lines (FR-074). -->
    <section data-testid="settings-section" class="flex flex-col gap-3">
      <div>
        <h2 class="text-base font-semibold">Profile</h2>
        <p class="text-sm text-muted-foreground">
          Your name, gender, and birthdate. {{ session.user?.email }}
        </p>
      </div>
      <div data-testid="settings-card" class="flex flex-col divide-y rounded-xl border">
        <RouterLink
          to="/settings/account/personal"
          class="touch-target flex items-center justify-between px-4 py-3"
        >
          <span>Personal Info</span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </RouterLink>
      </div>
    </section>

    <section data-testid="settings-section" class="flex flex-col gap-3">
      <div>
        <h2 class="text-base font-semibold">Security</h2>
        <p class="text-sm text-muted-foreground">Your password, and removing your account.</p>
      </div>
      <div data-testid="settings-card" class="flex flex-col divide-y rounded-xl border">
        <RouterLink
          to="/settings/account/password"
          class="touch-target flex items-center justify-between px-4 py-3"
        >
          <span>Change Password</span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </RouterLink>
        <button
          v-if="canDelete"
          type="button"
          class="touch-target flex items-center justify-between px-4 py-3 text-left text-destructive"
          @click="confirming = true"
        >
          <span>Delete account</span>
          <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
        </button>
      </div>
    </section>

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
