import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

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
const { answer, readError, allowed, asked } = vi.hoisted(() => ({
  answer: { current: undefined as unknown },
  readError: { current: null as unknown },
  allowed: { current: true },
  asked: { current: null as unknown },
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: [] as string[],
    can: (permission: string) =>
      allowed.current && permission === "settlements.read",
  }),
}))

vi.mock(
  "@/modules/platform-settlements/hooks/use-platform-settlements",
  () => ({
    useEstateRevenue: (query: unknown, enabled: boolean) => {
      asked.current = { query, enabled }

      return { data: answer.current, error: readError.current }
    },
  })
)

vi.mock("@/modules/tickets/hooks/use-tickets", () => ({
  useTicketQueue: () => ({ data: { meta: { total: 0 } } }),
}))

import { DrawerMenu } from "@/modules/institutions/drawer/DrawerMenu"
import {
  SettlementsTab,
  allMissingSentence,
  excludesPrefix,
  incompleteLink,
  incompleteSentence,
  moneyTone,
  naira,
  retryLabel,
  sessionPeriod,
  unreachableSentence,
} from "@/modules/institutions/drawer/SettlementsTab"
import type {
  EstateRevenue,
  EstateRevenueSchool,
  IncompleteRevenueSchool,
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

function ok(
  slug: string,
  shortName: string,
  qverseRevenueMinor = 1_000_00
): EstateRevenueSchool {
  return {
    slug,
    name: `University of ${shortName}`,
    shortName,
    status: "ok",
    qverseRevenueMinor,
    owedToSchoolMinor: 500_00,
    remittedMinor: 250_00,
  }
}

function down(slug: string, shortName: string): UnreachableRevenueSchool {
  return {
    slug,
    name: `University of ${shortName}`,
    shortName,
    status: "unreachable",
    qverseRevenueMinor: null,
    owedToSchoolMinor: null,
    remittedMinor: null,
  }
}

function unpriced(slug: string, shortName: string): IncompleteRevenueSchool {
  return {
    slug,
    name: `University of ${shortName}`,
    shortName,
    status: "incomplete",
    qverseRevenueMinor: null,
    owedToSchoolMinor: null,
    remittedMinor: null,
  }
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
    outstanding: {
      totalMinor: 820_000_00,
      count: 37,
      rows: [],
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
    expect(html).toContain(">\u20a6820,000</div>")
    expect(html).toContain(">\u20a6900,000</div>")
    expect(html).toContain(">\u20a675,000</div>")
  })

  it("carries the drawn sub-lines, §D4's included", () => {
    const html = render(revenue())

    for (const sub of [
      "Before \u20a661,500 gateway fees on Qverse's own and split-share payments",
      "not yet remitted",
      "37 unpaid invoices",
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

  it("leaves a positive figure in the body colour", () => {
    const html = render(revenue())

    expect(html).not.toContain("var(--neg)")
    expect(html).toContain("color:var(--txt)")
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
