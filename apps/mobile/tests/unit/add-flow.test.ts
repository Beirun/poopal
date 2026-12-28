// @vitest-environment node
// The add-a-toilet flow as a state machine (US5 scenarios 1 to 3 and 9; FR-040 to FR-044).
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test } from 'vitest'
import { useAddFlow } from '../../src/features/map/add-flow'
import { useAddFlowRequest } from '../../src/stores/add-flow-request'

const spot = { lat: 14.6, lng: 121 }
const elsewhere = { lat: 14.7, lng: 121.1 }

beforeEach(() => setActivePinia(createPinia()))

describe('starting', () => {
  test('begins idle, with nothing hidden and nothing pinned', () => {
    const flow = useAddFlow()
    expect(flow.state).toBe('idle')
    expect(flow.active).toBe(false)
    expect(flow.pin).toBeNull()
    expect(flow.hidesFloatingUi).toBe(false)
  })

  test('start moves to pinning and hides the floating controls (scenario 1)', () => {
    const flow = useAddFlow()
    flow.start()
    expect(flow.state).toBe('pinning')
    expect(flow.active).toBe(true)
    expect(flow.hidesFloatingUi).toBe(true)
    expect(flow.prompt).toMatch(/pin a location/i)
  })

  test('starting again while it is running changes nothing', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    flow.start()
    expect(flow.state).toBe('pinned')
    expect(flow.pin).toEqual(spot)
  })
})

describe('pinning (scenario 2)', () => {
  test('tapping the map places a pin and moves to pinned', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    expect(flow.state).toBe('pinned')
    expect(flow.pin).toEqual(spot)
    expect(flow.prompt).toBe('')
  })

  test('tapping somewhere else moves the pin and stays pinned', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    flow.placePin(elsewhere)
    expect(flow.state).toBe('pinned')
    expect(flow.pin).toEqual(elsewhere)
  })

  test('taps are ignored when the flow is not running', () => {
    const flow = useAddFlow()
    flow.placePin(spot)
    expect(flow.state).toBe('idle')
    expect(flow.pin).toBeNull()
  })

  test('taps are ignored while the form is open or being sent', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    flow.confirmPin()
    flow.placePin(elsewhere)
    expect(flow.pin).toEqual(spot)
    flow.beginSubmit()
    flow.placePin(elsewhere)
    expect(flow.pin).toEqual(spot)
  })

  test('refuses a position that is not on the globe', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin({ lat: 120, lng: 0 })
    expect(flow.state).toBe('pinning')
    expect(flow.pin).toBeNull()
  })
})

describe('the steps of pinning (scenarios 1 to 4, 16; FR-040 to FR-042)', () => {
  test('the add button only starts the flow; it is hidden with the other controls until the flow ends', () => {
    const flow = useAddFlow()
    flow.press()
    expect(flow.state).toBe('pinning')
    flow.press()
    expect(flow.state).toBe('pinning')
  })

  test('the prompt shows until the user first touches the map, and stays away for the rest of the flow', () => {
    const flow = useAddFlow()
    flow.start()
    expect(flow.prompt).toBe('Tap the map to pin a location')
    flow.touchMap()
    expect(flow.prompt).toBe('')
    flow.placePin(spot)
    expect(flow.prompt).toBe('')
  })

  test('the prompt comes back the next time the flow starts', () => {
    const flow = useAddFlow()
    flow.start()
    flow.touchMap()
    flow.cancel()
    flow.start()
    expect(flow.prompt).toBe('Tap the map to pin a location')
  })

  test('touching the map when the flow is not running changes nothing', () => {
    const flow = useAddFlow()
    flow.touchMap()
    flow.start()
    expect(flow.prompt).toBe('Tap the map to pin a location')
  })

  test('Pin Location is offered once a pin exists, and stays while the pin moves', () => {
    const flow = useAddFlow()
    flow.start()
    expect(flow.offersPinLocation).toBe(false)
    flow.placePin(spot)
    expect(flow.offersPinLocation).toBe(true)
    flow.placePin(elsewhere)
    expect(flow.offersPinLocation).toBe(true)
    flow.confirmPin()
    expect(flow.offersPinLocation).toBe(false)
    flow.backToPin()
    expect(flow.offersPinLocation).toBe(true)
  })

  test('Back is offered for the whole flow, and goes away when it ends', () => {
    const flow = useAddFlow()
    expect(flow.offersBack).toBe(false)
    flow.start()
    expect(flow.offersBack).toBe(true)
    flow.placePin(spot)
    expect(flow.offersBack).toBe(true)
    flow.cancel()
    expect(flow.offersBack).toBe(false)
  })
})

