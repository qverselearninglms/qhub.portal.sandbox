import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { fmtDayYear, todayWat } from "@/lib/datetime"

/**
 * The drawer's Settlements tab, first slice: §D4's five KPIs, §C1's negative
 * treatment and §A2's two missing-school strips.
 *
 * What these pin is the part a later slice can quietly break: that the fifth
 * KPI is there at all, that a negative headline carries U+2212 and the neg
 * colour and NO background fill, that the two kinds of missing school stay
 * two strips in the drawn order, and that an all-missing answer replaces the
 * cards instead of drawing a row of zeroes.
 *
 * Rendered to a string on the server \u2014 no DOM, no JSX in this file.
 */
/**
 * The tab now makes TWO reads of its own hook — the estate read and B102
 * §4's narrowed retry — so the mock records them in call order rather than
 * over each other: `asked` is the first, `retryAsked` the second.
 *
 * `retryAnswer` is what the narrowed read comes back with, `retrying` is
 * react-query's `isFetching` on it, and `refetched` counts the presses that
 * asked again instead of changing the key.
 */
const {
  answer,
  readError,
  allowed,
  asked,
  retryAsked,
  retryAnswer,
  retrying,
  refetched,
} = vi.hoisted(() => ({
  answer: { current: undefined as unknown },
  readError: { current: null as unknown },
  allowed: { current: true },
  asked: { current: null as unknown },
  retryAsked: { current: null as unknown },
  retryAnswer: { current: undefined as unknown },
  retrying: { current: false },
  refetched: { current: 0 },
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: [] as string[],
    can: (permission: string) =>
      allowed.current && permission === "settlements.read",
  }),
}))

vi.mock("@/modules/platform-settlements/hooks/use-platform-settlements", () => {
  let call = 0

  return {
    useEstateRevenue: (query: unknown, enabled: boolean) => {
      // The tab calls the estate read first and the narrowed retry second,
      // in that order, on every render.
      const estate = call % 2 === 0

      call += 1

      if (estate) {
        asked.current = { query, enabled }

        return { data: answer.current, error: readError.current }
      }

      retryAsked.current = { query, enabled }

      return {
        data: retryAnswer.current,
        error: null,
        isFetching: retrying.current,
        refetch: () => {
          refetched.current += 1
        },
      }
    },
  }
})

vi.mock("@/modules/tickets/hooks/use-tickets", () => ({
  useTicketQueue: () => ({ data: { meta: { total: 0 } } }),
}))

import { DrawerMenu } from "@/modules/institutions/drawer/DrawerMenu"
import {
  canRecordRefund,
  koboFromNaira,
  refundDigits,
  refundGuard,
  refundPrefill,
  refundSubject,
  DEFAULT_PERIOD,
  REVENUE_PERIODS,
  SettlementsTab,
  addMonths,
  allMissingSentence,
  bySourceRows,
  bySourceSubtitle,
  customRangeError,
  defaultCustomRange,
  dueLabel,
  excludesPrefix,
  incompleteLink,
  incompleteSentence,
  lastSessionPeriod,
  lastTried,
  moneyTone,
  monthBars,
  monthLabel,
  periodLabel,
  periodNet,
  ACT_LABELS,
  canWithdraw,
  commissionCell,
  commissionRate,
  feeCell,
  gatewayCell,
  payerLine,
  paymentTrail,
  primaryAct,
  previousPeriod,
  shareNote,
  statementSubtitle,
  statementCsvName,
  statusTone,
  withdrawalLine,
  summaryTiles,
  viewOnly,
  monthSpan,
  naira,
  outstandingRows,
  payerName,
  periodName,
  periodRange,
  readTime,
  retryLabel,
  schoolRows,
  schoolTableBounded,
  sessionPeriod,
  showAllLabel,
  shownSchoolRows,
  thisMonth,
  truncationFooter,
  unreachableSentence,
} from "@/modules/institutions/drawer/SettlementsTab"
import type {
  EstateOutstanding,
  EstateRevenue,
  EstateRevenueBySource,
  EstateRevenueFeeSource,
  EstateRevenueSchool,
  IncompleteRevenueSchool,
  OutstandingInvoiceRow,
  UnreachableRevenueSchool,
} from "@/modules/platform-settlements/types"

/** React escapes these five in text; the sentences are full of apostrophes. */
function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
}

/**
 * The moment these fixtures are read AT, and the clock every assertion about
 * a read time stands on: 14:30 on the Lagos wall clock, 14 October 2026.
 *
 * Fixed, because §C4's two forms are an hour apart and a suite that asked
 * the real clock would cross that boundary on its own.
 */
const NOW = new Date("2026-10-14T13:30:00Z")

/** 14:22 WAT on 14 Oct — eight minutes before NOW, so inside §C4's hour. */
const READ_AT = "2026-10-14T13:22:00Z"

/**
 * A DIFFERENT moment, 14:05 WAT, so that a merge which kept the wrong
 * school's read time says so. Two schools reading the same instant would
 * make every merge assertion pass whichever row survived.
 */
const OTHER_READ_AT = "2026-10-14T13:05:00Z"

function ok(
  slug: string,
  shortName: string,
  qverseRevenueMinor = 1_000_00,
  readAt = READ_AT
): EstateRevenueSchool {
  return {
    slug,
    name: `University of ${shortName}`,
    shortName,
    readAt,
    status: "ok",
    qverseRevenueMinor,
    owedToSchoolMinor: 500_00,
    remittedMinor: 250_00,
  }
}

function down(
  slug: string,
  shortName: string,
  readAt = READ_AT
): UnreachableRevenueSchool {
  return {
    slug,
    name: `University of ${shortName}`,
    shortName,
    readAt,
    status: "unreachable",
    qverseRevenueMinor: null,
    owedToSchoolMinor: null,
    remittedMinor: null,
  }
}

function unpriced(
  slug: string,
  shortName: string,
  readAt = READ_AT
): IncompleteRevenueSchool {
  return {
    slug,
    name: `University of ${shortName}`,
    shortName,
    readAt,
    status: "incomplete",
    qverseRevenueMinor: null,
    owedToSchoolMinor: null,
    remittedMinor: null,
  }
}

function fee(
  feeName: string,
  minor: number,
  payments = 4
): EstateRevenueFeeSource {
  return { feeName, revenueOwner: "qverse", minor, payments }
}

/** A by-source answer whose three named facts are given explicitly. */
function sources(
  fees: EstateRevenueFeeSource[],
  commissionMinor: number,
  gatewayAbsorbedMinor: number,
  gatewayOnQverseOwnMinor: number
): EstateRevenueBySource {
  return {
    fees,
    commissionMinor,
    gatewayAbsorbedMinor,
    gatewayOnQverseOwnMinor,
  }
}

/**
 * `count` schools that answered, S0 the richest — and handed over POOREST
 * FIRST, so the answer's own order is the opposite of the drawn one. A table
 * that took the first ten rows as they arrived would show S11 down to S2 and
 * fail every assertion about which ten were kept.
 */
function schoolsWorth(count: number): EstateRevenueSchool[] {
  return Array.from({ length: count }, (_, i) =>
    ok(`school-${count - 1 - i}`, `S${count - 1 - i}`, (i + 1) * 1_000_00)
  )
}

function revenue(over: Partial<EstateRevenue> = {}): EstateRevenue {
  const schools = over.schools ?? [ok("unilag", "UNILAG")]

  return {
    from: "2026-09",
    to: "2027-08",
    complete: true,
    schools,
    totals: {
      qverseRevenueMinor: 4_200_000_00,
      owedToSchoolMinor: 1_150_000_00,
      remittedMinor: 900_000_00,
      discountsGivenMinor: 75_000_00,
    },
    bySource: {
      fees: [],
      commissionMinor: 300_000_00,
      gatewayAbsorbedMinor: 40_000_00,
      gatewayOnQverseOwnMinor: 61_500_00,
    },
    months: [],
    /*
     * COUNT AND ROWS AGREE HERE. An answer carrying `count: 37` over an
     * empty `rows` is a shape the server cannot produce — both are built
     * from the same filtered set, and the JSON read only cuts rows above
     * a hundred. A shared fixture that is impossible made every render
     * test draw the EMPTY card rather than the real one, so the card was
     * exercised only by its own suite.
     *
     * Three rows, count three: realistic, uncapped, so no footer.
     */
    outstanding: {
      totalMinor: 185_000_00,
      count: 3,
      rows: THREE,
      everyRow: false,
    },
    unreachable: schools
      .filter((s) => s.status === "unreachable")
      .map((s) => s.slug),
    incomplete: schools
      .filter((s) => s.status === "incomplete")
      .map((s) => s.slug),
    ...over,
  }
}

function render(data: EstateRevenue | undefined): string {
  answer.current = data
  readError.current = null
  allowed.current = true
  retryAnswer.current = undefined
  retrying.current = false
  refetched.current = 0

  return renderToStaticMarkup(createElement(SettlementsTab, {}))
}

describe("the KPI row", () => {
  /**
   * The canvas draws four and §D4 adds "Remitted to schools" as a fifth; the
   * canvas's own kpis list already carries all five, in this order, and only
   * its stale hint-placeholder-count says four.
   */
  it("draws all five tiles, in the drawn order, with §D4's fifth", () => {
    const html = render(revenue())

    const labels = [
      "Qverse revenue",
      "Owed to schools",
      "Outstanding to Qverse",
      "Remitted to schools",
      "Discounts &amp; waivers given",
    ]

    let cursor = -1
    for (const label of labels) {
      const at = html.indexOf(`>${label}</div>`)

      expect(at, label).toBeGreaterThan(cursor)
      cursor = at
    }
  })

  it("reads every figure from the answer, as whole naira", () => {
    const html = render(revenue())

    expect(html).toContain(">\u20a64,200,000</div>")
    expect(html).toContain(">\u20a61,150,000</div>")
    expect(html).toContain(">\u20a6185,000</div>")
    expect(html).toContain(">\u20a6900,000</div>")
    expect(html).toContain(">\u20a675,000</div>")
  })

  it("carries the drawn sub-lines, §D4's included", () => {
    const html = render(revenue())

    for (const sub of [
      "Before \u20a661,500 gateway fees on Qverse's own and split-share payments",
      "not yet remitted",
      "3 unpaid invoices",
      "statements for months in the period, marked remitted",
      "applied in the period",
    ]) {
      expect(html).toContain(esc(sub))
    }
  })

  /**
   * `count` is every open invoice in the estate and `rows` is capped at 100,
   * so a sub-line counting rows would understate a big estate by exactly the
   * invoices it could not fit.
   */
  it("counts open invoices, not the capped rows", () => {
    const html = render(
      revenue({
        outstanding: {
          totalMinor: 820_000_00,
          count: 412,
          rows: [],
          everyRow: false,
        },
      })
    )

    expect(html).toContain("412 unpaid invoices")
    expect(html).not.toContain("0 unpaid invoices")
  })

  it("prefixes every sub-line while a school is missing, counting both kinds", () => {
    const html = render(
      revenue({
        schools: [
          ok("unilag", "UNILAG"),
          down("abu", "ABU"),
          unpriced("ui", "UI"),
        ],
      })
    )

    expect(excludesPrefix(2)).toBe("excludes 2 schools \u00b7 ")
    expect(excludesPrefix(1)).toBe("excludes 1 school \u00b7 ")
    expect(excludesPrefix(0)).toBe("")
    expect(
      html.split("excludes 2 schools \u00b7 ").length - 1,
      "one prefix per tile"
    ).toBe(5)
  })

  it("says nothing about exclusions when every school answered", () => {
    expect(render(revenue())).not.toContain("excludes")
  })
})

