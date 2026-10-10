// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { createRoot } from "react-dom/client"
import { act, useState } from "react"

import { ApplicationsTab } from "@/modules/portal/components/accommodation/ApplicationsTab"
import { HallsTab } from "@/modules/portal/components/accommodation/HallsTab"
import { MaintenanceTab } from "@/modules/portal/components/accommodation/MaintenanceTab"
import { OverviewTab } from "@/modules/portal/components/accommodation/OverviewTab"
import { PaymentsTab } from "@/modules/portal/components/accommodation/PaymentsTab"
import { ResidentsTab } from "@/modules/portal/components/accommodation/ResidentsTab"
import { SettingsTab } from "@/modules/portal/components/accommodation/SettingsTab"

import {
  settingsDraft,
  type SettingsDraft,
} from "@/modules/portal/data/accommodationSettings"

import type {
  ApplicationRow,
  AuditRow,
  ChargeMeta,
  CycleOverview,
  CycleRow,
  CycleWithFees,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * The seven staff tabs, MOUNTED.
 *
 * Not a source scan: a component can carry every drawn string and still throw
 * on mount, and a regex over its text would go green. This proves each tab
 * renders its drawn headings against the real API shapes, and that the drawn
 * controls with no endpoint behind them — "Add hall", "Verify claim",
 * "Reject", "Save settings" — are drawn and REFUSED rather than hidden or
 * wired to something that fakes a success.
 */

/**
 * React only treats `act()` as the real thing when the environment says so,
 * and vitest's happy-dom does not set it — the same line the learn shell's
 * refusal suite and the platform sign-in suite carry.
 */
const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

function render(node: React.ReactElement) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  act(() => createRoot(host).render(node))

  return host
}

const noop = () => {}

/** A real click, so the listener that runs is React's own delegated one. */
const click = (element: Element | undefined) =>
  act(() => {
    element?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })

/**
 * A keystroke in a controlled input, THROUGH THE PROTOTYPE'S SETTER.
 *
 * React patches an instance-level `value` setter that records the value it
 * believes the node holds, so assigning `input.value` directly updates that
 * record too — React then sees no change and never calls `onChange`. Going
 * through the prototype's setter leaves the record stale, which is what a real
 * keystroke leaves behind.
 */
const typeInto = (input: HTMLInputElement, value: string) =>
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set

    setter?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })

const buttonLabelled = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === label)

const cycle: CycleRow = {
  id: 7,
  sessionId: 3,
  phase: "open",
  method: "priority",
  offerHours: 72,
  ballotSeed: 4127,
  eligibleLevels: { "100L": true, "200L": true },
  priorityGroups: { medical: true, union: false },
  appOpenAt: new Date(2026, 9, 1).toISOString(),
  appCloseAt: new Date(2026, 9, 17).toISOString(),
  allocDate: new Date(2026, 9, 19).toISOString(),
  checkinFrom: new Date(2026, 9, 26).toISOString(),
  checkinTo: new Date(2026, 10, 1).toISOString(),
  ranAt: null,
  autoOffersFreedBeds: false,
  refundPercent: 100,
  methodEditable: true,
}

const overview: CycleOverview = {
  cycle,
  beds: { total: 864, occupied: 760, reserved: 40, vacant: 60, blocked: 4 },
  applications: { live: 92, claimsToReview: 5, byStatus: { SUBMITTED: 80 } },
  money: {
    collected: { minor: 18000000, display: "₦180,000" },
    collectedGross: { minor: 18000000, display: "₦180,000" },
    refunded: { minor: 0, display: "₦0" },
    refundsDueCount: 0,
    refundsDue: { minor: 0, display: "₦0" },
  },
  todo: {
    claimsToReview: 5,
    pendingRequests: 0,
    urgentUnassignedRepairs: 0,
    refundsDue: 0,
    disputedConditionReports: 0,
  },
}

