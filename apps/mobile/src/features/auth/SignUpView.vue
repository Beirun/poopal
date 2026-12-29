<script lang="ts">
import type { Gender as GenderValue } from '@poopal/shared'
import type { Router } from 'vue-router'

const blank = () => ({
  firstName: '',
  lastName: '',
  name: '',
  gender: null as GenderValue | null,
  birthdate: '',
  email: '',
  password: '',
  agreed: false,
})
type Draft = ReturnType<typeof blank>

/**
 * What was typed is kept while the user reads a policy from the agreement's links and comes back, and only
 * then. It lives in memory, with the app's router, and goes once the user leaves for anywhere else.
 */
const drafts = new WeakMap<Router, Draft>()
</script>

<script setup lang="ts">
import { BirthdateSchema, GenderSchema, PersonNameSchema, SignUpSchema } from '@poopal/shared'
import { computed, reactive, ref, toRef } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import GenderPicker from '@/components/GenderPicker.vue'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSessionStore } from './session'

const router = useRouter()
const route = useRoute()
const session = useSessionStore()

type Field = 'firstName' | 'lastName' | 'name' | 'gender' | 'birthdate' | 'email' | 'password'

const form = drafts.get(router) ?? reactive(blank())
drafts.set(router, form)
const agreed = toRef(form, 'agreed')
onBeforeRouteLeave((to) => {
  if (to.name !== 'terms' && to.name !== 'privacy') drafts.delete(router)
})
const errors = ref<Partial<Record<Field, string>>>({})
const failure = ref('')
const busy = ref(false)

/** Sign up stays off until the policies are agreed to (FR-072b). */
const canSubmit = computed(() => agreed.value && !busy.value)

function check(): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {}
  const first = (
    field: Field,
    result: { success: boolean; error?: { issues: { message: string }[] } },
  ) => {
    if (!result.success) found[field] = result.error?.issues[0]?.message ?? 'Check this'
  }
  first('firstName', PersonNameSchema.safeParse(form.firstName))
  first('lastName', PersonNameSchema.safeParse(form.lastName))
  if (form.name.trim()) first('name', PersonNameSchema.safeParse(form.name))
  if (!GenderSchema.safeParse(form.gender).success) found.gender = 'Choose one'
  first('birthdate', BirthdateSchema.safeParse(form.birthdate))
  const account = SignUpSchema.safeParse({ name: 'x', email: form.email, password: form.password })
  if (!account.success)
    for (const issue of account.error.issues) found[issue.path[0] as Field] ??= issue.message
  return found
}

async function submit() {
  failure.value = ''
  if (!agreed.value) return
  errors.value = check()
  if (Object.keys(errors.value).length) return
  busy.value = true
  try {
    const firstName = form.firstName.trim()
    const lastName = form.lastName.trim()
    // Sign-up always creates a regular user. There is no way to ask for another role (FR-028).
    const result = await session.signUp({
      // An empty display name becomes the first and last name together (FR-072a).
      name: form.name.trim() || `${firstName} ${lastName}`,
      email: form.email.trim(),
      password: form.password,
      firstName,
      lastName,
      gender: form.gender!,
      birthdate: form.birthdate,
    })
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
    <h1 class="text-2xl font-semibold">Create an account</h1>
    <form class="flex flex-col gap-4" novalidate @submit.prevent="submit">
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
        <p class="text-xs text-muted-foreground">
          Optional. Your first and last name are used if empty.
        </p>
        <p v-if="errors.name" role="alert" class="text-sm text-destructive">{{ errors.name }}</p>
      </div>
      <div class="flex flex-col gap-2">
        <span id="gender-label" class="text-sm font-medium">Gender</span>
        <GenderPicker v-model="form.gender" labelledby="gender-label" />
        <p v-if="errors.gender" role="alert" class="text-sm text-destructive">
          {{ errors.gender }}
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
        />
        <p v-if="errors.birthdate" role="alert" class="text-sm text-destructive">
          {{ errors.birthdate }}
        </p>
      </div>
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
          autocomplete="new-password"
        />
        <p v-if="errors.password" role="alert" class="text-sm text-destructive">
          {{ errors.password }}
        </p>
      </div>
      <div data-testid="accept-terms-row" class="flex min-h-11 items-center gap-3">
        <Checkbox
          id="accept-terms"
          v-model="agreed"
          class="mt-0.5"
          aria-labelledby="accept-terms-text"
        />
        <p id="accept-terms-text" class="text-sm">
          I agree to the
          <RouterLink to="/settings/terms" class="underline">Terms and Conditions</RouterLink>
          and the
          <RouterLink to="/settings/privacy" class="underline">Privacy Policy</RouterLink>
        </p>
      </div>
      <p v-if="failure" role="alert" class="text-sm text-destructive">{{ failure }}</p>
      <Button type="submit" class="touch-target w-full" :disabled="!canSubmit"
        >Create account</Button
      >
    </form>
    <div class="flex flex-col gap-2 text-center text-sm">
      <RouterLink to="/sign-in" class="touch-target underline"
        >I already have an account</RouterLink
      >
      <RouterLink to="/dashboard" class="touch-target text-muted-foreground"
        >Keep using Poopal without an account</RouterLink
      >
    </div>
  </section>
</template>
