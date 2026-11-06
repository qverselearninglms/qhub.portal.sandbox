import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The institution drawer's Billing tab filters its invoices the way the draft
 * draws it: a status segment, a period preset and the shared custom range,
 * with the preset and the range clearing each other.
 *
 * It used to offer All/Open/Overdue/Paid over the API's own status filter and
 * an undrawn All types/Billing run/One-off row, with no period filter at all,
 * and it printed a one-off's description as plain text where the fleet ledger
 * draws a chip.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { rows, asked, revenue, readError, queryOptions, subs } = vi.hoisted(
  () => ({
    rows: { current: [] as unknown[] },
    asked: { current: null as Record<string, unknown> | null },
    revenue: { current: null as unknown },
    readError: { current: null as unknown },
    queryOptions: { current: null as Record<string, unknown> | null },
    subs: { current: [] as unknown[] },
  })
)

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

/**
 * The fee-revenue card reads through react-query, so the query is mocked the
 * way the other drawer suites mock theirs — and its options are captured, so
 * the endpoint the card asks for is part of the test rather than something
 * only a running console would reveal.
 *
 * `useMutation` and `useQueryClient` are here for the billing dialogs this
 * tab's import graph pulls in through `statusLabel`; nothing in this file
 * renders them.
 */
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: Record<string, unknown>) => {
    queryOptions.current = options

    // The two fields the card reads, in the combinations react-query actually
    // produces: both empty while the read is out, then an answer or a
    // refusal, never both.
    return { data: revenue.current, error: readError.current }
  },
  useMutation: () => ({
    isPending: false,
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock("@/modules/billing/hooks/use-billing", () => ({
  useInvoices: (params: Record<string, unknown>) => {
    asked.current = params

    return { data: { data: rows.current } }
  },
  /*
   * SETTABLE NOW, AND IT HAD TO BECOME SO. This was a hard-coded `[]`, so
   * `subscription` was null in EVERY case in this file — which meant the
   * assertion on "Billed annually · payments by transfer" only ever exercised
   * the `?? "annually"` fallback, i.e. the one path on which that sentence was
   * false. A guard that can only reach the broken branch is not a guard.
   */
  useSubscriptions: () => ({ data: subs.current }),
}))

import {
  BillingTab,
  NO_PERIOD,
  PERIOD_PRESETS,
  STATUS_TABS,
  chooseRange,
  choosePeriod,
  clearRange,
  invoiceCount,
  invoiceDay,
  matchesStatus,
  periodText,
  withinPeriod,
  type PeriodFilter,
} from "@/modules/institutions/drawer/BillingTab"
import type { Invoice, InvoiceStatus } from "@/modules/billing/types"
import {
  barColour,
  cardTitle,
  collectionPct,
  compactMoney,
  moneyCell,
  type FeeRevenue,
  type FeeRevenueRow,
} from "@/modules/institutions/drawer/FeeRevenueCard"

const SOURCE = readFileSync(
  path.resolve(process.cwd(), "src/modules/institutions/drawer/BillingTab.tsx"),
  "utf8"
)

const FEE_CARD = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/FeeRevenueCard.tsx"
  ),
  "utf8"
)

/** The card's source less whole-line comments, flattened. */
const FEE_CARD_FLAT = FEE_CARD.replace(/^[ \t]*\/\/.*$/gm, "").replace(
  /\s+/g,
  " "
)

/** The source with its line breaks flattened, so prettier's wrapping is not a test. */
const FLAT = SOURCE.replace(/\s+/g, " ")

/**
 * The same, with whole-line comments dropped first, so a handler reads as the
 * calls it makes and the sentence explaining why is not part of the assertion.
 */
const CODE = SOURCE.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\s+/g, " ")

function invoice(over: Partial<Invoice> = {}): Invoice {
  return {
    id: 1,
    number: "INV-2026-08",
    tenantId: 7,
    institution: "University of Lagos",
    status: "ISSUED",
    isOverdue: false,
    currency: "NGN",
    totalMinor: 1_550_000,
    paidMinor: 0,
    outstandingMinor: 1_550_000,
    periodStart: "2026-08-01",
    periodEnd: "2026-08-31",
    issuedOn: "2026-08-01",
    dueOn: "2026-09-10",
    notes: null,
    isManual: false,
    remindedAt: null,
    reminderCount: 0,
    ...over,
  }
}

function tab(...invoices: Invoice[]): string {
  rows.current = invoices

  return renderToStaticMarkup(createElement(BillingTab, { tenantId: 7 }))
}

/** The tab with no fee-revenue answer yet — where every ledger test runs. */
function render(...invoices: Invoice[]): string {
  revenue.current = null
  readError.current = null
  // Reset here, with the others: there is no `beforeEach` in this file, so a
  // subscription set by one case would otherwise leak into every later one.
  subs.current = []

  return tab(...invoices)
}

/**
 * The tab over a school that HAS a subscription — which no case in this file
 * could reach until now, because `useSubscriptions` was a hard-coded `[]`.
 *
 * That is why the sentence at MI:2979 shipped wrong for so long: the only
 * assertion on it ran with `subscription` null, so it exercised the
 * `?? "annually"` fallback and never the interpolation that was the defect.
 */
function renderSubscribed(
  over: Record<string, unknown> = {},
  ...invoices: Invoice[]
): string {
  revenue.current = null
  readError.current = null
  subs.current = [
    {
      tenantId: 7,
      institution: "University of Lagos",
      plan: "Enterprise",
      status: "ACTIVE",
      interval: "ANNUAL",
      inTrial: false,
      contractValueMinor: 18600000,
      currency: "NGN",
      /*
       * B167 §5's two: the portal's own read-only state, which drives the
       * strip's second line, and the served renewal date behind the fourth
       * tile. Both default to the ordinary healthy case so a case that varies
       * one is varying exactly one thing.
       */
      portalReadOnly: false,
      nextRenewalOn: "2027-02-01",
      ...over,
    },
  ]

  return tab(...invoices)
}