describe("§C1 \u00b7 a negative figure", () => {
  it("carries U+2212 before the naira sign, never a hyphen", () => {
    expect(naira(-150_000_00)).toBe("\u2212\u20a6150,000")
    expect(naira(-150_000_00).startsWith("\u2212")).toBe(true)
    expect(naira(-150_000_00)).not.toContain("-")
    expect(naira(150_000_00)).toBe("\u20a6150,000")
    expect(naira(0)).toBe("\u20a60")
  })

  it("renders the neg colour on the tile, with no background fill", () => {
    const html = render(
      revenue({
        totals: {
          qverseRevenueMinor: -150_000_00,
          owedToSchoolMinor: 1_150_000_00,
          remittedMinor: 900_000_00,
          discountsGivenMinor: 75_000_00,
        },
      })
    )

    const value = `\u2212\u20a6150,000`
    const at = html.indexOf(value)

    expect(at).toBeGreaterThan(-1)

    // The div the figure sits in: its style attribute, read backwards from
    // the figure itself rather than matched against a whole serialised style.
    const open = html.lastIndexOf('<div style="', at)
    const tile = html.slice(open, at)

    expect(tile).toContain("color:var(--neg)")
    expect(tile).not.toContain("background")
    expect(tile).not.toContain("var(--neg-bg)")
    expect(moneyTone(-1)).toBe("var(--neg)")
    expect(moneyTone(0)).toBe("var(--txt)")
  })

  /**
   * Read over the KPI row alone, and not over the whole tab, since the
   * second slice: the by-source card's two gateway rows are negative by
   * construction — the server reports a fee's magnitude and the card reports
   * what it took off the revenue — so a tab-wide `not.toContain` would be
   * asserting that those rows are wrong. The by-source card's own positive
   * rows are held below.
   */
  it("leaves a positive figure in the body colour", () => {
    const html = render(revenue())
    const kpiRow = html.slice(0, html.indexOf("Qverse revenue by source"))

    expect(kpiRow).not.toContain("var(--neg)")
    expect(kpiRow).toContain("color:var(--txt)")
  })
})

describe("§A2 \u00b7 the two strips", () => {
  it("words the unreachable strip as ruled, singular and plural", () => {
    expect(unreachableSentence([down("abu", "ABU")])).toBe(
      "1 school didn't respond \u2014 figures exclude it: ABU."
    )
    expect(unreachableSentence([down("abu", "ABU"), down("ui", "UI")])).toBe(
      "2 schools didn't respond \u2014 figures exclude them: ABU, UI."
    )
    expect(retryLabel(2)).toBe("Retry 2")
  })

  it("words the can't-be-calculated strip as ruled", () => {
    expect(incompleteSentence([unpriced("ui", "UI")])).toBe(
      "1 school can't be calculated \u2014 a payment's gateway fee payer isn't recorded: UI. Fix it in that school's Payments, then reload."
    )
    expect(incompleteLink([unpriced("ui", "UI")])).toBe("Open UI's Payments")
    expect(incompleteLink([])).toBe("")
  })

  it("shows both strips together, unreachable first", () => {
    const html = render(
      revenue({
        schools: [
          ok("unilag", "UNILAG"),
          down("abu", "ABU"),
          unpriced("ui", "UI"),
        ],
      })
    )

    const warn = html.indexOf(esc("1 school didn't respond"))
    const neutral = html.indexOf(esc("1 school can't be calculated"))

    expect(warn).toBeGreaterThan(-1)
    expect(neutral).toBeGreaterThan(-1)
    expect(warn).toBeLessThan(neutral)
  })

  it("gives the retry only to the unreachable strip, counting only those", () => {
    const html = render(
      revenue({
        schools: [
          ok("unilag", "UNILAG"),
          down("abu", "ABU"),
          down("oau", "OAU"),
          unpriced("ui", "UI"),
        ],
      })
    )

    expect(html).toContain(">Retry 2</button>")
    expect(html).not.toContain("Retry 3")
    expect(html).toContain(esc("Open UI's Payments"))
    // The neutral strip offers no retry of its own.
    expect(html.split("Retry ").length - 1).toBe(1)
  })

  it("draws the strips on their drawn backgrounds \u2014 warn, then neutral", () => {
    const html = render(
      revenue({
        schools: [
          ok("unilag", "UNILAG"),
          down("abu", "ABU"),
          unpriced("ui", "UI"),
        ],
      })
    )

    expect(html).toContain("background:var(--warn-bg)")
    expect(html).toContain("border:1px solid var(--line-strong)")
  })

  it("shows neither strip when every school answered", () => {
    const html = render(revenue())

    expect(html).not.toContain("Retry")
    expect(html).not.toContain(esc("can't be calculated"))
  })
})

describe("§A2 \u00b7 nothing answered", () => {
  /**
   * `totals`, `bySource` and `outstanding` arrive null and not zero for
   * exactly this case, so the cards are replaced rather than filled with a
   * row of figures nobody measured.
   */
  it("replaces the cards entirely", () => {
    const html = render(
      revenue({
        schools: [down("abu", "ABU")],
        totals: null,
        bySource: null,
        months: null,
        outstanding: null,
      })
    )

    expect(html).toContain(
      esc("Revenue can't be shown \u2014 no school responded.")
    )
    for (const label of [
      "Qverse revenue",
      "Owed to schools",
      "Outstanding to Qverse",
      "Remitted to schools",
    ]) {
      expect(html, label).not.toContain(`>${label}</div>`)
    }
    expect(html).not.toContain("\u20a6")
    expect(html).not.toContain("Retry")
  })

  it("names which kinds are missing, in the three ruled shapes", () => {
    expect(allMissingSentence(3, 0)).toBe(
      "Revenue can't be shown \u2014 no school responded."
    )
    expect(allMissingSentence(0, 3)).toBe(
      "Revenue can't be shown \u2014 no school's figures could be calculated."
    )
    expect(allMissingSentence(2, 1)).toBe(
      "Revenue can't be shown \u2014 2 didn't respond and 1 couldn't be calculated."
    )
  })

  it("draws the mixed case from the answer", () => {
    const html = render(
      revenue({
        schools: [down("abu", "ABU"), unpriced("ui", "UI")],
        totals: null,
        bySource: null,
        months: null,
        outstanding: null,
      })
    )

    expect(html).toContain(
      esc(
        "Revenue can't be shown \u2014 1 didn't respond and 1 couldn't be calculated."
      )
    )
  })
})

/* ======================================================= the second slice */

/** How many school rows a render drew: one ellipsis clamp per school name. */
function schoolRowCount(html: string): number {
  return html.split("text-overflow:ellipsis").length - 1
}

/** The style attribute the figure `value` sits in, read backwards from it. */
function styleAround(html: string, value: string): string {
  const at = html.indexOf(value)

  if (at === -1) return ""

  return html.slice(html.lastIndexOf('<div style="', at), at)
}

