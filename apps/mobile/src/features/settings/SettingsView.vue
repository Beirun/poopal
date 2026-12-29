<script setup lang="ts">
import { ChevronRight, Moon } from '@lucide/vue'
import { RouterLink } from 'vue-router'
import { useSessionStore } from '@/features/auth/session'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useThemeStore } from '@/lib/theme'
import AboutSection from './AboutSection.vue'
import { useSignOut } from './sign-out'

const session = useSessionStore()
const theme = useThemeStore()
const signOut = useSignOut()
</script>

<template>
  <section class="pb-tabbar flex flex-col gap-6 px-4 pt-safe">
    <h1 class="pt-4 text-lg font-semibold">Settings</h1>

    <div data-testid="settings-list" class="flex flex-col gap-3">
      <RouterLink
        v-if="session.isSignedIn"
        to="/settings/account"
        data-testid="account-row"
        class="touch-target flex items-center justify-between rounded-xl border px-4 py-3"
      >
        <span>Account Settings</span>
        <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
      </RouterLink>

      <!-- A regular user's own suggestions with their status. Admins' are approved at once (FR-069). -->
      <RouterLink
        v-if="session.isSignedIn && !session.isAdmin"
        to="/settings/suggestions"
        data-testid="suggestions-row"
        class="touch-target flex items-center justify-between rounded-xl border px-4 py-3"
      >
        <span>Suggestion History</span>
        <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
      </RouterLink>

      <div
        data-testid="dark-row"
        class="touch-target flex items-center justify-between rounded-xl border px-4 py-3"
      >
        <label for="dark-mode" class="flex items-center gap-3">
          <Moon class="size-5" aria-hidden="true" />
          <span>Dark mode</span>
        </label>
        <Switch
          id="dark-mode"
          data-testid="dark-mode-switch"
          :model-value="theme.dark"
          @update:model-value="theme.setDark($event)"
        />
      </div>

      <!-- Below dark mode, for everyone, signed in or not (FR-069, FR-076a). -->
      <RouterLink
        to="/settings/privacy"
        data-testid="privacy-row"
        class="touch-target flex items-center justify-between rounded-xl border px-4 py-3"
      >
        <span>Privacy Policy</span>
        <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
      </RouterLink>
      <RouterLink
        to="/settings/terms"
        data-testid="terms-row"
        class="touch-target flex items-center justify-between rounded-xl border px-4 py-3"
      >
        <span>Terms and Conditions</span>
        <ChevronRight class="size-5 text-muted-foreground" aria-hidden="true" />
      </RouterLink>

      <div v-if="session.isSignedIn" data-testid="logout-row">
        <Button
          type="button"
          variant="outline"
          class="touch-target w-full"
          :disabled="signOut.busy.value"
          @click="signOut.request()"
        >
          Logout
        </Button>
      </div>
      <!-- Stacked, each the full width (FR-070). -->
      <div v-else data-testid="auth-row" class="flex flex-col gap-3">
        <Button as-child class="touch-target w-full">
          <RouterLink to="/sign-in">Sign in</RouterLink>
        </Button>
        <Button as-child variant="outline" class="touch-target w-full">
          <RouterLink to="/sign-up">Sign up</RouterLink>
        </Button>
      </div>
    </div>

    <AboutSection />

    <AlertDialog :open="signOut.warning.value" @update:open="(open) => !open && signOut.cancel()">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Sign out with entries waiting?</AlertDialogTitle>
          <AlertDialogDescription>
            {{ signOut.waiting.value }}
            {{ signOut.waiting.value === 1 ? 'entry has' : 'entries have' }} not been sent to your
            account yet. If you sign out now, they will be lost. Cancel and wait for a connection to
            keep them.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button type="button" variant="outline" @click="signOut.cancel()">Cancel</Button>
          <Button type="button" variant="destructive" @click="signOut.confirm()">
            Sign out anyway
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>
</template>
