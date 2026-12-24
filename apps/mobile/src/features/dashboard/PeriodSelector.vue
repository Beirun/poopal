<script setup lang="ts">
import { PRESETS, type PeriodInput } from './period'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const props = defineProps<{
  selected: PeriodInput['key']
  from: string
  to: string
  error: string
}>()
const emit = defineEmits<{ select: [key: PeriodInput['key']]; range: [from: string, to: string] }>()

const choices = [...PRESETS, { key: 'custom', label: 'Specific range' }] as const

const onFrom = (event: Event) => emit('range', (event.target as HTMLInputElement).value, props.to)
const onTo = (event: Event) => emit('range', props.from, (event.target as HTMLInputElement).value)
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Period">
      <button
        v-for="choice in choices"
        :key="choice.key"
        type="button"
        class="touch-target rounded-full border px-4 text-sm"
        :class="selected === choice.key ? 'bg-primary text-primary-foreground' : 'bg-background'"
        :aria-pressed="selected === choice.key"
        @click="emit('select', choice.key)"
      >
        {{ choice.label }}
      </button>
    </div>
    <div v-if="selected === 'custom'" class="grid grid-cols-2 gap-3">
      <div class="flex flex-col gap-1">
        <Label for="range-from">From</Label>
        <Input id="range-from" name="from" type="date" :model-value="from" @input="onFrom" />
      </div>
      <div class="flex flex-col gap-1">
        <Label for="range-to">To</Label>
        <Input id="range-to" name="to" type="date" :model-value="to" @input="onTo" />
      </div>
    </div>
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
  </div>
</template>
