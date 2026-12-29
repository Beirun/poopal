<script setup lang="ts">
import type { ListItem, LocationDetails, VoteChoice } from '@poopal/shared'
import { ArrowBigDown, ArrowBigUp, ArrowLeft, Check, Toilet, X } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import EmptyMascot from '@/components/EmptyMascot.vue'
import TimedBanner from '@/components/TimedBanner.vue'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import ListDetailsView from './ListDetailsView.vue'
import type { ListDetailsProblem, ListStatus } from './use-list'
import { canVote, nextVote } from './votes'

const props = defineProps<{
  open: boolean
  items: ListItem[]
  status: ListStatus
  hasMore: boolean
  /** The last request for more rows failed. */
  moreFailed: boolean
  /** The row whose details are shown in place of the list, or null for the list. */
  selectedId: string | null
  details: LocationDetails | null
  detailsProblem: ListDetailsProblem
  /** The viewer is an admin: pending rows get a check and an X (FR-053). */
  isAdmin?: boolean
  /** The row whose decision is being sent, so its buttons are off. */
  deciding?: string | null
  /** Someone is signed in: rows show their vote count, and a regular user gets vote buttons (FR-050). */
  signedIn?: boolean
  /** The last vote could not be saved (FR-052d). */
  voteError?: boolean
}>()
const emit = defineEmits<{
  'update:open': [open: boolean]
  select: [id: string]
  back: []
  retry: []
  loadMore: []
  review: [id: string, action: 'approve' | 'disapprove']
  vote: [id: string, choice: VoteChoice]
  /** Show this location's pin on the main map, with the drawer put away for now (FR-051a). */
  viewInMap: [place: { id: string; lat: number; lng: number }]
  dismissVoteError: []
}>()

const viewer = computed(() => ({
  signedIn: props.signedIn === true,
  admin: props.isAdmin === true,
}))
/** The row whose grayed-out arrow a signed-out visitor tapped, so it says why (FR-050). */
const signInTip = ref<{ id: string; dir: 'up' | 'down' } | null>(null)
const DIRECTIONS = ['up', 'down'] as const

function tapVote(item: ListItem, tapped: 'up' | 'down') {
  if (!props.signedIn) {
    signInTip.value = { id: item.id, dir: tapped }
    return
  }
  emit('vote', item.id, nextVote(item.myVote, tapped))
}

// A tap anywhere but on an arrow closes the tooltip. A tap on an arrow is handled by tapVote.
function onOutside(event: Event) {
  if (!signInTip.value) return
  const target = event.target
  if (
    target instanceof Element &&
    target.closest('[data-testid="upvote"], [data-testid="downvote"]')
  )
    return
  signInTip.value = null
}
watch(signInTip, (tip) =>
  tip
    ? document.addEventListener('pointerdown', onOutside, true)
    : document.removeEventListener('pointerdown', onOutside, true),
)
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))
watch(
  () => props.open,
  (open) => {
    if (!open) signInTip.value = null
  },
)

const scroller = ref<HTMLElement | null>(null)
let savedTop = 0

// The list stays in the page while the details are shown, and its place is remembered and put back, so
// going back never sends the user to the top (scenario 6).
watch(
  () => props.selectedId,
  (id, was) => {
    if (id && !was && scroller.value) savedTop = scroller.value.scrollTop
  },
  { flush: 'pre' },
)
watch(
  () => props.selectedId,
  async (id, was) => {
    if (!id && was) {
      await nextTick()
      if (scroller.value) scroller.value.scrollTop = savedTop
    }
  },
)

const selectedTitle = computed(
  () =>
    props.details?.addressText ??
    props.items.find((i) => i.id === props.selectedId)?.addressText ??
    'Toilet',
)
</script>