describe("§C3 · Qverse revenue by source", () => {
  const MIXED = sources(
    [
      fee("Tuition", 500_000_00),
      fee("Hostel", 100_000_00),
      fee("Late", -900_000_00),
    ],
    300_000_00,
    40_000_00,
    61_500_00
  )

  it("sorts the fee rows by |value|, descending", () => {
    // Late is the largest row and it is NEGATIVE: a card sorted on the signed
    // value would bury the biggest thing that happened to the money.
    expect(
      bySourceRows(MIXED)
        .map((row) => row.label)
        .slice(0, 3)
    ).toEqual(["Late", "Tuition", "Hostel"])
  })

  it("pins the three named rows last, in the canvas's order", () => {
    expect(
      bySourceRows(MIXED)
        .map((row) => row.label)
        .slice(3)
    ).toEqual([
      "Collection commission",
      "Gateway fees absorbed",
      "Gateway fees on Qverse's own payments",
    ])
  })

  /**
   * §C3: pinned "so they're never cut". A fee big enough to outrank them all
   * still cannot push one of the three out of the bottom of the card.
   */
  it("pins them even behind a fee that dwarfs every one of them", () => {
    // The three are deliberately UNEQUAL and out of magnitude order, so a
    // card that sorted them with the fees would visibly reorder them: the
    // disclosure is the largest of the three and would stop being last.
    const rows = bySourceRows(
      sources([fee("Tuition", 9_000_000_00)], 1_00, 2_00, 500_000_00)
    )

    expect(rows[0].label).toBe("Tuition")
    expect(rows.map((row) => row.label).slice(1)).toEqual([
      "Collection commission",
      "Gateway fees absorbed",
      "Gateway fees on Qverse's own payments",
    ])
  })

  it("rules off above the pinned block, and only there", () => {
    const rows = bySourceRows(MIXED)

    expect(rows.filter((row) => row.divider).map((row) => row.label)).toEqual([
      "Collection commission",
    ])
  })

  it("draws no rule when there is no fee row above it", () => {
    // The canvas's `i > 0` (:352): a divider at the very top of the card
    // would be ruling off nothing.
    expect(
      bySourceRows(sources([], 300_000_00, 40_000_00, 61_500_00)).some(
        (row) => row.divider
      )
    ).toBe(false)
  })

  it("takes the three labels and sub-lines from the canvas, not the API", () => {
    const subs = new Map(bySourceRows(MIXED).map((row) => [row.label, row.sub]))

    expect(subs.get("Collection commission")).toBe("on school fees collected")
    expect(subs.get("Gateway fees absorbed")).toBe(
      "where Qverse bears the gateway fee"
    )
    expect(subs.get("Gateway fees on Qverse's own payments")).toBe(
      "not deducted above"
    )
    expect(subs.get("Tuition")).toBe("4 payments")
  })

  /**
   * §C1 on this card. The server reports both gateway figures as POSITIVE
   * magnitudes; the card reports what they did to the revenue, so both rows
   * are negative and carry U+2212 and the neg colour.
   */
  it("renders both gateway rows negative against positive magnitudes", () => {
    const rows = new Map(bySourceRows(MIXED).map((row) => [row.label, row]))

    expect(rows.get("Gateway fees absorbed")!.value).toBe("−₦40,000")
    expect(rows.get("Gateway fees absorbed")!.tone).toBe("var(--neg)")
    expect(rows.get("Gateway fees absorbed")!.bar).toBe("var(--neg)")
    expect(rows.get("Gateway fees on Qverse's own payments")!.value).toBe(
      "−₦61,500"
    )
    expect(rows.get("Collection commission")!.value).toBe("₦300,000")
    expect(rows.get("Collection commission")!.tone).toBe("var(--txt)")
    expect(rows.get("Collection commission")!.bar).toBe("var(--accent)")
  })

  it("scales every bar by the largest |value|", () => {
    const widths = new Map(
      bySourceRows(MIXED).map((row) => [row.label, row.width])
    )

    // Late is 900,000 and the largest, so it is the 100%.
    expect(widths.get("Late")).toBe("100%")
    expect(widths.get("Tuition")).toBe("56%")
    expect(widths.get("Hostel")).toBe("11%")
    expect(widths.get("Collection commission")).toBe("33%")
  })

  /**
   * The disclosure is outside the scale (`!x.own`, :348): it is the fee
   * Qverse pays on its own money, not a share of the same pool, and letting
   * it set the scale would flatten every real row. Its own bar clamps.
   */
  it("leaves the disclosure out of the scale, and clamps its own bar", () => {
    const rows = new Map(
      bySourceRows(sources([fee("Tuition", 10_000_00)], 0, 0, 50_000_00)).map(
        (row) => [row.label, row.width]
      )
    )

    expect(rows.get("Tuition")).toBe("100%")
    expect(rows.get("Gateway fees on Qverse's own payments")).toBe("100%")
  })

  it("names the period in the subtitle, as the canvas composes it", () => {
    expect(periodName("2026-09", "2027-08")).toBe("1 Sep 2026 – 31 Aug 2027")
    // December rolls the year rather than asking for a thirteenth month.
    expect(periodName("2026-12", "2026-12")).toBe("1 Dec 2026 – 31 Dec 2026")
    expect(bySourceSubtitle("2026-09", "2027-08")).toBe(
      "All schools · 1 Sep 2026 – 31 Aug 2027 · collected, by payment date"
    )
  })

  it("draws the card from the answer", () => {
    const html = render(revenue({ bySource: MIXED }))

    expect(html).toContain(">Qverse revenue by source</div>")
    expect(html).toContain(
      esc("All schools · 1 Sep 2026 – 31 Aug 2027 · collected, by payment date")
    )
    expect(html.indexOf(">Late</span>")).toBeLessThan(
      html.indexOf(">Tuition</span>")
    )
    expect(html.indexOf(">Tuition</span>")).toBeLessThan(
      html.indexOf(">Collection commission</span>")
    )
    expect(
      html.indexOf(esc("Gateway fees on Qverse's own payments"))
    ).toBeGreaterThan(html.indexOf(">Collection commission</span>"))

    // The negative figure: neg colour, U+2212, and no background fill on it.
    const negative = styleAround(html, "−₦900,000")

    expect(negative).toContain("color:var(--neg)")
    expect(negative).not.toContain("background")
    expect(html).toContain("background:var(--line-strong)")
  })
})

describe("§C3 · the by-school table", () => {
  it("sorts the schools that answered by Qverse revenue, descending", () => {
    const rows = schoolRows(
      revenue({
        schools: [
          ok("small", "SMALL", 1_00),
          ok("big", "BIG", 900_00),
          ok("mid", "MID", 400_00),
        ],
      })
    )

    expect(rows.map((row) => row.name)).toEqual([
      "University of BIG",
      "University of MID",
      "University of SMALL",
    ])
  })

  /**
   * §A2's two kinds, as two different sub-lines, unreachable first — the
   * same order the strips take, and taken from the same two narrowings
   * rather than re-derived off `status` here.
   */
  it("puts the schools that did not answer first, each with its sub-line", () => {
    const rows = schoolRows(
      revenue({
        schools: [
          ok("unilag", "UNILAG"),
          unpriced("ui", "UI"),
          down("abu", "ABU"),
        ],
      }),
      undefined,
      NOW
    )

    expect(rows.map((row) => row.slug)).toEqual(["abu", "ui", "unilag"])
    // The third slice asserted the half of this sentence that was settled
    // then — "Didn't respond" — with a note that §C4 owned the rest. §C4 is
    // now lifted, so the assertion is the WHOLE sentence rather than a
    // weaker match: the clock is the suite's fixed NOW and the read is
    // eight minutes old, so this is §C4's dated form.
    expect(rows[0].down).toBe("Didn't respond · read 8 min ago")
    expect(rows[1].down).toBe(
      "Can't be calculated · a payment's gateway fee payer isn't recorded"
    )
    expect(rows[2].down).toBe("")
    // No figure is invented for a school that has none.
    expect([rows[0].revenue, rows[0].owed, rows[0].remitted]).toEqual([
      "—",
      "—",
      "—",
    ])
  })

  it("renders a negative school in the neg colour, with U+2212", () => {
    const html = render(
      revenue({ schools: [ok("unilag", "UNILAG", -150_000_00)] })
    )
    const cell = styleAround(html, "−₦150,000")

    expect(cell).toContain("color:var(--neg)")
    expect(cell).not.toContain("background")
    expect(
      schoolRows(revenue({ schools: [ok("u", "U", -1)] }))[0].revenueTone
    ).toBe("var(--neg)")
  })

  it("shows the top ten and no more", () => {
    const html = render(revenue({ schools: schoolsWorth(12) }))

    expect(schoolRowCount(html)).toBe(10)
    expect(html).toContain("University of S0")
    expect(html).toContain("University of S9")
    expect(html).not.toContain("University of S10")
  })

  it("offers Show all only once there are more than ten schools", () => {
    expect(render(revenue({ schools: schoolsWorth(10) }))).not.toContain(
      "Show all"
    )

    const html = render(revenue({ schools: schoolsWorth(11) }))

    expect(html).toContain(">Show all 11 schools</button>")
    expect(schoolTableBounded(revenue({ schools: schoolsWorth(10) }))).toBe(
      false
    )
    expect(schoolTableBounded(revenue({ schools: schoolsWorth(11) }))).toBe(
      true
    )
    expect(showAllLabel(11, false)).toBe("Show all 11 schools")
    expect(showAllLabel(11, true)).toBe("Show top 10")
  })

  it("offers the search only once there are more than ten schools", () => {
    expect(render(revenue({ schools: schoolsWorth(10) }))).not.toContain(
      'placeholder="Search schools"'
    )
    expect(render(revenue({ schools: schoolsWorth(11) }))).toContain(
      'placeholder="Search schools"'
    )
  })

  it("lifts the cut when Show all is on, and searches by name", () => {
    const rows = schoolRows(revenue({ schools: schoolsWorth(12) }))

    expect(shownSchoolRows(rows, "", false)).toHaveLength(10)
    expect(shownSchoolRows(rows, "", true)).toHaveLength(12)
    expect(shownSchoolRows(rows, "s11", false).map((row) => row.name)).toEqual([
      "University of S11",
    ])
    // Case folds, and a search that matches nothing shows nothing.
    expect(shownSchoolRows(rows, "UNIVERSITY", false)).toHaveLength(10)
    expect(shownSchoolRows(rows, "nowhere", true)).toHaveLength(0)
  })
})

describe("§C5 · the by-month bars", () => {
  const MONTHS = [
    { period: "2026-10", collectedMinor: 5_600_000_00 },
    { period: "2026-09", collectedMinor: 1_400_000_00 },
  ]

  it("reads the ruled sentence on an empty series, under the title", () => {
    const html = render(revenue({ months: [] }))

    expect(html).toContain(">By month</div>")
    expect(html).toContain(">No money collected in this period.</div>")
  })

  it("says nothing of the kind once a month has figures", () => {
    const html = render(revenue({ months: MONTHS }))

    expect(html).not.toContain("No money collected in this period.")
    expect(html).toContain(">Oct 2026</span>")
    expect(html).toContain(">Sep 2026</span>")
  })

  it("keeps the server's order, newest first", () => {
    expect(monthBars(MONTHS).map((bar) => bar.label)).toEqual([
      "Oct 2026",
      "Sep 2026",
    ])

    const html = render(revenue({ months: MONTHS }))

    expect(html.indexOf(">Oct 2026</span>")).toBeLessThan(
      html.indexOf(">Sep 2026</span>")
    )
  })

  it("labels a month the way the canvas does, all twelve of them", () => {
    expect(monthLabel("2026-01")).toBe("Jan 2026")
    expect(monthLabel("2026-09")).toBe("Sep 2026")
    expect(monthLabel("2026-12")).toBe("Dec 2026")
    expect(monthLabel("2026-13")).toBe("")
  })

  it("scales each bar by the largest |value|", () => {
    expect(monthBars(MONTHS).map((bar) => bar.width)).toEqual(["100%", "25%"])
  })

  /**
   * §C1: a negative month takes the neg colour and U+2212, and its bar
   * "grows left from a zero line" — anchored to the far end of the track
   * rather than from the left edge like a positive one.
   */
  it("signs a negative month and grows its bar the other way", () => {
    const bars = monthBars([
      { period: "2026-10", collectedMinor: -150_000_00 },
      { period: "2026-09", collectedMinor: 300_000_00 },
    ])

    expect(bars[0].value).toBe("−₦150,000")
    expect(bars[0].tone).toBe("var(--neg)")
    expect(bars[0].bar).toBe("var(--neg)")
    expect(bars[0].negative).toBe(true)
    expect(bars[0].width).toBe("50%")
    expect(bars[1].negative).toBe(false)

    const html = render(
      revenue({
        months: [
          { period: "2026-10", collectedMinor: -150_000_00 },
          { period: "2026-09", collectedMinor: 300_000_00 },
        ],
      })
    )

    expect(html).toContain(
      'style="width:50%;height:100%;background:var(--neg);margin-left:auto"'
    )
    expect(html).toContain(
      'style="width:100%;height:100%;background:var(--accent);margin-left:0"'
    )
  })

  /**
   * The canvas's own scale is the plain maximum (`mm`, :350), which on an
   * all-negative series is the guard 1 and sends every bar a million times
   * off the end of its track.
   */
  it("scales an all-negative series off the magnitudes", () => {
    expect(
      monthBars([
        { period: "2026-10", collectedMinor: -400_000_00 },
        { period: "2026-09", collectedMinor: -100_000_00 },
      ]).map((bar) => bar.width)
    ).toEqual(["100%", "25%"])
  })
})