describe('the form', () => {
  test('confirming a pin opens the form, and the floating controls stay hidden (scenario 4)', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    flow.confirmPin()
    expect(flow.state).toBe('form')
    expect(flow.hidesFloatingUi).toBe(true)
  })

  test('confirming with no pin does nothing', () => {
    const flow = useAddFlow()
    flow.start()
    flow.confirmPin()
    expect(flow.state).toBe('pinning')
  })

  test('closing the form goes back to the pin, which is kept, so nothing the user chose is lost', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    flow.confirmPin()
    flow.backToPin()
    expect(flow.state).toBe('pinned')
    expect(flow.pin).toEqual(spot)
  })
})

describe('submitting (scenarios 6 and 10)', () => {
  function toForm() {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    flow.confirmPin()
    return flow
  }

  test('beginSubmit moves to submitting', () => {
    const flow = toForm()
    expect(flow.beginSubmit()).toBe(true)
    expect(flow.state).toBe('submitting')
  })

  test('beginSubmit is refused unless the form is open, and changes nothing', () => {
    const idle = useAddFlow()
    expect(idle.beginSubmit()).toBe(false)
    expect(idle.state).toBe('idle')

    const pinned = useAddFlow()
    pinned.start()
    pinned.placePin(spot)
    expect(pinned.beginSubmit()).toBe(false)
    expect(pinned.state).toBe('pinned')
  })

  test('a second beginSubmit while sending is refused, so the form cannot be sent twice', () => {
    const flow = toForm()
    expect(flow.beginSubmit()).toBe(true)
    expect(flow.beginSubmit()).toBe(false)
  })

  test('success ends the flow and clears the pin, which brings the controls back (scenario 6)', () => {
    const flow = toForm()
    flow.beginSubmit()
    flow.succeed()
    expect(flow.state).toBe('idle')
    expect(flow.pin).toBeNull()
    expect(flow.hidesFloatingUi).toBe(false)
  })

  test('failure goes back to the form with the pin kept, so the user can try again (scenario 10)', () => {
    const flow = toForm()
    flow.beginSubmit()
    flow.fail()
    expect(flow.state).toBe('form')
    expect(flow.pin).toEqual(spot)
    expect(flow.hidesFloatingUi).toBe(true)
  })
})

describe('cancelling (scenario 3)', () => {
  test.each([
    ['while pinning', (f: ReturnType<typeof useAddFlow>) => f.start()],
    ['with a pin', (f: ReturnType<typeof useAddFlow>) => (f.start(), f.placePin(spot))],
    [
      'from the form',
      (f: ReturnType<typeof useAddFlow>) => (f.start(), f.placePin(spot), f.confirmPin()),
    ],
  ])('cancel %s ends the flow, drops the pin, and brings the controls back', (_label, reach) => {
    const flow = useAddFlow()
    reach(flow)
    flow.cancel()
    expect(flow.state).toBe('idle')
    expect(flow.pin).toBeNull()
    expect(flow.hidesFloatingUi).toBe(false)
  })

  test('cannot be cancelled while the form is being sent, so a saved suggestion is never left half done', () => {
    const flow = useAddFlow()
    flow.start()
    flow.placePin(spot)
    flow.confirmPin()
    flow.beginSubmit()
    flow.cancel()
    expect(flow.state).toBe('submitting')
  })

  test('cancelling when idle does nothing', () => {
    const flow = useAddFlow()
    flow.cancel()
    expect(flow.state).toBe('idle')
  })
})

describe('the request from the Unpinned Location dialog (scenario 9)', () => {
  test('starts the flow once, then forgets the request', () => {
    const request = useAddFlowRequest()
    const flow = useAddFlow()
    request.request()
    expect(flow.startFromRequest()).toBe(true)
    expect(flow.state).toBe('pinning')
    flow.cancel()
    expect(flow.startFromRequest()).toBe(false)
    expect(flow.state).toBe('idle')
  })

  test('does nothing when no request was made', () => {
    const flow = useAddFlow()
    expect(flow.startFromRequest()).toBe(false)
    expect(flow.state).toBe('idle')
  })
})