const hall: HallWithBeds = {
  id: 1,
  code: "MOR",
  name: "Moremi Hall",
  gender: "F",
  warden: "Mrs. B. Ogunleye",
  roomType: "std4",
  blocks: ["A", "B"],
  floors: 3,
  roomsPerFloor: 8,
  bedsPerRoom: 4,
  closedToAllocation: false,
  bedCount: 96,
  beds: { occupied: 60, reserved: 10, vacant: 24, blocked: 2, total: 96 },
}

/** One application row, for the cases that need a row to be on screen. */
const application: ApplicationRow = {
  id: 41,
  cycleId: 7,
  studentId: 9,
  userId: 11,
  name: "Adaeze Okafor",
  matric: "UNILAG/2023/41207",
  level: "300L",
  gender: "F",
  programme: "Economics",
  status: "SUBMITTED",
  prefs: ["Moremi Hall"],
  roomType: "std4",
  anyHall: true,
  roommateMatric: null,
  waitlistRank: null,
  rejoined: false,
  submittedAt: new Date(2026, 9, 3).toISOString(),
  offeredAt: null,
  expiresAt: null,
  paidReference: null,
  paidAmount: { minor: 0, display: "₦0" },
  bed: null,
  claim: null,
  manuallyAllocatable: false,
  holdsABed: false,
}

/**
 * Two rows as the API SERVES them — `text` already a ruled sentence.
 *
 * Both sentences are lifted from the API's own
 * `AccommodationAuditSentenceTest`, which compares every template character
 * for character against `qhub_handoff/b75/ACCOMMODATION_AUDIT.md`. Nothing in
 * this repo composes either one, and the second carries its amount INSIDE the
 * sentence, which is the money rule the card draws no figure column for.
 */
const activity: AuditRow[] = [
  {
    id: 91,
    action: "residency.checked_in",
    actionLabel: "Resident checked in",
    text: "Mrs. B. Ogunleye checked Ada Obi into Moremi Hall · Room A104 · Bed B",
    entityType: "AccommodationResidency",
    entityId: 12,
    actor: { id: 4, name: "Mrs. B. Ogunleye" },
    role: "Hall office",
    at: new Date(2026, 9, 12, 14, 5).toISOString(),
  },
  {
    id: 90,
    action: "charge.refund_recorded",
    actionLabel: "Refund recorded",
    text: "Mrs. B. Ogunleye recorded a ₦25,000 refund to Ada Obi (HST-1043)",
    entityType: "AccommodationCharge",
    entityId: 31,
    actor: { id: 4, name: "Mrs. B. Ogunleye" },
    role: "Registry",
    at: new Date(2026, 9, 12, 9, 30).toISOString(),
  },
]

const chargeMeta: ChargeMeta = {
  total: 0,
  currentPage: 1,
  lastPage: 1,
  perPage: 8,
  collected: { minor: 0, display: "₦0" },
  refundsDue: { minor: 0, display: "₦0" },
  refundsDueCount: 0,
  damagesUnpaid: { minor: 0, display: "₦0" },
}

