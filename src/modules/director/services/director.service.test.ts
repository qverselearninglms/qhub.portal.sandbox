import { isValidElement, type ReactElement } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The director's monthly revenue chart reads GET
 * /fees/reports/collections-trend (ReportController::collectionsTrend,
 * FeeReportAccessTest), which answers in integer minor units — kobo — while
 * the chart draws naira. Passed through as sent, every bar would stand 100
 * times too tall. `expected` is null while nothing measures a monthly target,
 * and an unmeasured figure is never drawn as 0 — nor as an empty legend entry
 * or a target in the title, which is why the chart is drawn here too.
 *
 * The KPI row reads GET /fees/reports/summary (ReportController::summary),
 * which names what was invoiced `totalInvoiced`. Read under any other name,
 * "Total Expected" fell back to the unpaid invoices alone while "Total
 * Collected" counted every invoice, and the collection rate passed 100%.
 */
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import { RevenueBarChart } from "@/modules/director/components/charts/DirectorCharts"

import { directorService } from "./director.service"

const AUTH = { access_token: true }

const TREND = "/fees/reports/collections-trend"

const NOTHING_INVOICED = () =>
  Promise.resolve({
    data: { invoiceCount: 0, totalInvoiced: "0.00", totalCollected: "0.00" },
  })

