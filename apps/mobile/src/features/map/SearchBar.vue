<script setup lang="ts">
import { Search } from '@lucide/vue'
import { Input } from '@/components/ui/input'

const query = defineModel<string>({ required: true })
const emit = defineEmits<{ submit: [] }>()
</script>

<template>
  <!-- A floating pill with the search icon at its right, inside. It searches on submit, never as you type. -->
  <form
    data-testid="search-bar"
    class="pt-safe absolute inset-x-4 top-4 z-30 flex items-center gap-2 rounded-full border bg-background/95 px-4 shadow-lg backdrop-blur"
    role="search"
    @submit.prevent="emit('submit')"
  >
    <Input
      v-model="query"
      type="search"
      name="q"
      placeholder="Search for a place or a toilet"
      aria-label="Search for a place or a toilet"
      autocomplete="off"
      enterkeyhint="search"
      class="h-11 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
    />
    <button
      data-testid="search-submit"
      type="submit"
      class="touch-target flex items-center justify-center"
      aria-label="Search"
    >
      <Search class="size-5" aria-hidden="true" />
    </button>
  </form>
</template>
