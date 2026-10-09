// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/*
 * The drawn times are the student's own local clock, so the fixtures are
 * written in +01:00 and the run is pinned to that zone rather than the
 * assertions being loosened to the machine's. See accommodation.test.ts.
 */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import { AccommodationView } from "@/modules/learn/components/accommodation/AccommodationView"
import { repairRows, requestRows } from "@/modules/learn/data/accommodation"
import type {
  WireMyApplication,
  WireMyRepair,
  WireMyRequest,
  WireMyResidency,
} from "@/services/myAccommodationApi"

/**
 * The resident surface, mounted.
 *
 * The copy is pinned in `accommodation.test.ts`; what only a mount can prove is
 * that the screen puts it on the page, that every drawn control is a real
 * button a keyboard can reach, and — the one that matters most for this lift —
 * that a state the API cannot serve draws NOTHING rather than an improvised
 * card.
 */

let host: HTMLDivElement

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
})

afterEach(() => {
  host.remove()
})

function mount(element: ReactElement): void {
  const root = createRoot(host)
  act(() => {
    root.render(element)
  })
}

const RESIDENCY: WireMyResidency = {
  id: 7,
  checkedInAt: "2026-10-26T11:20:00+01:00",
  keyNumber: "K-114",
  place: {
    label: "Moremi Hall · Room A104 · Bed B",
    hall: "Moremi Hall",
    warden: "Mrs. B. Ogunleye",
    roomNumber: "A104",
    block: "A",
    floor: 1,
    letter: "B",
  },
  condition: {
    state: "pending",
    items: [],
    recordedAt: null,
    dueAt: "2026-10-28T11:20:00+01:00",
    overdue: false,
    hoursAllowed: 48,
    itemsOffered: ["Bed frame & mattress", "Wardrobe", "Ceiling fan"],
  },
  roommates: [
    {
      bedLetter: "C",
      imported: false,
      name: "Chiamaka O.",
      level: "300L",
      program: "Law",
    },
    { bedLetter: "D", imported: true, name: null, level: null, program: null },
  ],
}

const APPLICATION: WireMyApplication = {
  id: 11,
  status: "CHECKED_IN",
  level: "200L",
  gender: "F",
  preferences: [1],
  roomType: "std4",
  roomTypeLabel: "Standard · 4 per room",
  anyHall: true,
  roommateMatric: null,
  waitlistRank: null,
  rejoined: false,
  canRejoinWaitlist: false,
  isEditable: false,
  submittedAt: "2026-10-12T09:00:00+01:00",
  offeredAt: null,
  expiresAt: null,
  paidReference: "HST-1041",
  paidAmountMinor: 18000000,
  cycle: { id: 3, phase: "session", offerHours: 72, refundPercent: 50 },
  claim: null,
  bed: null,
  history: [],
}

const REPAIR: WireMyRepair = {
  id: 5,
  reference: "HM-1041",
  category: "Plumbing",
  urgency: "NORMAL",
  description: "The tap in the bathroom will not close",
  status: "RESOLVED",
  mayEnter: true,
  hall: "Moremi Hall",
  assignee: "I. Musa",
  fixNote: "the washer was replaced",
  reportedAt: "2026-10-12T14:30:00+01:00",
  dueAt: "2026-10-15T14:30:00+01:00",
  canConfirm: true,
  canReopen: true,
  history: [],
}

const REQUEST: WireMyRequest = {
  id: 9,
  kind: "ROOM_CHANGE",
  status: "PENDING",
  reason: "My roommate plays music all night",
  preferredHall: null,
  leavingOn: null,
  requestedAt: "2026-11-02T10:00:00+01:00",
  decidedAt: null,
  declineReason: null,
  movedTo: null,
}

const noop = () => undefined

function view(
  over: Partial<Parameters<typeof AccommodationView>[0]> = {}
): ReactElement {
  return (
    <AccommodationView
      application={APPLICATION}
      residency={RESIDENCY}
      repairs={repairRows([REPAIR])}
      requests={requestRows([REQUEST])}
      requestsBlocked
      requestBlockLine="You have a request waiting — one at a time."
      marked={{}}
      savingCondition={false}
      onToggleItem={noop}
      onSubmitCondition={noop}
      onReportRepair={noop}
      onConfirmRepair={noop}
      onReopenRepair={noop}
      onRoomChange={noop}
      onCheckOut={noop}
      {...over}
    />
  )
}