describe("the read", () => {
  it("asks for this session by default, September to August", () => {
    render(revenue())

    expect(asked.current).toEqual({
      query: sessionPeriod(),
      enabled: true,
    })
    expect(sessionPeriod(new Date("2026-10-18T12:00:00Z"))).toEqual({
      from: "2026-09",
      to: "2027-08",
    })
    expect(sessionPeriod(new Date("2026-03-18T12:00:00Z"))).toEqual({
      from: "2025-09",
      to: "2026-08",
    })
  })

  /**
   * 23:30 UTC on 31 August is already 1 September in Lagos, and that instant
   * is the turn of the session. Read on the browser's own clock it would
   * fall back a whole year, and two operators in two zones would be shown
   * two different sessions from the same moment.
   */
  it("turns the session on the Lagos clock, not the browser's", () => {
    expect(sessionPeriod(new Date("2026-08-31T23:30:00Z"))).toEqual({
      from: "2026-09",
      to: "2027-08",
    })
  })

  it("takes the period from its caller when one is given", () => {
    answer.current = revenue()
    readError.current = null
    allowed.current = true

    renderToStaticMarkup(
      createElement(SettlementsTab, { from: "2026-01", to: "2026-06" })
    )

    expect(asked.current).toEqual({
      query: { from: "2026-01", to: "2026-06" },
      enabled: true,
    })
  })

  it("draws nothing at all while the answer is still out", () => {
    expect(render(undefined)).toBe("")
  })
})

describe("an operator without settlements.read", () => {
  it("is told which grant to ask for, and the read never fires", () => {
    answer.current = undefined
    readError.current = null
    allowed.current = false

    const html = renderToStaticMarkup(createElement(SettlementsTab, {}))

    expect(html).toContain("Missing permission")
    expect(html).toContain(">settlements.read</span>")
    expect(asked.current).toMatchObject({ enabled: false })
  })
})

describe("the drawer menu", () => {
  it("offers Settlements, with the drawn icon, between Infrastructure and Media", () => {
    const html = renderToStaticMarkup(
      createElement(DrawerMenu, {
        tab: "overview" as const,
        onTab: () => {},
        tenantId: 7,
      })
    )

    expect(html).toContain('d="M3 6h18v12H3zM3 10h18M7 15h3"')
    expect(html).toContain("Settlements")
    expect(html.indexOf("Infrastructure")).toBeLessThan(
      html.indexOf("Settlements")
    )
    expect(html.indexOf("Settlements")).toBeLessThan(html.indexOf("Media"))
  })
})

describe("§C3 · a split fee is told from the same fee owned outright", () => {
  /**
   * The server groups on (feeName, revenueOwner), so one fee owned both
   * ways is two rows. The canvas's own " (Qverse share)" suffix is what
   * keeps them apart — without it the card draws two identical labels
   * against different money and a reader cannot tell which is which.
   */
  it("appends the canvas's suffix to the split row only", () => {
    const rows = bySourceRows({
      fees: [
        {
          feeName: "Access Fee",
          revenueOwner: "QVERSE",
          minor: 900_00,
          payments: 3,
        },
        {
          feeName: "Access Fee",
          revenueOwner: "SPLIT",
          minor: 400_00,
          payments: 2,
        },
      ],
      commissionMinor: 0,
      gatewayAbsorbedMinor: 0,
      gatewayOnQverseOwnMinor: 0,
    })

    const labels = rows.map((r) => r.label)

    expect(labels).toContain("Access Fee")
    expect(labels).toContain("Access Fee (Qverse share)")

    // Two rows, two labels — not one label twice.
    expect(new Set(labels).size).toBe(labels.length)
  })
})

/* ======================================================== the third slice */

/**
 * The outstanding card: §B4's two-line row and its three chips, §C2's
 * truncation footer, §D2's composed payer and the canvas's empty line.
 *
 * The fixture below is deliberately THREE rows that differ in every
 * dimension the card reads — status, school, reference, fee, payer, due date
 * and amount. Three OVERDUE rows would let one chip colour stand for all
 * three, and one school would let the full name pass for the short one.
 */
const OWED: OutstandingInvoiceRow = {
  invoiceNumber: "INV-2026-0441",
  studentName: "Adaeze Okafor",
  matricNumber: "190403021",
  feeName: "Tuition",
  status: "OVERDUE",
  dueDate: "2026-05-31",
  outstandingMinor: 120_000_00,
  slug: "unilag",
  schoolName: "University of Lagos",
  schoolShortName: "UNILAG",
}

function owed(
  over: Partial<OutstandingInvoiceRow> = {}
): OutstandingInvoiceRow {
  return { ...OWED, ...over }
}

/** One row per status, no two alike anywhere else either. */
const THREE: OutstandingInvoiceRow[] = [
  owed(),
  owed({
    invoiceNumber: "INV-2026-0442",
    studentName: "Bola Adeyemi",
    matricNumber: "190403022",
    feeName: "Hostel",
    status: "PARTIALLY_PAID",
    dueDate: "2026-06-30",
    outstandingMinor: 45_000_00,
    slug: "abu",
    schoolName: "Ahmadu Bello University",
    schoolShortName: "ABU",
  }),
  owed({
    invoiceNumber: "INV-2026-0443",
    studentName: "Chidi Nwosu",
    matricNumber: "190403023",
    feeName: "Acceptance",
    status: "PENDING",
    dueDate: "2026-07-15",
    outstandingMinor: 20_000_00,
    slug: "ui",
    schoolName: "University of Ibadan",
    schoolShortName: "UI",
  }),
]

function outstanding(
  rows: OutstandingInvoiceRow[],
  over: Partial<EstateOutstanding> = {}
): EstateOutstanding {
  return {
    totalMinor: rows.reduce((total, row) => total + row.outstandingMinor, 0),
    count: rows.length,
    rows,
    everyRow: false,
    ...over,
  }
}

/** The style attribute the `<span>` carrying `value` opens with. */
function spanAround(html: string, value: string): string {
  const at = html.indexOf(`>${value}</span>`)

  if (at === -1) return ""

  return html.slice(html.lastIndexOf('<span style="', at), at)
}

describe("§B4 · the outstanding card", () => {
  it("draws the card under the other two, titled and subtitled as drawn", () => {
    const html = render(revenue({ outstanding: outstanding(THREE) }))

    // Twice: the KPI tile keeps its label and the card gains its title.
    expect(html.split(">Outstanding to Qverse</div>").length - 1).toBe(2)

    const title = html.lastIndexOf(">Outstanding to Qverse</div>")
    const subtitle = html.indexOf(
      ">Unpaid balance on open Qverse-owned invoices</span>"
    )

    // After the by-month section, which is the foot of the second card.
    expect(title).toBeGreaterThan(html.indexOf(">By month</div>"))
    expect(subtitle).toBeGreaterThan(title)
  })

  it("puts the student, the fee and the balance on line 1", () => {
    const html = render(revenue({ outstanding: outstanding(THREE) }))

    expect(html).toContain(
      '<span style="flex:1;min-width:0">Adaeze Okafor · Tuition</span>'
    )
    expect(html).toContain(
      '<span style="flex:1;min-width:0">Bola Adeyemi · Hostel</span>'
    )
    // The balance is the second slot of the same line, in the mono face.
    expect(html).toContain(';font-weight:600;color:var(--txt)">₦120,000</span>')
    expect(html).toContain(';font-weight:600;color:var(--txt)">₦45,000</span>')
  })

  it("puts the school, the ref, the chip and the due date on line 2", () => {
    const html = render(revenue({ outstanding: outstanding(THREE) }))

    for (const fact of [
      ">UNILAG</span>",
      ">INV-2026-0441</span>",
      ">OVERDUE</span>",
      ">due 31 May 2026</span>",
    ]) {
      expect(html, fact).toContain(fact)
    }

    // The canvas's line 2 carries the SHORT name (`school: s.draft.short`,
    // :334), and the answer carries both.
    expect(html).not.toContain("University of Lagos")
    expect(html).not.toContain("Ahmadu Bello University")
  })

  /**
   * Two lines, not seven columns: line 1 is the flex row the amount sits in
   * and line 2 is the one below it, which is what `margin-top:3px` marks.
   * One row of the fixture is read whole.
   */
  it("gives every invoice exactly two lines", () => {
    const html = render(revenue({ outstanding: outstanding(THREE) }))
    const start = html.indexOf(">Adaeze Okafor · Tuition</span>")
    const end = html.indexOf(">Bola Adeyemi · Hostel</span>")
    const row = html.slice(start, end)

    expect(row.split("margin-top:3px").length - 1).toBe(1)
    expect(html.split("margin-top:3px").length - 1).toBe(THREE.length)
    // Line 2's last slot is pushed to the far end, as drawn (:150).
    expect(row).toContain("margin-left:auto")
  })
})

describe("§B4 · the three status chips", () => {
  it("relabels PARTIALLY_PAID as the ruling's PART-PAID", () => {
    const rows = outstandingRows(outstanding(THREE))

    expect(rows.map((row) => row.status)).toEqual([
      "OVERDUE",
      "PART-PAID",
      "PENDING",
    ])

    const html = render(revenue({ outstanding: outstanding(THREE) }))

    expect(html).toContain(">PART-PAID</span>")
    expect(html).not.toContain("PARTIALLY_PAID")
  })

  it("colours each chip as ruled, and no two the same", () => {
    const rows = outstandingRows(outstanding(THREE))
    const tones = rows.map((row) => row.statusTone)
    const grounds = rows.map((row) => row.statusBackground)

    expect(tones).toEqual(["var(--neg)", "var(--warn)", "var(--txt3)"])
    expect(grounds).toEqual(["var(--neg-bg)", "var(--warn-bg)", "var(--panel)"])
    expect(new Set(tones).size).toBe(3)
    expect(new Set(grounds).size).toBe(3)
  })

  it("renders those colours on the chips themselves", () => {
    const html = render(revenue({ outstanding: outstanding(THREE) }))

    expect(spanAround(html, "OVERDUE")).toContain("color:var(--neg)")
    expect(spanAround(html, "OVERDUE")).toContain("background:var(--neg-bg)")
    expect(spanAround(html, "PART-PAID")).toContain("color:var(--warn)")
    expect(spanAround(html, "PART-PAID")).toContain("background:var(--warn-bg)")
    expect(spanAround(html, "PENDING")).toContain("color:var(--txt3)")
    expect(spanAround(html, "PENDING")).toContain("background:var(--panel)")
  })
})

