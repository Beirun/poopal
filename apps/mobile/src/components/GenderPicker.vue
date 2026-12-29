<script setup lang="ts">
import type { Gender } from '@poopal/shared'
import { EyeOff } from '@lucide/vue'

const model = defineModel<Gender | null>({ required: true })
defineProps<{
  /** Locked for 60 days after a change (FR-074c). */
  disabled?: boolean
  /** The id of the label that names the group. */
  labelledby?: string
}>()

const OPTIONS: { value: Gender; label: string }[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'unspecified', label: 'Prefer not to say' },
]
</script>

<template>
  <!-- Three buttons with restroom-sign figures for Male and Female, and an eye crossed out for Prefer not to
       say, read as "kept private" (FR-074b). -->
  <div role="radiogroup" :aria-labelledby="labelledby" class="grid grid-cols-3 gap-2">
    <button
      v-for="option in OPTIONS"
      :key="option.value"
      type="button"
      role="radio"
      :data-gender="option.value"
      :aria-checked="model === option.value ? 'true' : 'false'"
      :disabled="disabled"
      class="touch-target flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-3 text-xs font-medium disabled:opacity-50"
      :class="
        model === option.value
          ? 'border-primary bg-primary text-primary-foreground'
          : 'bg-background text-foreground'
      "
      @click="model = option.value"
    >
      <svg
        v-if="option.value === 'male'"
        data-testid="gender-icon-male"
        viewBox="0 0 24 24"
        class="size-7"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle cx="12" cy="4" r="2.2" />
        <path
          d="M9.2 7.2h5.6c.9 0 1.7.8 1.7 1.7v5.9h-1.8V22h-2.1v-6.4h-1.2V22H9.3v-7.2H7.5V8.9c0-.9.8-1.7 1.7-1.7z"
        />
      </svg>
      <svg
        v-else-if="option.value === 'female'"
        data-testid="gender-icon-female"
        viewBox="0 0 24 24"
        class="size-7"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle cx="12" cy="4" r="2.2" />
        <path
          d="M10.1 7.2h3.8c.7 0 1.3.5 1.5 1.1l2.4 8.2h-2.7V22H13v-5.5h-2V22H8.9v-5.5H6.2l2.4-8.2c.2-.6.8-1.1 1.5-1.1z"
        />
      </svg>
      <EyeOff v-else data-testid="gender-icon-unspecified" class="size-7" aria-hidden="true" />
      {{ option.label }}
    </button>
  </div>
</template>
