<script setup lang="ts">
import {
  BirthdateSchema,
  PersonNameSchema,
  type Gender,
  type Profile,
  type ProfileUpdate,
} from '@poopal/shared'
import { computed, reactive, ref } from 'vue'
import { toast } from 'vue-sonner'
import GenderPicker from '@/components/GenderPicker.vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSessionStore } from '@/features/auth/session'
import { ApiError, NetworkError } from '@/lib/api-client'
import { services } from '@/lib/services'
import SubPageHeader from './SubPageHeader.vue'

type Field = 'firstName' | 'lastName' | 'name' | 'birthdate'

const session = useSessionStore()

const form = reactive({
  firstName: session.profile.firstName ?? '',
  lastName: session.profile.lastName ?? '',
  name: session.user?.name ?? '',
  gender: session.profile.gender as Gender | null,
  birthdate: session.profile.birthdate ?? '',
})
const errors = ref<Partial<Record<Field, string>>>({})
const failure = ref('')
const busy = ref(false)

/** "March 3, 2027", in the device's own way of writing dates. */
const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
const genderLock = computed(() => session.profile.genderLockedUntil)
const birthdateLock = computed(() => session.profile.birthdateLockedUntil)

/** Only what changed is sent, so an unchanged gender or birthdate never starts a lock (FR-074c). */
function changes(): ProfileUpdate {
  const next: ProfileUpdate = {}
  if (form.firstName.trim() !== (session.profile.firstName ?? ''))
    next.firstName = form.firstName.trim()
  if (form.lastName.trim() !== (session.profile.lastName ?? ''))
    next.lastName = form.lastName.trim()
  if (form.name.trim() !== (session.user?.name ?? '')) next.name = form.name.trim()
  if (form.gender && form.gender !== session.profile.gender) next.gender = form.gender
  if (form.birthdate && form.birthdate !== session.profile.birthdate)
    next.birthdate = form.birthdate
  return next
}

function check(next: ProfileUpdate): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {}
  for (const field of ['firstName', 'lastName', 'name'] as const) {
    const value = next[field]
    if (value === undefined) continue
    const result = PersonNameSchema.safeParse(value)
    if (!result.success) found[field] = result.error.issues[0]?.message
  }
  if (next.birthdate !== undefined) {
    const result = BirthdateSchema.safeParse(next.birthdate)
    if (!result.success) found.birthdate = result.error.issues[0]?.message
  }
  return found
}

async function save() {
  failure.value = ''
  const next = changes()
  errors.value = check(next)
  if (Object.keys(errors.value).length || Object.keys(next).length === 0) return
  busy.value = true
  try {
    const saved = await services().api.patch<Profile & { name: string }>('/v1/me/profile', next)
    const { name, ...profile } = saved
    session.setProfile(profile)
    session.setName(name)
    toast.success('Your details were saved.')
  } catch (error) {
    if (error instanceof NetworkError)
      failure.value = 'No connection. Check your connection and try again.'
    else if (error instanceof ApiError && error.code === 'field_locked')
      failure.value = error.message
    else failure.value = 'Could not save your details. Try again.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="pb-tabbar flex flex-col gap-6 px-4 pt-safe">
    <SubPageHeader
      title="Personal Info"
      back="/settings/account"
      back-label="Back to Account Settings"
    />
    <form class="flex flex-col gap-4" novalidate @submit.prevent="save">
      <div class="grid grid-cols-2 gap-3">
        <div class="flex min-w-0 flex-col gap-2">
          <Label for="first-name">First Name</Label>
          <Input
            id="first-name"
            v-model="form.firstName"
            name="firstName"
            autocomplete="given-name"
          />
          <p v-if="errors.firstName" role="alert" class="text-sm text-destructive">
            {{ errors.firstName }}
          </p>
        </div>
        <div class="flex min-w-0 flex-col gap-2">
          <Label for="last-name">Last Name</Label>
          <Input
            id="last-name"
            v-model="form.lastName"
            name="lastName"
            autocomplete="family-name"
          />
          <p v-if="errors.lastName" role="alert" class="text-sm text-destructive">
            {{ errors.lastName }}
          </p>
        </div>
      </div>
      <div class="flex flex-col gap-2">
        <Label for="display-name">Display name</Label>
        <Input id="display-name" v-model="form.name" name="name" autocomplete="nickname" />
        <p v-if="errors.name" role="alert" class="text-sm text-destructive">{{ errors.name }}</p>
      </div>
      <div class="flex flex-col gap-2">
        <span id="gender-label" class="text-sm font-medium">Gender</span>
        <GenderPicker v-model="form.gender" labelledby="gender-label" :disabled="!!genderLock" />
        <p v-if="genderLock" data-testid="gender-lock" class="text-xs text-muted-foreground">
          Gender can be changed again on {{ longDate(genderLock) }}.
        </p>
      </div>
      <div class="flex flex-col gap-2">
        <Label for="birthdate">Birthdate</Label>
        <Input
          id="birthdate"
          v-model="form.birthdate"
          name="birthdate"
          type="date"
          autocomplete="bday"
          :disabled="!!birthdateLock"
        />
        <p v-if="birthdateLock" data-testid="birthdate-lock" class="text-xs text-muted-foreground">
          Birthdate can be changed again on {{ longDate(birthdateLock) }}.
        </p>
        <p v-if="errors.birthdate" role="alert" class="text-sm text-destructive">
          {{ errors.birthdate }}
        </p>
      </div>
      <p class="text-xs text-muted-foreground">
        Gender and birthdate can each be changed once every 60 days.
      </p>
      <p v-if="failure" role="alert" class="text-sm text-destructive">{{ failure }}</p>
      <Button type="submit" class="touch-target w-full" :disabled="busy">Save</Button>
    </form>
  </section>
</template>