describe("§C2 · the truncation footer", () => {
  it("names both numbers when the read was capped", () => {
    const html = render(
      revenue({ outstanding: outstanding(THREE, { count: 412 }) })
    )

    expect(html).toContain(
      esc(
        "Showing the 3 most overdue of 412 open invoices · the CSV has all of them."
      )
    )
    expect(truncationFooter(outstanding(THREE, { count: 412 }))).toBe(
      "Showing the 3 most overdue of 412 open invoices · the CSV has all of them."
    )
  })

  it("says nothing when every open invoice is on the card", () => {
    expect(truncationFooter(outstanding(THREE))).toBe("")
    expect(render(revenue({ outstanding: outstanding(THREE) }))).not.toContain(
      "most overdue of"
    )
  })

  /**
   * `capped` is the tally's, and the tally knows the CSV's uncapped read is
   * not capped however far `count` runs ahead of the rows it was asked for.
   */
  it("says nothing on the uncapped read, however big the count", () => {
    expect(
      truncationFooter(outstanding(THREE, { count: 412, everyRow: true }))
    ).toBe("")
  })

  it("says nothing over an empty card", () => {
    const html = render(
      revenue({ outstanding: outstanding([], { count: 412 }) })
    )

    expect(truncationFooter(outstanding([], { count: 412 }))).toBe("")
    expect(html).not.toContain("most overdue of")
    expect(html).toContain(">Nothing outstanding.</div>")
  })
})

describe("§D2 · a payer with no name", () => {
  it("composes the sentence, because line 1 has one slot", () => {
    expect(
      payerName({
        studentName: null,
        matricNumber: "190403021",
        invoiceNumber: "INV-2026-0441",
      })
    ).toBe("Name not recorded · 190403021")
  })

  it("falls back to the invoice reference with no matric either", () => {
    expect(
      payerName({
        studentName: null,
        matricNumber: null,
        invoiceNumber: "INV-2026-0441",
      })
    ).toBe("Name not recorded · INV-2026-0441")
    // An empty string is as unrecorded as a null, in both slots.
    expect(
      payerName({
        studentName: "",
        matricNumber: "",
        invoiceNumber: "INV-2026-0441",
      })
    ).toBe("Name not recorded · INV-2026-0441")
  })

  it("leaves a payer who has a name alone", () => {
    expect(
      payerName({
        studentName: "Adaeze Okafor",
        matricNumber: "190403021",
        invoiceNumber: "INV-2026-0441",
      })
    ).toBe("Adaeze Okafor")
  })

  it("draws the composed form on the card, never the bare one", () => {
    const html = render(
      revenue({
        outstanding: outstanding([
          owed({ studentName: null }),
          owed({
            invoiceNumber: "INV-2026-0444",
            studentName: null,
            matricNumber: null,
            feeName: "Hostel",
          }),
        ]),
      })
    )

    expect(html).toContain(">Name not recorded · 190403021 · Tuition</span>")
    expect(html).toContain(">Name not recorded · INV-2026-0444 · Hostel</span>")
    expect(html).not.toContain(">Name not recorded ·  ·")
  })
})

describe("the outstanding card's own states", () => {
  it("reads the canvas's empty line when nothing is owed", () => {
    const html = render(revenue({ outstanding: outstanding([]) }))

    expect(html).toContain(">Outstanding to Qverse</div>")
    expect(html).toContain(">Nothing outstanding.</div>")
  })

  it("says nothing of the kind once an invoice is owed", () => {
    expect(render(revenue({ outstanding: outstanding(THREE) }))).not.toContain(
      "Nothing outstanding."
    )
  })

  /** §C1 on the balance: U+2212, the neg colour, and no background fill. */
  it("signs a negative balance", () => {
    const rows = outstandingRows(
      outstanding([owed({ outstandingMinor: -120_000_00 })])
    )

    expect(rows[0].amount).toBe("−₦120,000")
    expect(rows[0].amountTone).toBe("var(--neg)")
    expect(outstandingRows(outstanding(THREE))[0].amountTone).toBe("var(--txt)")

    const html = render(
      revenue({
        outstanding: outstanding([owed({ outstandingMinor: -120_000_00 })]),
      })
    )
    const cell = spanAround(html, "−₦120,000")

    expect(cell).toContain("color:var(--neg)")
    expect(cell).not.toContain("background")
  })

  /**
   * The canvas's due-date fallback chain ends at TODAY, which would print a
   * date the invoice does not have. An unreadable day draws no due text.
   */
  it("draws no due date when the invoice has none", () => {
    expect(dueLabel("2026-05-31")).toBe("due 31 May 2026")
    expect(dueLabel(null)).toBe("")
    expect(dueLabel("2026-02-30")).toBe("")

    const html = render(
      revenue({ outstanding: outstanding([owed({ dueDate: null })]) })
    )

    expect(html).toContain('<span style="margin-left:auto"></span>')
    expect(html).not.toContain("due 31 May 2026")
    // Not today's date either, which is where the canvas's chain ends.
    expect(html).not.toContain(`due ${fmtDayYear(todayWat())}`)
  })

  it("keeps the order the answer arrived in", () => {
    expect(outstandingRows(outstanding(THREE)).map((row) => row.ref)).toEqual([
      "INV-2026-0441",
      "INV-2026-0442",
      "INV-2026-0443",
    ])
  })
})

describe("§B3 · the period control", () => {
  /** The canvas's own five, keys and labels, in the drawn order (:363). */
  it("offers the five ruled options, in the drawn order", () => {
    expect(REVENUE_PERIODS.map(([, label]) => label)).toEqual([
      "This month",
      "Last month",
      "This session",
      "Last session",
      "Custom",
    ])
    expect(REVENUE_PERIODS.map(([key]) => key)).toEqual([
      "month",
      "last",
      "session",
      "lastsession",
      "custom",
    ])
  })

  it("defaults to This session, which is what the tab asks for", () => {
    expect(DEFAULT_PERIOD).toBe("session")
    expect(periodRange(DEFAULT_PERIOD, defaultCustomRange(NOW), NOW)).toEqual(
      sessionPeriod(NOW)
    )
  })

  /**
   * Every range is read off the Lagos day. 23:30 UTC on 30 September is
   * already October in Lagos, so a browser-clock reading would ask for the
   * month before the one an operator in Lagos is looking at.
   */
  it("reads this month and last month off the Lagos day", () => {
    const turn = new Date("2026-09-30T23:30:00Z")

    expect(thisMonth(turn)).toBe("2026-10")
    expect(periodRange("month", defaultCustomRange(turn), turn)).toEqual({
      from: "2026-10",
      to: "2026-10",
    })
    expect(periodRange("last", defaultCustomRange(turn), turn)).toEqual({
      from: "2026-09",
      to: "2026-09",
    })
  })

  it("rolls the year rather than asking for a thirteenth month", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12")
    expect(addMonths("2026-12", 1)).toBe("2027-01")
    expect(addMonths("2026-09", -12)).toBe("2025-09")
  })

  it("asks for a different span on Last month than on This session", () => {
    const session = periodRange("session", defaultCustomRange(NOW), NOW)
    const last = periodRange("last", defaultCustomRange(NOW), NOW)

    expect(session).toEqual({ from: "2026-09", to: "2027-08" })
    expect(last).toEqual({ from: "2026-09", to: "2026-09" })
    expect(last).not.toEqual(session)
  })

  /**
   * The session turns at SEPTEMBER and not at August: `sesY = M >= 8` on the
   * canvas's zero-based month (:336), which is month 9 counted from one.
   * The two instants below are an hour apart across that turn, and they are
   * the only pair that tells this boundary from one a month to either side
   * of it — every other date in this suite agrees with both.
   */
  it("turns the session at September, so August is still the one before", () => {
    // 23:30 WAT on 31 August.
    expect(sessionPeriod(new Date("2026-08-31T22:30:00Z"))).toEqual({
      from: "2025-09",
      to: "2026-08",
    })
    // 00:30 WAT on 1 September, an hour later.
    expect(sessionPeriod(new Date("2026-08-31T23:30:00Z"))).toEqual({
      from: "2026-09",
      to: "2027-08",
    })
    expect(lastSessionPeriod(new Date("2026-08-31T22:30:00Z"))).toEqual({
      from: "2024-09",
      to: "2025-08",
    })
  })

  it("puts last session a whole year behind this one", () => {
    expect(lastSessionPeriod(NOW)).toEqual({ from: "2025-09", to: "2026-08" })
    expect(periodRange("lastsession", defaultCustomRange(NOW), NOW)).toEqual({
      from: "2025-09",
      to: "2026-08",
    })
  })

  it("starts the two pickers on the session's September, through this month", () => {
    expect(defaultCustomRange(NOW)).toEqual({ from: "2026-09", to: "2026-10" })
  })

  /** `cMonths` counts both ends (:337), so a month to itself is one. */
  it("counts a span inclusively, at the bound and either side of it", () => {
    expect(monthSpan("2026-09", "2026-09")).toBe(1)
    expect(monthSpan("2025-01", "2026-12")).toBe(24)
    expect(monthSpan("2025-01", "2027-01")).toBe(25)
    expect(monthSpan("2026-09", "2026-08")).toBe(0)
  })

  it("refuses a span over twenty-four months, in §B3's words", () => {
    expect(customRangeError("2025-01", "2027-01")).toBe(
      "Choose 24 months or fewer — longer reports are too slow to read live."
    )
    expect(customRangeError("2025-01", "2026-12"), "24 is allowed").toBe("")
  })

  it("refuses a range given backwards, in the canvas's words", () => {
    expect(customRangeError("2026-09", "2026-08")).toBe(
      "The end month must be after the start month."
    )
  })

  /**
   * The canvas's `rng` (:339) falls back to the session on a refused custom
   * range, which is what makes the bound a client-side refusal: the request
   * the server would answer REVENUE_RANGE_TOO_LONG to is never sent.
   */
  it("asks for the session rather than the span it has just refused", () => {
    expect(
      periodRange("custom", { from: "2025-01", to: "2027-01" }, NOW)
    ).toEqual(sessionPeriod(NOW))
    expect(
      periodRange("custom", { from: "2025-01", to: "2026-12" }, NOW)
    ).toEqual({ from: "2025-01", to: "2026-12" })
  })
})

