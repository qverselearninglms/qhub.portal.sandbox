import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * Change plan as the draft draws it (canvas MI:1599-1628 + 7525-7547,
 * README:209-210, bundle 11 README:1461-1462).
 *
 * Three things had drifted. The footer said "Takes effect on the next billing
 * run — the current invoice is not reissued.", which was the honest sentence
 * while the server only swapped plan_id and prorated nothing; the button was
 * wired straight to its mutation, so one click moved a school's bill with no
 * beat in between; and the drawn confirm did not exist at all.
 *
 * The server prorates now, so the drawn sentence is true and ships — but only
 * where the server actually raises an adjustment. These pin both halves of
 * that, because a console promising a prorated difference the next invoice
 * will not carry is the money bug this slice exists to avoid.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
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
  usePlans: () => ({ data: PLANS }),
}))

import {
  ChangePlanDialog,
  currentPlanLine,
  planChangeConfirm,
  planChangeNote,
  proratesOnChange,
  requestPlanChange,
} from "@/modules/billing/components/ChangePlanDialog"
import { formatMinor } from "@/modules/billing/lib/money"
import type { BillingPlan, Subscription } from "@/modules/billing/types"
import type { ConfirmRequest } from "@/modules/platform-shared/ConfirmProvider"

function plan(over: Partial<BillingPlan> = {}): BillingPlan {
  return {
    id: 2,
    name: "Scale",
    code: "scale",
    description: null,
    interval: "MONTHLY",
    currency: "NGN",
    basePriceMinor: 9_000_000,
    includedStudents: 5000,
    perStudentMinor: 1200,
    isActive: true,
    subscriptionCount: null,
    ...over,
  }
}

const PLANS: BillingPlan[] = [
  plan({ id: 1, name: "Growth", code: "growth", basePriceMinor: 6_000_000 }),
  plan(),
  plan({
    id: 3,
    name: "Scale annual",
    code: "scale-annual",
    interval: "ANNUAL",
    basePriceMinor: 99_000_000,
  }),
  plan({ id: 4, name: "Dollar", code: "usd", currency: "USD" }),
]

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

const GROWTH = PLANS[0] as BillingPlan
const SCALE = PLANS[1] as BillingPlan
const ANNUAL = PLANS[2] as BillingPlan

/** The plan in force, looked up the way the dialog itself looks it up. */
function currentOf(over: Partial<Subscription> = {}): BillingPlan | null {
  const id = subscription(over).planId

  return PLANS.find((p) => p.id === id) ?? null
}

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/billing/components/ChangePlanDialog.tsx"
  ),
  "utf8"
)

/**
 * The source with its comments dropped and its line breaks flattened, so
 * prettier's wrapping is not a test and the paragraph explaining why the old
 * footer sentence is gone does not read as the sentence itself.
 */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\s+/g, " ")

