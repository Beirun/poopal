<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { previousPath } from '@/router'
import { POLICIES, type PolicyKey } from './policies'

const route = useRoute()
const router = useRouter()
const policy = computed(() => POLICIES[(route.meta.policy as PolicyKey | undefined) ?? 'privacy'])
const openedFrom = previousPath(router)

/** Back to where the page was opened from, Settings or the sign-up form, or Settings when opened directly. */
function back() {
  if (openedFrom) router.back()
  else void router.push('/settings')
}
</script>

<template>
  <!-- A policy page, bundled with the app so it opens with no network (FR-076a). -->
  <section class="pb-tabbar flex flex-col gap-4 px-4 pt-safe">
    <header class="flex items-center gap-2 pt-4">
      <button
        type="button"
        class="touch-target flex items-center justify-center rounded-full"
        aria-label="Back"
        @click="back"
      >
        <ArrowLeft class="size-5" aria-hidden="true" />
      </button>
      <h1 class="text-lg font-semibold">{{ policy.title }}</h1>
    </header>
    <p data-testid="policy-updated" class="text-sm text-muted-foreground">
      Last updated {{ policy.updated }}
    </p>
    <p data-testid="policy-draft" class="rounded-xl border px-4 py-3 text-sm text-muted-foreground">
      Draft: this text will be reviewed before the app launches.
    </p>
    <article class="flex flex-col gap-5 pb-6">
      <section
        v-for="section in policy.sections"
        :key="section.heading"
        class="flex flex-col gap-2"
      >
        <h2 class="text-base font-semibold">{{ section.heading }}</h2>
        <p v-for="(paragraph, index) in section.paragraphs" :key="index" class="text-sm leading-6">
          {{ paragraph }}
        </p>
      </section>
    </article>
  </section>
</template>