describe("§C4 · the retry states", () => {
  it("rewords and keeps the count while the retry is out", () => {
    expect(retryLabel(2)).toBe("Retry 2")
    expect(retryLabel(2, true)).toBe("Retrying 2…")
    expect(retryLabel(1, true)).toBe("Retrying 1…")
  })

  /**
   * B106 §D1 — and this suite pinned the OPPOSITE until it landed.
   *
   * B105 §C4 ruled "always date and time … anything older than an hour
   * reads 'Read {n} h ago'", which puts the clock on a fresh read and a
   * span on an old one. Lifted literally, with the oddity reported; §D1
   * answers "your reading is right; the ruling was backwards".
   */
  it("reads a fresh read as how long ago it was", () => {
    expect(readTime("2026-10-14T13:22:00Z", NOW)).toBe("read 8 min ago")
  })

  it("turns to a date and a time at the hour, and not a minute before", () => {
    // 59 minutes old, then 61, either side of the one boundary §D1 draws.
    expect(readTime("2026-10-14T12:31:00Z", NOW)).toBe("read 59 min ago")
    expect(readTime("2026-10-14T12:29:00Z", NOW)).toBe("read 14 Oct · 13:29")
    expect(readTime("2026-10-14T10:30:00Z", NOW)).toBe("read 14 Oct · 11:30")
    // Exactly an hour counts as the hour.
    expect(readTime("2026-10-14T12:30:00Z", NOW)).toBe("read 14 Oct · 13:30")
  })

  /**
   * §D1 gives "read 12 min ago" and says nothing about the first sixty
   * seconds. Rounding up invents no word that is not already in the
   * ruling, where "0 min ago" is not a thing anybody writes.
   */
  it("never says nothing happened zero minutes ago", () => {
    expect(readTime("2026-10-14T13:29:40Z", NOW)).toBe("read 1 min ago")
    expect(readTime("2026-10-14T13:30:00Z", NOW)).toBe("read 1 min ago")
  })

  /**
   * §D2 — " · " throughout and a lowercase "read". The comma and the
   * capital were §C4's, both flagged at the lift, and both are gone.
   */
  it("uses the house separator and no capital", () => {
    const absolute = readTime("2026-10-14T10:30:00Z", NOW)

    expect(absolute).toContain(" · ")
    expect(absolute).not.toContain(",")
    expect(absolute.startsWith("read ")).toBe(true)
    expect(readTime("2026-10-14T13:22:00Z", NOW).startsWith("read ")).toBe(true)
  })

  it("says nothing at all about a moment it cannot read", () => {
    expect(readTime("not a moment", NOW)).toBe("")
    expect(lastTried("not a moment")).toBe("")
  })

  it("reads a retried school's last try off that school's own clock", () => {
    expect(lastTried("2026-10-14T14:00:30Z")).toBe("last tried 15:00")
  })

  const RETRY_ESTATE = revenue({
    schools: [
      ok("unilag", "UNILAG"),
      down("abu", "ABU", OTHER_READ_AT),
      down("oau", "OAU", "2026-10-14T10:30:00Z"),
      unpriced("ui", "UI"),
    ],
  })

  it("reads both read-time forms on the same answer, school by school", () => {
    const rows = schoolRows(RETRY_ESTATE, undefined, NOW)
    const down = Object.fromEntries(rows.map((row) => [row.slug, row.down]))

    // ABU was read 25 minutes ago, OAU three hours ago: the two forms, on
    // two schools, in one render.
    expect(down.abu).toBe("Didn't respond · read 25 min ago")
    expect(down.oau).toBe("Didn't respond · read 14 Oct · 11:30")
  })

  it("says Retrying… on the rows the retry is about, and only those", () => {
    const rows = schoolRows(
      RETRY_ESTATE,
      { slugs: ["abu", "oau"], inFlight: true },
      NOW
    )
    const down = Object.fromEntries(rows.map((row) => [row.slug, row.down]))

    expect(down.abu).toBe("Retrying…")
    expect(down.oau).toBe("Retrying…")
    // A school that can't be calculated is never in a retry, so its sentence
    // is untouched by one.
    expect(down.ui).toBe(
      "Can't be calculated · a payment's gateway fee payer isn't recorded"
    )
    expect(down.unilag).toBe("")
  })

  it("words a school that failed again by the moment it was last tried", () => {
    const rows = schoolRows(
      RETRY_ESTATE,
      { slugs: ["abu", "oau"], inFlight: false },
      NOW
    )
    const down = Object.fromEntries(rows.map((row) => [row.slug, row.down]))

    expect(down.abu).toBe("Didn't respond · last tried 14:05")
    expect(down.oau).toBe("Didn't respond · last tried 11:30")
  })

  it("leaves a school nobody retried on its plain read time", () => {
    const rows = schoolRows(
      RETRY_ESTATE,
      { slugs: ["abu"], inFlight: false },
      NOW
    )
    const down = Object.fromEntries(rows.map((row) => [row.slug, row.down]))

    expect(down.abu).toBe("Didn't respond · last tried 14:05")
    expect(down.oau).toBe("Didn't respond · read 14 Oct · 11:30")
  })

  it("falls back to §A2's half-sentence when the moment is unreadable", () => {
    const rows = schoolRows(
      revenue({ schools: [ok("unilag", "UNILAG"), down("abu", "ABU", "")] }),
      undefined,
      NOW
    )

    expect(rows[0].down).toBe("Didn't respond")
  })
})

/**
 * S7.8a-1 — the statements half's month list (Settlements.dc.html:54-59,
 * :266, :275).
 *
 * The pure half: the row's two strings and the pill's colour. What a PRESS
 * does, and that the list is a list at all, is the mounted companion's.
 */
describe("§ the monthly statements list", () => {
  it("spells the month out, as the list does and the bars do not", () => {
    // The canvas has ONE month formatter, `ymL`, and slices it to three
    // letters for the by-month bars (:372). The list takes it whole (:275),
    // so these two helpers are a pair and must not be collapsed.
    expect(periodLabel("2026-10")).toBe("October 2026")
    expect(periodLabel("2026-01")).toBe("January 2026")
    expect(monthLabel("2026-10")).toBe("Oct 2026")
  })

  it("answers nothing for a period that is not one", () => {
    // `periods()` only ever emits YYYY-MM, so this is a guard rather than a
    // case — but an empty string is a blank row, and "NaN 2026" is a bug
    // somebody has to trace.
    expect(periodLabel("")).toBe("")
    expect(periodLabel("2026-13")).toBe("")
    expect(periodLabel("2026-00")).toBe("")
  })

  it("names the school the money is going to, in its short form", () => {
    expect(periodNet(124_000_000, "KASU")).toBe("₦1,240,000 to KASU")
  })

  it("carries a negative month's sign into the row", () => {
    // A month whose refunds exceeded its collections is drawn as what it is.
    // `naira` owns the sign; this only has to not strip it.
    expect(periodNet(-45_000_00, "KASU")).toBe("−₦45,000 to KASU")
    expect(periodNet(0, "KASU")).toBe("₦0 to KASU")
  })

  /**
   * THE SERVER COMPOSES THE WORDS AND THIS OWNS THE COLOUR.
   *
   * `statusLabel` is a reading of the net for three of the six states and
   * `RemittanceStatement::displayStatus` is its one definition, so nothing
   * here re-derives it. The canvas's `stStat` (:266) is only consulted for
   * which of three tones each state wears.
   */
  it("wears the canvas's tone for every state the server can compose", () => {
    const quiet = { color: "var(--txt3)", background: "var(--panel)" }
    const waiting = { color: "var(--warn)", background: "var(--warn-bg)" }
    const done = { color: "var(--accent)", background: "var(--accent-soft)" }

    expect(statusTone("DRAFT")).toEqual(quiet)
    expect(statusTone("CLOSED · NETS TO ZERO")).toEqual(quiet)
    expect(statusTone("CLOSED · NOTHING TO REMIT")).toEqual(quiet)
    expect(statusTone("BALANCE CARRIED FORWARD")).toEqual(waiting)
    expect(statusTone("ISSUED · TO PAY")).toEqual(waiting)
    expect(statusTone("REMITTED")).toEqual(done)
  })

  it("separates the two states that are waiting from the four that are not", () => {
    // The discriminating assertion: a map that returned one tone for
    // everything would satisfy every `toEqual` above if they all expected
    // the same object, so the three tones are asserted to be three.
    const tones = [
      "DRAFT",
      "CLOSED · NETS TO ZERO",
      "CLOSED · NOTHING TO REMIT",
      "BALANCE CARRIED FORWARD",
      "ISSUED · TO PAY",
      "REMITTED",
    ].map((label) => statusTone(label).color)

    expect(new Set(tones).size).toBe(3)
  })

  it("keeps VOID quiet rather than dressing it as something else", () => {
    // §5b lists VOID and the canvas has no branch for it — it deletes a
    // withdrawn statement from its own map. The server CAN compose it, and
    // the model argues a month's label is read from its standing statement
    // so it should never reach a row here. Mapped anyway, so the day it does
    // it is not coloured by a fallback that means something different.
    expect(statusTone("VOID")).toEqual({
      color: "var(--txt3)",
      background: "var(--panel)",
    })
  })

  it("does not turn the list amber for a state it has never seen", () => {
    expect(statusTone("SOMETHING THE SERVER ADDED LATER")).toEqual({
      color: "var(--txt3)",
      background: "var(--panel)",
    })
  })
})

/**
 * S7.8a-2 — the statement pane's head (Settlements.dc.html:79-86, :293-294).
 *
 * The pure half: the sub-line, the summary tiles and who may act. What the
 * pane RENDERS is the mounted companion's.
 */