describe("Overview", () => {
  it("draws the drawn cards, the tracker and the phase control", () => {
    const host = render(
      <OverviewTab
        cycle={cycle}
        sessionEndDate={new Date(2027, 6, 31).toISOString()}
        overview={overview}
        halls={[hall]}
        hallsLoading={false}
        hallsFailed={false}
        submittedCount={80}
        activity={activity}
        activityLoading={false}
        activityFailed={false}
        canManage
        busy={false}
        onRetryHalls={noop}
        onRetryActivity={noop}
        onOpenHall={noop}
        onTodo={noop}
        onReopen={noop}
        onPhaseAction={noop}
      />
    )

    expect(host.textContent).toContain("Allocation cycle")
    expect(host.textContent).toContain("Occupancy by hall")
    expect(host.textContent).toContain("Needs you")
    expect(host.textContent).toContain("Bed spaces")
    expect(host.textContent).toContain("Close applications")
    expect(host.textContent).toContain("5 priority claims to review")
    expect(host.textContent).toContain("to Jul 2027")
  })

  /*
   * The Activity card. It replaces a test that asserted this card was ABSENT
   * — "draws no Activity card, because no read serves one" — whose premise
   * was that no accommodation audit read existed. `GET /accommodation/audit`
   * is that read, and it serves the sentence ready-made.
   */
  const overviewWith = (
    props: Partial<React.ComponentProps<typeof OverviewTab>>
  ) =>
    render(
      <OverviewTab
        cycle={cycle}
        sessionEndDate={null}
        overview={overview}
        halls={[hall]}
        hallsLoading={false}
        hallsFailed={false}
        submittedCount={80}
        activity={activity}
        activityLoading={false}
        activityFailed={false}
        canManage
        busy={false}
        onRetryHalls={noop}
        onRetryActivity={noop}
        onOpenHall={noop}
        onTodo={noop}
        onReopen={noop}
        onPhaseAction={noop}
        {...props}
      />
    )

  it("draws the Activity heading and its drawn sub, verbatim", () => {
    const host = overviewWith({})

    expect(host.textContent).toContain("Activity")
    expect(host.textContent).toContain(
      "Every change is logged with who made it"
    )
  })

  it("draws the card last in the right column, under 'Needs you'", () => {
    const text = overviewWith({}).textContent ?? ""

    /*
     * The canvas puts this card last in the right column, below "Needs you"
     * (markup:1581-1601). Asserted as an ORDER rather than as presence,
     * because presence passes wherever on the tab the card happens to land.
     */
    expect(text.indexOf("Needs you")).toBeGreaterThan(-1)
    expect(text.indexOf("Activity")).toBeGreaterThan(text.indexOf("Needs you"))
  })

  it("draws the served sentence unchanged, amount and all", () => {
    const host = overviewWith({})

    /*
     * THE WHOLE STRING, not a fragment. A substring match on "checked Ada Obi"
     * would pass on a row this client had re-composed around the server's
     * words, which is the one thing the card must not do.
     */
    expect(host.textContent).toContain(
      "Mrs. B. Ogunleye checked Ada Obi into Moremi Hall · Room A104 · Bed B"
    )

    // The money rule: the figure is inside the sentence, and there is no
    // figure column anywhere on the card to put it in instead.
    expect(host.textContent).toContain(
      "Mrs. B. Ogunleye recorded a ₦25,000 refund to Ada Obi (HST-1043)"
    )
  })

  it("shows the role and the time on the second line, and not the name", () => {
    const host = overviewWith({})

    expect(host.textContent).toContain("Hall office · 12 Oct · 14:05")
    expect(host.textContent).toContain("Registry · 12 Oct · 09:30")

    /*
     * THE DISCRIMINATING HALF. The actor's name is "Mrs. B. Ogunleye" and it
     * is inside both sentences, so a text search for it passes either way.
     * What proves the second line is a role is that the name never appears
     * followed by the separator and the time — which is what the card would
     * draw if it had kept the canvas's pre-spec `{{ x.who }}`.
     */
    expect(host.textContent).not.toContain("Mrs. B. Ogunleye · 12 Oct")
  })

  it("keeps a row whose actor has no ruled role, dropping the word", () => {
    const host = overviewWith({
      activity: [{ ...activity[1], role: null }],
    })

    // The row survives — a row is never hidden for a missing slot — and the
    // second line falls back to the time with no invented word before it.
    expect(host.textContent).toContain(
      "Mrs. B. Ogunleye recorded a ₦25,000 refund to Ada Obi (HST-1043)"
    )
    expect(host.textContent).toContain("12 Oct · 09:30")
    expect(host.textContent).not.toContain(" · 12 Oct · 09:30")
  })

  /*
   * THE CANVAS DRAWS NO EMPTY STATE FOR THIS CARD. Its siblings do — "Needs
   * you" has `acTodoEmpty` and Applications has `acApEmpty` — and this card
   * has no `sc-if` at all (markup:1592-1601, js:369). So the empty case is the
   * heading and the sub over nothing, and this asserts that rather than
   * asserting copy this client would have had to write.
   */
  it("draws the heading and the sub over nothing when no change is logged", () => {
    const host = overviewWith({ activity: [] })

    expect(host.textContent).toContain("Activity")
    expect(host.textContent).toContain(
      "Every change is logged with who made it"
    )
    expect(host.textContent).not.toContain("Mrs. B. Ogunleye")
    expect(host.textContent).not.toContain("12 Oct")
  })

  it("draws the shared failed state over the rows, and retries", () => {
    let retried = 0
    const host = overviewWith({
      activityFailed: true,
      onRetryActivity: () => {
        retried += 1
      },
    })

    expect(host.textContent).toContain("Activity")
    expect(host.textContent).not.toContain("Mrs. B. Ogunleye checked Ada Obi")

    click(buttonLabelled(host, "try again"))
    expect(retried).toBe(1)
  })

  it("withholds the phase control from an account that cannot decide", () => {
    const host = overviewWith({ canManage: false })

    /*
     * Asserted on the BUTTONS, not on the page text: the drawn phase note is
     * itself the sentence "Close applications to review claims and run the
     * allocation", so a text search matches whether the control is there or
     * not — a check that passes on both outcomes is not proof.
     */
    const labels = [...host.querySelectorAll("button")].map(
      (b) => b.textContent
    )

    expect(labels).not.toContain("Close applications")
    expect(host.textContent).toContain(
      "Students apply from the student app until 17 Oct 2026."
    )
  })
})

