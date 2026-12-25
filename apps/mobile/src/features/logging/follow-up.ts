import type { Router } from 'vue-router'
import type { useSessionStore } from '@/features/auth/session'
import type { useAddFlowRequest } from '@/stores/add-flow-request'

/**
 * What happens when someone taps Add after saving an Unpinned Location entry (FR-022).
 * - Signed out: they are asked to sign in, and the add flow does not start.
 * - At the suggestion limit: the Map tab opens, the flow does not start, and the gray add button explains.
 * - Otherwise: the Map tab opens and the add flow starts as if they had tapped the add button.
 */
export async function followUpAfterUnpinned(
  router: Router,
  session: ReturnType<typeof useSessionStore>,
  request: ReturnType<typeof useAddFlowRequest>,
) {
  if (!session.isSignedIn) {
    await router.push({ path: '/sign-in', query: { redirect: '/map' } })
    return
  }
  const { pending, limit } = session.suggestions
  const atLimit = !session.isAdmin && limit !== null && pending >= limit
  if (atLimit) request.block()
  else request.request()
  await router.push('/map')
}
