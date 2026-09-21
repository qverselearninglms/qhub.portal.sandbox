import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The subscriptions table as the draft draws it (canvas MI:1404-1441 +
 * 5457-5460 + 7460-7476, README:208-211; PAST_DUE per decisions D-08).
 *
 * Four states are drawn — ACTIVE / TRIAL / LAPSED / CANCELLED — and the table
 * had been printing the wire's own words instead, with its actions chosen by
 * one boolean: "live", meaning ACTIVE or TRIALING. That boolean put Subscribe
 * on a cancelled row and drew PAST_DUE — an institution with an unpaid invoice
 * — in the same red as LAPSED while offering the operator nothing to do about
 * it.
 *
 * The status a row shows is a statement about money: these pin the label, the
 * tone and the actions of every state the API can send, because the two ways
 * this surface can lie are showing an unpaid subscription as a healthy one and
 * offering an action the server will refuse. The second is why Subscribe is
 * pinned OFF everywhere, lapsed rows included: the console has no call that
 * reactivates, and the one it could borrow (change-plan) leaves the trial
 * lapsed and the portal read-only.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const state = vi.hoisted(() => ({ rows: [] as unknown[] }))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { post: vi.fn() } }))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/modules/billing/hooks/use-billing", () => ({
  useSubscriptions: () => ({ data: state.rows }),
  useCancelSubscription: () => ({ mutate: vi.fn() }),
  usePlans: () => ({ data: [] }),
  useSetRate: () => ({ mutate: vi.fn(), isPending: false }),
  usePreviewPerHead: () => ({ mutate: vi.fn(), isPending: false }),
  useRaisePerHead: () => ({ mutate: vi.fn(), isPending: false }),
}))

import { dayYearWat } from "@/lib/datetime"
import {
  cancelConfirm,
  requestCancel,
  rowActions,
  statusLabel,
  statusTone,
  SubscriptionsTable,
  subscriptionNote,
} from "@/modules/billing/components/SubscriptionsTable"
import type { Subscription, SubscriptionStatus } from "@/modules/billing/types"
import type { ConfirmRequest } from "@/modules/platform-shared/ConfirmProvider"

function subscription(over: Partial<Subscription> = {}): Subscription {
  return {
    id: 31,
    tenantId: 7,
    institution: "University of Lagos",
    planId: 1,
    plan: "Growth",
    currency: "NGN",
    interval: "MONTHLY",
    status: "ACTIVE",
    inTrial: false,
    portalReadOnly: false,
    startedOn: "2026-01-09",
    trialEndsOn: null,
    cancelledOn: null,
    invoicedThrough: "2026-08-31",
    perStudentMinor: 1200,
    rateSource: "PLAN",
    billedOnDemand: false,
    mrrMinor: 6_000_000,
    contractValueMinor: 6_000_000,
    ...over,
  }
}

/** The four drawn states, plus the one the API can send that is not drawn. */
const TRIAL = subscription({
  status: "TRIALING",
  inTrial: true,
  trialEndsOn: "2026-09-14",
})

const LAPSED = subscription({
  status: "LAPSED",
  inTrial: false,
  trialEndsOn: "2026-08-18",
  portalReadOnly: true,
})

const CANCELLED = subscription({
  status: "CANCELLED",
  cancelledOn: "2026-07-31",
})

const PAST_DUE = subscription({ status: "PAST_DUE" })

/** Every label the action cell can draw, in the order the draft draws them. */
const ACTIONS = ["Raise bill…", "Change plan", "Cancel", "Subscribe"]

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/billing/components/SubscriptionsTable.tsx"
  ),
  "utf8"
)

/** The source with its comments dropped, so prose about a string is not it. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\s+/g, " ")

function render(rows: Subscription[]): string {
  state.rows = rows

  return renderToStaticMarkup(createElement(SubscriptionsTable))
    .replace(/\s+/g, " ")
    .replace(/&#x27;/g, "'")
}

/**
 * What the action cell of a one-row table actually offers.
 *
 * Matched on the button's own markup rather than on the label anywhere in the
 * row: "Cancelled 31 Jul 2026" in the note column contains "Cancel", and a
 * looser match would read a cancelled row as offering the action it must not.
 */
function drawnActions(s: Subscription): string[] {
  const html = render([s])

  return ACTIONS.filter((label) => html.includes(`>${label}</button>`))
}

