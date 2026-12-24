// Approved toilet locations for development, around central Manila (14.5995, 120.9842). The browser tests
// use the same position. Fixed ids make the seed safe to run more than once.
import { sql } from 'drizzle-orm'
import type { Db } from '../src/db/client'
import { toiletLocation } from '../src/db/schema'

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