describe("Applications", () => {
  it("draws the six column headers and the drawn empty line", () => {
    const host = render(
      <ApplicationsTab
        phase="open"
        rows={[]}
        meta={{ total: 0, currentPage: 1, lastPage: 1, perPage: 8 }}
        loading={false}
        failed={false}
        overview={overview}
        halls={[hall]}
        waitlistPositions={new Map()}
        group="all"
        gender="all"
        search=""
        now={Date.now()}
        onRetry={noop}
        onGroup={noop}
        onGender={noop}
        onSearch={noop}
        onPage={noop}
        onPerPage={noop}
        onOpen={noop}
      />
    )

    for (const header of [
      "APPLICANT",
      "LEVEL",
      "CHOICES",
      "PRIORITY",
      "APPLIED",
      "STATUS",
    ])
      expect(host.textContent).toContain(header)

    expect(host.textContent).toContain("No applications match.")
    expect(host.textContent).toContain("Claims to review")
    expect(host.textContent).toContain("rows per page")
  })

  /*
   * THE DRAWN EMPTY LINE IS LEFT-ALIGNED AT 12.5px, which is what all six
   * lists in this module draw. Three tables went through the learn app's
   * shared `TableEmpty` — centred, 13px, `26px 4px` — which is a different
   * empty state from the one Design drew, so the alignment is asserted and not
   * only the words.
   */
  it("draws the empty line in the drawn treatment, not a centred one", () => {
    const host = render(
      <ApplicationsTab
        phase="open"
        rows={[]}
        meta={{ total: 0, currentPage: 1, lastPage: 1, perPage: 8 }}
        loading={false}
        failed={false}
        overview={overview}
        halls={[hall]}
        waitlistPositions={new Map()}
        group="all"
        gender="all"
        search=""
        now={Date.now()}
        onRetry={noop}
        onGroup={noop}
        onGender={noop}
        onSearch={noop}
        onPage={noop}
        onPerPage={noop}
        onOpen={noop}
      />
    )

    const empty = [...host.querySelectorAll("div")].find(
      (d) => d.textContent === "No applications match."
    )

    expect(empty).toBeDefined()
    expect(empty?.style.textAlign).toBe("")
    expect(empty?.style.fontSize).toBe("12.5px")
    expect(empty?.style.padding).toBe("18px 4px")
  })

  /*
   * THE ROW CARRIES `style-hover="background:var(--row-hover)"` in the canvas
   * and had no hover at all here. The token is the canvas's own and is already
   * in `portal-tokens.css`.
   */
  it("fills a row with the drawn hover token under the pointer", () => {
    const host = render(
      <ApplicationsTab
        phase="open"
        rows={[application]}
        meta={{ total: 1, currentPage: 1, lastPage: 1, perPage: 8 }}
        loading={false}
        failed={false}
        overview={overview}
        halls={[hall]}
        waitlistPositions={new Map()}
        group="all"
        gender="all"
        search=""
        now={Date.now()}
        onRetry={noop}
        onGroup={noop}
        onGender={noop}
        onSearch={noop}
        onPage={noop}
        onPerPage={noop}
        onOpen={noop}
      />
    )

    const row = [...host.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").includes("Adaeze Okafor")
    )

    expect(row).toBeDefined()
    expect(row?.style.background).toBe("transparent")

    act(() => {
      row?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
    })

    expect(row?.style.background).toBe("var(--row-hover)")
  })
})

