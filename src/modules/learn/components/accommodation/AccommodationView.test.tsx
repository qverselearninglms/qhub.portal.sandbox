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
import { accommodationScreen } from "@/modules/learn/data/accommodationScreen"
import { EMPTY_DRAFT } from "@/modules/learn/data/accommodationForm"
import { bedFixture } from "@/modules/learn/data/accommodationStates.fixtures"
import type {
  WireMyApplication,
  WireMyApplicationCycle,
  WireMyCycle,
  WireMyCycleRead,
  WireMyHall,
  WireMyRepair,
  WireMyRequest,
  WireMyResidency,
} from "@/services/myAccommodationApi"

/**
 * The screen, mounted — all seven states.
 *
 * The copy is pinned in each state's own data suite and the selection in
 * `accommodationScreen.test.ts`; what only a mount can prove is that the screen
 * puts the selected card on the page, that ONE card draws at a time, that every
 * drawn control is a real button a keyboard can reach, and that a binding the
 * API does not serve leaves a hole rather than an improvised value.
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
  emptyBeds: [],
}

/**
 * The cycle AS THE APPLICATION'S OWN — the nested block on `/me/application`,
 * which is NOT the same row as `GET /me/cycle` (controller:745-757). Named so
 * the states below can move its phase without widening its type.
 */
const APPLICATION_CYCLE: WireMyApplicationCycle = {
  id: 3,
  phase: "session",
  offerHours: 72,
  refundPercent: 50,
  waitlistSize: null,
  session: { id: 2, name: "2026/2027" },
  allocDate: "2026-10-19T09:00:00+01:00",
  checkinFrom: "2026-10-26T08:00:00+01:00",
  checkinTo: "2026-11-01T17:00:00+01:00",
}

