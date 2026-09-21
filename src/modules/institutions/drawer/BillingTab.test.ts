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
const { rows, asked } = vi.hoisted(() => ({
  rows: { current: [] as unknown[] },
  asked: { current: null as Record<string, unknown> | null },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/billing/hooks/use-billing", () => ({
  useInvoices: (params: Record<string, unknown>) => {
    asked.current = params

    return { data: { data: rows.current } }
  },
  useSubscriptions: () => ({ data: [] }),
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

const SOURCE = readFileSync(
  path.resolve(process.cwd(), "src/modules/institutions/drawer/BillingTab.tsx"),
  "utf8"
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

function render(...invoices: Invoice[]): string {
  rows.current = invoices

  return renderToStaticMarkup(createElement(BillingTab, { tenantId: 7 }))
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
   * D-06 strikes the drawn type filter's options: nothing in the invoice
   * payload says whether a bill is platform-only or carries add-ons, so
   * "Platform only" and "Add-ons & overage" cannot be answered. The
   * All types / Billing run / One-off row this tab shipped in that spot is
   * drawn in no canvas, so it goes with them rather than standing in for a
   * filter Design struck.
   */
  it("drops the type filter struck by D-06, options and improvised pills alike", () => {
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