describe("§ the statement pane's head", () => {
  const FIGURES = {
    grossMinor: 1_240_000_00,
    gatewayFeeMinor: 18_600_00,
    commissionMinor: 31_000_00,
    netMinor: 1_190_400_00,
    carriedMinor: 0,
  }

  describe("the month the carry came from", () => {
    it("names the calendar predecessor, across a year boundary", () => {
      expect(previousPeriod("2026-10")).toBe("2026-09")
      expect(previousPeriod("2026-01")).toBe("2025-12")
      expect(previousPeriod("2026-11")).toBe("2026-10")
    })

    it("answers nothing for a period that is not one", () => {
      expect(previousPeriod("")).toBe("")
      expect(previousPeriod("not-a-month")).toBe("")
    })
  })

  describe("the sub-line", () => {
    it("reads the account, the bearer and the commission", () => {
      expect(
        statementSubtitle(
          {
            remitTo: "Zenith · 1023456789",
            gatewayFeeBearer: "school",
            pinned: false,
          },
          "KASU"
        )
      ).toBe(
        "Remit to Zenith · 1023456789 · Gateway fee borne by KASU · commission set per fee"
      )
    })

    it("says the account is not chosen rather than leaving a gap", () => {
      expect(
        statementSubtitle(
          { remitTo: null, gatewayFeeBearer: "qverse", pinned: false },
          "KASU"
        )
      ).toBe(
        "Remit to — not chosen · Gateway fee borne by Qverse · commission set per fee"
      )

      // An empty string is the same absence as a null and must read the same.
      expect(
        statementSubtitle(
          { remitTo: "", gatewayFeeBearer: "qverse", pinned: false },
          "KASU"
        )
      ).toContain("Remit to — not chosen")
    })

    /**
     * R3, on the one field it does NOT apply to.
     *
     * `FeeGatewayFee::BEARER_SCHOOL` is the lowercase 'school'; `FeeOwnership`
     * is uppercase. One response carries both, so this assertion exists to
     * fail a blanket uppercase sweep over this file.
     */
    it("compares the bearer in the lowercase the server sends", () => {
      const asSchool = statementSubtitle(
        { remitTo: null, gatewayFeeBearer: "school", pinned: false },
        "KASU"
      )
      const asUpper = statementSubtitle(
        { remitTo: null, gatewayFeeBearer: "SCHOOL", pinned: false },
        "KASU"
      )

      expect(asSchool).toContain("borne by KASU")
      // Uppercase is not what the server sends, so it is not the school.
      expect(asUpper).toContain("borne by Qverse")
    })

    it("says the terms are fixed once the month is pinned", () => {
      expect(
        statementSubtitle(
          { remitTo: null, gatewayFeeBearer: "school", pinned: true },
          "KASU"
        )
      ).toMatch(/ · terms fixed at issue$/)

      expect(
        statementSubtitle(
          { remitTo: null, gatewayFeeBearer: "school", pinned: false },
          "KASU"
        )
      ).not.toContain("terms fixed at issue")
    })
  })

  describe("the summary tiles", () => {
    it("draws four when nothing was carried in", () => {
      const tiles = summaryTiles(FIGURES, "2026-10", "KASU")

      expect(tiles.map((t) => t.label)).toEqual([
        "Collected for KASU",
        "Gateway fees",
        "Qverse commission",
        "Payable to KASU",
      ])
    })

    it("puts the carry first, named by the month it came from", () => {
      const tiles = summaryTiles(
        { ...FIGURES, carriedMinor: -40_000_00 },
        "2026-10",
        "KASU"
      )

      expect(tiles[0]).toEqual({
        label: "Carried from September 2026",
        value: "−₦40,000",
        tone: "var(--warn)",
      })
      expect(tiles).toHaveLength(5)
    })

    it("reads the deductions as money leaving", () => {
      const tiles = summaryTiles(FIGURES, "2026-10", "KASU")

      expect(tiles[1]!.value).toBe("−₦18,600")
      expect(tiles[2]!.value).toBe("−₦31,000")
    })

    /**
     * THE MONTH THAT RAN BACKWARDS, which the drawn expression cannot say.
     *
     * The canvas writes `"−" + N(F.gw)`. `naira()` signs its own output, so
     * a prefix would print `−−₦18,600` — and the schema says `commissionMinor`
     * "follows gross: negative when the month ran backwards". On such a month
     * the gateway fee and the commission come BACK, and a tile reading
     * "−₦18,600" would be money going the wrong way.
     */
    it("turns the deductions round on a month whose refunds won", () => {
      const tiles = summaryTiles(
        {
          grossMinor: -90_000_00,
          gatewayFeeMinor: -1_350_00,
          commissionMinor: -2_250_00,
          netMinor: -86_400_00,
          carriedMinor: 0,
        },
        "2026-10",
        "KASU"
      )

      expect(tiles[0]!.value).toBe("−₦90,000")
      expect(tiles[1]!.value).toBe("₦1,350")
      expect(tiles[2]!.value).toBe("₦2,250")

      // And no double sign anywhere on the card.
      for (const tile of tiles) expect(tile.value).not.toContain("−−")
    })

    it("names the last tile for where the money is going", () => {
      const payable = summaryTiles(FIGURES, "2026-10", "KASU")
      expect(payable[3]).toEqual({
        label: "Payable to KASU",
        value: "₦1,190,400",
        tone: "var(--accent)",
      })

      const carried = summaryTiles(
        { ...FIGURES, netMinor: -12_000_00 },
        "2026-10",
        "KASU"
      )
      expect(carried[3]).toEqual({
        label: "Carried forward",
        value: "−₦12,000",
        tone: "var(--warn)",
      })
    })

    /**
     * A ₦0 month is CLOSED, not carried forward. The canvas branches on
     * `net <= 0` and production on `< 0` (RemittanceStatement:64-78); under
     * the canvas's reading a ₦0 month would say "Carried forward" and its
     * action button would be hidden for ever.
     */
    it("does not carry a month that nets to nothing", () => {
      const tiles = summaryTiles({ ...FIGURES, netMinor: 0 }, "2026-10", "KASU")

      expect(tiles[3]!.label).toBe("Payable to KASU")
      expect(tiles[3]!.tone).toBe("var(--accent)")
    })
  })

  describe("who may only look", () => {
    it("is a reader with neither act", () => {
      expect(viewOnly((p) => p === "settlements.read")).toBe(true)
    })

    it("is not somebody who may issue, or may remit", () => {
      expect(viewOnly((p) => p === "settlements.issue")).toBe(false)
      expect(viewOnly((p) => p === "settlements.remit")).toBe(false)
    })

    it("is not the owner", () => {
      expect(viewOnly(() => true)).toBe(false)
    })
  })
})

/**
 * S7.8a-3 — the line table's cells (Settlements.dc.html:89-92, :296-298).
 *
 * Every figure on a line is the server's, pinned at issue. What is tested
 * here is only how the row SAYS them.
 */
describe("§ a statement line", () => {
  const LINE = {
    paymentId: 11,
    paymentReference: "PAY-9001",
    invoiceNumber: "INV-2201",
    payerName: "A. Bello",
    matricNumber: "U/2026/001",
    feeName: "Tuition",
    settlementCategory: "TUITION",
    eventAt: "2026-10-04 09:12:00",
    late: null,
    revenueOwner: "SCHOOL",
    qverseSplitPct: null,
    invoiceAmountMinor: 120_000_00,
    paidMinor: 120_000_00,
    schoolShareMinor: 120_000_00,
    gatewayFeeMinor: 1_800_00,
    commissionBps: 250,
    commissionMinor: 3_000_00,
    netMinor: 115_200_00,
  }

  describe("who paid", () => {
    it("joins the name and the matric as the canvas does", () => {
      expect(payerLine("A. Bello", "U/2026/001")).toBe("A. Bello · U/2026/001")
    })

    it("borrows the estate's own sentence for a payment with no name", () => {
      // `PayerLabel::UNNAMED` is "Name not recorded" and is what the CSV
      // already writes. A second wording here would answer one question two
      // ways on two surfaces reading one row.
      expect(payerLine(null, "U/2026/001")).toBe(
        "Name not recorded · U/2026/001"
      )
      expect(payerLine("   ", "U/2026/001")).toBe(
        "Name not recorded · U/2026/001"
      )
    })

    it("still says something when there is neither", () => {
      expect(payerLine(null, null)).toBe("Name not recorded")
    })

    it("drops the separator rather than trailing it", () => {
      expect(payerLine("A. Bello", null)).toBe("A. Bello")
      expect(payerLine("A. Bello", "")).toBe("A. Bello")
    })
  })

  it("points the payment at the invoice it settled", () => {
    expect(paymentTrail("PAY-9001", "INV-2201")).toBe("PAY-9001 → INV-2201")
  })

  describe("the commission rate", () => {
    it("trims to the shortest exact form, as the server's own formatter does", () => {
      // `FeeCommission::asPercentage(250)` is "2.5%". The canvas's
      // `toFixed(2)` would say "2.50%", and the Fees & contract surface
      // shows the operator the server's spelling when they set the rate.
      expect(commissionRate(250)).toBe("2.5%")
      expect(commissionRate(255)).toBe("2.55%")
      expect(commissionRate(1000)).toBe("10%")
      expect(commissionRate(0)).toBe("0%")
    })
  })

  describe("the gateway cell", () => {
    it("reads the deduction", () => {
      expect(gatewayCell({ gatewayFeeMinor: 1_800_00 })).toBe("−₦1,800")
    })

    it("says so when the payer bore it, whatever the figure", () => {
      // Global Pay lets a payer carry the fee for ONE payment whatever the
      // school's terms say, so the flag wins over the number.
      expect(gatewayCell({ payerBoreCharge: true, gatewayFeeMinor: 0 })).toBe(
        "on payer"
      )
      expect(
        gatewayCell({ payerBoreCharge: true, gatewayFeeMinor: 1_800_00 })
      ).toBe("on payer")
    })

    it("draws a dash rather than ₦0", () => {
      expect(gatewayCell({ gatewayFeeMinor: 0 })).toBe("—")
      expect(gatewayCell({ payerBoreCharge: false, gatewayFeeMinor: 0 })).toBe(
        "—"
      )
    })
  })

  it("draws a dash for a line with no commission", () => {
    expect(commissionCell(0)).toBe("—")
    expect(commissionCell(3_000_00)).toBe("−₦3,000")
  })

  describe("the fee cell", () => {
    it("marks a reversal", () => {
      expect(feeCell({ feeName: "Tuition", refund: true })).toBe(
        "Refund · Tuition"
      )
      expect(feeCell({ feeName: "Tuition" })).toBe("Tuition")
    })

    it("says something when the fee has been deleted", () => {
      // `feeName` is nullable on the wire: a fee removed after its payment
      // was taken leaves the join with nothing to say, and the line still
      // has to render.
      expect(feeCell({ feeName: null })).toBe("Fee no longer on the schedule")
      expect(feeCell({ feeName: null, refund: true })).toBe(
        "Refund · Fee no longer on the schedule"
      )
    })
  })

  describe("the sub-line under the fee", () => {
    /**
     * R3, on the comparison it names.
     *
     * The canvas writes `l.i.owner === "split"`; the server serves 'SPLIT'.
     * A carried-across lowercase literal matches nothing and the sub-line
     * never appears — nothing throws and nothing logs, which is why this is
     * asserted in both casings.
     */
    it("explains a split share, and only for the server's own casing", () => {
      const split = { ...LINE, revenueOwner: "SPLIT", qverseSplitPct: 30 }

      expect(shareNote(split, "KASU")).toBe(
        "KASU's 70% share of a ₦120,000 payment"
      )

      // The canvas's literal, which the server never sends. The sub-line
      // does not appear at all — it does not appear WRONG, which is what
      // makes the mismatch invisible.
      expect(shareNote({ ...split, revenueOwner: "split" }, "KASU")).toBeNull()
    })

    /**
     * THE PERCENTAGE IS THE OTHER SIDE OF THE SERVER'S NUMBER.
     *
     * The canvas prints `schoolShare`, the SCHOOL's cut; the server emits
     * `qverseSplitPct`, QVERSE's. Printing the server's figure under the
     * canvas's label tells a school it keeps 30% of a fee it keeps 70% of.
     */
    it("turns Qverse's percentage into the school's", () => {
      expect(
        shareNote(
          { ...LINE, revenueOwner: "SPLIT", qverseSplitPct: 30 },
          "KASU"
        )
      ).toContain("70% share")

      expect(
        shareNote(
          { ...LINE, revenueOwner: "SPLIT", qverseSplitPct: 45 },
          "KASU"
        )
      ).toContain("55% share")
    })

    it("keeps the canvas's fallback when the server says no percentage", () => {
      expect(
        shareNote(
          { ...LINE, revenueOwner: "SPLIT", qverseSplitPct: null },
          "KASU"
        )
      ).toContain("70% share")
    })

    it("names the invoice a part payment belongs to", () => {
      expect(shareNote({ ...LINE, paidMinor: 40_000_00 }, "KASU")).toBe(
        "of a ₦120,000 invoice"
      )
    })

    it("says nothing for a whole payment of a whole fee", () => {
      expect(shareNote(LINE, "KASU")).toBeNull()
    })

    it("prefers the split explanation over the part one", () => {
      // A split fee paid in instalments satisfies both conditions; the
      // canvas tests the owner first because the share is the thing the
      // figure needs explaining by.
      expect(
        shareNote(
          {
            ...LINE,
            revenueOwner: "SPLIT",
            qverseSplitPct: 30,
            paidMinor: 40_000_00,
          },
          "KASU"
        )
      ).toContain("share")
    })
  })
})