describe("the tab's filter row", () => {
  it("offers the drawn status segments and period presets, in order", () => {
    const html = render()

    expect(STATUS_TABS).toEqual(["All", "Paid", "Unpaid", "Overdue"])
    expect(PERIOD_PRESETS).toEqual([
      "All time",
      "Last 3 months",
      "Last 6 months",
    ])
    for (const label of [...STATUS_TABS, ...PERIOD_PRESETS]) {
      expect(html).toContain(`>${label}</button>`)
    }
  })

  it("opens the shared range modal from the drawn chip", () => {
    const html = render()

    expect(html).toContain("Custom range")
    expect(FLAT).toContain('<DateRangeModal target="inv"')
  })

  /**
   * B165 §8 strikes the drawn type filter's options: nothing in the invoice
   * payload says whether a bill is platform-only or carries add-ons, so
   * "Platform only" and "Add-ons & overage" cannot be answered. The
   * All types / Billing run / One-off row this tab shipped in that spot is
   * drawn in no canvas, so it goes with them rather than standing in for a
   * filter Design struck.
   */
  it("drops the type filter struck by B165 §8, options and improvised pills alike", () => {
    const html = render()

    for (const label of [
      "All types",
      "Billing run",
      "One-off",
      "Platform only",
      "Add-ons & overage",
    ]) {
      expect(html).not.toContain(`>${label}</button>`)
    }
    expect(FLAT).not.toContain("TYPE_TABS")
    expect(FLAT).not.toContain("Add-ons")
  })

  /**
   * The canvas draws "Paid late" as the fourth status segment. Nothing in the
   * list payload records when a settled invoice was settled, so the segment
   * could only ever answer "No invoices match these filters." — which would
   * read as "this institution has never paid late". The fleet ledger withholds
   * it for the same reason and keeps Overdue in that place.
   */
  it("withholds the Paid late segment the payload cannot answer", () => {
    const html = render(invoice({ status: "PAID" }))

    expect(html).not.toContain("Paid late")
    expect([...STATUS_TABS]).not.toContain("Paid late")
  })

  it("counts what is shown out of what the tenant has (iCount)", () => {
    expect(invoiceCount(2, 5)).toBe("2 of 5 invoices")

    const html = render(
      invoice({ id: 1, status: "PAID" }),
      invoice({ id: 2, status: "PAID" }),
      invoice({ id: 3 }),
      invoice({ id: 4 }),
      invoice({ id: 5, isOverdue: true })
    )

    expect(html).toContain("5 of 5 invoices")
  })

  it("asks the API for this tenant's invoices and filters them here", () => {
    render()

    // No status parameter: Unpaid and Overdue are two segments here and the
    // endpoint's status=open cannot tell them apart, the presets have no
    // parameter at all, and the count needs the unfiltered set to count.
    expect(asked.current).toEqual({ tenantId: 7 })
  })
})

describe("which segment an invoice falls under", () => {
  const open = invoice()
  const overdue = invoice({ isOverdue: true })
  const paid = invoice({ status: "PAID", outstandingMinor: 0 })
  const voided = invoice({ status: "VOID" })

  it("keeps everything under All", () => {
    for (const i of [open, overdue, paid, voided]) {
      expect(matchesStatus(i, "All")).toBe(true)
    }
  })

  it("keeps only settled invoices under Paid", () => {
    expect(matchesStatus(paid, "Paid")).toBe(true)
    expect(matchesStatus(open, "Paid")).toBe(false)
    expect(matchesStatus(voided, "Paid")).toBe(false)
  })

  it("leaves an overdue invoice out of Unpaid — it is its own segment", () => {
    expect(matchesStatus(open, "Unpaid")).toBe(true)
    expect(matchesStatus(overdue, "Unpaid")).toBe(false)
    expect(matchesStatus(overdue, "Overdue")).toBe(true)
    expect(matchesStatus(open, "Overdue")).toBe(false)
  })

  it("shows the row the segment picked, and the drawn empty state", () => {
    const html = render(invoice({ status: "PAID", number: "INV-2026-07" }))

    // The tab opens on All, so a paid invoice is on screen.
    expect(html).toContain("INV-2026-07")
    expect(render()).toContain("No invoices match these filters.")
  })
})

describe("a period preset and a custom range clear each other", () => {
  const range = { from: "2026-09-03", to: "2026-09-09" }

  it("drops the range when a preset is picked (iPeriodTabs, MI:7204)", () => {
    expect(choosePeriod("Last 3 months")).toEqual({
      preset: "Last 3 months",
      range: null,
    })
  })

  it("resets the preset to All time when a range is applied (rgApply)", () => {
    expect(chooseRange(range)).toEqual({ preset: "All time", range })
  })

  it("leaves the preset alone when the range chip is cleared", () => {
    expect(clearRange({ preset: "Last 6 months", range })).toEqual({
      preset: "Last 6 months",
      range: null,
    })
  })

  it("never lights a preset segment while a range is on", () => {
    // What the row draws from: the segment is on only when its preset is the
    // chosen one AND no range has taken over.
    expect(FLAT).toContain(
      "const on = period.preset === preset && period.range === null"
    )
  })

  /**
   * The draft's own Reset leaves the range chip lit (iReset, MI:7197). A
   * Reset that leaves a filter on has not reset the list it sits above, so
   * this one puts the whole row back to nothing filtered.
   */
  it("puts Reset back to nothing filtered, the range included", () => {
    expect(NO_PERIOD).toEqual({ preset: "All time", range: null })
    expect(CODE).toContain('setStatus("All") setPeriod(NO_PERIOD)')
  })
})

