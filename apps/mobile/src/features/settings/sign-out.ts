import { ref } from 'vue'
import { useSessionStore } from '@/features/auth/session'
import { openLocalDb } from '@/lib/local-db'
import { countPending } from '@/lib/local-db/sync-repo'
import { syncAndWait } from '@/lib/sync/runtime'

/**
 * Signing out, with a warning when entries have not reached the account yet. They would be lost with the
 * device copy, so the user can cancel and wait for the network instead.
 */
export function useSignOut() {
  const session = useSessionStore()
  const warning = ref(false)
  const waiting = ref(0)
  const busy = ref(false)

  async function request() {
    if (busy.value) return
    busy.value = true
    try {
      const owner = session.user?.id
      if (owner) {
        // A last try to send them, so most people never see the warning.
        await syncAndWait()
        waiting.value = await countPending(await openLocalDb(), owner)
      }
      if (waiting.value > 0) warning.value = true
      else await session.signOut()
    } finally {
      busy.value = false
    }
  }

  async function confirm() {
    warning.value = false
    await session.signOut()
  }

  function cancel() {
    warning.value = false
  }

  return { warning, waiting, busy, request, confirm, cancel }
}