<template>
  <Drawer :open="open" @update:open="emit('update:open', $event)">
    <DrawerContent
      class="data-[swipe-direction=down]:mt-0 data-[swipe-direction=down]:h-dvh data-[swipe-direction=down]:max-h-none data-[swipe-direction=down]:rounded-none"
    >
      <div class="relative flex h-full min-h-0 flex-col pt-safe pb-safe">
        <!-- A banner inside the drawer, since the drawer covers the map's own banners (FR-004a). -->
        <div
          class="pointer-events-none absolute inset-x-4 top-[calc(4.5rem+var(--safe-top))] z-10 *:pointer-events-auto"
        >
          <TimedBanner
            data-testid="vote-error"
            :open="voteError === true"
            @close="emit('dismissVoteError')"
          >
            Couldn't save your vote. You may be offline.
          </TimedBanner>
        </div>
        <!-- No X button (FR-004c): the drawer closes with a swipe down, the back button, or Escape. -->
        <header class="flex min-h-17 items-center gap-2 px-4 py-3">
          <button
            v-if="selectedId"
            type="button"
            class="touch-target flex items-center justify-center rounded-full"
            aria-label="Back"
            @click="emit('back')"
          >
            <ArrowLeft class="size-5" aria-hidden="true" />
          </button>
          <div class="min-w-0 flex-1">
            <DrawerTitle class="text-lg font-semibold">{{
              selectedId ? 'Details' : 'User Suggested Locations'
            }}</DrawerTitle>
            <DrawerDescription class="sr-only">{{
              selectedId ? 'Everything known about this toilet' : 'Suggestions waiting for review'
            }}</DrawerDescription>
          </div>
        </header>

        <!-- The list stays underneath while the details slide in over it from the right (FR-051), and
             cannot be reached while it is covered. -->
        <div class="relative flex min-h-0 flex-1 flex-col">
          <div
            data-testid="list-view"
            :aria-hidden="selectedId ? 'true' : undefined"
            :inert="selectedId ? true : undefined"
            class="flex min-h-0 flex-1 flex-col"
          >
            <div ref="scroller" data-testid="list-scroll" class="min-h-0 flex-1 overflow-y-auto">
              <p
                v-if="status === 'offline'"
                role="alert"
                class="flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted-foreground"
              >
                <span>Can't load the list. You may be offline.</span>
                <button
                  type="button"
                  data-testid="list-retry"
                  class="touch-target rounded-full border px-3"
                  @click="emit('retry')"
                >
                  Try again
                </button>
              </p>
              <p
                v-else-if="status === 'loading' && items.length === 0"
                data-testid="list-loading"
                role="status"
                class="px-4 py-3 text-sm text-muted-foreground"
              >
                Loading...
              </p>
              <div
                v-else-if="status === 'ready' && items.length === 0"
                data-testid="list-empty"
                role="status"
                class="flex flex-col items-center gap-3 px-4 pt-12 pb-6 text-center text-sm text-muted-foreground"
              >
                <EmptyMascot class="h-32 w-auto" />
                <p>No suggestions are waiting for review.</p>
              </div>

              <TooltipProvider :delay-duration="0">
                <ul v-if="items.length" class="divide-y">
                  <li v-for="item in items" :key="item.id">
                    <div
                      data-testid="list-row"
                      :data-id="item.id"
                      :data-status="item.status"
                      class="flex w-full items-center overflow-hidden"
                    >
                      <button
                        type="button"
                        data-testid="row-open"
                        :aria-label="item.addressText"
                        class="touch-target flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left"
                        @click="emit('select', item.id)"
                      >
                        <Toilet class="size-5 shrink-0" aria-hidden="true" />
                        <span data-testid="row-text" class="min-w-0 flex-1 truncate text-sm">{{
                          item.addressText
                        }}</span>
                      </button>
                      <div
                        v-if="isAdmin && item.status === 'pending'"
                        class="flex shrink-0 items-center gap-2 py-2 pr-4 pl-3"
                      >
                        <span
                          data-testid="vote-count"
                          :aria-label="`${item.voteCount} votes`"
                          class="min-w-6 text-center text-sm tabular-nums text-muted-foreground"
                          >{{ item.voteCount }}</span
                        >
                        <button
                          type="button"
                          data-testid="approve-button"
                          :aria-label="`Approve ${item.addressText}`"
                          :disabled="deciding === item.id"
                          class="touch-target flex size-11 shrink-0 items-center justify-center rounded-full border disabled:opacity-50"
                          @click="emit('review', item.id, 'approve')"
                        >
                          <Check class="size-5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          data-testid="disapprove-button"
                          :aria-label="`Disapprove ${item.addressText}`"
                          :disabled="deciding === item.id"
                          class="touch-target flex size-11 shrink-0 items-center justify-center rounded-full border disabled:opacity-50"
                          @click="emit('review', item.id, 'disapprove')"
                        >
                          <X class="size-5" aria-hidden="true" />
                        </button>
                      </div>
                      <div
                        v-else
                        class="relative flex shrink-0 items-center py-2 pl-2"
                        :class="isAdmin ? 'pr-4' : 'pr-2'"
                      >
                        <!-- The count, then an upvote and a downvote button, as the request put it (FR-050).
                         Signed out, the arrows are grayed out and a tap explains why. Every row is pending, so
                         there is no status label. -->
                        <span
                          data-testid="vote-count"
                          :aria-label="`${item.voteCount} votes`"
                          class="min-w-6 text-center text-sm tabular-nums"
                          :class="isAdmin ? 'text-muted-foreground' : ''"
                          >{{ item.voteCount }}</span
                        >
                        <template v-if="!isAdmin">
                          <Tooltip
                            v-for="dir in DIRECTIONS"
                            :key="dir"
                            :open="signInTip?.id === item.id && signInTip.dir === dir"
                            @update:open="() => {}"
                          >
                            <TooltipTrigger as-child>
                              <button
                                type="button"
                                :data-testid="`${dir}vote`"
                                :aria-label="`${dir === 'up' ? 'Upvote' : 'Downvote'} ${item.addressText}`"
                                :aria-pressed="item.myVote === dir ? 'true' : 'false'"
                                :disabled="signedIn && !canVote(item, viewer)"
                                :aria-disabled="signedIn ? undefined : 'true'"
                                class="touch-target flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
                                :class="signedIn ? '' : 'opacity-40'"
                                @click="tapVote(item, dir)"
                              >
                                <ArrowBigUp
                                  v-if="dir === 'up'"
                                  class="size-5"
                                  :class="item.myVote === 'up' ? 'fill-current' : ''"
                                  aria-hidden="true"
                                />
                                <ArrowBigDown
                                  v-else
                                  class="size-5"
                                  :class="item.myVote === 'down' ? 'fill-current' : ''"
                                  aria-hidden="true"
                                />
                              </button>
                            </TooltipTrigger>
                            <!-- Signed out, a tap on a grayed-out arrow says why (FR-050). -->
                            <TooltipContent data-testid="vote-tooltip" side="top" :side-offset="4">
                              Sign in to vote
                            </TooltipContent>
                          </Tooltip>
                        </template>
                      </div>
                    </div>
                  </li>
                </ul>
              </TooltipProvider>

              <div v-if="hasMore" class="flex justify-center p-4">
                <button
                  type="button"
                  data-testid="list-more"
                  class="touch-target rounded-full border px-4 text-sm"
                  @click="emit('loadMore')"
                >
                  {{ moreFailed ? "Couldn't load more. Try again" : 'Show more' }}
                </button>
              </div>
            </div>
          </div>

          <Transition name="details-slide">
            <div
              v-if="selectedId"
              data-testid="details-slide"
              class="absolute inset-0 flex flex-col bg-popover"
            >
              <ListDetailsView
                :details="details"
                :problem="detailsProblem"
                :title="selectedTitle"
                @view-in-map="emit('viewInMap', $event)"
              />
            </div>
          </Transition>
        </div>
      </div>
    </DrawerContent>
  </Drawer>
</template>

<style scoped>
/* The details slide in from the right over the list, and back out to the right (FR-051, FR-004). */
.details-slide-enter-active {
  animation: details-slide-in 250ms cubic-bezier(0.32, 0.72, 0, 1);
}
.details-slide-leave-active {
  animation: details-slide-out 200ms ease-in;
}
@keyframes details-slide-in {
  from {
    transform: translateX(100%);
  }
  to {
    transform: none;
  }
}
@keyframes details-slide-out {
  from {
    transform: none;
  }
  to {
    transform: translateX(100%);
  }
}
</style>