describe("which invoices the date filter keeps", () => {
  const now = new Date("2026-09-19T09:00:00Z")

  function keeps(
    filter: PeriodFilter,
    periodStart: string | null,
    issuedOn: string | null = null
  ): boolean {
    return withinPeriod(invoice({ periodStart, issuedOn }), filter, now)
  }

  function preset(p: PeriodFilter["preset"]): PeriodFilter {
    return { preset: p, range: null }
  }

  it("keeps everything on All time with no range", () => {
    expect(keeps(NO_PERIOD, "2019-04-01")).toBe(true)
    expect(keeps(NO_PERIOD, null, null)).toBe(true)
  })

  it("reaches back whole months — this one and the two before it", () => {
    const three = preset("Last 3 months")

    expect(keeps(three, "2026-09-01")).toBe(true)
    expect(keeps(three, "2026-07-31")).toBe(true)
    expect(keeps(three, "2026-06-30")).toBe(false)
  })

  it("reaches six months the same way", () => {
    const six = preset("Last 6 months")

    expect(keeps(six, "2026-04-01")).toBe(true)
    expect(keeps(six, "2026-03-31")).toBe(false)
  })

  it("reads a one-off on the day it was issued — it has no period", () => {
    expect(
      invoiceDay(invoice({ periodStart: null, issuedOn: "2026-09-10" }))
    ).toBe("2026-09-10")
    expect(keeps(preset("Last 3 months"), null, "2026-09-10")).toBe(true)
    expect(keeps(preset("Last 3 months"), null, "2026-01-05")).toBe(false)
  })

  it("takes both ends of a custom range", () => {
    const filter: PeriodFilter = {
      preset: "All time",
      range: { from: "2026-09-03", to: "2026-09-09" },
    }

    expect(keeps(filter, "2026-09-03")).toBe(true)
    expect(keeps(filter, "2026-09-09")).toBe(true)
    expect(keeps(filter, "2026-09-10")).toBe(false)
    expect(keeps(filter, "2026-09-02")).toBe(false)
  })

  it("never claims an invoice with no readable date for a filter", () => {
    expect(keeps(preset("Last 3 months"), null, null)).toBe(false)
    expect(
      keeps(
        { preset: "All time", range: { from: "2026-09-03", to: "2026-09-09" } },
        null,
        null
      )
    ).toBe(false)
  })

  it("filters the rows on screen by the period, not just the state", () => {
    const html = render(
      invoice({ id: 1, number: "INV-2026-08" }),
      invoice({
        id: 2,
        number: "INV-2019-04",
        periodStart: "2019-04-01",
        periodEnd: "2019-04-30",
      })
    )

    // The tab opens on All time, so both are on screen and the count says so.
    expect(html).toContain("INV-2019-04")
    expect(html).toContain("2 of 2 invoices")
    expect(CODE).toContain(
      "const rows = all.filter( (i) => matchesStatus(i, status) && withinPeriod(i, period) )"
    )
  })
})

describe("the PERIOD column of a one-off invoice", () => {
  const oneOff = invoice({
    isManual: true,
    periodStart: null,
    periodEnd: null,
    notes: "Proctoring pilot",
  })

  /** The ONE-OFF chip's own declarations, as the row renders them. */
  function chip(html: string): string {
    return html.match(/<span style="([^"]*)">ONE-OFF<\/span>/)?.[1] ?? ""
  }

  it("draws the ledger's chip rather than plain text (bundle 11)", () => {
    const declarations = chip(render(oneOff))

    for (const declaration of [
      "font-size:9px",
      "font-weight:600",
      "letter-spacing:.06em",
      "color:var(--series2)",
      "background:var(--warn-bg)",
      "border-radius:6px",
    ]) {
      expect(declarations).toContain(declaration)
    }
  })

  it("puts the description after the chip, never a blank cell", () => {
    expect(render(oneOff)).toContain(
      'ONE-OFF</span><span style="color:var(--txt2)">Proctoring pilot</span>'
    )
    expect(periodText(oneOff)).toBe("Proctoring pilot")
  })

  it("says how it was raised when it came with no description", () => {
    const bare = invoice({
      isManual: true,
      periodStart: null,
      periodEnd: null,
      notes: null,
    })

    expect(periodText(bare)).toBe("raised by hand")
    expect(render(bare)).toContain("raised by hand")
  })

  it("leaves a billing-run invoice its period and no chip", () => {
    const html = render(invoice())

    expect(chip(html)).toBe("")
    expect(periodText(invoice())).toBe("1 Aug 2026 – 31 Aug 2026")
    expect(html).toContain("1 Aug 2026 – 31 Aug 2026")
  })

  it("dashes a run invoice whose period never arrived", () => {
    const status: InvoiceStatus = "DRAFT"

    expect(
      periodText(invoice({ status, periodStart: null, periodEnd: null }))
    ).toBe("—")
  })
})

/**
 * The drawer Billing tab's top card: what this school's students pay, per
 * programme type (bundle 69, README:1587-1596; drawn MI:2749-2776).
 *
 * The card is a statement about a school's OWN money, read from verified
 * gateway payments rather than from the rate card, so the ways it can lie are
 * the ways a money surface lies: drawing 0 where nothing was measured,
 * computing a total in the browser that disagrees with the server's, printing
 * one currency's symbol over another's figures, or promising a collection rate
 * over a denominator of zero. Each has a test below.
 */
const DEGREE: FeeRevenueRow = {
  type: "Degree (Undergraduate)",
  typeKey: "DEGREE",
  fees: "Acceptance fee · Session fee",
  students: 8412,
  // ₦1,559,200,000 billed, ₦1,387,700,000 collected — 89%.
  billedMinor: 155_920_000_000,
  collectedMinor: 138_770_000_000,
  unset: false,
}

const POSTGRADUATE: FeeRevenueRow = {
  type: "Postgraduate",
  typeKey: "POSTGRADUATE",
  fees: "Acceptance fee · Session fee",
  students: 640,
  // ₦204,800,000 billed, ₦188,416,000 collected — 92%.
  billedMinor: 20_480_000_000,
  collectedMinor: 18_841_600_000,
  unset: false,
}

/** Real figures and no fee names: this type's money predates the schedule. */
const SECONDARY: FeeRevenueRow = {
  type: "Secondary School",
  typeKey: "SECONDARY_SCHOOL",
  fees: "",
  students: 210,
  // ₦100,000,000 billed, ₦61,000,000 collected — 61%.
  billedMinor: 10_000_000_000,
  collectedMinor: 6_100_000_000,
  unset: false,
}

const CERTIFICATE: FeeRevenueRow = {
  type: "Certificate",
  typeKey: "CERTIFICATE",
  fees: "Course fee — not set · refuses to charge",
  students: 1120,
  billedMinor: null,
  collectedMinor: null,
  unset: true,
}

const REVENUE: FeeRevenue = {
  session: "2026/2027",
  sessionId: 12,
  currency: "NGN",
  rows: [DEGREE, POSTGRADUATE, SECONDARY, CERTIFICATE],
  // Summed by the server, never here: ₦1,864,000,000 and ₦1,637,116,000.
  totals: { billedMinor: 186_400_000_000, collectedMinor: 163_711_600_000 },
}

/** The tab with a fee-revenue answer on it. */
function renderRevenue(
  over: Partial<FeeRevenue> = {},
  ...invoices: Invoice[]
): string {
  revenue.current = { ...REVENUE, ...over }
  readError.current = null

  return tab(...invoices)
}

