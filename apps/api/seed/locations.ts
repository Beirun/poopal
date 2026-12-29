// Approved toilet locations for development, around central Manila (14.5995, 120.9842). The browser tests
// use the same position. Fixed ids make the seed safe to run more than once.
import { eq, sql } from 'drizzle-orm'
import type { Db } from '../src/db/client'
import { locationVote, toiletLocation, user } from '../src/db/schema'

export interface SeedLocation {
  id: string
  lat: number
  lng: number
  addressText: string
  hasBidet: boolean
  floorNumber: number | null
  nearby: string | null
  otherDetails: string | null
}

export const SEED_LOCATIONS: SeedLocation[] = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    lat: 14.5991,
    lng: 120.9838,
    addressText: 'Plaza Lawton Public Restroom, Ermita, Manila',
    hasBidet: true,
    floorNumber: 0,
    nearby: 'Across from the post office',
    otherDetails: 'Clean, small fee at the door',
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    lat: 14.5979,
    lng: 120.9831,
    addressText: 'City Mall, Ground Floor, Ermita, Manila',
    hasBidet: true,
    floorNumber: 0,
    nearby: 'Next to the food court',
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    lat: 14.6011,
    lng: 120.9859,
    addressText: 'Riverside Cafe, 2nd Floor, Binondo, Manila',
    hasBidet: false,
    floorNumber: 2,
    nearby: 'Up the stairs on the left',
    otherDetails: 'Ask the staff for the key',
  },
  {
    id: '00000000-0000-4000-8000-000000000104',
    lat: 14.5964,
    lng: 120.9807,
    addressText: 'Rizal Park North Entrance Restroom, Manila',
    hasBidet: false,
    floorNumber: null,
    nearby: null,
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000105',
    lat: 14.6029,
    lng: 120.9814,
    addressText: 'San Fernando Gas Station, Binondo, Manila',
    hasBidet: true,
    floorNumber: 0,
    nearby: 'Behind the convenience store',
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000106',
    lat: 14.5938,
    lng: 120.9869,
    addressText: 'Harbor Square Parking Level B1, Manila',
    hasBidet: false,
    floorNumber: -1,
    nearby: 'Near the elevator lobby',
    otherDetails: 'Open until 10 pm',
  },
  {
    id: '00000000-0000-4000-8000-000000000107',
    lat: 14.6047,
    lng: 120.9893,
    addressText: 'Lucky Chinatown Mall, 3rd Floor, Binondo, Manila',
    hasBidet: true,
    floorNumber: 3,
    nearby: 'Beside the cinema entrance',
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000108',
    lat: 14.5952,
    lng: 120.9778,
    addressText: 'Intramuros Visitor Center, Manila',
    hasBidet: false,
    floorNumber: 0,
    nearby: 'Inside the courtyard',
    otherDetails: 'Wheelchair accessible',
  },
]

export interface SeedPending extends SeedLocation {
  /** Who suggested it. */
  by: string
}

// Suggestions waiting for review. The second test user has exactly five, so the add button can be seen
// grayed out (FR-038). The first test user has two, and has room for more.
export const SEED_PENDING: SeedPending[] = [
  {
    id: '00000000-0000-4000-8000-000000000201',
    by: 'user@poopal.test',
    lat: 14.6003,
    lng: 120.9851,
    addressText: 'Binondo Church Side Restroom, Manila',
    hasBidet: false,
    floorNumber: 0,
    nearby: 'Beside the church gate',
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    by: 'user@poopal.test',
    lat: 14.5968,
    lng: 120.9822,
    addressText: 'Fort Santiago Visitor Restroom, Intramuros, Manila',
    hasBidet: true,
    floorNumber: null,
    nearby: null,
    otherDetails: 'Behind the ticket booth',
  },
  {
    id: '00000000-0000-4000-8000-000000000211',
    by: 'user2@poopal.test',
    lat: 14.6021,
    lng: 120.9879,
    addressText: 'Divisoria Market Restroom A, Manila',
    hasBidet: false,
    floorNumber: 1,
    nearby: 'Next to the fruit stalls',
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000212',
    by: 'user2@poopal.test',
    lat: 14.6033,
    lng: 120.9884,
    addressText: 'Divisoria Market Restroom B, Manila',
    hasBidet: false,
    floorNumber: 2,
    nearby: null,
    otherDetails: 'Small fee',
  },
  {
    id: '00000000-0000-4000-8000-000000000213',
    by: 'user2@poopal.test',
    lat: 14.5985,
    lng: 120.9866,
    addressText: 'Escolta Arcade Restroom, Manila',
    hasBidet: true,
    floorNumber: 0,
    nearby: 'Inside the arcade',
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000214',
    by: 'user2@poopal.test',
    lat: 14.5959,
    lng: 120.9849,
    addressText: 'Post Office Building Restroom, Manila',
    hasBidet: false,
    floorNumber: 3,
    nearby: 'Near the stairs',
    otherDetails: null,
  },
  {
    id: '00000000-0000-4000-8000-000000000215',
    by: 'user2@poopal.test',
    lat: 14.5947,
    lng: 120.9812,
    addressText: 'Manila Cathedral Garden Restroom, Intramuros',
    hasBidet: true,
    floorNumber: null,
    nearby: null,
    otherDetails: 'Open on weekends only',
  },
]

/** Adds the sample locations as approved. Running it again changes nothing. */
export async function seedLocations(db: Db) {
  for (const location of SEED_LOCATIONS) {
    await db
      .insert(toiletLocation)
      .values({
        id: location.id,
        geom: sql`ST_SetSRID(ST_MakePoint(${location.lng}, ${location.lat}), 4326)::geography` as unknown as string,
        addressText: location.addressText,
        hasBidet: location.hasBidet,
        floorNumber: location.floorNumber,
        nearby: location.nearby,
        otherDetails: location.otherDetails,
        status: 'approved',
        decidedAt: new Date(),
      })
      .onConflictDoNothing({ target: toiletLocation.id })
  }
}

/** Adds the pending suggestions, each owned by its user. Safe to run again. */
export async function seedPending(db: Db) {
  for (const suggestion of SEED_PENDING) {
    const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.email, suggestion.by))
    if (!owner) throw new Error(`Seed user ${suggestion.by} does not exist yet`)
    await db
      .insert(toiletLocation)
      .values({
        id: suggestion.id,
        geom: sql`ST_SetSRID(ST_MakePoint(${suggestion.lng}, ${suggestion.lat}), 4326)::geography` as unknown as string,
        addressText: suggestion.addressText,
        hasBidet: suggestion.hasBidet,
        floorNumber: suggestion.floorNumber,
        nearby: suggestion.nearby,
        otherDetails: suggestion.otherDetails,
        status: 'pending',
        submittedBy: owner.id,
      })
      .onConflictDoNothing({ target: toiletLocation.id })
    await seedOwnUpvote(db, suggestion.id, owner.id)
  }
}

/** A new suggestion starts with its submitter's upvote (FR-045), and so does a seeded one. */
export async function seedOwnUpvote(db: Db, locationId: string, userId: string) {
  await db
    .insert(locationVote)
    .values({ locationId, userId, value: 1 })
    .onConflictDoNothing({ target: [locationVote.locationId, locationVote.userId] })
}
