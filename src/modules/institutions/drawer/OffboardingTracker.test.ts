import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The offboarding tracker says who is being waited for, and the person being
 * waited for is never the requester.
 *
 * The API refuses a requester's own approval
 * (TenantLifecycleService::approveOffboarding, 403), and the console used to
 * offer the control to everybody and let that refusal be the teacher. These
 * pin the draft's sentences — including the one written to the requester —
 * and pin the control away from the requester's screen.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { row, operator } = vi.hoisted(() => ({
  row: { current: null as unknown },
  operator: { current: undefined as string | undefined },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: row.current }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock("next-auth/react", () => ({
  useSession: () => ({
    data: operator.current ? { user: { username: operator.current } } : null,
  }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => async () => false,
}))

import {
  OffboardingTracker,
  approveConfirm,
  cancelConfirm,
  eraseConfirm,
  offboardingEraseDate,
  offboardingSteps,
  operatorIsRequester,
  type Offboarding,
} from "@/modules/institutions/drawer/OffboardingTracker"

function offboarding(over: Partial<Offboarding> = {}): Offboarding {
  return {
    id: 4,
    reference: "OFF-2026-141",
    tenantId: 7,
    institution: "Ridgemont Polytechnic",
    slug: "ridgemont",
    status: "REQUESTED",
    reason: "Merging into the federal system",
    requestedBy: "a.rivera",
    requestedAt: "2026-08-26T09:04:00.000Z",
    approvedBy: null,
    approvedAt: null,
    eraseAfter: null,
    exportedAt: null,
    erasedAt: null,
    erasable: false,
    certificate: null,
    ...over,
  }
}

/** The tracker as the named operator sees it. */
function trackerHtml(
  signedInAs: string | undefined,
  over: Partial<Offboarding> = {}
) {
  row.current = offboarding(over)
  operator.current = signedInAs

  return renderToStaticMarkup(
    createElement(OffboardingTracker, { tenantId: 7 })
  )
}

/** Bundle 67 ruling 34 (README:1528) — the label the other owner presses. */
const APPROVE_CONTROL = ">Approve as second owner</button>"

/** D-40's bare "Approve", which ruling 34 overturns. */
const STRUCK_CONTROL = ">Approve</button>"

describe("the offboarding tracker while a second owner is awaited", () => {
  it("offers the requester no approve control at all", () => {
    expect(trackerHtml("a.rivera")).not.toContain(APPROVE_CONTROL)
  })

  it("tells the requester, in the draft's words, why not", () => {
    expect(trackerHtml("a.rivera")).toContain(
      "— you requested this, so you cannot approve it. No clock is running yet; nothing happens until someone else signs."
    )
  })

  it("offers another owner the control, and does not say they asked", () => {
    const html = trackerHtml("m.dlamini")

    expect(html).toContain(APPROVE_CONTROL)
    expect(html).toContain(
      "— whoever requested this cannot approve it. No clock is running yet; nothing happens until someone else signs."
    )
    expect(html).not.toContain("you requested this")
  })

  it("labels that control the way bundle 67 ruling 34 rules it", () => {
    const html = trackerHtml("m.dlamini")

    expect(html).toContain(">Approve as second owner</button>")
    expect(html).not.toContain(STRUCK_CONTROL)
  })

  it("offers the control when it cannot name the operator, rather than telling a stranger they asked", () => {
    const html = trackerHtml(undefined)

    expect(html).toContain(APPROVE_CONTROL)
    expect(html).not.toContain("you requested this")
  })

  it("shows no approve control once the request has been approved", () => {
    expect(
      trackerHtml("m.dlamini", {
        status: "APPROVED",
        approvedBy: "m.dlamini",
        approvedAt: "2026-08-26T10:04:00.000Z",
        eraseAfter: "2026-09-25T10:04:00.000Z",
      })
    ).not.toContain(APPROVE_CONTROL)
  })

  it("renders nothing at all for a cancelled offboarding", () => {
    expect(trackerHtml("m.dlamini", { status: "CANCELLED" })).toBe("")
  })
})

describe("operatorIsRequester", () => {
  it("is true only for the account that asked", () => {
    const o = offboarding()

    expect(operatorIsRequester(o, "a.rivera")).toBe(true)
    expect(operatorIsRequester(o, "m.dlamini")).toBe(false)
  })

  it("names nobody when either side is unknown", () => {
    expect(operatorIsRequester(offboarding(), undefined)).toBe(false)
    expect(operatorIsRequester(offboarding(), "")).toBe(false)
    expect(operatorIsRequester(offboarding({ requestedBy: null }), "")).toBe(
      false
    )
  })
})

describe("the four step cards", () => {
  it("carries the draft's sub-lines, with the requester named on step one", () => {
    expect(
      offboardingSteps(offboarding()).map((s) => [s.label, s.sub])
    ).toEqual([
      ["Requested", "a.rivera asked · asks only, no clock"],
      [
        "Second-owner approval",
        "A different owner signs · starts the 30-day clock",
      ],
      [
        "Export delivered",
        "Their full data, handed over · erasure refused before this",
      ],
      ["Erasure", "Permanent · writes the certificate"],
    ])
  })

  it("falls back to the unmeasured dash when no requester is carried", () => {
    expect(offboardingSteps(offboarding({ requestedBy: null }))[0].sub).toBe(
      "— asked · asks only, no clock"
    )
  })

  it("ticks what is behind you and rings the step you are on", () => {
    const steps = offboardingSteps(offboarding({ status: "EXPORTED" }))

    expect(steps.map((s) => s.n)).toEqual(["✓", "✓", "3", "4"])
    expect(steps[2].brd).toBe("var(--accent)")
    expect(steps[2].bg).toBe("var(--accent-soft)")
    expect(steps[3].brd).toBe("var(--line2)")
    expect(steps[3].bg).toBe("transparent")
  })

  it("rings the erasure step in the negative tone while it is current", () => {
    const steps = offboardingSteps(offboarding({ status: "ERASED" }))

    expect(steps.map((s) => s.n)).toEqual(["✓", "✓", "✓", "✓"])
    expect(steps[3].brd).toBe("var(--neg)")
  })
})

describe("the confirms, word for word", () => {
  it("asks the second owner in the draft's words", () => {
    expect(approveConfirm(offboarding(), "25 Sep 2026")).toEqual({
      title: "Approve offboarding of Ridgemont Polytechnic?",
      body: "You are the second owner. Approving starts the 30-day clock — erasure becomes possible on 25 Sep 2026, and only after the export is delivered. The requester could not do this; that is the point. Reference OFF-2026-141.",
      label: "Approve · start the 30-day clock",
      danger: true,
    })
  })

  it("keeps the drawn confirm label, which ruling 34 does not displace", () => {
    // MI:6528 draws this label in obApproveAs and bundle 45 still draws it;
    // ruling 34 rules the CONTROL (see APPROVE_CONTROL above), not this.
    expect(approveConfirm(offboarding(), "25 Sep 2026").label).toBe(
      "Approve · start the 30-day clock"
    )
    expect(approveConfirm(offboarding(), "25 Sep 2026").label).not.toBe(
      "Approve as second owner"
    )
  })

  it("says cancelling stays open to the last day", () => {
    expect(cancelConfirm()).toEqual({
      title: "Cancel this offboarding?",
      body: "Available right up until erasure — day 29 is not too late. The request, approval and any delivered export stay in the audit history; the institution stays.",
      label: "Cancel offboarding",
    })
  })

  it("makes the last confirm final", () => {
    expect(eraseConfirm(offboarding())).toEqual({
      title: "Erase Ridgemont Polytechnic permanently?",
      body: "Every learner record, course, file and setting is destroyed. The export already delivered is the only copy that survives, along with the erasure certificate. This cannot be undone by anyone, including us.",
      label: "Erase — final",
      danger: true,
    })
  })
})

describe("the erasure date the approve confirm names", () => {
  it("is the API's date once approval has started the clock", () => {
    expect(
      offboardingEraseDate(
        offboarding({ eraseAfter: "2026-09-25T10:04:00.000Z" })
      )
    ).toBe("25 Sep 2026")
  })

  it("is the 30 days approving is about to start, before there is one", () => {
    expect(
      offboardingEraseDate(offboarding(), Date.parse("2026-08-26T10:04:00Z"))
    ).toBe("25 Sep 2026")
  })
})
