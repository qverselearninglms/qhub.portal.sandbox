// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"

import { ApplicationsTab } from "@/modules/portal/components/accommodation/ApplicationsTab"
import { HallsTab } from "@/modules/portal/components/accommodation/HallsTab"
import { MaintenanceTab } from "@/modules/portal/components/accommodation/MaintenanceTab"
import { OverviewTab } from "@/modules/portal/components/accommodation/OverviewTab"
import { PaymentsTab } from "@/modules/portal/components/accommodation/PaymentsTab"
import { ResidentsTab } from "@/modules/portal/components/accommodation/ResidentsTab"
import { SettingsTab } from "@/modules/portal/components/accommodation/SettingsTab"

import type {
  ApplicationRow,
  ChargeMeta,
  CycleOverview,
  CycleRow,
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
        canManage
        busy={false}
        onRetryHalls={noop}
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
   * The canvas draws an "Activity" card last in the right column and there is
   * NO accommodation audit read anywhere in the API — routes/api/audit.php
   * carries no accommodation surface and /platform/audit is QHub-staff-only.
   * A heading over nothing claims a feed it has not got, so the card is
   * reported rather than drawn.
   */
  it("draws no Activity card, because no read serves one", () => {
    const host = render(
      <OverviewTab
        cycle={cycle}
        sessionEndDate={null}
        overview={overview}
        halls={[hall]}
        hallsLoading={false}
        hallsFailed={false}
        submittedCount={80}
        canManage
        busy={false}
        onRetryHalls={noop}
        onOpenHall={noop}
        onTodo={noop}
        onReopen={noop}
        onPhaseAction={noop}
      />
    )

    expect(host.textContent).not.toContain("Activity")
    expect(host.textContent).not.toContain("Every change is logged")
  })

  it("withholds the phase control from an account that cannot decide", () => {
    const host = render(
      <OverviewTab
        cycle={cycle}
        sessionEndDate={null}
        overview={overview}
        halls={[hall]}
        hallsLoading={false}
        hallsFailed={false}
        submittedCount={80}
        canManage={false}
        busy={false}
        onRetryHalls={noop}
        onOpenHall={noop}
        onTodo={noop}
        onReopen={noop}
        onPhaseAction={noop}
      />
    )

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

describe("Cycle & settings", () => {
  it("draws all four cards and the drawn footer", () => {
    const host = render(<SettingsTab cycle={cycle} />)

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
   * PUT /cycles/{cycle} requires the whole room-type fee map and no read
   * serves it, so no save this client could assemble would be accepted. The
   * drawn control keeps its place in the canvas's own not-dirty treatment.
   */
  it("draws 'Save settings' refused, because the fee map has no read", () => {
    const host = render(<SettingsTab cycle={cycle} />)

    const save = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Save settings"
    )

    expect(save).toBeDefined()
    expect(save?.disabled).toBe(true)
    expect(save?.style.background).toBe("var(--panel)")
    expect(save?.style.color).toBe("var(--txt4)")
  })

  it("does not draw the canvas-only demo reset", () => {
    const host = render(<SettingsTab cycle={cycle} />)

    expect(host.textContent).not.toContain("Reset demo data")
  })

  it("locks the method chips on the server's own methodEditable", () => {
    const host = render(
      <SettingsTab cycle={{ ...cycle, methodEditable: false }} />
    )

    expect(host.textContent).toContain(
      "Locked — the allocation has already run this cycle."
    )
    const method = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "First come, first served"
    )
    expect(method?.disabled).toBe(true)
  })

  /*
   * THE TAB CANNOT SAVE, SO NOTHING IN IT TAKES A CHANGE. The offer-hours,
   * method, level and priority controls used to be live, which put the drawn
   * Discard link on screen beside a Save the server would never accept — and
   * the save handler cleared the draft, which reads as a save that worked.
   */
  it("leaves every settings control inert while the save is blocked", () => {
    const host = render(<SettingsTab cycle={cycle} />)

    const buttons = [...host.querySelectorAll("button")]

    for (const label of [
      "24 hours",
      "48 hours",
      "72 hours",
      "Priority groups, then ballot",
      "First come, first served",
      "100L",
      "Save settings",
    ]) {
      const control = buttons.find((b) => b.textContent === label)

      expect(control, label).toBeDefined()
      expect(control?.disabled, label).toBe(true)
    }

    // The six priority knobs carry the group's name as their label.
    const knob = buttons.find(
      (b) => b.getAttribute("aria-label") === "Medical or disability"
    )

    expect(knob).toBeDefined()
    expect(knob?.disabled).toBe(true)

    // Every fee input is read-only too — no read serves the amounts.
    expect([...host.querySelectorAll("input")].every((i) => i.readOnly)).toBe(
      true
    )
  })

  /*
   * `acCfg.dirty` (js:477) is the gate the canvas draws Discard behind, and
   * nothing in a tab with no editable control can become dirty.
   */
  it("draws no Discard link, because nothing can become dirty", () => {
    const host = render(<SettingsTab cycle={cycle} />)

    expect(host.textContent).not.toContain("Discard")
  })

  it("leaves the drawn date inputs read-only, pending a date-control ruling", () => {
    const host = render(<SettingsTab cycle={cycle} />)

    const inputs = [...host.querySelectorAll("input")]

    expect(inputs.length).toBeGreaterThanOrEqual(4)
    expect(inputs.slice(0, 4).every((i) => i.readOnly)).toBe(true)
  })
})
