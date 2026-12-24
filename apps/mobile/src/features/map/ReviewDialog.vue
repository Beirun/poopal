<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { systemClock, type Clock } from '@/lib/clock'

const props = withDefaults(
  defineProps<{
    open: boolean
    action: 'approve' | 'disapprove'
    /** The location's text. */
    name: string
    /** The decision is being sent. Both buttons are off until it is answered. */
    busy?: boolean
    /** Seconds the admin has to confirm (FR-054). */
    seconds?: number
    /** Time comes from here, so a test can move it. */
    clock?: Clock
  }>(),
  { busy: false, seconds: 10, clock: () => systemClock },
)
const emit = defineEmits<{
  'update:open': [open: boolean]
  proceed: []
  cancel: []
  /** The countdown reached zero. The decision is not applied. */
  expire: []
}>()

const total = computed(() => props.seconds * 1000)
const left = ref(total.value)
let deadline = 0
let timer: ReturnType<typeof setInterval> | null = null

const percent = computed(() => Math.round((left.value / total.value) * 100))
const secondsLeft = computed(() => Math.ceil(left.value / 1000))
const verb = computed(() => (props.action === 'approve' ? 'approved' : 'disapproved'))

function stop() {
  if (timer) clearInterval(timer)
  timer = null
}

/** Looks at the clock, never counts ticks: a phone that slept through the countdown still expires on time. */
function tick(): boolean {
  if (!props.open) return false
  left.value = Math.max(0, deadline - props.clock.now().getTime())
  if (left.value > 0) return false
  expire()
  return true
}

function expire() {
  stop()
  emit('expire')
  emit('update:open', false)
}

function start() {
  stop()
  deadline = props.clock.now().getTime() + total.value
  left.value = total.value
  timer = setInterval(tick, 100)
}

watch(
  () => props.open,
  (open) => (open ? start() : stop()),
  { immediate: true },
)

function proceed() {
  // Time may have run out while the timers were asleep, so look once more before applying anything.
  if (tick() || !props.open || props.busy) return
  stop()
  emit('proceed')
}

function cancel() {
  if (props.busy) return
  stop()
  emit('cancel')
}

const onVisible = () => void tick()
onMounted(() => document.addEventListener('visibilitychange', onVisible))
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisible)
  stop()
})
</script>

<template>
  <AlertDialog :open="open" @update:open="(value: boolean) => !value && cancel()">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {{ action === 'approve' ? 'Approve this location?' : 'Disapprove this location?' }}
        </AlertDialogTitle>
        <AlertDialogDescription>
          <span class="font-medium text-foreground">{{ name }}</span> will be {{ verb }}.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div class="flex flex-col gap-1">
        <Progress
          data-testid="review-countdown"
          :model-value="percent"
          :aria-valuenow="percent"
          aria-label="Time left to confirm"
        />
        <p data-testid="review-seconds" class="text-right text-xs text-muted-foreground">
          {{ secondsLeft }} {{ secondsLeft === 1 ? 'second' : 'seconds' }} left
        </p>
      </div>
      <AlertDialogFooter>
        <Button type="button" variant="outline" :disabled="busy" @click="cancel">Cancel</Button>
        <Button type="button" :disabled="busy" @click="proceed">Proceed</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
