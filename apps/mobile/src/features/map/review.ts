import type { LocationDetails } from '@poopal/shared'
import { ref } from 'vue'
import { ApiError } from '@/lib/api-client'
import { services } from '@/lib/services'

export type ReviewAction = 'approve' | 'disapprove'

export interface ReviewTarget {
  id: string
  name: string
  action: ReviewAction
}

export type ReviewResult =
  | { kind: 'decided'; details: LocationDetails }
  | { kind: 'already_decided' }
  | { kind: 'gone' }
  | { kind: 'forbidden' }
  | { kind: 'offline' }

/**
 * The review of one suggestion: ask, then confirm or cancel. Only one can be open at a time, and a decision
 * is sent once (FR-054 to FR-058).
 */
export function useReview() {
  const target = ref<ReviewTarget | null>(null)
  const deciding = ref(false)

  /** Opens the confirmation for a location. Does nothing if one is already open. */
  function ask(item: { id: string; addressText: string }, action: ReviewAction): boolean {
    if (target.value || deciding.value) return false
    target.value = { id: item.id, name: item.addressText, action }
    return true
  }

  /** The admin cancelled, or the time ran out. Ignored while a decision is being sent. */
  function cancel() {
    if (deciding.value) return
    target.value = null
  }

  /** Closes it no matter what, for example when the admin signs out. */
  function close() {
    target.value = null
  }

  /** Sends the confirmed decision. Returns null when there is nothing to send. */
  async function proceed(): Promise<ReviewResult | null> {
    const current = target.value
    if (!current || deciding.value) return null
    deciding.value = true
    try {
      const details = await services().api.post<LocationDetails>(
        `/v1/locations/${current.id}/decision`,
        { decision: current.action },
      )
      return { kind: 'decided', details }
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'already_decided') return { kind: 'already_decided' }
        if (error.code === 'not_found') return { kind: 'gone' }
        if (error.status === 401 || error.status === 403) return { kind: 'forbidden' }
      }
      return { kind: 'offline' }
    } finally {
      deciding.value = false
      target.value = null
    }
  }

  return { target, deciding, ask, cancel, close, proceed }
}

/** What to tell the admin about an outcome, or null when the row changing says it all. */
export function reviewMessage(result: ReviewResult): string | null {
  switch (result.kind) {
    case 'decided':
      return null
    case 'already_decided':
      return 'Another admin already decided this one. Nothing was changed.'
    case 'gone':
      return 'That suggestion is no longer there.'
    case 'forbidden':
      return 'Only admins can review suggestions.'
    case 'offline':
      return "Couldn't reach the server. Check your connection and try again."
  }
}