/**
 * S7.8a-4 — the acts a month is waiting for (Settlements.dc.html:101-108,
 * :317).
 */
describe("§ the statement's acts", () => {
  const DRAFT = {
    pinned: false,
    remittedAt: null,
    figures: { netMinor: 1_190_400_00 },
  }

  describe("which act the month is waiting for", () => {
    it("is the issue while nothing is pinned", () => {
      expect(primaryAct(DRAFT, true)).toBe("issue")
      expect(ACT_LABELS.issue).toBe("Issue statement")
    })

    it("is the transfer once it is issued and owing", () => {
      expect(primaryAct({ ...DRAFT, pinned: true }, true)).toBe("remit")
      expect(ACT_LABELS.remit).toBe("Mark remitted")
    })

    it("is nothing once the transfer is recorded", () => {
      expect(
        primaryAct(
          { ...DRAFT, pinned: true, remittedAt: "2026-11-04 10:00:00" },
          true
        )
      ).toBeNull()
    })

    /**
     * A ₦0 or negative month closes on issue — `markRemitted` refuses it in
     * terms — so a "Mark remitted" button on it is a dead end. The canvas
     * reaches the same place through `rec.net <= 0`.
     */
    it("is nothing on an issued month that owes nothing", () => {
      expect(
        primaryAct({ ...DRAFT, pinned: true, figures: { netMinor: 0 } }, true)
      ).toBeNull()

      expect(
        primaryAct(
          { ...DRAFT, pinned: true, figures: { netMinor: -5_000_00 } },
          true
        )
      ).toBeNull()
    })

    it("is still the issue on a DRAFT that nets to nothing", () => {
      // Nothing is pinned yet, so there is no closed reading to make — the
      // figure moves until the month is issued.
      expect(primaryAct({ ...DRAFT, figures: { netMinor: 0 } }, true)).toBe(
        "issue"
      )
    })

    it("is nothing at all for somebody who may only look", () => {
      expect(primaryAct(DRAFT, false)).toBeNull()
      expect(primaryAct({ ...DRAFT, pinned: true }, false)).toBeNull()
    })
  })

  describe("the CSV's name", () => {
    it("is the reference, as the server names it", () => {
      expect(statementCsvName("RS-KASU-202610")).toBe("RS-KASU-202610.csv")
    })

    it("falls back the way the server falls back", () => {
      // `StatementCsv::filenameFor(null)` is "statement.csv" — a draft has
      // no reference and the file still needs a name.
      expect(statementCsvName(null)).toBe("statement.csv")
    })
  })
})

/**
 * S7.8a-4b — withdrawing a statement, and the history it leaves
 * (Settlements.dc.html:99-100, :107).
 */
describe("§ withdrawing a statement", () => {
  const ENTRY = {
    ref: "RS-KASU-202610",
    reason: "wrong account selected",
    by: "K. Okafor",
    at: "2026-11-04 10:00:00",
    to: "bursary@kasu.edu.ng",
  }

  describe("the history line", () => {
    it("reads the whole sentence when every part is there", () => {
      expect(withdrawalLine(ENTRY)).toBe(
        "RS-KASU-202610 VOID · 4 Nov 2026 by K. Okafor — wrong account selected · withdrawal emailed to bursary@kasu.edu.ng"
      )
    })

    /**
     * These rows are old by definition and the columns behind them were
     * added at different times, so a row from before one of them should
     * read SHORT rather than read broken.
     */
    it("drops a part it does not have rather than leaving a gap", () => {
      expect(withdrawalLine({ ...ENTRY, to: null })).toBe(
        "RS-KASU-202610 VOID · 4 Nov 2026 by K. Okafor — wrong account selected"
      )

      expect(withdrawalLine({ ...ENTRY, reason: null, to: null })).toBe(
        "RS-KASU-202610 VOID · 4 Nov 2026 by K. Okafor"
      )

      expect(
        withdrawalLine({ ...ENTRY, by: null, reason: null, to: null })
      ).toBe("RS-KASU-202610 VOID · 4 Nov 2026")

      expect(
        withdrawalLine({
          ref: null,
          reason: null,
          by: null,
          at: null,
          to: null,
        })
      ).toBe("VOID")
    })

    it("leaves no dangling separator whatever is missing", () => {
      for (const entry of [
        { ...ENTRY, to: null },
        { ...ENTRY, by: null },
        { ...ENTRY, at: null },
        { ...ENTRY, reason: "   " },
      ]) {
        const line = withdrawalLine(entry)

        expect(line).not.toContain(" ·  · ")
        expect(line.trim().endsWith("·")).toBe(false)
        expect(line.trim().endsWith("—")).toBe(false)
      }
    })

    /** B106 §A2 — this is the ONLY place the word appears. */
    it("is where VOID lives", () => {
      expect(withdrawalLine(ENTRY)).toContain("VOID")
    })
  })

  describe("whether the month can be withdrawn at all", () => {
    const ISSUED = { pinned: true, remittedAt: null }

    it("can, once it is issued and not yet remitted", () => {
      expect(canWithdraw(ISSUED, true)).toBe(true)
    })

    it("cannot once the transfer is recorded", () => {
      // The money has gone. B100 §5e allows it on ISSUED alone.
      expect(
        canWithdraw({ ...ISSUED, remittedAt: "2026-11-04 10:00:00" }, true)
      ).toBe(false)
    })

    it("cannot before it is issued", () => {
      expect(canWithdraw({ pinned: false, remittedAt: null }, true)).toBe(false)
    })

    it("cannot by somebody who may only look", () => {
      expect(canWithdraw(ISSUED, false)).toBe(false)
    })
  })
})

describe("§ recording a refund · B100.3 §1", () => {
  const LINE = {
    payerName: "Ada Okafor",
    feeName: "Tuition",
    paymentReference: "PAY-77120",
    paidMinor: 120_000_00,
  }

  describe("the 100x boundary", () => {
    /**
     * THE WHOLE SLICE TURNS ON THIS. The drawn box is naira, the field is
     * `amountMinor` in kobo, and the server validates only
     * `integer|min:1` — so an unconverted figure is ACCEPTED and refunds a
     * hundredth of what was typed.
     */
    it("multiplies the typed naira into kobo", () => {
      expect(koboFromNaira("5000")).toBe(500_000)
      expect(koboFromNaira("1")).toBe(100)
      expect(koboFromNaira("120000")).toBe(12_000_000)
    })

    it("answers zero for nothing typed, which the guard then refuses", () => {
      expect(koboFromNaira("")).toBe(0)
      expect(koboFromNaira("abc")).toBe(0)
    })

    /** The box strips everything but digits, so "₦1,250.50" is 125050. */
    it("converts only what the box would have kept", () => {
      expect(refundDigits("₦1,250.50")).toBe("125050")
      expect(koboFromNaira("₦1,250.50")).toBe(12_505_000)
    })

    /**
     * AND IT IS THE EXACT INVERSE OF `naira()`. Asserted as a round trip
     * rather than against the literal 100, so that a currency whose minor
     * unit is not a hundredth cannot make the two disagree silently.
     */
    it("round-trips against the formatter it is the inverse of", () => {
      expect(naira(koboFromNaira("84000"))).toBe("₦84,000")
      expect(koboFromNaira(refundPrefill(84_000_00))).toBe(84_000_00)
    })
  })

  describe("what the box opens holding", () => {
    /**
     * THE SCHOOL'S SHARE, NOT THE PAYMENT — two DIFFERENT figures, which
     * is the only reason this assertion means anything. On an unsplit
     * line they are equal and reading either field would pass.
     */
    it("prefills the school's share and not what was received", () => {
      expect(refundPrefill(84_000_00)).toBe("84000")
      expect(refundPrefill(84_000_00)).not.toBe(refundPrefill(120_000_00))
    })

    it("names the payment, the fee and what was received", () => {
      expect(refundSubject(LINE, "KASU")).toBe(
        "Ada Okafor · Tuition · PAY-77120 · KASU received ₦120,000"
      )
    })

    /** A deleted fee and an unnamed payer both still render a line. */
    it("still composes a subject with the two nullable halves missing", () => {
      expect(
        refundSubject({ ...LINE, payerName: null, feeName: null }, "KASU")
      ).toBe(
        "Unknown payer · Fee no longer on the schedule · PAY-77120 · KASU received ₦120,000"
      )
    })
  })

  describe("the two refusals the client can know", () => {
    it("asks for an amount before it asks the server", () => {
      expect(refundGuard("", 120_000_00)).toBe("Enter the amount refunded.")
      expect(refundGuard("0", 120_000_00)).toBe("Enter the amount refunded.")
    })

    it("refuses more than was received, in the drawn sentence", () => {
      expect(refundGuard("130000", 120_000_00)).toBe(
        "A refund can't be more than was received for this payment (₦120,000)."
      )
    })

    /**
     * THE CEILING IS THE PAYMENT, NOT THE SHARE — so the band between
     * them passes. A client capped at ₦84,000 would stop ₦100,000, which
     * the server accepts; the statement then prices it down to the
     * pinned share, which is the server's own documented behaviour and
     * not this surface's to pre-empt.
     */
    it("lets the band between the share and the payment through", () => {
      expect(refundGuard("100000", 120_000_00)).toBe("")
      expect(refundGuard("120000", 120_000_00)).toBe("")
    })
  })

  describe("who is offered the control", () => {
    const remit = (p: string) => p === "settlements.remit"
    const issue = (p: string) => p === "settlements.issue"

    it("offers it to a remit holder on a payment line", () => {
      expect(canRecordRefund({}, remit)).toBe(true)
    })

    /**
     * NOT TO AN ISSUE-ONLY OPERATOR, though `viewOnly()` would let them
     * through — B101 §F1 gates this button on `.remit` alone, and the
     * route 403s anyone else.
     */
    it("withholds it from an issue-only operator, unlike viewOnly", () => {
      expect(canRecordRefund({}, issue)).toBe(false)
      expect(viewOnly(issue)).toBe(false)
    })

    it("never offers it on the refund line itself", () => {
      expect(canRecordRefund({ refund: true }, remit)).toBe(false)
    })
  })
})