describe("the resident surface", () => {
  it("draws the heading, the place and the roommates", () => {
    mount(view())

    expect(host.textContent).toContain("Accommodation")
    expect(host.textContent).toContain("RESIDENT")
    expect(host.textContent).toContain("Checked in 26 Oct · 11:20")
    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("Room A104 · Bed B · key K-114")
    expect(host.textContent).toContain(
      "Standard · 4 per room · Warden: Mrs. B. Ogunleye"
    )
    expect(host.textContent).toContain("Bed C")
    expect(host.textContent).toContain("Chiamaka O.")
  })

  it("draws a nameless hall-register roommate's bed without inventing a name", () => {
    mount(view())

    expect(host.textContent).toContain("Bed D")
    expect(host.textContent).not.toContain("A resident")
    expect(host.textContent).not.toContain("Unknown")
  })

  it("asks for the room's condition in the drawn words, over the office's own list", () => {
    mount(view())

    expect(host.textContent).toContain("Confirm your room's condition")
    expect(host.textContent).toContain(
      "Within 48 hours of check-in. Anything you mark here is on record — you won't be charged for it when you leave."
    )
    expect(host.textContent).toContain("Bed frame & mattress")
    expect(host.textContent).toContain("Everything's fine — confirm")
  })

  it("changes the submit's label once anything is marked", () => {
    mount(view({ marked: { Wardrobe: true } }))

    expect(host.textContent).toContain("Report problems & confirm")
    expect(host.textContent).toContain("Has a problem")
  })

  it("stops asking once the condition is on record, and says what was recorded", () => {
    mount(
      view({
        residency: {
          ...RESIDENCY,
          condition: {
            ...RESIDENCY.condition,
            state: "disputed",
            items: ["Wardrobe", "Ceiling fan"],
            recordedAt: "2026-10-27T09:00:00+01:00",
          },
        },
      })
    )

    expect(host.textContent).not.toContain("Confirm your room's condition")
    expect(host.textContent).toContain(
      "You reported 2 problems at check-in — they're on record, so you won't be charged for them."
    )
  })

  it("draws the repair row and both of the resident's replies to it", () => {
    mount(view())

    expect(host.textContent).toContain("HM-1041")
    expect(host.textContent).toContain("RESOLVED · AWAITING RESIDENT")
    expect(host.textContent).toContain("Reported 12 Oct · 14:30 · With I. Musa")
    expect(host.textContent).toContain("Fix: the washer was replaced")
    expect(host.textContent).toContain("It's fixed")
    expect(host.textContent).toContain("Still broken — reopen")
  })

  it("draws the drawn empty state when nothing has been reported", () => {
    mount(view({ repairs: [] }))

    expect(host.textContent).toContain("Nothing reported.")
  })

  it("draws the request, and says why both buttons are inert", () => {
    mount(view())

    expect(host.textContent).toContain("Room change")
    expect(host.textContent).toContain("My roommate plays music all night")
    expect(host.textContent).toContain(
      "Waiting on the hall office · sent 2 Nov"
    )
    expect(host.textContent).toContain(
      "You have a request waiting — one at a time."
    )

    const blocked = [...host.querySelectorAll("button")].filter(
      (b) =>
        b.textContent === "Ask for a room change" ||
        b.textContent === "Check out early"
    )

    expect(blocked).toHaveLength(2)
    expect(blocked.every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
  })

  it("lets both requests be asked for when none is waiting", () => {
    mount(view({ requestsBlocked: false, requestBlockLine: "", requests: [] }))

    const open = [...host.querySelectorAll("button")].filter(
      (b) =>
        b.textContent === "Ask for a room change" ||
        b.textContent === "Check out early"
    )

    expect(open.every((b) => !(b as HTMLButtonElement).disabled)).toBe(true)
  })
})

describe("every drawn control is a real button", () => {
  it("has no div carrying a click handler", () => {
    mount(view())

    // A `<div onClick>` would render as a plain div here, and a keyboard could
    // not reach it. Bundle 65 #8: buttons are real buttons to a keyboard.
    expect(host.querySelectorAll("button").length).toBeGreaterThan(5)
    expect(host.querySelector("[role='button']")).toBeNull()
  })

  it("calls the handler the control is drawn for", () => {
    const onReportRepair = vi.fn()
    const onConfirmRepair = vi.fn()
    const onToggleItem = vi.fn()

    mount(view({ onReportRepair, onConfirmRepair, onToggleItem }))

    const click = (label: string) => {
      const button = [...host.querySelectorAll("button")].find(
        (b) => b.textContent === label
      )

      if (button === undefined) throw new Error(`no button reads "${label}"`)

      act(() => {
        button.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      })
    }

    click("Report a repair")
    click("It's fixed")
    click("Fine")

    expect(onReportRepair).toHaveBeenCalledOnce()
    expect(onConfirmRepair).toHaveBeenCalledWith(5)
    expect(onToggleItem).toHaveBeenCalledWith("Bed frame & mattress")
  })
})

describe("a state the API cannot serve", () => {
  /**
   * THE LOAD-BEARING TEST OF THIS WHOLE SUB-SLICE.
   *
   * Six of the seven drawn student states read values no `/me` endpoint serves,
   * and three are driven by endpoints that do not exist. The rule the lift was
   * given is that a screen reported incomplete beats a screen with an invented
   * state in it — so a student who is not a resident must get the heading and
   * NO card, rather than a tracker with a guessed date in it or an offer card
   * with a hole where its figure should be.
   */
  it("draws the heading and no card at all", () => {
    mount(view({ residency: null }))

    expect(host.textContent).toContain("Accommodation")
    expect(host.textContent).not.toContain("RESIDENT")
    expect(host.textContent).not.toContain("Repairs")
    expect(host.textContent).not.toContain("Requests")
    expect(host.querySelector("button")).toBeNull()
  })

  it("withholds the header's sub-line rather than drawing it without the session", () => {
    mount(view())

    // `acCycleLine` opens "Cycle {session} · …" and no /me read serves the
    // session name. Withheld whole — not shipped with its first clause gone.
    expect(host.textContent).not.toContain("Cycle ")
    expect(host.textContent).not.toContain("women's halls")
  })
})