describe("the pill says what the draft draws", () => {
  it("draws the four drawn states by their drawn words", () => {
    expect(statusLabel("ACTIVE")).toBe("ACTIVE")
    expect(statusLabel("TRIALING")).toBe("TRIAL")
    expect(statusLabel("LAPSED")).toBe("LAPSED")
    expect(statusLabel("CANCELLED")).toBe("CANCELLED")
  })

  it("spells PAST_DUE as the two words it is, never as the column name", () => {
    expect(statusLabel("PAST_DUE")).toBe("PAST DUE")
  })

  it("puts the drawn word on the row, not the wire's", () => {
    const html = render([TRIAL])

    expect(html).toContain("TRIAL")
    expect(html).not.toContain("TRIALING")
  })

  it("carries the SUBST tones the canvas defines", () => {
    expect(statusTone("ACTIVE")).toEqual({
      color: "var(--accent)",
      background: "var(--good-bg)",
    })
    expect(statusTone("TRIALING")).toEqual({
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
    expect(statusTone("LAPSED")).toEqual({
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
    expect(statusTone("CANCELLED")).toEqual({
      color: "var(--txt3)",
      background: "var(--panel)",
    })
  })
})

describe("an unpaid subscription is never drawn as a healthy one", () => {
  it("gives PAST_DUE the warn tone it is ruled, not the ACTIVE one", () => {
    expect(statusTone("PAST_DUE")).toEqual({
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
    expect(statusTone("PAST_DUE")).not.toEqual(statusTone("ACTIVE"))
  })

  it("never lets the word ACTIVE onto a past-due row", () => {
    const html = render([PAST_DUE])

    expect(html).toContain("PAST DUE")
    expect(html).not.toContain("ACTIVE")
    expect(html).not.toContain("var(--good-bg)")
  })

  it("offers no action on a past-due row", () => {
    expect(rowActions(PAST_DUE)).toEqual({
      raiseBill: false,
      changePlan: false,
      cancel: false,
      subscribe: false,
    })
    expect(drawnActions(PAST_DUE)).toEqual([])
  })

  it("offers none on a past-due session plan either", () => {
    expect(
      drawnActions(
        subscription({
          status: "PAST_DUE",
          interval: "SESSION",
          billedOnDemand: true,
        })
      )
    ).toEqual([])
  })
})

describe("the actions each drawn state is allowed", () => {
  it("gives a running subscription Change plan and Cancel", () => {
    expect(drawnActions(subscription())).toEqual(["Change plan", "Cancel"])
    expect(drawnActions(TRIAL)).toEqual(["Change plan", "Cancel"])
  })

  it("adds Raise bill… to a session plan, which has no scheduled run", () => {
    expect(
      drawnActions(subscription({ interval: "SESSION", billedOnDemand: true }))
    ).toEqual(["Raise bill…", "Change plan", "Cancel"])
  })

  it("leaves a lapsed trial the two actions that work", () => {
    expect(drawnActions(LAPSED)).toEqual(["Change plan", "Cancel"])
  })

  it("offers nothing on a cancelled row, Subscribe least of all", () => {
    expect(rowActions(CANCELLED)).toEqual({
      raiseBill: false,
      changePlan: false,
      cancel: false,
      subscribe: false,
    })
    expect(drawnActions(CANCELLED)).toEqual([])
  })

  it("withholds Raise bill… from a cancelled session plan", () => {
    // Drawn from the interval alone (canvas MI:1429-1434), so the draft puts
    // it on this row — but raisePerHeadInvoice bills against a `billable()`
    // subscription and a cancelled one is not billable, so the drawn button
    // would answer 422. The last session bill is raised before cancelling.
    const s = subscription({
      status: "CANCELLED",
      cancelledOn: "2026-07-31",
      interval: "SESSION",
      billedOnDemand: true,
    })

    expect(rowActions(s).raiseBill).toBe(false)
    expect(drawnActions(s)).toEqual([])
  })
})

describe("no row offers to subscribe, because nothing here subscribes", () => {
  // The draft draws Subscribe on the lapsed row (canvas MI:7476, README:211)
  // and the console has no call that performs it: change-plan writes plan_id
  // and a proration row and never clears `status` or `trial_ends_on`, so the
  // row would still read LAPSED and the portal would still be read-only after
  // the operator was shown success. Withheld until a reactivation path exists.
  it("keeps the flag off in every state the API can send", () => {
    for (const s of [subscription(), TRIAL, LAPSED, CANCELLED, PAST_DUE]) {
      expect(rowActions(s).subscribe).toBe(false)
    }
  })

  it("draws no Subscribe button on any row", () => {
    const html = render([subscription(), TRIAL, LAPSED, CANCELLED, PAST_DUE])

    expect(html).not.toContain("Subscribe")
    expect(drawnActions(LAPSED)).not.toContain("Subscribe")
  })

  it("has no button left in the source to be switched back on", () => {
    expect(SOURCE).not.toMatch(/>\s*Subscribe\s*<\/Action>/)
  })
})

describe("the note states the consequence, not the status again", () => {
  it("reads the lapsed sentence the draft draws, verbatim", () => {
    expect(subscriptionNote(LAPSED)).toBe(
      "trial ended 18 Aug 2026 with no payment method — portal read-only until subscribed"
    )
    expect(subscriptionNote(LAPSED)).toContain(dayYearWat("2026-08-18"))
    expect(render([LAPSED])).toContain(
      "trial ended 18 Aug 2026 with no payment method — portal read-only until subscribed"
    )
  })

  it("says it ahead of how the plan would have been billed", () => {
    // A lapsed session plan: what matters is that the portal has stopped
    // accepting work, not that nothing is scheduled to invoice it.
    expect(
      subscriptionNote(
        subscription({
          status: "LAPSED",
          trialEndsOn: "2026-08-18",
          interval: "SESSION",
          billedOnDemand: true,
        })
      )
    ).toBe(
      "trial ended 18 Aug 2026 with no payment method — portal read-only until subscribed"
    )
  })

  it("keeps the trial and cancelled notes it already drew", () => {
    expect(subscriptionNote(TRIAL)).toBe("Trial ends 14 Sep 2026")
    expect(subscriptionNote(CANCELLED)).toBe("Cancelled 31 Jul 2026")
  })
})

describe("the cancel confirm", () => {
  it("asks the drawn question, in the drawn words", () => {
    expect(cancelConfirm(subscription())).toEqual({
      title: "Cancel University of Lagos's subscription?",
      body: "The subscription runs to the end of the paid period, then the portal becomes read-only for 90 days before archival. Nothing is deleted. Unpaid invoices remain collectable. The institution's admin is notified today.",
      label: "Cancel subscription",
      danger: true,
    })
  })

  it("leaves the sentence that was written before the drawn one", () => {
    expect(cancelConfirm(subscription()).body).not.toContain(
      "Their portal goes read-only at the end of the cycle."
    )
    expect(CODE).not.toContain(
      "Their portal goes read-only at the end of the cycle. Nothing is deleted and every record is kept — subscribing again puts it straight back."
    )
  })

  it("promises the notice the server now sends", () => {
    // The drawn body ends "The institution's admin is notified today." It was
    // withheld while the cancel path sent nothing; BillingService
    // ::cancelSubscription now emails the institution's primary admin and
    // writes the same text into their portal, so the sentence is true and
    // ships. This assertion and that emitter stand or fall together.
    expect(cancelConfirm(subscription()).body).toContain(
      "The institution's admin is notified today."
    )
  })

  it("names the subscription without an institution to name", () => {
    expect(cancelConfirm(subscription({ institution: null })).title).toBe(
      "Cancel this subscription?"
    )
  })

  it("is the destructive treatment", () => {
    expect(cancelConfirm(subscription()).danger).toBe(true)
  })
})

describe("cancelling takes one more beat", () => {
  /** A confirm that records what it was asked and answers as told. */
  function stubConfirm(answer: boolean) {
    const asked: ConfirmRequest[] = []

    return {
      asked,
      confirm: async (request: ConfirmRequest) => {
        asked.push(request)

        return answer
      },
    }
  }

  it("cancels nothing until the operator confirms it", async () => {
    const { confirm, asked } = stubConfirm(false)

    await expect(requestCancel(subscription(), confirm)).resolves.toBeNull()
    expect(asked).toEqual([cancelConfirm(subscription())])
  })

  it("answers with the subscription that was confirmed", async () => {
    const { confirm } = stubConfirm(true)

    await expect(requestCancel(subscription(), confirm)).resolves.toBe(31)
  })

  it("keeps the button off the mutation", () => {
    expect(CODE).toContain("const id = await requestCancel(s, confirm)")
    expect(CODE).not.toContain("if (ok) cancel.mutate(s.id)")
  })
})

describe("the table draws what the API sent", () => {
  it("prints the status through the label, never the raw field", () => {
    expect(CODE).toContain("{statusLabel(s.status)}")
    expect(CODE).not.toContain("}}>{s.status}</span>")
  })

  it("chooses its actions per row from the status, not from one boolean", () => {
    expect(CODE).toContain("const actions = rowActions(s)")
    expect(CODE).not.toContain(
      'const live = s.status === "ACTIVE" || s.status === "TRIALING"'
    )
  })

  it("draws every state the API can send without inventing one", () => {
    const every: SubscriptionStatus[] = [
      "ACTIVE",
      "TRIALING",
      "PAST_DUE",
      "CANCELLED",
      "LAPSED",
    ]

    const html = render(
      every.map((status, i) =>
        subscription({ id: i + 1, status, trialEndsOn: "2026-08-18" })
      )
    )

    for (const status of every) {
      expect(html).toContain(statusLabel(status))
    }
  })
})