const APPLICATION: WireMyApplication = {
  id: 11,
  status: "CHECKED_IN",
  level: "200L",
  gender: "F",
  preferences: [1],
  preferenceCodes: ["MOR"],
  preferenceNames: ["Moremi Hall"],
  roomType: "std4",
  roomTypeLabel: "Standard · 4 per room",
  anyHall: true,
  roommateMatric: null,
  roommateMutual: false,
  waitlistRank: null,
  waitlistPosition: null,
  rejoined: false,
  canRejoinWaitlist: false,
  isEditable: false,
  submittedAt: "2026-10-12T09:00:00+01:00",
  offeredAt: null,
  expiresAt: null,
  paidReference: "HST-1041",
  paidAmountMinor: 18000000,
  offerAmountMinor: 18000000,
  cycle: APPLICATION_CYCLE,
  claim: null,
  bed: null,
  roommates: [],
  emptyBeds: [],
  charges: [],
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

/** The APPLICANT cycle — `GET /me/cycle`, open for applications. */
const CYCLE: WireMyCycle = {
  id: 3,
  session: { id: 2, name: "2026/2027" },
  phase: "open",
  applicationsOpen: true,
  appOpenAt: "2026-10-01T09:00:00+01:00",
  appCloseAt: "2026-10-17T17:00:00+01:00",
  allocDate: "2026-10-19T09:00:00+01:00",
  checkinFrom: "2026-10-26T08:00:00+01:00",
  checkinTo: "2026-11-01T17:00:00+01:00",
  offerHours: 72,
  refundPercent: 100,
  priorityGroups: { medical: true },
  claimableGroups: ["medical"],
  levelEligible: true,
}

const CYCLE_READ: WireMyCycleRead = {
  cycle: CYCLE,
  student: { matric: "UNILAG/2023/41207", level: "300L", gender: "F" },
}

const HALLS: WireMyHall[] = [
  {
    id: 1,
    code: "MOR",
    name: "Moremi Hall",
    roomType: "std4",
    roomTypeLabel: "Standard · 4 per room",
    bedsPerRoom: 4,
    fee: { minor: 12_000_000, display: "₦120,000" },
    vacantBeds: 48,
  },
]

const noop = () => undefined

/** The instant the offer countdown is measured against, pinned. */
const NOW = new Date("2026-10-19T09:00:00+01:00").getTime()

function view(
  over: Partial<Parameters<typeof AccommodationView>[0]> = {}
): ReactElement {
  const application =
    over.application === undefined ? APPLICATION : over.application
  const cycleRead = over.cycleRead === undefined ? CYCLE_READ : over.cycleRead

  return (
    <AccommodationView
      // The real selector, not a hand-written screen: a mount that was told
      // which card to draw would pass while the selection was wrong.
      screen={accommodationScreen({
        application,
        cycle: cycleRead?.cycle ?? null,
        draftOpen: false,
      })}
      cycleRead={cycleRead}
      halls={HALLS}
      application={application}
      residency={RESIDENCY}
      repairs={repairRows([REPAIR])}
      requests={requestRows([REQUEST])}
      requestsBlocked
      requestBlockLine="You have a request waiting — one at a time."
      marked={{}}
      savingCondition={false}
      now={NOW}
      formStep={0}
      formDraft={EMPTY_DRAFT}
      onStartApplication={noop}
      onEditApplication={noop}
      onFormStep={noop}
      onFormDraftChange={noop}
      onCancelForm={noop}
      onSubmitForm={noop}
      onWithdraw={noop}
      onRejoinWaitlist={noop}
      onPayDamages={noop}
      onAcceptOffer={noop}
      onDeclineOffer={noop}
      onGiveUpBed={noop}
      onToggleItem={noop}
      onSubmitCondition={noop}
      onReportRepair={noop}
      onReopenRepair={noop}
      onConfirmRepair={noop}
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

describe("the seven states are one screen, and one of them draws", () => {
  /** The six cards, each by a string only it puts on the page. */
  const MARKS = {
    intro: "Apply for a bed — 2026/2027",
    closed: "Applications aren't open",
    offer: "Hostel fee · this session",
    paid: "BED CONFIRMED",
    resident: "RESIDENT",
    tracker: "Your choices",
  } as const

  const BED = bedFixture({
    roomType: "std4",
    roomTypeLabel: "Standard · 4 per room",
    bedsPerRoom: 4,
  })

  const PAID: WireMyApplication = {
    ...APPLICATION,
    status: "PAID",
    bed: BED,
    cycle: { ...APPLICATION_CYCLE, phase: "offers" },
  }

  const OFFERED: WireMyApplication = {
    ...APPLICATION,
    status: "OFFERED",
    expiresAt: "2026-10-22T09:00:00+01:00",
    bed: BED,
  }

  /** Which of the six marks are on the page, in the order they are listed. */
  const drawn = (): string[] =>
    Object.entries(MARKS)
      .filter(([, mark]) => host.textContent?.includes(mark) === true)
      .map(([card]) => card)

  it("draws the intro for a student who has not applied, and nothing else", () => {
    mount(view({ application: null }))

    expect(drawn()).toEqual(["intro"])
    expect(host.textContent).toContain("Halls open to you")
    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("₦120,000")
  })

  it("draws the closed notice once the registry shuts applications", () => {
    mount(
      view({
        application: null,
        cycleRead: {
          ...CYCLE_READ,
          cycle: { ...CYCLE, phase: "closed", applicationsOpen: false },
        },
      })
    )

    expect(drawn()).toEqual(["closed"])
  })

  it("draws the tracker for a submitted application, and nothing else", () => {
    mount(view({ application: { ...APPLICATION, status: "SUBMITTED" } }))

    expect(drawn()).toEqual(["tracker"])
    expect(host.textContent).toContain("SUBMITTED")
  })

  it("draws the offer card, and nothing else", () => {
    mount(view({ application: OFFERED }))

    expect(drawn()).toEqual(["offer"])
    expect(host.textContent).toContain("Room A104 · Bed B")
  })

  it("draws the allocation slip for a paid bed, and nothing else", () => {
    mount(view({ application: PAID }))

    expect(drawn()).toEqual(["paid"])
  })

  it("draws the resident surface once the office has checked them in", () => {
    mount(view())

    expect(drawn()).toEqual(["resident"])
  })

  it("puts the rail above the intro for a withdrawn application", () => {
    /*
     * `acStepsOn` is `!formOn && !!a` (js:668) with no status term, so this is
     * the one case the rail co-exists with a no-application card. The rail's
     * own five labels are how it is identified, since it has no heading.
     */
    mount(view({ application: { ...APPLICATION, status: "WITHDRAWN" } }))

    expect(drawn()).toEqual(["intro"])
    expect(host.textContent).toContain("Applied")
    expect(host.textContent).toContain("Allocation")
    expect(host.textContent).toContain("Offer & payment")
  })

  it("draws no rail at all for a student who has not applied", () => {
    mount(view({ application: null }))

    expect(host.textContent).not.toContain("Offer & payment")
  })

  it("replaces every card with the form, and the rail with it", () => {
    mount(
      view({
        screen: { formOn: true, stepsOn: false, card: null },
      })
    )

    // Step 0's own heading, and none of the six cards or the rail.
    expect(host.textContent).toContain("1. Halls")
    expect(drawn()).toEqual([])
    expect(host.textContent).not.toContain("Offer & payment")
  })
})

describe("a binding the API cannot serve", () => {
  /**
   * THE RULE THIS LIFT IS HELD TO, asserted rather than described.
   *
   * It is no longer "six states draw nothing" — every state draws now. It is
   * that a BINDING the API does not serve leaves its line out, and never gets a
   * stand-in. The header's sub-line is the one that belongs to this file.
   */
  it("withholds the header's sub-line, which needs the student's name", () => {
    mount(view())

    /*
     * `acCycleLine` is "Cycle {session} · {name} · {matric} · women's halls".
     * The session name IS served now; the NAME is on no `/me` read
     * (controller:212-216) and the last clause is drawn only in its women's
     * form. Three clauses of four is not a header line, so none of it is drawn
     * — including the session, which is the discriminating half: a line shipped
     * with its missing clauses dropped would put "Cycle 2026/2027" here.
     */
    expect(host.textContent).toContain("Accommodation")
    expect(host.textContent).not.toContain("Cycle 2026/2027")
    expect(host.textContent).not.toContain("women's halls")
    expect(host.textContent).not.toContain("UNILAG/2023/41207")
  })

  it("draws no grid for a checked-in student whose residency has not arrived", () => {
    // `acResOn` is the status and the residency is what the cards are made of,
    // so the heading stands and the grid does not — rather than two empty
    // columns.
    mount(view({ residency: null }))

    expect(host.textContent).toContain("Accommodation")
    expect(host.textContent).not.toContain("RESIDENT")
    expect(host.textContent).not.toContain("Repairs")
  })
})
describe("the resident's room grid", () => {
  /*
   * THE WHOLE ROOM, NOT ONLY ITS OCCUPANTS. This drew
   * `roommateRows(residency.roommates)`, which maps occupants alone, so a
   * resident in a four-bed room with two empty beds saw TWO rows where the
   * canvas draws four (`acSlip.mates`, js:776-779). `residency.emptyBeds` is
   * served for exactly this and had no reader anywhere in the repo.
   *
   * THE EMPTY BEDS' OWN WORDS ARE THE ASSERTION. A count, or a check that rows
   * exist, passed before the fix as well as after it — the two occupants were
   * always drawn. Only "Offer out" and "Not yet allocated" discriminate.
   */
  it("draws every other bed in the room, empty ones in the canvas's words", () => {
    mount(
      view({
        residency: {
          ...RESIDENCY,
          emptyBeds: [
            { bedLetter: "A", state: "res" },
            { bedLetter: "E", state: "vac" },
          ],
        },
      })
    )

    expect(host.textContent).toContain("Chiamaka O.")
    expect(host.textContent).toContain("Offer out")
    expect(host.textContent).toContain("Not yet allocated")
  })
})
