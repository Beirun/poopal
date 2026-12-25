import type { LocationDetails, Me, NewLocationInput } from '@poopal/shared'
import { ApiError, NetworkError } from '@/lib/api-client'
import { services } from '@/lib/services'

export interface SubmitResult {
  created: LocationDetails
  /** What to say to the user. An admin's toilet is on the map at once. A regular user's waits for review. */
  message: string
}

/** Sends a suggestion. Throws the API's error as it came, for `explainSubmitError` to turn into words. */
export async function submitSuggestion(
  value: NewLocationInput,
  role: 'user' | 'admin',
): Promise<SubmitResult> {
  const created = await services().api.post<LocationDetails>('/v1/locations', value)
  const message =
    role === 'admin' || created.status === 'approved'
      ? 'Toilet added. It is on the map now.'
      : 'Location submitted for approval. You will see it on the map once an admin approves it.'
  return { created, message }
}

/** What the user should read when sending failed, in plain words that say what to do next. */
export function explainSubmitError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'suggestion_limit_reached':
        return 'You already have 5 suggestions waiting for review. You can add another once one is decided.'
      case 'unauthenticated':
        return 'Your session ended. Sign in again to add this toilet.'
      case 'validation_failed':
        return 'Some of the details could not be accepted. Check them and try again.'
    }
  }
  if (error instanceof NetworkError || (error as Error | undefined)?.name === 'NetworkError') {
    return 'Could not add the location. Check your connection and try again.'
  }
  return 'Could not add the location. Try again in a moment.'
}

/** The server's own count of suggestions waiting, used to correct the app's guess. */
export async function fetchQuota(): Promise<Me['suggestions'] | null> {
  try {
    return (await services().api.get<Me>('/v1/me')).suggestions
  } catch {
    return null
  }
}