describe("Halls & rooms", () => {
  it("draws the rail, the legend and the drawn hint", () => {
    const host = render(
      <HallsTab
        halls={[hall]}
        hallsLoading={false}
        hallsFailed={false}
        selectedHallId={1}
        block="A"
        floor={1}
        rooms={[]}
        roomsLoading={false}
        roomsFailed={false}
        bed={undefined}
        bedLoading={false}
        selectedBedId={null}
        canAllocate={false}
        candidateCount={0}
        canManage
        busy={false}
        onRetryHalls={noop}
        onRetryRooms={noop}
        onSelectHall={noop}
        onBlock={noop}
        onFloor={noop}
        onSelectBed={noop}
        onCloseBed={noop}
        onToggleHall={noop}
        onAllocate={noop}
        onBlockBed={noop}
        onUnblockBed={noop}
        onOpenApplication={noop}
        onCheckOut={noop}
      />
    )

    expect(host.textContent).toContain("Halls")
    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("Block A")
    expect(host.textContent).toContain("Ground floor")
    expect(host.textContent).toContain("Click a bed to manage it")
    expect(host.textContent).toContain("Close to new allocations")
  })

  /*
   * No POST /halls exists. The rule for this slice is neither to hide the
   * control nor to stub a success, so it keeps its place, keeps its drawn
   * label, and refuses the click in the canvas's own dim treatment.
   */
  it("draws 'Add hall' and refuses it, because it has no endpoint", () => {
    const host = render(
      <HallsTab
        halls={[hall]}
        hallsLoading={false}
        hallsFailed={false}
        selectedHallId={1}
        block="A"
        floor={1}
        rooms={[]}
        roomsLoading={false}
        roomsFailed={false}
        bed={undefined}
        bedLoading={false}
        selectedBedId={null}
        canAllocate={false}
        candidateCount={0}
        canManage
        busy={false}
        onRetryHalls={noop}
        onRetryRooms={noop}
        onSelectHall={noop}
        onBlock={noop}
        onFloor={noop}
        onSelectBed={noop}
        onCloseBed={noop}
        onToggleHall={noop}
        onAllocate={noop}
        onBlockBed={noop}
        onUnblockBed={noop}
        onOpenApplication={noop}
        onCheckOut={noop}
      />
    )

    const add = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Add hall"
    )

    expect(add).toBeDefined()
    expect(add?.disabled).toBe(true)
    expect(add?.style.color).toBe("var(--txt4)")
  })
})

describe("Residents", () => {
  it("draws both cards, their subs and the five column headers", () => {
    const host = render(
      <ResidentsTab
        requests={[]}
        requestsLoading={false}
        requestsFailed={false}
        halls={[hall]}
        residents={[]}
        residentsMeta={{ total: 0, currentPage: 1, lastPage: 1, perPage: 8 }}
        residentsLoading={false}
        residentsFailed={false}
        state="all"
        search=""
        checkInOpen={false}
        canDecideRequests
        canManageResidents
        busy={false}
        onRetryRequests={noop}
        onRetryResidents={noop}
        onApprove={noop}
        onDecline={noop}
        onState={noop}
        onSearch={noop}
        onPage={noop}
        onPerPage={noop}
        onResidentAction={noop}
      />
    )

    expect(host.textContent).toContain("Requests")
    expect(host.textContent).toContain("No requests waiting.")
    expect(host.textContent).toContain("Residents")
    expect(host.textContent).toContain("No residents match.")
    expect(host.textContent).toContain("Paid · awaiting check-in")
    for (const header of ["RESIDENT", "BED", "SOURCE", "STATUS"])
      expect(host.textContent).toContain(header)
  })
})