/** Answers the fee reports the financial tab reads, each as given. */
function answer(
  trend: () => Promise<unknown>,
  summary: () => Promise<unknown> = NOTHING_INVOICED,
  outstanding: () => Promise<unknown> = () => Promise.resolve({ data: [] })
) {
  get.mockImplementation((url: string) => {
    if (url === TREND) return trend()
    if (url === "/fees/reports/summary") return summary()
    if (url === "/fees/reports/outstanding") return outstanding()
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

/**
 * Two invoices, ₦5,000 and ₦3,000: the first paid, the second not
 * (FeeReportAccessTest's fixture). Outstanding lists the unpaid one only.
 */
const TWO_INVOICES = () =>
  Promise.resolve({
    data: {
      invoiceCount: 2,
      totalInvoiced: "8000.00",
      totalCollected: "5000.00",
    },
  })
const ONE_UNPAID = () =>
  Promise.resolve({
    data: [
      {
        feeTypeId: 1,
        feeTypeName: "Tuition",
        totalInvoiced: "3000.00",
        totalPaid: "0.00",
        totalOutstanding: "3000.00",
        studentCount: 1,
      },
    ],
  })
const NO_TREND = () => Promise.resolve({ data: [] })

describe("directorService.fetchFinancialSummary — the totals", () => {
  beforeEach(() => {
    get.mockReset()
  })

  it("expects what the summary says was invoiced", async () => {
    answer(NO_TREND, TWO_INVOICES, ONE_UNPAID)

    const summary = await directorService.fetchFinancialSummary()

    expect({
      totalExpected: summary.totalExpected,
      totalCollected: summary.totalCollected,
      totalOutstanding: summary.totalOutstanding,
      collectionRate: summary.collectionRate,
    }).toEqual({
      totalExpected: 8_000,
      totalCollected: 5_000,
      totalOutstanding: 3_000,
      collectionRate: 62.5,
    })
  })

  it("falls back to the outstanding report when the summary cannot be read", async () => {
    answer(NO_TREND, () => Promise.reject(new Error("503")), ONE_UNPAID)

    const summary = await directorService.fetchFinancialSummary()

    expect([summary.totalExpected, summary.totalCollected]).toEqual([3_000, 0])
  })
})

describe("directorService.fetchFinancialSummary — the collections trend", () => {
  // A braced body: beforeEach treats a returned function as its teardown.
  beforeEach(() => {
    get.mockReset()
  })

  it("asks for the last twelve months", async () => {
    answer(() => Promise.resolve({ data: [] }))

    await directorService.fetchFinancialSummary()

    expect(get).toHaveBeenCalledWith(TREND, { ...AUTH, params: { months: 12 } })
  })

  it("draws the kobo it is sent as naira", async () => {
    answer(() =>
      Promise.resolve({
        data: [
          { month: "2026-08", collected: 0, expected: null, currency: "NGN" },
          {
            month: "2026-09",
            collected: 1_250_000_050,
            expected: null,
            currency: "NGN",
          },
        ],
      })
    )

    const { monthlyTrend } = await directorService.fetchFinancialSummary()

    expect(monthlyTrend.map((row) => [row.month, row.collected])).toEqual([
      ["2026-08", 0],
      ["2026-09", 12_500_000.5],
    ])
  })

  it("keeps an unmeasured expected figure null, never 0", async () => {
    answer(() =>
      Promise.resolve({
        data: [
          {
            month: "2026-09",
            collected: 500_000,
            expected: null,
            currency: "NGN",
          },
        ],
      })
    )

    const { monthlyTrend } = await directorService.fetchFinancialSummary()

    expect(monthlyTrend).toEqual([
      { month: "2026-09", collected: 5_000, expected: null },
    ])
  })

  it("draws a measured expected figure in naira too", async () => {
    answer(() =>
      Promise.resolve({
        data: [
          {
            month: "2026-09",
            collected: 500_000,
            expected: 800_000,
            currency: "NGN",
          },
        ],
      })
    )

    const { monthlyTrend } = await directorService.fetchFinancialSummary()

    expect(monthlyTrend).toEqual([
      { month: "2026-09", collected: 5_000, expected: 8_000 },
    ])
  })

  it("draws an empty chart when the trend cannot be read", async () => {
    answer(() => Promise.reject(new Error("503")))

    const { monthlyTrend } = await directorService.fetchFinancialSummary()

    expect(monthlyTrend).toEqual([])
  })
})

/**
 * RevenueBarChart holds no hooks, so calling it returns the element tree the
 * browser renders — which is where recharts reads the bars, and the legend
 * from the bars it was given. The suite is node-only, and a server render
 * would draw none of this anyway: ResponsiveContainer measures 0×0 off the
 * browser. So the tree is walked instead.
 */
type TrendRow = Parameters<typeof RevenueBarChart>[0]["data"][number]

function elementsOf(node: unknown): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elementsOf)
  if (!isValidElement(node)) return []
  const element = node as ReactElement<{ children?: unknown }>
  return [
    element as ReactElement<Record<string, unknown>>,
    ...elementsOf(element.props.children),
  ]
}

/** The series the chart draws, in order — one legend entry each. */
function drawnSeries(data: TrendRow[]): string[] {
  return elementsOf(RevenueBarChart({ data }))
    .filter(
      (el) =>
        typeof el.props.dataKey === "string" &&
        typeof el.props.name === "string"
    )
    .map((el) => el.props.name as string)
}

function cardTitle(data: TrendRow[]): unknown {
  return elementsOf(RevenueBarChart({ data })).find(
    (el) => el.props.className === "chart-title"
  )?.props.children
}

describe("RevenueBarChart — what it promises", () => {
  beforeEach(() => {
    get.mockReset()
  })

  it("withholds Expected, legend entry and title, while no month measures a target", () => {
    const unmeasured: TrendRow[] = [
      { month: "2026-08", collected: 4_000, expected: null },
      { month: "2026-09", collected: 5_000, expected: null },
    ]

    expect(drawnSeries(unmeasured)).toEqual(["Collected"])
    expect(cardTitle(unmeasured)).toBe("Monthly Revenue")
  })

  it("promises nothing on an empty chart either", () => {
    expect(drawnSeries([])).toEqual(["Collected"])
    expect(cardTitle([])).toBe("Monthly Revenue")
  })

  it("draws Expected, and names the target, once one month measures it", () => {
    const measured: TrendRow[] = [
      { month: "2026-08", collected: 4_000, expected: null },
      { month: "2026-09", collected: 5_000, expected: 8_000 },
    ]

    expect(drawnSeries(measured)).toEqual(["Expected", "Collected"])
    expect(cardTitle(measured)).toBe("Monthly Revenue vs Target")
  })

  it("draws no Expected entry for the all-null trend the API sends today", async () => {
    answer(() =>
      Promise.resolve({
        data: [
          {
            month: "2026-08",
            collected: 400_000,
            expected: null,
            currency: "NGN",
          },
          {
            month: "2026-09",
            collected: 500_000,
            expected: null,
            currency: "NGN",
          },
        ],
      })
    )

    const { monthlyTrend } = await directorService.fetchFinancialSummary()

    expect(drawnSeries(monthlyTrend)).toEqual(["Collected"])
    expect(cardTitle(monthlyTrend)).toBe("Monthly Revenue")
  })
})

/**
 * THE FIGURES NOBODY COUNTED — GET /users/stats.
 *
 * The route has never been registered: it is absent from all 1008 the API
 * prints, and `git log -S'users/stats' -- routes/` is empty. It was proposed
 * and never built. Inside `Promise.allSettled` the rejection was invisible, so
 * the institution-wide breakdowns fell to their defaults on every load of
 * /director/scholars — which, unlike this file's other retired calls, is a
 * page a director can actually open.
 *
 * The gender default is the one that lied. `{ male: 0, female: 0 }` is a
 * measurement, and the page drew it as one. It already carried the right
 * fallback (`?? "—"`) and could never reach it: a non-null object makes
 * `.male.toLocaleString()` return the string "0", and "0" is not nullish.
 * Same rule as the revenue chart's "keeps an unmeasured expected figure null,
 * never 0" above — an uncounted figure is null, and the page says so.
 */
describe("directorService.fetchStatisticalReport — the uncounted figures", () => {
  /** Every URL the report asks for, in order. */
  let asked: string[] = []

  beforeEach(() => {
    get.mockReset()
    asked = []
    get.mockImplementation((url: string) => {
      asked.push(url)
      if (url === "/users/students" || url === "/users/lecturers") {
        return Promise.resolve({
          data: [],
          meta: { total: 0, page: 1, limit: 50 },
        })
      }
      return Promise.reject(new Error(`unexpected GET ${url}`))
    })
  })

  it("keeps an uncounted gender split null, never { male: 0, female: 0 }", async () => {
    const report = await directorService.fetchStatisticalReport()

    // Not toBeFalsy: `{ male: 0, female: 0 }` is truthy, and an assertion
    // that passed for it would pass for the defect.
    expect(report.studentsByGender).toBeNull()
  })

  it("stops asking for the route that was never built", async () => {
    await directorService.fetchStatisticalReport()

    expect(asked).not.toContain("/users/stats")
    // Exact, so a reinstated third call fails here rather than being absorbed
    // by allSettled the way the original was.
    expect(asked).toEqual(["/users/students", "/users/lecturers"])
  })

  it("still answers the halves that ARE real", async () => {
    // The point of allSettled here: retiring the unbuilt call must not blank
    // the roll beside it.
    const report = await directorService.fetchStatisticalReport()

    expect(report.students).toEqual([])
    expect(report.tutors).toEqual([])
    expect(report.totalStudents).toBe(0)
    expect(report.totalTutors).toBe(0)
    expect(report.studentsByLevel).toEqual([])
    expect(report.tutorsByDesignation).toEqual([])
  })
})
