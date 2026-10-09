// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"

import { ApplicationDialog } from "@/modules/portal/components/accommodation/ApplicationDialog"

import type {
  ApplicationDetail,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * The drawn application drawer, MOUNTED — and specifically the two controls in
 * it that have no endpoint.
 *
 * "Verify claim" and "Reject" have no POST anywhere in the module. The API's
 * own route file calls this "the largest hole in this slice": the model has
 * `PriorityClaim::verify()`, but the drawn act is four coordinated writes — the
 * claim's status, the application's history, the student notice carrying the
 * registry's words verbatim, and the audit row — and that service is not
 * written. This slice neither hides the controls nor stubs a success, so what
 * is proved here is that they are DRAWN and REFUSED.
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

const halls: HallWithBeds[] = [
  {
    id: 1,
    code: "MOR",
    name: "Moremi Hall",
    gender: "F",
    warden: "Mrs. B. Ogunleye",
    roomType: "std4",
    blocks: ["A"],
    floors: 3,
    roomsPerFloor: 8,
    bedsPerRoom: 4,
    closedToAllocation: false,
    bedCount: 96,
    beds: { occupied: 60, reserved: 10, vacant: 24, blocked: 2, total: 96 },
  },
]

const application: ApplicationDetail = {
  id: 41,
  cycleId: 7,
  studentId: 9,
  userId: 9,
  name: "Adaeze Okafor",
  matric: "UNILAG/2023/41207",
  level: "200L",
  gender: "F",
  programme: "Computer Science",
  status: "SUBMITTED",
  prefs: ["MOR"],
  roomType: "any",
  anyHall: true,
  roommateMatric: null,
  waitlistRank: null,
  rejoined: false,
  submittedAt: new Date(2026, 9, 12, 9, 14).toISOString(),
  offeredAt: null,
  expiresAt: null,
  paidReference: null,
  paidAmount: { minor: 0, display: "₦0" },
  bed: null,
  claim: {
    id: 1,
    applicationId: 41,
    type: "medical",
    status: "PENDING",
    auto: false,
    rejectReason: null,
    verifiedBy: null,
    decidedAt: null,
    hasDocument: true,
    note: "Asthma — needs a ground-floor room near the clinic",
    documentPath: "claims/7/41/medical-report.pdf",
  },
  manuallyAllocatable: false,
  history: [
    {
      body: "Application submitted",
      occurredAt: new Date(2026, 9, 12, 9, 14).toISOString(),
    },
  ],
  holdsABed: false,
}

function drawer(overrides: Partial<ApplicationDetail> = {}) {
  return render(
    <ApplicationDialog
      application={{ ...application, ...overrides }}
      loading={false}
      halls={halls}
      waitlistPosition={null}
      checkInOpen={false}
      now={Date.now()}
      canManage
      canManageResidents
      busy={false}
      revokeReason=""
      onRevokeReason={noop}
      onClose={noop}
      onManual={noop}
      onCheckIn={noop}
      onRevoke={noop}
    />
  )
}

describe("the drawn drawer", () => {
  it("draws the applicant, the facts and the history heading", () => {
    const host = drawer()

    expect(host.textContent).toContain("Adaeze Okafor")
    expect(host.textContent).toContain(
      "UNILAG/2023/41207 · 200L · Computer Science · Female"
    )
    expect(host.textContent).toContain("Hall choices")
    expect(host.textContent).toContain("1. Moremi Hall")
    expect(host.textContent).toContain("If choices are full")
    expect(host.textContent).toContain("History")
    expect(host.textContent).toContain("Application submitted")
  })

  it("draws the claim panel with its group, note and attachment", () => {
    const host = drawer()

    expect(host.textContent).toContain("Priority claim · Medical or disability")
    expect(host.textContent).toContain(
      "Asthma — needs a ground-floor room near the clinic"
    )
    expect(host.textContent).toContain("📎 medical-report.pdf")
  })
})

describe("the two controls with no endpoint", () => {
  it("draws 'Verify claim' and refuses it", () => {
    const host = drawer()
    const verify = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Verify claim"
    )

    expect(verify).toBeDefined()
    expect(verify?.disabled).toBe(true)
    expect(verify?.style.background).toBe("var(--panel)")
    expect(verify?.style.color).toBe("var(--txt4)")
  })

  it("draws 'Reject' and refuses it", () => {
    const host = drawer()
    const reject = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Reject"
    )

    expect(reject).toBeDefined()
    expect(reject?.disabled).toBe(true)
    expect(reject?.style.color).toBe("var(--txt4)")
  })

  it("draws the drawn reason field, read-only, rather than dropping it", () => {
    const host = drawer()
    const field = [...host.querySelectorAll("input")].find(
      (i) => i.placeholder === "Reason, if rejecting (the student reads it)"
    )

    expect(field).toBeDefined()
    expect(field?.readOnly).toBe(true)
  })

  it("draws neither on a claim nobody has to decide", () => {
    const host = drawer({
      claim: {
        id: 1,
        applicationId: 41,
        type: "medical",
        status: "VERIFIED",
        auto: false,
        rejectReason: null,
        verifiedBy: 2,
        decidedAt: new Date(2026, 9, 13).toISOString(),
        hasDocument: true,
        note: "Asthma",
        documentPath: null,
      },
    })
    const labels = [...host.querySelectorAll("button")].map(
      (b) => b.textContent
    )

    expect(labels).not.toContain("Verify claim")
    expect(labels).not.toContain("Reject")
    expect(host.textContent).toContain("Priority claim · Medical or disability")
  })
})

describe("the acts that do have an endpoint", () => {
  it("offers the revoke row on an offer out, refused until the reason is long enough", () => {
    const host = drawer({
      status: "OFFERED",
      bed: { id: 5, label: "Moremi Hall · Room A104 · Bed B", state: "res" },
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    })
    const revoke = [...host.querySelectorAll("button")].find(
      (b) => b.textContent === "Revoke offer"
    )

    expect(revoke).toBeDefined()
    // The API's own five-character floor, with an empty field.
    expect(revoke?.disabled).toBe(true)
    expect(
      [...host.querySelectorAll("input")].some(
        (i) =>
          i.placeholder ===
          "Reason for revoking this offer (the student reads it)"
      )
    ).toBe(true)
  })

  it("offers the by-hand allocation on the server's own flag", () => {
    const labels = [
      ...drawer({ manuallyAllocatable: true }).querySelectorAll("button"),
    ].map((b) => b.textContent)

    expect(labels).toContain("Allocate a bed by hand")
  })
})