describe("Maintenance", () => {
  it("draws the drawn sub, the four chips and the drawn empty line", () => {
    const host = render(
      <MaintenanceTab
        rows={[]}
        meta={{ total: 0, currentPage: 1, lastPage: 1, perPage: 8 }}
        loading={false}
        failed={false}
        halls={[hall]}
        group="open"
        canManage
        busy={false}
        onRetry={noop}
        onGroup={noop}
        onPage={noop}
        onPerPage={noop}
        onNext={noop}
      />
    )

    expect(host.textContent).toContain("Maintenance")
    expect(host.textContent).toContain("urgent within 24 hours")
    expect(host.textContent).toContain("Awaiting resident")
    expect(host.textContent).toContain("Nothing here.")
  })
})

describe("Payments", () => {
  it("draws the four tiles, the seven headers and the drawn empty line", () => {
    const host = render(
      <PaymentsTab
        rows={[]}
        meta={chargeMeta}
        loading={false}
        failed={false}
        hostelPayments={0}
        offersOut={0}
        canManageMoney
        busy={false}
        onRetry={noop}
        onPage={noop}
        onPerPage={noop}
        onMarkRefunded={noop}
      />
    )

    expect(host.textContent).toContain("Collected")
    expect(host.textContent).toContain("Awaiting payment")
    expect(host.textContent).toContain("Refunds due")
    expect(host.textContent).toContain("Damages unpaid")
    expect(host.textContent).toContain("Hostel payments")
    expect(host.textContent).toContain(
      "No payments yet — they arrive once offers go out."
    )
    for (const header of ["REF", "PAYER", "FOR", "AMOUNT", "WHEN", "STATUS"])
      expect(host.textContent).toContain(header)

    // The view model builds a `method` field; the drawn table has no column.
    expect(host.textContent).not.toContain("METHOD")
  })
})

/**
 * The cycle as `GET /cycles/{cycle}` serves it: the row AND its fee map.
 *
 * The fees come back ORDERED BY ROOM TYPE, which is not the order the three
 * rows are drawn in (`Object.keys(RT)`, js:475) — so a tab that read them
 * positionally would show every price against the wrong room type.
 */
const settingsCycle: CycleWithFees = {
  ...cycle,
  fees: [
    {
      roomType: "ens2",
      amount: { minor: 18_000_000, display: "₦180,000" },
      bedsPerRoom: 2,
      label: "En-suite · 2 per room",
      feeTypeId: 31,
      billable: true,
    },
    {
      roomType: "std2",
      amount: { minor: 14_000_000, display: "₦140,000" },
      bedsPerRoom: 2,
      label: "Standard · 2 per room",
      feeTypeId: 30,
      billable: true,
    },
    {
      roomType: "std4",
      amount: { minor: 12_000_000, display: "₦120,000" },
      bedsPerRoom: 4,
      label: "Standard · 4 per room",
      feeTypeId: 29,
      billable: true,
    },
  ],
}

/**
 * The tab with the parent's draft state behind it, which is the only way the
 * dirty states can be reached: the draft is null until a control moves, as it
 * is in `Accommodation`, and that null is what "clean" means.
 */
function SettingsHarness({
  cycle: row = settingsCycle,
  canManage = true,
  busy = false,
  onSave = noop,
}: {
  cycle?: CycleWithFees
  canManage?: boolean
  busy?: boolean
  onSave?: () => void
}) {
  const [draft, setDraft] = useState<SettingsDraft | null>(null)

  return (
    <SettingsTab
      cycle={row}
      draft={draft ?? settingsDraft(row)}
      canManage={canManage}
      busy={busy}
      onDraft={setDraft}
      onDiscard={() => setDraft(null)}
      onSave={onSave}
    />
  )
}

