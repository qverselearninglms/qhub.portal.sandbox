import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The subscriptions table as the draft draws it (canvas MI:1404-1441 +
 * 5457-5460 + 7460-7476, README:208-211; PAST_DUE per bundle 67 ruling 20,
 * README:1501-1502, which overturns decisions D-08 on the tone).
 *
 * Four states are drawn — ACTIVE / TRIAL / LAPSED / CANCELLED — and the table
 * had been printing the wire's own words instead, with its actions chosen by
 * one boolean: "live", meaning ACTIVE or TRIALING. That boolean put Subscribe
 * on a cancelled row and offered the operator nothing to do about an
 * institution with an unpaid invoice.
 *
 * PAST_DUE is now ruled into neg alongside LAPSED, and made to say how late
 * the money is: the two states share a tone because they are the two that
 * mean the institution is not paying, and the row meta is what tells them
 * apart.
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
  // The drawer tile at the foot of this file reads a query of its own since
  // the overdue-days work; without this the mock throws before a single
  // assertion runs, which is a mock that is out of date, not a tile that is
  // broken. Answers "nothing yet" so the tile renders its own empty state.
  useQuery: () => ({ data: undefined, isPending: false, isError: false }),
}))

vi.mock("@/modules/billing/hooks/use-billing", () => ({
  useSubscriptions: () => ({ data: state.rows }),
  useCancelSubscription: () => ({ mutate: vi.fn() }),
  usePlans: () => ({ data: [] }),
  useSetRate: () => ({ mutate: vi.fn(), isPending: false }),
  usePreviewPerHead: () => ({ mutate: vi.fn(), isPending: false }),
  useRaisePerHead: () => ({ mutate: vi.fn(), isPending: false }),
  // For the drawer tile at the foot of this file, which reads the same rows
  // through the same hook. No invoices: the tile under test is Status.
  useInvoices: () => ({ data: undefined }),
  // For the estate list at the foot of this file: its new-subscription dialog
  // calls this at the component body even while closed.
  useCreateSubscription: () => ({ mutateAsync: vi.fn() }),
}))

// Both only for the estate list. Nothing else in this file's import graph
// reads either module, so mocking them cannot reach the table's own tests.
vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({ can: () => true }),
}))

vi.mock("@/modules/institutions/hooks/use-institutions", () => ({
  useInstitutions: () => ({ data: undefined }),
}))

