import type { LocationStatus } from '@poopal/shared'

const BADGES: Record<
  LocationStatus,
  { label: string; variant: 'default' | 'outline' | 'destructive' }
> = {
  approved: { label: 'Approved', variant: 'default' },
  pending: { label: 'Pending', variant: 'outline' },
  disapproved: { label: 'Disapproved', variant: 'destructive' },
}

/** The word and style the list and the details use for a location's review status. */
export const statusBadge = (status: LocationStatus) => BADGES[status]

/** "Ground floor", "Basement 1", "Floor 3", or null when no floor was given. */
export function floorLabel(floor: number | null | undefined): string | null {
  if (floor === null || floor === undefined) return null
  return floor === 0 ? 'Ground floor' : floor < 0 ? `Basement ${Math.abs(floor)}` : `Floor ${floor}`
}