/** The tab with the read refused — the shape `apiClient` throws. */
function renderRefused(code: string, permission?: string): string {
  revenue.current = null
  readError.current = {
    status: code === "MISSING_PERMISSION" ? 403 : 409,
    data: {
      error: { code, ...(permission === undefined ? {} : { permission }) },
    },
  }

  return tab()
}

/** `&#x27;` is how the renderer writes the straight apostrophe of the copy. */
function text(markup: string): string {
  return markup.replace(/&amp;/g, "&").replace(/&#x27;/g, "'")
}

/**
 * Just the revenue card, so a string from the tiles or the ledger below can
 * never satisfy an assertion about it.
 *
 * CUT AT THE STAT TILES' OWN GRID. The old boundary was
 * `split("Invoices</div>")[0]` — the fourth TILE's label — and the revenue
 * card renders BEFORE the tiles, so that span held all four tiles too. The
 * first `font-weight:500` string added to any of them then joined the card's
 * row list, which is exactly what B165's Outstanding delta ("0 invoices")
 * did. The grid is the real seam between the two cards, and it does not move
 * when a tile's contents change.
 */
function card(markup: string): string {
  return (
    text(markup).split("grid-template-columns:repeat(4, minmax(0,1fr))")[0] ??
    ""
  )
}

/**
 * One row's markup — the chunk between two row containers, cut short of the
 * total line so that the footnote's own em dash cannot answer a row's test.
 */
function row(markup: string, type: string): string {
  const body = card(markup).split(">Session total</div>")[0] ?? ""

  return (
    body
      .split("padding:9px 0")
      .find((chunk) => chunk.includes(`>${type}</div>`)) ?? ""
  )
}

describe("the Student fee revenue card", () => {
  it("draws one row per programme type, in the server's order", () => {
    const html = card(renderRevenue())
    const order = [...html.matchAll(/font-weight:500[^>]*>([^<]+)</g)].map(
      (m) => m[1]
    )

    expect(order).toEqual([
      "Degree (Undergraduate)",
      "Postgraduate",
      "Secondary School",
      "Certificate",
    ])
  })

  it("titles itself with the session the server named (README:1587)", () => {
    expect(cardTitle("2026/2027")).toBe("Student fee revenue · 2026/2027")
    expect(card(renderRevenue())).toContain("Student fee revenue · 2026/2027")
  })

  /**
   * A middle dot with nothing after it reads as a session name that failed to
   * load, not as "there is no session".
   */
  it("drops the dot rather than trail it when there is no session", () => {
    expect(cardTitle(null)).toBe("Student fee revenue")

    const html = card(renderRevenue({ session: null }))

    expect(html).toContain(">Student fee revenue</div>")
    expect(html).not.toContain("Student fee revenue ·")
  })

  it("carries the drawn heading row and caption verbatim (MI:2753, 2756)", () => {
    const html = card(renderRevenue())

    for (const header of [
      ">PROGRAMME TYPE</div>",
      ">STUD.</div>",
      ">BILLED</div>",
      ">COLLECTED</div>",
      ">COLLECTION</div>",
    ]) {
      expect(html).toContain(header)
    }
    expect(html).toContain(
      "What this school's students pay, per programme type — read from verified payments, never the rate card"
    )
  })

  it("states the boundary in the ruled words (MI:2774)", () => {
    expect(card(renderRevenue())).toContain(
      "Student fees are the school's money, not Qverse's — shown for support and health, counted from the school's own gateway records."
    )
  })

  it("prints the mono figures the draft draws, collected in accent", () => {
    const html = row(renderRevenue(), "Degree (Undergraduate)")

    expect(html).toContain('class="qhub-mono" style="font-size:11px">8,412<')
    expect(html).toContain('class="qhub-mono" style="font-size:11px">₦1.56bn<')
    expect(html).toContain(
      'class="qhub-mono" style="font-size:11px;color:var(--accent)">₦1.39bn<'
    )
  })

  it("formats to one decimal of a million, and in billions above a thousand", () => {
    expect(compactMoney(155_920_000_000, "NGN")).toBe("₦1.56bn")
    expect(compactMoney(20_480_000_000, "NGN")).toBe("₦204.8m")
    expect(compactMoney(0, "NGN")).toBe("₦0.0m")
  })

  /**
   * The draft hardcodes ₦. The payload names its currency and every figure is
   * minor units OF THAT CURRENCY, so a card that printed ₦ over dollars would
   * be showing a wrong number, not a wrong glyph.
   */
  it("reads the symbol off the payload's currency, never the draft's ₦", () => {
    expect(compactMoney(20_480_000_000, "USD")).toBe("$204.8m")
    expect(card(renderRevenue({ currency: "USD" }))).toContain("$1.86bn")
  })

  it("renders the session total from the server's figures, never a sum here", () => {
    const html = card(renderRevenue())

    expect(html).toContain(">Session total</div>")
    expect(html).toContain("₦1.86bn billed")
    expect(html).toContain("₦1.64bn collected")
    // The total is the payload's own, so a card drawing three of four rows
    // still states the session's whole figure.
    expect(card(renderRevenue({ rows: [DEGREE] }))).toContain("₦1.86bn billed")
  })
})

describe("the collection bar", () => {
  it("fills in accent from 85% and in warn below it (MI:6999)", () => {
    expect(barColour(92)).toBe("var(--accent)")
    expect(barColour(85)).toBe("var(--accent)")
    expect(barColour(61)).toBe("var(--warn)")

    const html = renderRevenue()

    expect(row(html, "Postgraduate")).toContain(
      "width:92%;background:var(--accent)"
    )
    expect(row(html, "Secondary School")).toContain(
      "width:61%;background:var(--warn)"
    )
    expect(row(html, "Postgraduate")).toContain(">92%</div>")
    expect(row(html, "Secondary School")).toContain(">61%</div>")
  })

  /**
   * Billed nothing, collected something: there is no denominator, so there is
   * no share. 0% beside real money in the COLLECTED cell would be the card
   * saying none of it came in.
   *
   * The endpoint filters billed on the invoice's currency and collected on the
   * payment's, on purpose, so a USD invoice settled in NGN lands in
   * collected[NGN] with no billed[NGN] beside it. The draft's own ternary
   * (MI:6994) never meets the row — its seed has collected 0 wherever billed
   * is 0 — so the drawing does not rule on it.
   */
  it("dashes the share when money arrived against no billed figure", () => {
    expect(
      collectionPct({ billedMinor: 0, collectedMinor: 6_100_000_000 })
    ).toBeNull()

    const stray: FeeRevenueRow = {
      ...SECONDARY,
      billedMinor: 0,
      collectedMinor: 6_100_000_000,
    }
    const html = row(renderRevenue({ rows: [stray] }), "Secondary School")

    expect(html).toContain(">₦0.0m<")
    expect(html).toContain(">₦61.0m<")
    expect(html).toContain(">—</div>")
    expect(html).not.toContain(">0%</div>")
    expect(html).toContain("width:0%;background:var(--donut-track)")
  })

  it("leaves the track colour at 0 rather than dividing by nothing", () => {
    expect(collectionPct({ billedMinor: 0, collectedMinor: 0 })).toBe(0)
    expect(barColour(0)).toBe("var(--donut-track)")

    const zero: FeeRevenueRow = {
      ...DEGREE,
      billedMinor: 0,
      collectedMinor: 0,
    }
    const html = row(renderRevenue({ rows: [zero] }), "Degree (Undergraduate)")

    // 0 is a measurement — this type really was billed nothing — so the money
    // cells read ₦0.0m and the bar reads 0%, not the em dash of the unmeasured.
    expect(html).toContain(">₦0.0m<")
    expect(html).toContain(">0%</div>")
    expect(html).toContain("width:0%;background:var(--donut-track)")
    expect(html).not.toContain("—")
  })
})

describe("a programme type that refuses to charge", () => {
  it("draws three em dashes and the ruled clause (README:1594-1595)", () => {
    const html = row(renderRevenue(), "Certificate")

    expect(html).toContain("Course fee — not set · refuses to charge")
    expect(html.match(/>—</g) ?? []).toHaveLength(3)
    expect(moneyCell(null, "NGN")).toBe("—")
    expect(collectionPct(CERTIFICATE)).toBeNull()
  })

  /**
   * Null and 0 are different claims and the card tests for null, not for
   * falsiness: 0 says the money was measured and came to nothing, which is
   * not what the em dash means.
   */
  it("never dashes a measured zero", () => {
    expect(moneyCell(0, "NGN")).toBe("₦0.0m")
    expect(moneyCell(null, "NGN")).toBe("—")
  })

  it("collapses an empty fee line instead of leaving a blank under the name", () => {
    const html = row(renderRevenue(), "Secondary School")

    // The sub-line arrives finished and is '' for a type whose money predates
    // the session's schedule. Nothing is appended to it here, and nothing is
    // drawn for it.
    expect(html).not.toContain("margin-top:1px")
    expect(row(renderRevenue(), "Certificate")).toContain("margin-top:1px")
  })

  it("never appends the clause itself", () => {
    expect(FEE_CARD).not.toContain("refuses to charge")
    expect(FEE_CARD).not.toContain("not set")
  })
})

describe("what the card asks the API for", () => {
  it("reads this tenant's fee revenue with the platform bearer", () => {
    renderRevenue()

    expect(queryOptions.current?.queryKey).toEqual(["platform-fee-revenue", 7])
    expect(queryOptions.current?.enabled).toBe(true)
    expect(FEE_CARD_FLAT).toContain(
      "`/platform/tenants/${tenantId}/fee-revenue`, { access_token: true }"
    )
  })

  /**
   * Loading and refusal look the same from here, and neither is drawn. A card
   * that filled in zeroes or dashes while it had no answer would be making a
   * claim about a school's money nobody has checked.
   */
  it("draws nothing at all until the read answers", () => {
    const html = render()

    expect(html).not.toContain("Student fee revenue")
    expect(html).not.toContain("Session total")
  })

  /**
   * `students` is the ACTIVE roll for the type, not the population the two
   * money figures were measured over, so it is not a denominator.
   */
  it("shows the roll without computing anything per head from it", () => {
    expect(FEE_CARD_FLAT).not.toMatch(/students\s*[*/]|[*/]\s*row\.students/)
    expect(row(renderRevenue(), "Certificate")).toContain(">1,120<")
  })
})

/**
 * The Billing tab is open to every operator — DrawerMenu gates no tab by
 * permission — while the read behind this card is gated
 * (`platform.can:billing.read`, routes/api/platform.php:631-632). A card that
 * rendered null on the refusal would leave the tab looking complete with a
 * money card silently missing, indistinguishable from one still loading.
 *
 * Bundle 69 draws no refused state, so this is the precedence rule's next step
 * — reuse a drawn pattern on the same surface. CustomDomainCard raises the
 * console's MissingPermissionBanner one tab over for exactly this refusal
 * (README:1541-1542, bundle 67 ruling 38).
 */
describe("an operator who does not hold billing.read", () => {
  it("raises the console's banner where the card would have been", () => {
    const html = renderRefused("MISSING_PERMISSION", "billing.read")

    expect(html).toContain("Missing permission:")
    expect(html).toContain(">billing.read</span>")
    // The banner stands in for the card, it does not sit above a half-drawn
    // one.
    expect(html).not.toContain("Student fee revenue")
    expect(html).not.toContain("Session total")
    // And the Qverse ledger below is untouched by any of it.
    expect(html).toContain(">Plan</div>")
  })

  /** The grant the route checks, not whichever one a refusal echoed. */
  it("names the route's own grant", () => {
    const html = renderRefused("MISSING_PERMISSION", "platform.tenants.read")

    expect(html).toContain(">billing.read</span>")
    expect(html).not.toContain("platform.tenants.read")
  })

  /**
   * Loading is still withheld: nothing is drawn for it and drawing nothing
   * asserts nothing. A refusal is a fact about this operator and is drawn.
   */
  it("draws nothing at all while the read is still out", () => {
    const html = render()

    expect(html).not.toContain("Student fee revenue")
    expect(html).not.toContain("Missing permission:")
  })

  /** Any other refusal — the 409 an unprovisioned institution returns — is
   * not a permission answer and does not borrow the permission banner. */
  it("keeps the banner for permission refusals alone", () => {
    const html = renderRefused("TENANT_NOT_PROVISIONED")

    expect(html).not.toContain("Missing permission:")
    expect(html).not.toContain("Student fee revenue")
  })
})

describe("the card is added to the tab, not swapped in", () => {
  it("keeps the Qverse invoice ledger below it", () => {
    const html = renderRevenue({}, invoice({ number: "INV-2026-08" }))

    expect(html).toContain("Student fee revenue · 2026/2027")
    expect(html).toContain("INV-2026-08")
    expect(html).toContain("Billed annually · payments by transfer")
    expect(html).toContain("1 of 1 invoices")
  })

  it("mounts it as the tab's first child (README:1587 — the top card)", () => {
    const html = renderRevenue({}, invoice())

    expect(html.indexOf("Student fee revenue")).toBeLessThan(
      html.indexOf(">Plan</div>")
    )

    /*
      THE SOURCE HALF IS ANCHORED ON THE CARD, not on what follows it.
      It used to read `<FeeRevenueCard … /> <div style={{ background:
      "var(--card)"` — the card immediately followed by the stat grid — and
      B167 §5 put the Subscription strip between the two, so the assertion
      failed on a change that moved nothing it is about.

      What it is about is that the card is FIRST: added to the tab rather
      than swapped into the grid's place. That is the opening of the returned
      tree, and it stays true however many cards follow.
    */
    expect(CODE).toContain(
      'flexDirection: "column", gap: 16 }}> {/* The tab\'s top card'
    )
    expect(CODE).toContain("<FeeRevenueCard tenantId={tenantId} />")
  })
})

describe("the invoice row's status chip, in the drawn vocabulary", () => {
  /**
   * `BST` at MI:5863-5867 names FOUR words — PAID, UNPAID, OVERDUE and PAID
   * LATE — and the chip printed the WIRE's instead. `InvoiceStatus` is
   * `DRAFT | ISSUED | PAID | VOID`, so an open invoice not yet past its due
   * date read ISSUED, which no canvas draws.
   */
  it("calls an open invoice UNPAID, not the wire's ISSUED", () => {
    const html = render(invoice({ status: "ISSUED", isOverdue: false }))

    expect(html).toContain(">UNPAID<")
    expect(html).not.toContain(">ISSUED<")
  })

  /**
   * AND THE TONE WAS WRONG IN THE DIRECTION THAT MATTERS. The chip painted an
   * overdue invoice `var(--warn)` on `var(--warn-bg)`, which is this map's
   * UNPAID entry; OVERDUE is `var(--neg)` on `var(--neg-bg)`. The difference
   * between "not paid yet" and "past its due date" is the whole reason the
   * Outstanding tile exists.
   *
   * THE PAIR IS THE POINT: the same invoice, `isOverdue` the only difference,
   * and a different word AND a different tone each way. A case that only
   * checked the overdue side would pass on a chip that painted everything
   * neg.
   */
  it("separates overdue from unpaid, in word and in tone", () => {
    const overdue = render(invoice({ status: "ISSUED", isOverdue: true }))

    expect(overdue).toContain(">OVERDUE<")
    expect(overdue).toContain("color:var(--neg);background:var(--neg-bg)")

    const unpaid = render(invoice({ status: "ISSUED", isOverdue: false }))

    expect(unpaid).toContain(">UNPAID<")
    expect(unpaid).toContain("color:var(--warn);background:var(--warn-bg)")
  })

  it("keeps PAID on the drawn accent and good ground", () => {
    const html = render(invoice({ status: "PAID" }))

    expect(html).toContain(">PAID<")
    expect(html).toContain("color:var(--accent);background:var(--good-bg)")
  })

  /**
   * DRAFT AND VOID ARE NOT IN THE DRAWN MAP — the canvas's six invoice
   * fixtures are PAID, UNPAID and PAID LATE — so they keep the wire's word,
   * which is what the fleet ledger does, and take a neutral tone: the
   * smallest claim available for a state the drawing did not anticipate.
   *
   * Pinned so that mapping them onto one of the four later is a decision
   * somebody makes on purpose. Any of the four would be false about money —
   * a cancelled invoice is not unpaid, and it is not paid either.
   */
  it("leaves a state the canvas never drew on a neutral tone", () => {
    const voided = render(invoice({ status: "VOID", isOverdue: false }))

    expect(voided).toContain(">VOID<")
    expect(voided).toContain("color:var(--txt3);background:var(--panel)")
    expect(voided).not.toContain(">UNPAID<")
    expect(voided).not.toContain(">PAID<")
  })

  /**
   * THE DUE COLUMN'S TONE is `dueColor` in the drawn fixtures
   * (MI:5758-5763) — a THREE-way answer that shipped as a two-way one.
   */
  it("reddens an overdue due date rather than warning it", () => {
    const overdue = render(invoice({ status: "ISSUED", isOverdue: true }))
    expect(overdue).toContain("color:var(--neg)")

    const open = render(invoice({ status: "ISSUED", isOverdue: false }))
    expect(open).toContain("color:var(--warn)")

    const paid = render(invoice({ status: "PAID", isOverdue: false }))
    expect(paid).toContain("color:var(--txt3)")
  })
})

describe("the invoice row's drawn hover", () => {
  /**
   * MI:3015 ends the row `style-hover="background:var(--row-hover)"`, and this
   * row had no hover at all — `--row-hover` is a defined token in both themes
   * and the canvas applies it to every table row it draws. The identical
   * deviation on the Audit pane closed in `7bec051`.
   *
   * IT GOES THROUGH `litRow` / `litRowHandlers`, which is not a style
   * preference: a wash painted out of React state is not in the cascade at
   * all, so a row whose hover is a boolean has to answer FOCUS itself or a
   * keyboard sits on it while it stays flat. `focus-ring.test.ts` forbids a
   * bare `onMouseEnter` anywhere in this module for exactly that reason.
   *
   * Asserted on the SOURCE, because a server render has no pointer: what is
   * checkable here is that the row is wired to the shared helpers rather than
   * to a hover of its own.
   */
  it("takes the wash from the shared helpers, both sources", () => {
    expect(FLAT).toContain("litRowHandlers(invoice.number")
    expect(FLAT).toContain("litRow(hovered, focused) === invoice.number")
    expect(FLAT).toContain("var(--row-hover)")
    expect(FLAT).not.toContain("onMouseEnter=")
  })
})

/*
 * ===================================================================
 * THE OUTSTANDING TILE IS A FACT ABOUT THE SCHOOL, NOT ABOUT THE FILTER
 * ===================================================================
 * It was passed `rows` — the status/period filter's output — so clicking the
 * drawn "Paid" segment made the tile answer "Nothing due" over a school that
 * owed money, and clicking a period silently narrowed the debt to that
 * period. A money total that moves when you change what you are LOOKING at
 * is not reporting a balance.
 *
 * ASSERTED AT SOURCE, AND THE LIMIT IS WORTH STATING. The filter is `useState`
 * inside the component, so server-rendered markup only ever shows the default
 * "All" — where `all` and `rows` are the same set and no rendered assertion
 * can tell the two apart. The wiring is the thing that broke, so the wiring is
 * what is pinned, and the pair below is what makes it discriminating: an
 * over-correction that moved the ROW LIST onto `all` too would satisfy the
 * first assertion and fail the second.
 *
 * The canvas cannot settle it either way — `dBillStats` (MI:8102-8107) is a
 * static literal with sample values and derives nothing. What it does show is
 * that this pane distinguishes the two sets on purpose: `iCount` (MI:8110) is
 * "{shown} of {total} invoices", a sentence that only reads if the surface
 * knows the shown set is a slice.
 */
describe("the Outstanding tile's scope", () => {
  it("totals every invoice, not the filtered slice", () => {
    expect(CODE).toContain('<Stat label="Outstanding" value={outstanding(all)}')
    // The JSX-attribute form, because the prose above quotes the old call and
    // `CODE` strips only line comments.
    expect(CODE).not.toContain("value={outstanding(rows)}")
  })

  it("still shows the FILTERED invoices in the list and its count", () => {
    // So the fix cannot be "everything reads `all`", which would make the
    // status segment and the period tabs do nothing at all.
    expect(CODE).toContain("{rows.map(")
    expect(CODE).toContain("invoiceCount(rows.length, all.length)")
  })

  it("keeps the derivation of the filtered set where it was", () => {
    expect(CODE).toContain(
      "const rows = all.filter( (i) => matchesStatus(i, status) && withinPeriod(i, period) )"
    )
  })
})

/* ──────────────── the four drawn tiles, and the sentence beside them ─────── */

describe("the drawn tiles", () => {
  it("prints the billing interval as the Plan tile's delta, lower-cased", () => {
    // MI:8105's `delta: "annual"` at `deltaColor: var(--txt4)`.
    const html = renderSubscribed()

    expect(html).toContain(
      '<div style="font-size:12px;font-weight:500;color:var(--txt4)">annual</div>'
    )
    // "in trial" is a word no canvas on this pane draws, and it was the slot's
    // whole content — empty for every school not in a trial.
    expect(html).not.toContain("in trial")
  })

  it("counts the invoices the Outstanding total is made of", () => {
    const html = render(
      invoice({ number: "INV-1", outstandingMinor: 5000, status: "ISSUED" }),
      invoice({ number: "INV-2", outstandingMinor: 7000, status: "ISSUED" }),
      invoice({ number: "INV-3", outstandingMinor: 0, status: "PAID" })
    )

    // MI:8107's delta, through the ledger's own shipped `invoiceCountNote`,
    // counted over the predicate the total sums so the two cannot disagree.
    expect(html).toContain(">2 invoices</div>")
  })

  it("emphasises Outstanding while money is owed", () => {
    const html = render(
      invoice({ number: "INV-1", outstandingMinor: 5000, status: "ISSUED" })
    )

    expect(html).toContain("color:var(--neg)")
    expect(html).not.toContain(">Nothing due<")
  })

  /*
   * THE ONE READING OF `color: var(--neg)` THAT IS CERTAINLY WRONG is painting
   * "Nothing due" red. `dBillStats` is a static literal, so it cannot say
   * whether the red belongs to the tile or to its sample — and the fleet-wide
   * tile for this same label (MI:8348) uses `var(--txt)`.
   */
  it("leaves Nothing due unpainted", () => {
    const html = render(invoice({ number: "INV-3", outstandingMinor: 0 }))

    expect(html).toMatch(/color:var\(--txt\)[^>]*>Nothing due</)
  })

  /*
   * ===================================================================
   * THE SENTENCE IS A LITERAL — MI:2979, NO INTERPOLATION
   * ===================================================================
   * What shipped read the interval into it, so it rendered "Billed annual" and
   * "Billed session" — two of the four enum values are ungrammatical, not
   * merely undrawn — and fell back to "annually" over a school with no
   * subscription at all, in the same card whose Plan tile says so.
   */
  it("says Billed annually even on a school billed monthly", () => {
    const html = renderSubscribed({ interval: "MONTHLY" })

    expect(html).toContain("Billed annually · payments by transfer")
    expect(html).not.toContain("Billed monthly")
    // And the interval is not lost: it is the Plan tile's delta now.
    expect(html).toContain(">monthly</div>")
  })

  it("never renders an interval the enum allows but the canvas cannot", () => {
    const html = renderSubscribed({ interval: "SESSION" })

    expect(html).not.toContain("Billed session")
    expect(html).not.toContain("Billed annual ·")
  })

  it("says it over a school with no subscription without claiming one", () => {
    const html = render()

    expect(html).toContain("Billed annually · payments by transfer")
    expect(html).toContain("No subscription")
  })
})

/* ──────── the subscription strip and the four tiles — B167 §5 ──────────── */

describe("the subscription strip above the tiles", () => {
  /*
   * WHY IT EXISTS. The four drawn tiles are a FIXED four-up grid, so shipping
   * them as drawn REPLACED the shipped four — and the slot that went was
   * Status, which was the only place in the whole institutions drawer that
   * could print PAST DUE, LAPSED or TRIAL. B167 §5 put it back as a strip.
   */
  it("names the subscription and draws its status as a pill", () => {
    const html = renderSubscribed()

    expect(html).toContain(">Subscription</span>")
    expect(html).toContain(">ACTIVE</span>")
  })

  /*
   * THE DRAWN WORDS, THROUGH `statusLabel` — MI:8105's `ST` map spells
   * PAST_DUE as "PAST DUE" and TRIALING as "TRIAL", and the wire's
   * underscored spellings appear in no draft.
   */
  it("spells each status the way the drafts do", () => {
    expect(renderSubscribed({ status: "PAST_DUE" })).toContain(
      ">PAST DUE</span>"
    )
    expect(renderSubscribed({ status: "PAST_DUE" })).not.toContain("PAST_DUE<")

    expect(renderSubscribed({ status: "TRIALING", inTrial: true })).toContain(
      ">TRIAL</span>"
    )
    expect(renderSubscribed({ status: "LAPSED" })).toContain(">LAPSED</span>")
  })

  /*
   * THE TONES ARE §5's FOUR: accent for ACTIVE, warn for TRIAL, neg for both
   * PAST DUE and LAPSED. Asserted through the rendered style rather than
   * through `statusTone`, which has its own suite — what this needs to know
   * is that the pill is wired to it at all.
   *
   * PAST DUE IS THE ONE THAT MATTERS, and it is checked against the healthy
   * tone by name: an institution that has stopped paying must never be drawn
   * in the colour of one that is.
   */
  it("gives each status its ruled tone", () => {
    expect(renderSubscribed({ status: "ACTIVE" })).toContain(
      "color:var(--accent)"
    )

    const late = renderSubscribed({ status: "PAST_DUE" })

    expect(late).toContain("color:var(--neg)")
    expect(late).not.toContain("color:var(--accent);background:var(--good-bg)")

    expect(renderSubscribed({ status: "TRIALING", inTrial: true })).toContain(
      "color:var(--warn)"
    )
  })

  /*
   * A CANCELLED SUBSCRIPTION TAKES THE IDLE PAIR, which the tile this
   * replaced already gave it. The canvas's own `ST[s] || ST.ACTIVE` fallback
   * would paint it accent — a cancelled subscription drawn as a healthy one —
   * and its sample data holds no cancelled row to reveal that.
   */
  it("does not draw a cancelled subscription as a healthy one", () => {
    const html = renderSubscribed({ status: "CANCELLED" })

    expect(html).toContain(">CANCELLED</span>")
    expect(html).toContain("color:var(--txt3)")
    expect(html).not.toContain("color:var(--accent);background:var(--good-bg)")
  })

  /*
   * THE READ-ONLY LINE FOLLOWS `portalReadOnly`, as §5 says — NOT the status.
   * The canvas derives it as `s === "LAPSED"`, and the server is explicit
   * that these are different questions: PAST_DUE is not read-only ("an
   * ageing invoice does not close a university mid-term"), and a cancelled
   * subscription stays writable until the period it paid for runs out.
   *
   * BOTH ARMS ON THE SAME STATUS, which is what makes this discriminating: a
   * line derived from LAPSED would pass the first and fail the second.
   */
  it("shows the read-only line only when the portal really is read-only", () => {
    expect(
      renderSubscribed({ status: "LAPSED", portalReadOnly: true })
    ).toContain("Portal is read-only until the outstanding invoice is paid.")

    expect(
      renderSubscribed({ status: "LAPSED", portalReadOnly: false })
    ).not.toContain("Portal is read-only")

    expect(
      renderSubscribed({ status: "PAST_DUE", portalReadOnly: false })
    ).not.toContain("Portal is read-only")
  })

  /*
   * AND NO STRIP AT ALL WITHOUT A SUBSCRIPTION. The Plan tile already says
   * "No subscription"; a strip reading "Subscription —" above it would state
   * the same absence twice, and §5 draws no state for it.
   */
  it("is absent for a school with no subscription", () => {
    const html = render()

    expect(html).toContain("No subscription")
    expect(html).not.toContain(">Subscription</span>")
  })
})

describe("the four billing tiles, as drawn", () => {
  /*
   * MI:8107-8110 — Plan / Contract value / Outstanding / Next renewal. The
   * shipped four were Plan / Status / Outstanding / Invoices, and the grid is
   * a fixed `repeat(4, …)`, so both replacements are the lift rather than an
   * addition.
   */
  it("draws the drawn four, and neither of the two it replaced", () => {
    const html = renderSubscribed()

    /*
      MATCHED ON THE TILE LABEL'S OWN TREATMENT, not on the word.
      `not.toContain(">Invoices</div>")` failed here, and correctly: the
      invoice CARD below the grid is headed "Invoices" at 15/600, so the
      negative was reading a region it is not about. The tile label is the
      12.5px `--txt3` run with the 6px gap under it, and nothing else on this
      tab is.
    */
    const tile = (label: string) => `margin-bottom:6px">${label}<`

    for (const label of [
      "Plan",
      "Contract value",
      "Outstanding",
      "Next renewal",
    ]) {
      expect(html, label).toContain(tile(label))
    }

    expect(html).not.toContain(tile("Status"))
    expect(html).not.toContain(tile("Invoices"))

    /* And the card below still has its own heading, which is not a tile. */
    expect(html).toContain('font-weight:600">Invoices</div>')
  })

  /*
   * CONTRACT VALUE, formatted the way Outstanding beside it is. Two money
   * tiles in one row read by different formatters would be the row
   * disagreeing with itself.
   */
  it("states the contract value in the same money format as Outstanding", () => {
    const html = renderSubscribed({
      contractValueMinor: 18_600_000,
      currency: "NGN",
    })

    expect(html).toContain("₦186,000.00")
  })

  /*
   * AND ITS DELTA NAMES THE PERIOD THE FIGURE IS FOR. `contractValueMinor` is
   * what ONE FULL PERIOD is worth, so a monthly plan reporting "/year" would
   * overstate its contract twelvefold. The drawn "/year" is the sample's own
   * annual plan.
   */
  it("names the period the contract value is for", () => {
    expect(renderSubscribed({ interval: "ANNUAL" })).toContain(">/year</div>")
    expect(renderSubscribed({ interval: "MONTHLY" })).toContain(">/month</div>")
    expect(renderSubscribed({ interval: "QUARTERLY" })).toContain(
      ">/quarter</div>"
    )
    expect(renderSubscribed({ interval: "SESSION" })).toContain(
      ">/session</div>"
    )
  })

  /*
   * NEXT RENEWAL — the served date as a Lagos month and year, with the drawn
   * "auto" beside it.
   */
  it("names the month the subscription renews in", () => {
    const html = renderSubscribed({ nextRenewalOn: "2027-02-01" })

    expect(html).toContain(">Feb 2027</div>")
    expect(html).toContain(">auto</div>")
  })

  /*
   * AND A SESSION PLAN NAMES NO RENEWAL. The server answers null for a plan
   * the run cannot bill by itself; "auto" beside it would be the one word
   * that is certainly wrong, so the delta goes with the date.
   */
  it("says nothing about a renewal the server did not name", () => {
    const html = renderSubscribed({
      interval: "SESSION",
      nextRenewalOn: null,
    })

    expect(html).toContain(">Next renewal</div>")
    expect(html).not.toContain(">auto</div>")
  })
})