function render(over: Partial<Subscription> = {}) {
  return (
    renderToStaticMarkup(
      createElement(ChangePlanDialog, {
        subscription: subscription(over),
        onClose: () => {},
      })
    )
      .replace(/\s+/g, " ")
      // React escapes an apostrophe in text; a curly one would come through as
      // itself, so this decodes without hiding the difference.
      .replace(/&#x27;/g, "'")
  )
}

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

describe("the drawn footer note", () => {
  it("asks for a different plan until one is picked", () => {
    expect(planChangeNote(subscription(), null, currentOf())).toBe(
      "Pick a different plan — Growth is current."
    )
  })

  it("promises the prorated difference in the subscription's currency", () => {
    expect(planChangeNote(subscription(), SCALE, currentOf())).toBe(
      "Takes effect immediately; the difference is prorated on the next invoice in NGN."
    )
  })

  it("names the subscription's own currency, not a default", () => {
    expect(
      planChangeNote(
        subscription({ currency: "ZAR" }),
        plan({ currency: "ZAR" }),
        plan({
          id: 1,
          name: "Growth",
          currency: "ZAR",
          basePriceMinor: 6_000_000,
        })
      )
    ).toBe(
      "Takes effect immediately; the difference is prorated on the next invoice in ZAR."
    )
  })

  it("drops the sentence that was true only before the server prorated", () => {
    const note = planChangeNote(subscription(), SCALE, currentOf())

    expect(note).not.toContain("next billing run")
    expect(note).not.toContain("is not reissued")
  })

  it("renders the current-plan state on open, verbatim", () => {
    expect(render()).toContain("Pick a different plan — Growth is current.")
  })

  it("leaves the old footer sentence nowhere on the screen", () => {
    const html = render()

    expect(html).not.toContain(
      "Takes effect on the next billing run — the current invoice is not reissued."
    )
  })
})

describe("the drawn subtitle", () => {
  it("names the plan, the currency and the interval, as drawn", () => {
    expect(currentPlanLine(subscription())).toBe("Growth · NGN · monthly")
    expect(render()).toContain("Current: Growth · NGN · monthly")
  })

  it("prints an em dash for anything the API did not send", () => {
    expect(
      currentPlanLine(
        subscription({ plan: null, currency: null, interval: null })
      )
    ).toBe("— · — · —")
  })
})

describe("the note promises proration only where the server prorates", () => {
  it("withholds the clause on a trial, where no price has been agreed", () => {
    expect(
      proratesOnChange(subscription({ inTrial: true }), SCALE, currentOf())
    ).toBe(false)
    expect(
      planChangeNote(subscription({ inTrial: true }), SCALE, currentOf())
    ).toBe("Takes effect immediately.")
  })

  it("withholds it when the billing interval changes too", () => {
    expect(proratesOnChange(subscription(), ANNUAL, currentOf())).toBe(false)
    expect(planChangeNote(subscription(), ANNUAL, currentOf())).toBe(
      "Takes effect immediately."
    )
  })

  it("withholds it for a session plan on either side", () => {
    const session = plan({ id: 5, name: "Session", interval: "SESSION" })

    expect(proratesOnChange(subscription(), session, currentOf())).toBe(false)
    expect(
      proratesOnChange(
        subscription({ interval: "SESSION", billedOnDemand: true }),
        session,
        currentOf()
      )
    ).toBe(false)
    expect(planChangeNote(subscription(), session, currentOf())).toBe(
      "Takes effect immediately."
    )
  })

  /**
   * The server computes the whole-period difference as one subtraction and
   * stops dead when it is zero (BillingService::proratePlanChange, the
   * `$overPeriod === 0` guard), which is the case for two plans that cost the
   * same and differ only in what they include per student — and the per-head
   * rate is the one thing the adjustment never touches. The school is told
   * "The change takes effect immediately." and nothing else; the console has
   * to say the same.
   */
  it("withholds it where both plans cost the same and nothing is raised", () => {
    const twin = plan({
      id: 6,
      name: "Growth wide",
      code: "growth-wide",
      basePriceMinor: 6_000_000,
      includedStudents: 9000,
      perStudentMinor: 900,
    })

    expect(GROWTH.basePriceMinor).toBe(twin.basePriceMinor)
    expect(proratesOnChange(subscription(), twin, GROWTH)).toBe(false)
    expect(planChangeNote(subscription(), twin, GROWTH)).toBe(
      "Takes effect immediately."
    )
    expect(planChangeConfirm(subscription(), twin, GROWTH).body).toBe(
      "The change takes effect immediately. The institution's admin and bursary are notified."
    )
  })

  it("keeps the sentence when the plan in force is not in the catalogue", () => {
    // Null is "the comparison could not be made", not "the prices match": the
    // server will still raise the adjustment, so the sentence stays.
    expect(proratesOnChange(subscription(), SCALE, null)).toBe(true)
  })

  it("keeps it for the ordinary mid-period change", () => {
    expect(proratesOnChange(subscription(), SCALE, currentOf())).toBe(true)
    expect(
      proratesOnChange(
        subscription({ planId: 2, plan: "Scale" }),
        GROWTH,
        currentOf({ planId: 2, plan: "Scale" })
      )
    ).toBe(true)
  })
})

describe("the confirm", () => {
  it("asks the drawn question, verbatim", () => {
    expect(planChangeConfirm(subscription(), SCALE, currentOf())).toEqual({
      title: "Change University of Lagos to Scale?",
      body: "The change takes effect immediately. The price difference is prorated on the next invoice, in the subscription's own currency. The institution's admin and bursary are notified.",
      label: "Change plan",
      danger: false,
    })
  })

  it("drops the prorated sentence where nothing will be prorated", () => {
    expect(
      planChangeConfirm(subscription({ inTrial: true }), SCALE, currentOf())
        .body
    ).toBe(
      "The change takes effect immediately. The institution's admin and bursary are notified."
    )
  })

  it("keeps the notification sentence, which the server sends either way", () => {
    for (const s of [subscription(), subscription({ inTrial: true })]) {
      expect(planChangeConfirm(s, SCALE, currentOf()).body).toContain(
        "The institution's admin and bursary are notified."
      )
    }
  })

  it("is never the destructive treatment — a plan change is reversible", () => {
    expect(planChangeConfirm(subscription(), SCALE, currentOf()).danger).toBe(
      false
    )
  })
})

describe("the change takes one more beat", () => {
  it("does not move the plan until the operator confirms it", async () => {
    const { confirm, asked } = stubConfirm(false)

    await expect(
      requestPlanChange(subscription(), SCALE, currentOf(), confirm)
    ).resolves.toBeNull()
    expect(asked).toHaveLength(1)
  })

  it("moves to the plan that was confirmed, once it is", async () => {
    const { confirm } = stubConfirm(true)

    await expect(
      requestPlanChange(subscription(), SCALE, currentOf(), confirm)
    ).resolves.toBe(SCALE.id)
  })

  it("raises no dialog at all with nothing picked", async () => {
    const never = async (): Promise<boolean> => {
      throw new Error("the confirm dialog should not have been raised")
    }

    await expect(
      requestPlanChange(subscription(), null, currentOf(), never)
    ).resolves.toBeNull()
  })

  /**
   * The component's own wiring, not just the helper's.
   *
   * `submit` is the only thing standing between the button and the mutation
   * in the running app, and this file renders to a string with no DOM, so no
   * test can click it. These pin its two lines instead: a body rewritten to
   * call `change.mutate` without awaiting the confirm fails here, which is
   * the one-click plan change this slice exists to remove.
   */
  it("keeps the button off the mutation", () => {
    expect(CODE).toContain("onClick={() => void submit()}")
    expect(CODE).not.toContain("change.mutate(planId)")
    expect(CODE).toContain(
      "const id = await requestPlanChange(subscription, picked, current, confirm)"
    )
    expect(CODE).toContain("if (id !== null) change.mutate(id)")
  })
})

describe("every amount is one the API sent", () => {
  it("prints the plan prices exactly as they arrived", () => {
    const html = render()

    expect(html).toContain(formatMinor(GROWTH.basePriceMinor, "NGN"))
    expect(html).toContain(formatMinor(SCALE.basePriceMinor, "NGN"))
    expect(html).toContain(formatMinor(SCALE.perStudentMinor, "NGN"))
  })

  it("computes no proration of its own", () => {
    // No subtraction, addition or scaling of a minor-unit amount, and no day
    // count: the adjustment is the server's to raise, and a second sum here
    // would be free to disagree with the invoice.
    expect(CODE).not.toMatch(/Minor\s*[-+*/]/)
    expect(CODE).not.toMatch(/[-+*/]\s*\w*Minor/)
    expect(CODE).not.toMatch(/days|period|prorationMinor/i)
  })

  it("shows no prorated figure, because none has been raised yet", () => {
    const html = render()

    for (const note of [
      planChangeNote(subscription(), SCALE, currentOf()),
      planChangeConfirm(subscription(), SCALE, currentOf()).body,
    ]) {
      expect(note).not.toMatch(/\d/)
    }

    expect(html).not.toContain("credited")
  })

  it("offers only plans in the subscription's own currency", () => {
    const html = render()

    expect(html).toContain(">Scale<")
    expect(html).not.toContain(">Dollar<")
    expect(html).toContain(
      "Plan changes stay in NGN — there is no FX. Moving to another currency means cancelling and re-subscribing, which is deliberate."
    )
  })
})
