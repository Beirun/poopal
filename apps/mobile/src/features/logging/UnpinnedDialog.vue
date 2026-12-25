<script setup lang="ts">
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ add: []; dismiss: []; 'update:open': [open: boolean] }>()
</script>

<template>
  <AlertDialog :open="open" @update:open="emit('update:open', $event)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Add this place to the map?</AlertDialogTitle>
        <AlertDialogDescription>
          Would you like to add and pin a location so other people can find it? An admin reviews it
          first.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel @click="emit('dismiss')">No Thanks</AlertDialogCancel>
        <AlertDialogAction @click="emit('add')">Add</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
