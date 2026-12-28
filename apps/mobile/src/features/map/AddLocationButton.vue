<script setup lang="ts">
import { Check, Plus, Toilet, X } from '@lucide/vue'
import { motion } from 'motion-v'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSessionStore } from '@/features/auth/session'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { DURATION, TRANSITION } from '@/lib/motion'
import { useAddFlowRequest } from '@/stores/add-flow-request'
import { useAddFlow } from './add-flow'

const props = defineProps<{ hidden?: boolean }>()
const emit = defineEmits<{ signInRequired: [] }>()

const session = useSessionStore()
const flow = useAddFlow()
const request = useAddFlowRequest()

/** At the limit, and not already in the middle of a suggestion, so the user can always finish or cancel. */
const limited = computed(() => session.atSuggestionLimit && !flow.active)
const tooltipOpen = ref(false)

const LIMIT_MESSAGE = computed(() => {
  const limit = session.suggestions.limit ?? 5
  return `You have ${limit} suggestions waiting for review. You can add another once one is decided.`
})

const label = computed(() => {
  if (limited.value) return 'Add a toilet is unavailable: your suggestion limit is reached'
  return { add: 'Add a toilet', cancel: 'Cancel adding a toilet', confirm: 'Confirm the pin' }[
    flow.icon
  ]
})

function press() {
  if (!session.isSignedIn) {
    emit('signInRequired')
    return
  }
  if (limited.value) {
    // A gray button explains itself instead of starting anything (FR-038).
    tooltipOpen.value = !tooltipOpen.value
    return
  }
  tooltipOpen.value = false
  flow.press()
}

// Tapping anywhere else closes the tooltip. The button's own taps are handled by press().
const onOutside = (event: Event) => {
  if (!tooltipOpen.value) return
  const target = event.target
  if (
    target instanceof Element &&
    target.closest('[data-testid="add-button"], [data-slot="tooltip-content"]')
  )
    return
  tooltipOpen.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', onOutside, true)
  // Coming from the Unpinned Location dialog at the limit: show why the button is gray (US2 scenario 16).
  if (request.consumeBlocked() && limited.value) tooltipOpen.value = true
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))

// A place was freed (a quota event arrived), or the user started the flow: the tooltip has no more to say.
watch(limited, (now) => {
  if (!now) tooltipOpen.value = false
})
</script>

<template>
  <TooltipProvider :delay-duration="0">
    <Tooltip :open="tooltipOpen && limited" @update:open="() => {}">
      <TooltipTrigger as-child>
        <motion.button
          type="button"
          data-testid="add-button"
          :data-icon="flow.icon"
          :aria-label="label"
          :aria-disabled="limited"
          :data-hidden="props.hidden ? 'true' : 'false'"
          :aria-hidden="props.hidden ? 'true' : undefined"
          :inert="props.hidden"
          :tabindex="props.hidden ? -1 : undefined"
          :animate="{
            scale: props.hidden ? 0.6 : 1,
            opacity: props.hidden ? 0 : limited ? 0.5 : 1,
          }"
          :initial="false"
          class="touch-target fixed right-4 bottom-[calc(5.5rem+var(--safe-bottom))] z-40 flex size-14 items-center justify-center rounded-full border bg-background text-foreground shadow-lg"
          :class="[props.hidden ? 'pointer-events-none' : '', limited ? 'opacity-50' : '']"
          :while-press="limited ? undefined : { scale: 0.94 }"
          :transition="TRANSITION(DURATION.fast)"
          @click="press"
        >
          <span v-if="flow.icon === 'add'" class="relative" data-testid="icon-add">
            <Toilet class="size-6" data-testid="icon-toilet" aria-hidden="true" />
            <Plus
              class="absolute -top-1.5 -right-2 size-3.5 rounded-full bg-background stroke-[3]"
              data-testid="icon-plus"
              aria-hidden="true"
            />
          </span>
          <X
            v-else-if="flow.icon === 'cancel'"
            class="size-6"
            data-testid="icon-x"
            aria-hidden="true"
          />
          <Check v-else class="size-6" data-testid="icon-check" aria-hidden="true" />
        </motion.button>
      </TooltipTrigger>
      <TooltipContent side="left" :side-offset="12" class="max-w-56 text-left">
        {{ LIMIT_MESSAGE }}
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>
