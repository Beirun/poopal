<script lang="ts" setup>
import type { DrawerOpenChangeDetails, DrawerRootEmits, DrawerRootProps } from 'reka-ui'
import { DrawerRoot, useForwardPropsEmits } from 'reka-ui'
import { useBackCloses } from '@/lib/back-closes'
import { useReturnFocus } from '@/lib/return-focus'

const props = defineProps<DrawerRootProps>()

const emits = defineEmits<DrawerRootEmits>()

const forwarded = useForwardPropsEmits(props, emits)
useReturnFocus(() => props.open)
// Back (Android's button or the browser's) closes the drawer before it leaves the screen. Like any other way of
// closing, the listener may cancel it, and then the drawer stays open.
useBackCloses(
  () => props.open,
  () => {
    let canceled = false
    const details: DrawerOpenChangeDetails = {
      reason: 'cancel',
      cancel: () => {
        canceled = true
      },
      get isCanceled() {
        return canceled
      },
    }
    emits('update:open', false, details)
    return !canceled
  },
)
</script>

<template>
  <DrawerRoot
    v-slot="slotProps"
    v-bind="forwarded"
  >
    <slot v-bind="slotProps" />
  </DrawerRoot>
</template>