import { dayYearWat } from "@/lib/datetime"
import { SubscriptionList } from "@/modules/billing/components/SubscriptionList"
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
import { BillingTab } from "@/modules/institutions/drawer/BillingTab"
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
    overdueDays: null,
    perStudentMinor: 1200,
    rateSource: "PLAN",
    billedOnDemand: false,
    mrrMinor: 6_000_000,
    contractValueMinor: 6_000_000,
    nextRenewalOn: "2027-02-01",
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
  it("gives PAST_DUE the neg tone it is ruled, not the ACTIVE one", () => {
    // Bundle 67 ruling 20 (README:1501-1502): "neg-bg/neg text". Pinned
    // against the warn pair as well as the healthy one — warn is what D-08
    // gave it and what this table still spends on a running trial, so a
    // revert would land back on a colour that reads as "expiring soon"
    // rather than "money owed".
    expect(statusTone("PAST_DUE")).toEqual({
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
    expect(statusTone("PAST_DUE")).not.toEqual(statusTone("ACTIVE"))
    expect(statusTone("PAST_DUE")).not.toEqual(statusTone("TRIALING"))
  })

  it("never lets the word ACTIVE onto a past-due row", () => {
    const html = render([PAST_DUE])

    expect(html).toContain("PAST DUE")
    expect(html).not.toContain("ACTIVE")
    expect(html).not.toContain("var(--good-bg)")
  })

  it("draws the row in neg, and in no part of the warn pair", () => {
    const html = render([PAST_DUE])

    expect(html).toContain("var(--neg-bg)")
    expect(html).not.toContain("var(--warn-bg)")
    expect(html).not.toContain("var(--warn)")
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

describe("a past-due row says how late the money is", () => {
  // Bundle 67 ruling 20 (README:1501-1502): row meta "payment overdue
  // {n} days". The ruling's words and its figure, with the word beside the
  // placeholder agreeing with it — the template is silent on n === 1, and the
  // same console already answers that (CustomDomainCard.tsx:262).
  it("names the count the API sent, in the ruled words", () => {
    expect(
      subscriptionNote(subscription({ status: "PAST_DUE", overdueDays: 12 }))
    ).toBe("payment overdue 12 days")
    expect(
      render([subscription({ status: "PAST_DUE", overdueDays: 12 })])
    ).toContain("payment overdue 12 days")
  })

  it("says day, not days, on the first day the money is late", () => {
    // The ruling wrote a template, not a fixed line, so it does not reach the
    // agreement of the word after the placeholder; the next tier of precedence
    // does, and the drawer's own elapsed-wait line has drawn it since bundle
    // 6 (CustomDomainCard.tsx:262, "Waiting {n} day/days"). Without this the
    // row reads "payment overdue 1 days" for the first day of every overdue
    // invoice's life.
    expect(
      subscriptionNote(subscription({ status: "PAST_DUE", overdueDays: 1 }))
    ).toBe("payment overdue 1 day")

    const html = render([subscription({ status: "PAST_DUE", overdueDays: 1 })])

    expect(html).toContain("payment overdue 1 day")
    expect(html).not.toContain("payment overdue 1 days")
  })

  it("keeps the plural everywhere above one", () => {
    expect(
      subscriptionNote(subscription({ status: "PAST_DUE", overdueDays: 2 }))
    ).toBe("payment overdue 2 days")
  })

  it("withholds the figure rather than invent one when the API sent none", () => {
    expect(subscriptionNote(PAST_DUE)).toBe("payment overdue")
    expect(PAST_DUE.overdueDays).toBeNull()
  })

  it("never prints a zero-day overdue, which contradicts its own first words", () => {
    // Zero is a real answer from the API — an invoice that came due today —
    // and it is the one count that must not reach the row.
    expect(
      subscriptionNote(subscription({ status: "PAST_DUE", overdueDays: 0 }))
    ).toBe("payment overdue")
    expect(
      render([subscription({ status: "PAST_DUE", overdueDays: 0 })])
    ).not.toContain("payment overdue 0")
  })

  it("says it ahead of the healthy-sounding meta the row would otherwise fall to", () => {
    // The fixture carries invoicedThrough "2026-08-31" and startedOn
    // "2026-01-09", the two notes an unpaid row used to fall through to.
    const html = render([subscription({ status: "PAST_DUE", overdueDays: 3 })])

    expect(html).toContain("payment overdue 3 days")
    expect(html).not.toContain("Invoiced through")
    expect(html).not.toContain("Started ")
  })

  it("outranks the trial line on a past-due row still flagged in trial", () => {
    expect(
      subscriptionNote(
        subscription({
          status: "PAST_DUE",
          overdueDays: 5,
          inTrial: true,
          trialEndsOn: "2026-09-14",
        })
      )
    ).toBe("payment overdue 5 days")
  })

  it("outranks a session plan's billing line too", () => {
    expect(
      subscriptionNote(
        subscription({
          status: "PAST_DUE",
          overdueDays: 40,
          interval: "SESSION",
          billedOnDemand: true,
        })
      )
    ).toBe("payment overdue 40 days")
  })

  it("leaves every other state's meta alone", () => {
    // The count rides on every row the API sends, PAST_DUE or not, so the
    // branch has to be gated on the status and not on the field's presence.
    expect(subscriptionNote(subscription({ overdueDays: 40 }))).toBe(
      "Invoiced through 31 Aug 2026"
    )
    expect(
      subscriptionNote(
        subscription({
          status: "LAPSED",
          overdueDays: 40,
          trialEndsOn: "2026-08-18",
        })
      )
    ).toBe(
      "trial ended 18 Aug 2026 with no payment method — portal read-only until subscribed"
    )
    expect(
      subscriptionNote(
        subscription({
          status: "CANCELLED",
          overdueDays: 40,
          cancelledOn: "2026-07-31",
        })
      )
    ).toBe("Cancelled 31 Jul 2026")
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

describe("the other two surfaces that draw this state", () => {
  // Ruling 20 is about a state, not about one table, and PAST_DUE reaches the
  // operator on three screens. A row that reads "money owed" on the console
  // table and "warning" or "PAST_DUE" elsewhere is the same lie with a
  // smaller audience.

  /** SubscriptionList's source, comments dropped so prose is not code. */
  const LIST_CODE = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/billing/components/SubscriptionList.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*\/\/.*$/gm, "")

  it("gives the estate list's PAST_DUE pill red, with no amber left in it", () => {
    const tone = /PAST_DUE:\s*\n?\s*"([^"]+)"/.exec(LIST_CODE)?.[1] ?? ""

    expect(tone).not.toBe("")
    expect(tone).not.toContain("amber")
    expect(tone).toBe(
      "border-red-400 text-red-700 dark:border-red-900 dark:text-red-300"
    )
  })

  it("puts the drawn words in the estate list's pill too, not the wire's", () => {
    // Ruling 20 names the words as plainly as it names the tone, and no
    // canvas draws this list, so the ruling is the only source this pill has.
    // The list lowercases the wire enum for every state; the ruled one is
    // lifted instead, and the rest keep the list's own casing because the
    // ruling does not reach them.
    state.rows = [PAST_DUE]

    const html = renderToStaticMarkup(createElement(SubscriptionList)).replace(
      /\s+/g,
      " "
    )

    expect(html).toContain("PAST DUE")
    expect(html).not.toContain("past due")
    expect(html).not.toContain("PAST_DUE")
  })

  it("leaves the estate list's other states lowercased, as it drew them", () => {
    state.rows = [subscription({ status: "ACTIVE" }), CANCELLED]

    const html = renderToStaticMarkup(createElement(SubscriptionList)).replace(
      /\s+/g,
      " "
    )

    expect(html).toContain("active")
    expect(html).toContain("cancelled")
  })

  it("puts the drawn words on the drawer's Status tile, not the column name", () => {
    state.rows = [PAST_DUE]

    const html = renderToStaticMarkup(
      createElement(BillingTab, { tenantId: 7 })
    ).replace(/\s+/g, " ")

    expect(html).toContain("PAST DUE")
    expect(html).not.toContain("PAST_DUE")
  })

  it("still draws the drawer tile in neg, which the ruling did not change", () => {
    state.rows = [PAST_DUE]

    const html = renderToStaticMarkup(
      createElement(BillingTab, { tenantId: 7 })
    ).replace(/\s+/g, " ")

    expect(html).toContain("var(--neg)")
  })

  it("leaves the drawer tile's dash when the institution has no subscription", () => {
    state.rows = []

    const html = renderToStaticMarkup(
      createElement(BillingTab, { tenantId: 7 })
    ).replace(/\s+/g, " ")

    expect(html).toContain("\u2014")
    expect(html).toContain("No subscription")
  })
})