describe("Cycle & settings", () => {
  it("draws all four cards and the drawn footer", () => {
    const host = render(<SettingsHarness />)

    expect(host.textContent).toContain("Dates")
    expect(host.textContent).toContain("Check-in window")
    expect(host.textContent).toContain("Offers & allocation")
    expect(host.textContent).toContain("72 hours")
    expect(host.textContent).toContain("Priority groups, then ballot")
    expect(host.textContent).toContain("Eligible levels")
    expect(host.textContent).toContain("Priority groups")
    expect(host.textContent).toContain("Medical or disability")
    expect(host.textContent).toContain("Hostel fees · per session")
    expect(host.textContent).toContain(
      "Nothing changes until you save. Saving is logged with your name."
    )
  })

  /*
   * `btn()`'s refused treatment (js:477) on a form nobody has changed: there
   * is nothing to save, and the canvas draws that as `var(--panel)` /
   * `var(--txt4)`.
   */
  it("draws 'Save settings' refused until something moves", () => {
    const host = render(<SettingsHarness />)

    const save = buttonLabelled(host, "Save settings")

    expect(save).toBeDefined()
    expect(save?.disabled).toBe(true)
    expect(save?.style.background).toBe("var(--panel)")
    expect(save?.style.color).toBe("var(--txt4)")
  })

  it("does not draw the canvas-only demo reset", () => {
    const host = render(<SettingsHarness />)

    expect(host.textContent).not.toContain("Reset demo data")
  })

  it("locks the method chips on the server's own methodEditable", () => {
    const host = render(
      <SettingsHarness cycle={{ ...settingsCycle, methodEditable: false }} />
    )

    expect(host.textContent).toContain(
      "Locked — the allocation has already run this cycle."
    )
    expect(buttonLabelled(host, "First come, first served")?.disabled).toBe(
      true
    )

    // And only the method: the rest of the form is still the officer's.
    expect(buttonLabelled(host, "48 hours")?.disabled).toBe(false)
  })

  it("leaves every settings control live once a fee read serves the map", () => {
    const host = render(<SettingsHarness />)

    for (const label of [
      "24 hours",
      "48 hours",
      "72 hours",
      "Priority groups, then ballot",
      "First come, first served",
      "100L",
    ]) {
      const control = buttonLabelled(host, label)

      expect(control, label).toBeDefined()
      expect(control?.disabled, label).toBe(false)
    }

    // The six priority knobs carry the group's name as their label.
    const knob = [...host.querySelectorAll("button")].find(
      (b) => b.getAttribute("aria-label") === "Medical or disability"
    )

    expect(knob).toBeDefined()
    expect(knob?.disabled).toBe(false)
  })

  /*
   * THE FEE BOXES CARRY THE CYCLE'S OWN AMOUNTS AND TAKE A CHANGE. They were
   * read-only with a comment saying no read served them; `GET /cycles/{cycle}`
   * serves `fees` and the comment is gone with the lock.
   */
  it("fills the three fee boxes from the read, in the drawn order", () => {
    const host = render(<SettingsHarness />)

    const fees = [...host.querySelectorAll("input")].slice(4)

    expect(fees.map((i) => i.value)).toEqual(["120000", "140000", "180000"])
    expect(fees.some((i) => i.readOnly)).toBe(false)
  })

  it("leaves the drawn date inputs read-only, pending a date-control ruling", () => {
    const host = render(<SettingsHarness />)

    const inputs = [...host.querySelectorAll("input")]

    expect(inputs.length).toBeGreaterThanOrEqual(4)
    expect(inputs.slice(0, 4).every((i) => i.readOnly)).toBe(true)
  })

  /*
   * `acCfg.dirty` (js:477) is the gate the canvas draws Discard behind, and
   * `settingsDirty` is that predicate — the same one the Save treatment reads.
   */
  it("draws no Discard link on a form nobody has changed", () => {
    const host = render(<SettingsHarness />)

    expect(host.textContent).not.toContain("Discard")
  })

  it("draws Discard, and offers the save, as soon as one chip moves", () => {
    const host = render(<SettingsHarness />)

    click(buttonLabelled(host, "48 hours"))

    expect(host.textContent).toContain("Discard")

    const save = buttonLabelled(host, "Save settings")

    expect(save?.disabled).toBe(false)
    expect(save?.style.background).toBe("var(--accent)")
    expect(save?.style.color).toBe("#fff")
  })

  it("draws Discard as soon as one fee box is typed in", () => {
    const host = render(<SettingsHarness />)

    typeInto([...host.querySelectorAll("input")][4], "130000")

    expect(host.textContent).toContain("Discard")
    expect([...host.querySelectorAll("input")][4].value).toBe("130000")
  })

  /** Discard puts the form back on the row the server holds. */
  it("takes the form back to the server's own values", () => {
    const host = render(<SettingsHarness />)

    click(buttonLabelled(host, "24 hours"))
    expect(buttonLabelled(host, "24 hours")?.style.fontWeight).toBe("600")

    click(buttonLabelled(host, "Discard"))

    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "72 hours")?.style.fontWeight).toBe("600")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)
  })

  it("asks for the save when the drawn Save is pressed", () => {
    let asked = 0
    const host = render(<SettingsHarness onSave={() => (asked += 1)} />)

    click(buttonLabelled(host, "48 hours"))
    click(buttonLabelled(host, "Save settings"))

    expect(asked).toBe(1)
  })

  /*
   * NOTHING IS LIVE WITHOUT `accommodation.manage`, which is the permission
   * `PUT /cycles/{cycle}` itself requires — and the read-only rendering is
   * the one this whole tab shipped with while the save was blocked.
   */
  it("renders read-only for a reader who cannot manage the module", () => {
    const host = render(<SettingsHarness canManage={false} />)

    for (const label of [
      "24 hours",
      "Priority groups, then ballot",
      "100L",
      "Save settings",
    ])
      expect(buttonLabelled(host, label)?.disabled, label).toBe(true)

    expect([...host.querySelectorAll("input")].every((i) => i.readOnly)).toBe(
      true
    )
    expect(host.textContent).not.toContain("Discard")
  })

  /*
   * A FORM NOBODY CHANGED, WITH A KEY IN ITS DRAFT. Typing into the box of a
   * room type the cycle does not price adds a row to the draft, and clearing
   * the box leaves that row behind holding "". Nothing the save would send has
   * moved — so Discard has nothing to put back and Save has nothing to put.
   */
  it("leaves the form clean when an unpriced box is typed in and cleared", () => {
    const host = render(
      <SettingsHarness
        cycle={{ ...settingsCycle, fees: settingsCycle.fees.slice(1) }}
      />
    )

    // The third drawn row is ens2, which this cycle does not price.
    const box = () => [...host.querySelectorAll("input")][6]

    expect(box().value).toBe("")

    typeInto(box(), "50000")
    expect(host.textContent).toContain("Discard")

    typeInto(box(), "")

    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)
  })

  /*
   * THE SAME ON A KNOB: `togglePriority` adds a tier an older cycle's map
   * never carried, and switching it back off leaves the key behind. The map
   * the save would send is the cycle's own again, so the form is clean.
   */
  it("leaves the form clean when an unnamed priority group is toggled on and off", () => {
    const host = render(
      <SettingsHarness
        cycle={{ ...settingsCycle, priorityGroups: { medical: true } }}
      />
    )
    const knob = () =>
      [...host.querySelectorAll("button")].find(
        (b) => b.getAttribute("aria-label") === "Student union executive"
      )

    click(knob())
    expect(host.textContent).toContain("Discard")

    click(knob())

    expect(host.textContent).not.toContain("Discard")
    expect(buttonLabelled(host, "Save settings")?.disabled).toBe(true)
  })

  /** `!busy && …`, as every footer in this module computes its own enabled. */
  it("refuses the save while a write is in flight", () => {
    const host = render(<SettingsHarness busy />)

    click(buttonLabelled(host, "48 hours"))

    const save = buttonLabelled(host, "Save settings")

    expect(host.textContent).toContain("Discard")
    expect(save?.disabled).toBe(true)
    expect(save?.style.background).toBe("var(--panel)")
  })
})
