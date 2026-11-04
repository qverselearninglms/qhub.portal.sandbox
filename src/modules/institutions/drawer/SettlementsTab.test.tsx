// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { ApiClientError } from "@/lib/clients/apiClient"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SETTLEMENTS_PANE_PURPOSE } from "@/modules/platform-settlements/signpost"

/**
 * The Settlements tab MOUNTED, for the two things a static render cannot
 * reach: §B3's period control, whose whole subject is what changes when an
 * operator picks another option, and §C4's retry, whose whole subject is
 * what a press does to the read already on screen.
 *
 * SettlementsTab.test.ts holds the pure half — the ranges, the refusals, the
 * sentences and the rows §C4 words. This one presses the buttons.
 *
 * The hook is mocked rather than the transport, so the two reads can be told
 * apart by their query: the estate read carries no `schools`, and B102 §4's
 * narrowed retry carries the slugs that did not respond.
 */
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  statements: vi.fn(),
  statement: vi.fn(),
  issue: vi.fn(),
  remit: vi.fn(),
  csv: vi.fn(),
  withdraw: vi.fn(),
  document: vi.fn(),
  refund: vi.fn(),
  /**
   * What this operator holds. `settlements.read` alone by default, which is
   * the reader the view-only banner is for and what every test written
   * before the act bar existed assumes. A test that needs an operator who
   * can ACT widens it and puts it back.
   */
  grants: { current: ["settlements.read"] as string[] },
}))

/** A mutation as the act bar uses it: `.mutate(vars, { onSuccess, onError })`. */
function actMock(fn: ReturnType<typeof vi.fn>, isPending = false) {
  return { mutate: fn, isPending }
}

/*
 * THE TERMS CARD IS STUBBED, NOT EXERCISED, because this file's subject is the
 * tab — its strip, its month list, its statement pane — and the card has its
 * own ten-case suite next door. It also makes its own react-query reads, and
 * this file mocks the DOMAIN hooks rather than react-query, so the real card
 * finds no QueryClient and takes every case here down with it.
 *
 * STUBBED TO A MARKER RATHER THAN TO NULL, and asserted below. A mock that
 * rendered nothing would let the card be unwired from the tab entirely without
 * one test noticing — which is the failure mocking a child usually introduces.
 */
vi.mock("@/modules/institutions/drawer/SettlementTermsCard", async () => {
  // React is pulled INSIDE the factory: `vi.mock` is hoisted above the imports,
  // so a `createElement` from the file's own import list is not in scope yet.
  const { createElement } = await import("react")

  return {
    SettlementTermsCard: ({ schoolShortName }: { schoolShortName: string }) =>
      createElement("div", { "data-testid": "terms-card" }, schoolShortName),
  }
})

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: mocks.grants.current,
    can: (permission: string) => mocks.grants.current.includes(permission),
  }),
}))

vi.mock(
  "@/modules/platform-settlements/hooks/use-platform-settlements",
  () => ({
    useEstateRevenue: (query: unknown, enabled: boolean) =>
      mocks.read(query, enabled),
    useTenantStatements: (tenantId: number) => mocks.statements(tenantId),
    useTenantStatement: (tenantId: number, period: string) =>
      mocks.statement(tenantId, period),
    useIssueStatement: () => mocks.issue(),
    useRecordRemittance: () => mocks.remit(),
    useStatementCsv: () => mocks.csv(),
    useWithdrawStatement: () => mocks.withdraw(),
    useStatementDocument: () => mocks.document(),
    useRecordStatementRefund: () => mocks.refund(),
  })
)

import {
  SettlementsTab,
  addMonths,
  periodName,
  thisMonth,
} from "@/modules/institutions/drawer/SettlementsTab"
import type {
  EstateRevenue,
  EstateRevenueSchool,
} from "@/modules/platform-settlements/types"

type Query = { from: string; to: string; schools?: string[] }

const READ_AT = "2026-10-14T13:22:00Z"

function ok(
  slug: string,
  shortName: string,
  qverseRevenueMinor: number,
  readAt: string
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
  readAt: string
): EstateRevenueSchool {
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

/**
 * The estate as it comes back, with the months the caller asked for echoed —
 * which is what lets the subtitle be read against the option just picked.
 */
function estate(
  from: string,
  to: string,
  schools: EstateRevenueSchool[]
): EstateRevenue {
  return {
    from,
    to,
    complete: schools.every((school) => school.status === "ok"),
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
      totalMinor: 185_000_00,
      count: 3,
      rows: [],
      everyRow: false,
    },
    unreachable: schools
      .filter((school) => school.status === "unreachable")
      .map((school) => school.slug),
    incomplete: [],
  }
}

/** UNILAG answered; ABU and OAU did not, each with a read time of its own. */
const HELD_SCHOOLS = [
  ok("unilag", "UNILAG", 1_000_00, READ_AT),
  down("abu", "ABU", "2026-10-14T13:05:00Z"),
  down("oau", "OAU", "2026-10-14T13:06:00Z"),
]

/** What the estate read answers, and what the narrowed retry answers. */
const state = {
  narrowed: undefined as EstateRevenue | undefined,
  inFlight: false,
  refetched: 0,
}

/** Every call the tab made, in order, across every render of the mount. */
const calls: Array<{ query: Query; enabled: boolean }> = []

/**
 * The last estate read, and the last narrowed retry, as the tab asked them.
 *
 * Told apart by whether `schools` is THERE at all, not by whether it is
 * empty: the disabled retry carries `schools: []`, which is still the retry.
 */
const lastEstate = () =>
  calls.filter((c) => c.query.schools === undefined).at(-1)!
const lastRetry = () =>
  calls.filter((c) => c.query.schools !== undefined).at(-1)

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })

  return host
}

const buttons = () => Array.from(host.querySelectorAll("button"))

const button = (text: string) =>
  buttons().find((b) => b.textContent?.trim() === text) ?? null

const press = async (el: Element | null) => {
  await act(async () => {
    el?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

const months = () =>
  Array.from(host.querySelectorAll<HTMLInputElement>('input[type="month"]'))

/**
 * React's own value tracker would swallow a plain assignment, so the value
 * goes in through HTMLInputElement's prototype setter — what a keystroke
 * does (the sign-in suite's `typeInto` says the same).
 */
const typeInto = async (el: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )!.set!

  await act(async () => {
    setter.call(el, value)
    el.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

/**
 * The by-school row for a school, as its whole text — the OUTERMOST element
 * whose text begins with the name, which is the row rather than the name
 * cell inside it.
 */
const schoolRow = (name: string) =>
  Array.from(host.querySelectorAll<HTMLElement>("div")).find((el) =>
    el.textContent?.startsWith(name)
  )?.textContent ?? ""

/** The by-source card's subtitle, which is where §B3's period is named. */
const subtitle = () =>
  Array.from(host.querySelectorAll<HTMLElement>("div")).find((el) =>
    el.textContent?.startsWith("All schools · ")
  )?.textContent ?? ""

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  calls.length = 0
  state.narrowed = undefined
  state.inFlight = false
  state.refetched = 0

  mocks.read.mockImplementation((query: Query, enabled: boolean) => {
    calls.push({ query, enabled })

    if (query.schools !== undefined && query.schools.length > 0) {
      return {
        data: state.narrowed,
        error: null,
        isFetching: state.inFlight,
        refetch: () => {
          state.refetched += 1
        },
      }
    }

    return {
      data: estate(query.from, query.to, HELD_SCHOOLS),
      error: null,
    }
  })
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
})

describe("§B3 · picking a period", () => {
  it("draws the five options and starts on This session", async () => {
    await mount(<SettlementsTab />)

    for (const label of [
      "This month",
      "Last month",
      "This session",
      "Last session",
      "Custom",
    ]) {
      expect(button(label), label).not.toBeNull()
    }

    // The selected option is the one drawn on the card with the nav shadow
    // and the heavier weight (`pers`, Settlements.dc.html:363); every other
    // one is transparent.
    expect(button("This session")?.getAttribute("style")).toContain(
      "background: var(--card)"
    )
    expect(button("This session")?.getAttribute("style")).toContain(
      "font-weight: 600"
    )
    expect(button("Last month")?.getAttribute("style")).toContain(
      "background: transparent"
    )
  })

  it("asks for the session by default, and names it in the subtitle", async () => {
    await mount(<SettlementsTab />)

    const session = lastEstate().query

    expect(session.from.endsWith("-09")).toBe(true)
    expect(
      Number(session.to.slice(0, 4)) - Number(session.from.slice(0, 4))
    ).toBe(1)
    expect(session.to.endsWith("-08")).toBe(true)
    expect(host.textContent).toContain(
      "All schools · 1 Sep " +
        session.from.slice(0, 4) +
        " – 31 Aug " +
        session.to.slice(0, 4) +
        " · collected, by payment date"
    )
  })

  it("changes the read, and the subtitle, when Last month is picked", async () => {
    await mount(<SettlementsTab />)

    const before = lastEstate().query
    const named = subtitle()

    await press(button("Last month"))

    const after = lastEstate().query

    expect(after).not.toEqual(before)
    // One month, both ends the same, and no `schools` — the estate read is
    // never narrowed by picking a period.
    expect(after.from).toBe(after.to)
    expect(after.schools).toBeUndefined()
    expect(after.from).toBe(addMonths(thisMonth(), -1))

    expect(subtitle()).not.toBe(named)
    expect(subtitle()).toBe(
      `All schools · ${periodName(after.from, after.to)} · collected, by payment date`
    )
    // Selection moved with it.
    expect(button("Last month")?.getAttribute("style")).toContain(
      "background: var(--card)"
    )
  })

  it("shows two month pickers only on Custom", async () => {
    await mount(<SettlementsTab />)

    expect(months()).toHaveLength(0)

    await press(button("Custom"))

    expect(months()).toHaveLength(2)
    expect(months()[0].value.endsWith("-09")).toBe(true)
  })

  it("refuses a span over twenty-four months, and does not ask for it", async () => {
    await mount(<SettlementsTab />)

    const session = lastEstate().query

    await press(button("Custom"))

    // The pickers open on the session's September through this month, and
    // that is a good range, so it is asked for.
    expect(lastEstate().query).toEqual({
      from: session.from,
      to: thisMonth(),
    })

    await typeInto(months()[0], "2025-01")
    await typeInto(months()[1], "2027-01")

    expect(host.textContent).toContain(
      "Choose 24 months or fewer — longer reports are too slow to read live."
    )
    // The refused span is never sent: the control falls back to the session
    // (`rng`, :339), so REVENUE_RANGE_TOO_LONG cannot come back here.
    expect(lastEstate().query).toEqual(session)

    // One month in, and the same range is good again.
    await typeInto(months()[1], "2026-12")

    expect(host.textContent).not.toContain("Choose 24 months or fewer")
    expect(lastEstate().query).toEqual({ from: "2025-01", to: "2026-12" })
  })
})

describe("§C4 · retrying the schools that did not respond", () => {
  it("fires a narrowed read for exactly the silent slugs", async () => {
    await mount(<SettlementsTab />)

    // Drawn but disabled, and carrying no slug, until the press.
    expect(lastRetry()?.enabled, "nothing is asked before the press").toBe(
      false
    )
    expect(lastRetry()?.query.schools).toEqual([])

    await press(button("Retry 2"))

    expect(lastRetry()?.query.schools).toEqual(["abu", "oau"])
    expect(lastRetry()?.query.from).toBe(lastEstate().query.from)
    expect(lastRetry()?.enabled).toBe(true)
  })

  it("rewords and disables the button, and the rows, while it is out", async () => {
    state.inFlight = true

    await mount(<SettlementsTab />)
    await press(button("Retry 2"))

    const retrying = button("Retrying 2…")

    expect(retrying).not.toBeNull()
    expect(retrying?.disabled).toBe(true)
    expect(button("Retry 2")).toBeNull()
    expect(schoolRow("University of ABU")).toContain("Retrying…")
    expect(schoolRow("University of OAU")).toContain("Retrying…")

    /*
     * B106 §D3 — cursor default while it is out.
     *
     * The canvas changes only the TONE (`retryTone`, :370) and leaves the
     * pointer, which reads as a control that will answer a press it is
     * going to swallow. This was flagged at the lift and untested, so a
     * mutation putting the pointer back SURVIVED — the gap the ruling has
     * now closed and this assertion keeps closed.
     */
    expect(retrying?.style.cursor).toBe("default")
    expect(retrying?.style.color).toBe("var(--txt4)")
  })

  it("merges the answer in: one school back, one still silent", async () => {
    state.narrowed = estate("2026-09", "2027-08", [
      ok("abu", "ABU", 310_000_00, "2026-10-14T14:00:00Z"),
      down("oau", "OAU", "2026-10-14T14:00:30Z"),
    ])

    await mount(<SettlementsTab />)
    await press(button("Retry 2"))

    // The strip re-counts from the merged state (§C4, "Partial").
    expect(host.textContent).toContain("1 school didn't respond")
    expect(button("Retry 1")).not.toBeNull()

    // ABU came back and carries its own figures.
    expect(schoolRow("University of ABU")).toContain("₦310,000")

    // OAU failed again: still listed, worded by the moment it was tried.
    expect(schoolRow("University of OAU")).toContain(
      "Didn't respond · last tried 15:00"
    )

    // UNILAG was never re-read, so it keeps its row and its read time —
    // 14:22, not the retry's 15:00.
    expect(schoolRow("University of UNILAG")).toContain("₦1,000")
    expect(host.textContent).not.toContain("last tried 14:22")
  })

  /**
   * The narrowed read's `totals` were computed over the two retried schools
   * alone. If the merge took them, the headline would quietly become a
   * two-school subtotal under a card that says "All schools".
   */
  it("leaves the estate's own figures standing, not the retry's subtotal", async () => {
    state.narrowed = {
      ...estate("2026-09", "2027-08", [
        ok("abu", "ABU", 310_000_00, "2026-10-14T14:00:00Z"),
        down("oau", "OAU", "2026-10-14T14:00:30Z"),
      ]),
      totals: {
        qverseRevenueMinor: 310_000_00,
        owedToSchoolMinor: 90_000_00,
        remittedMinor: 25_000_00,
        discountsGivenMinor: 0,
      },
    }

    await mount(<SettlementsTab />)
    await press(button("Retry 2"))

    // The estate's own four figures, not the two-school subtotal beside
    // them: ₦310,000 is ABU's by-school row and belongs there, ₦90,000 is
    // the narrowed read's "owed" and belongs nowhere on this surface.
    expect(host.textContent).toContain("₦4,200,000")
    expect(host.textContent).toContain("₦1,150,000")
    expect(host.textContent).not.toContain("₦90,000")
  })

  it("asks again rather than redrawing the cached silence", async () => {
    state.narrowed = estate("2026-09", "2027-08", [
      down("abu", "ABU", "2026-10-14T14:00:00Z"),
      down("oau", "OAU", "2026-10-14T14:00:30Z"),
    ])

    await mount(<SettlementsTab />)
    await press(button("Retry 2"))

    expect(state.refetched).toBe(0)

    // Both failed again, so the slugs — and the query key — are unchanged.
    await press(button("Retry 2"))

    expect(state.refetched).toBe(1)
  })

  it("drops the retry when the period changes under it", async () => {
    await mount(<SettlementsTab />)
    await press(button("Retry 2"))

    expect(lastRetry()?.query.schools).toEqual(["abu", "oau"])

    await press(button("Last month"))

    // The narrowed read is disabled again, and carries no slugs: a retry of
    // one period's silent schools must not narrow another period's read.
    expect(calls.at(-1)?.query.schools).toEqual([])
    expect(calls.at(-1)?.enabled).toBe(false)
  })
})

/**
 * S7.8a-1 MOUNTED — the tab strip and the month list.
 *
 * Three things a static render cannot reach: that the strip is there at all
 * when a school is in hand and absent when one is not, that pressing a tab
 * swaps the half on screen, and that pressing a month selects it.
 *
 * SettlementsTab.test.ts holds the pure half — the two row strings and the
 * pill's tone.
 */
describe("§ the settlements tab strip and month list", () => {
  type Summary = {
    period: string
    status: string
    statusLabel: string
    carriedForward: boolean
    netMinor: number
    reference: string | null
    issuedAt: string | null
  }

  function month(
    period: string,
    statusLabel: string,
    netMinor: number
  ): Summary {
    return {
      period,
      status: statusLabel === "REMITTED" ? "REMITTED" : "DRAFT",
      statusLabel,
      carriedForward: false,
      netMinor,
      reference: null,
      issuedAt: null,
    }
  }

  /*
   * THE THREE ROWS DIFFER IN EVERY DIMENSION THE CODE READS — period, label
   * and net — because a fixture of three identical months cannot tell a
   * selector that picks the first from one that picks the right one.
   */
  const MONTHS: Summary[] = [
    month("2026-10", "DRAFT", 124_000_00),
    month("2026-09", "ISSUED · TO PAY", 98_500_00),
    month("2026-08", "REMITTED", 77_250_00),
  ]

  function statementsAnswer(
    over: Partial<{
      data: Summary[] | undefined
      isPending: boolean
      error: unknown
    }> = {}
  ) {
    return {
      data: MONTHS,
      isPending: false,
      error: null,
      ...over,
    }
  }

  beforeEach(() => {
    mocks.statements.mockReturnValue(statementsAnswer())
    mocks.statement.mockReturnValue({
      data: undefined,
      isPending: true,
      error: null,
    })
    mocks.issue.mockReturnValue(actMock(vi.fn()))
    mocks.remit.mockReturnValue(actMock(vi.fn()))
    mocks.csv.mockReturnValue(actMock(vi.fn()))
    mocks.withdraw.mockReturnValue(actMock(vi.fn()))
    mocks.document.mockReturnValue(actMock(vi.fn()))
  })

  function text(): string {
    return host.textContent ?? ""
  }

  function tabButtons(): HTMLButtonElement[] {
    return Array.from(host.querySelectorAll("button")).filter((b) =>
      [
        "Remittance statements",
        "Qverse revenue",
        "Waivers, codes & late fees",
      ].includes(b.textContent?.trim() ?? "")
    )
  }

  it("shows no strip, and the estate view, when no school is in hand", async () => {
    // The console route at /platform/settlements renders exactly this. It is
    // not a degraded drawer: the estate read takes no tenant in its path.
    mocks.read.mockReturnValue({ data: undefined, isPending: true })

    await mount(<SettlementsTab />)

    expect(tabButtons()).toHaveLength(0)
    expect(mocks.statements).not.toHaveBeenCalled()
  })

  it("opens on the statements half when a school is in hand", async () => {
    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    expect(tabButtons().map((b) => b.textContent)).toEqual([
      "Remittance statements",
      "Qverse revenue",
      "Waivers, codes & late fees",
    ])
    expect(text()).toContain("Monthly statements")
    expect(mocks.statements).toHaveBeenCalledWith(7)
  })

  /**
   * THE TERMS CARD IS ACTUALLY WIRED, which is the half a stub would otherwise
   * hide: mocking a child to a marker and never looking for the marker lets the
   * child be unmounted entirely without a single case going red.
   *
   * It carries the SHORT name, because every sentence the card draws about a
   * school — "No settlement account for {short}", "{short}'s settlement account
   * isn't verified yet" — is written with the short one.
   *
   * AND IT IS ON THE STATEMENTS HALF ONLY. The terms belong beside the month
   * list; the estate revenue view crosses every school and has no single
   * school's terms to show.
   */
  it("stands the settlement terms card beside the month list", async () => {
    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    const card = host.querySelector('[data-testid="terms-card"]')

    expect(card).not.toBeNull()
    expect(card?.textContent).toBe("KASU")
  })

  /**
   * THE WHITE SCREEN THIS TAB SHIPPED WITH, pinned as a rendered sentence.
   *
   * The service was typed as returning a bare array while the endpoint answers
   * `{ months: [...] }`, and `apiClient.get<T>` asserts rather than parses — so
   * `data` arrived as an OBJECT. `data.length` was `undefined`, the
   * `length === 0` guard passed because `0 === undefined` is false, and
   * `months[0]!.period` threw "Cannot read properties of undefined (reading
   * 'period')". A non-null assertion is what let it compile.
   *
   * The service is fixed; this pins the component's own half, which is the
   * part that decides whether the next shape change is a sentence or a crash.
   * Asserted as "renders the empty note AND does not throw", because a test
   * that only checked for the note would pass against a component that threw
   * before reaching it.
   */
  it("says there are no months rather than crashing on a non-array answer", async () => {
    mocks.statements.mockReturnValue(
      // Exactly what the endpoint sends, which is what the client used to pass
      // through untouched.
      statementsAnswer({ data: { months: MONTHS } as unknown as Summary[] })
    )

    await expect(
      mount(<SettlementsTab tenantId={7} shortName="KASU" />)
    ).resolves.not.toThrow()

    expect(text()).toContain("No months to show yet.")
  })

  it("says the same for an answer that is not a collection at all", async () => {
    mocks.statements.mockReturnValue(statementsAnswer({ data: undefined }))

    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    expect(text()).toContain("No months to show yet.")
  })

  it("lists every month in the order the server sent them", async () => {
    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    const rows = Array.from(host.querySelectorAll("button")).filter((b) =>
      (b.textContent ?? "").includes(" to KASU")
    )

    expect(rows.map((r) => r.textContent)).toEqual([
      "October 2026₦124,000 to KASUDRAFT",
      "September 2026₦98,500 to KASUISSUED · TO PAY",
      "August 2026₦77,250 to KASUREMITTED",
    ])
  })

  it("selects the newest month until one is picked, then the picked one", async () => {
    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    const rows = Array.from(host.querySelectorAll("button")).filter((b) =>
      (b.textContent ?? "").includes(" to KASU")
    )

    expect(rows[0]!.getAttribute("aria-current")).toBe("true")
    expect(rows[1]!.getAttribute("aria-current")).toBeNull()

    await act(async () => {
      rows[1]!.click()
    })

    const after = Array.from(host.querySelectorAll("button")).filter((b) =>
      (b.textContent ?? "").includes(" to KASU")
    )

    expect(after[0]!.getAttribute("aria-current")).toBeNull()
    expect(after[1]!.getAttribute("aria-current")).toBe("true")
  })

  it("swaps to the estate view when Qverse revenue is pressed", async () => {
    mocks.read.mockReturnValue({ data: undefined, isPending: true })

    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    expect(text()).toContain("Monthly statements")

    await act(async () => {
      tabButtons()[1]!.click()
    })

    expect(text()).not.toContain("Monthly statements")
    // The estate read only runs once the half that needs it is on screen.
    expect(mocks.read).toHaveBeenCalled()
  })

  it("does not run the estate read while the statements half is on screen", async () => {
    // The reason RevenueView is its own component rather than a branch: its
    // hooks are revenue's, and a conditional around the JSX alone would read
    // the whole estate to render one school's month list.
    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    expect(mocks.read).not.toHaveBeenCalled()
  })

  it("says the server's words when the months cannot be read", async () => {
    mocks.statements.mockReturnValue(
      statementsAnswer({
        data: undefined,
        error: new ApiClientError("Server error (500)", undefined, 500, {}),
      })
    )

    await mount(<SettlementsTab tenantId={7} shortName="KASU" />)

    expect(text()).not.toContain("Monthly statements")
    expect(text()).toContain("Something went wrong on our side")
  })
})

/**
 * S7.8a-2 MOUNTED — the statement pane's head (:79-86).
 *
 * SettlementsTab.test.ts holds the pure half: the sub-line, the tiles and
 * who may act. This presses nothing; it checks what is on screen for a month
 * that is issued, a month that is not, and an operator who may only look.
 */
describe("§ the statement pane", () => {
  const FIGURES = {
    grossMinor: 1_240_000_00,
    gatewayFeeMinor: 18_600_00,
    commissionMinor: 31_000_00,
    netMinor: 1_190_400_00,
    carriedMinor: 0,
  }

  function statement(over: Record<string, unknown> = {}) {
    return {
      period: "2026-10",
      status: "ISSUED",
      statusLabel: "ISSUED · TO PAY",
      reference: "RS-KASU-202610",
      carriedForward: false,
      closedWithNothingToRemit: false,
      closedNettingToZero: false,
      pinned: true,
      auditSentence: null,
      gatewayFeeBearer: "school",
      remitTo: "Zenith · 1023456789",
      payableTo: null,
      shortName: "KASU",
      figures: FIGURES,
      lines: [],
      directPaid: [],
      issuedAt: "2026-11-01 09:00:00",
      issuedByName: "A. Rivera",
      remittedAt: null,
      remittedReference: null,
      withdrawn: [],
      ...over,
    }
  }

  beforeEach(() => {
    mocks.statements.mockReturnValue({
      data: [
        {
          period: "2026-10",
          status: "ISSUED",
          statusLabel: "ISSUED · TO PAY",
          carriedForward: false,
          netMinor: 1_190_400_00,
          reference: "RS-KASU-202610",
          issuedAt: "2026-11-01 09:00:00",
        },
      ],
      isPending: false,
      error: null,
    })
    mocks.statement.mockReturnValue({
      data: statement(),
      isPending: false,
      error: null,
    })
    mocks.issue.mockReturnValue(actMock(vi.fn()))
    mocks.remit.mockReturnValue(actMock(vi.fn()))
    mocks.csv.mockReturnValue(actMock(vi.fn()))
    mocks.withdraw.mockReturnValue(actMock(vi.fn()))
    mocks.document.mockReturnValue(actMock(vi.fn()))
  })

  async function open() {
    await mount(
      <SettlementsTab
        tenantId={7}
        shortName="KASU"
        schoolName="Kaduna State University"
      />
    )
  }

  it("reads the month it was asked for, not the first it could find", async () => {
    await open()

    expect(mocks.statement).toHaveBeenCalledWith(7, "2026-10")
  })

  it("carries the reference, the month and the school's full name", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("Remittance statement · RS-KASU-202610")
    // The TITLE takes the full name; the month rows take the short one.
    expect(text).toContain("October 2026 · Kaduna State University")
    expect(text).toContain("ISSUED · TO PAY")
  })

  /**
   * A DRAFT HAS NO REFERENCE AND NONE IS INVENTED, and B106 §B2 adds what
   * it should say instead.
   *
   * The canvas composes one client-side out of the NORMALISED short name;
   * `referenceFor` on the server is the one definition and a second would
   * disagree the first time a short name had a space in it. §B2 keeps that
   * — the next reference comes from the issue preview and belongs in the
   * confirmation — and rules the header "Remittance statement · draft",
   * because the bare words read as a reference that had failed to load.
   */
  it("says the month is a draft when it has no reference yet", async () => {
    mocks.statement.mockReturnValue({
      data: statement({
        reference: null,
        status: "DRAFT",
        statusLabel: "DRAFT",
        pinned: false,
      }),
      isPending: false,
      error: null,
    })

    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("Remittance statement · draft")
    // Still no invented reference — the suffix is a word, not a number.
    expect(text).not.toContain("RS-KASU")
    expect(text).not.toMatch(/Remittance statement · RS/)
  })

  it("stands the four tiles with their figures", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("Collected for KASU")
    expect(text).toContain("₦1,240,000")
    expect(text).toContain("Gateway fees")
    expect(text).toContain("−₦18,600")
    expect(text).toContain("Qverse commission")
    expect(text).toContain("−₦31,000")
    expect(text).toContain("Payable to KASU")
  })

  it("adds the carry tile, named by its month, when there is one", async () => {
    mocks.statement.mockReturnValue({
      data: statement({ figures: { ...FIGURES, carriedMinor: -40_000_00 } }),
      isPending: false,
      error: null,
    })

    await open()

    expect(host.textContent).toContain("Carried from September 2026")
  })

  it("shows the view-only banner to a reader and to nobody else", async () => {
    // The module-level mock grants `settlements.read` alone, which is
    // exactly the reader the banner is for.
    await open()

    expect(host.textContent).toContain(
      "View only — your role can't make changes here"
    )
  })

  it("says the server's words when the month cannot be read", async () => {
    mocks.statement.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new ApiClientError("Server error (500)", undefined, 500, {}),
    })

    await open()

    const text = host.textContent ?? ""

    // The list is still there; it is the pane that could not answer.
    expect(text).toContain("Monthly statements")
    expect(text).toContain("Something went wrong on our side")
    expect(text).not.toContain("Collected for KASU")
  })

  it("follows the month that was picked", async () => {
    mocks.statements.mockReturnValue({
      data: [
        {
          period: "2026-10",
          status: "DRAFT",
          statusLabel: "DRAFT",
          carriedForward: false,
          netMinor: 1_190_400_00,
          reference: null,
          issuedAt: null,
        },
        {
          period: "2026-09",
          status: "REMITTED",
          statusLabel: "REMITTED",
          carriedForward: false,
          netMinor: 880_000_00,
          reference: "RS-KASU-202609",
          issuedAt: "2026-10-01 09:00:00",
        },
      ],
      isPending: false,
      error: null,
    })

    await open()

    expect(mocks.statement).toHaveBeenLastCalledWith(7, "2026-10")

    const rows = Array.from(host.querySelectorAll("button")).filter((b) =>
      (b.textContent ?? "").includes(" to KASU")
    )

    await act(async () => {
      rows[1]!.click()
    })

    expect(mocks.statement).toHaveBeenLastCalledWith(7, "2026-09")
  })
})

/**
 * S7.8a-3 MOUNTED — the line table (:88-92).
 *
 * The pure half is in SettlementsTab.test.ts. This checks the table is a
 * table: seven headers in the drawn order, one row per payment, the
 * sub-lines where they belong, and the empty state.
 */
describe("§ the statement's lines", () => {
  function line(over: Record<string, unknown> = {}) {
    return {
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
      ...over,
    }
  }

  function withLines(lines: Record<string, unknown>[]) {
    mocks.statements.mockReturnValue({
      data: [
        {
          period: "2026-10",
          status: "ISSUED",
          statusLabel: "ISSUED · TO PAY",
          carriedForward: false,
          netMinor: 115_200_00,
          reference: "RS-KASU-202610",
          issuedAt: "2026-11-01 09:00:00",
        },
      ],
      isPending: false,
      error: null,
    })
    mocks.statement.mockReturnValue({
      data: {
        period: "2026-10",
        status: "ISSUED",
        statusLabel: "ISSUED · TO PAY",
        reference: "RS-KASU-202610",
        carriedForward: false,
        closedWithNothingToRemit: false,
        closedNettingToZero: false,
        pinned: true,
        auditSentence: null,
        gatewayFeeBearer: "school",
        remitTo: "Zenith · 1023456789",
        payableTo: null,
        shortName: "KASU",
        figures: {
          grossMinor: 120_000_00,
          gatewayFeeMinor: 1_800_00,
          commissionMinor: 3_000_00,
          netMinor: 115_200_00,
          carriedMinor: 0,
        },
        lines,
        directPaid: [],
        issuedAt: "2026-11-01 09:00:00",
        issuedByName: "A. Rivera",
        remittedAt: null,
        remittedReference: null,
        withdrawn: [],
      },
      isPending: false,
      error: null,
    })
  }

  async function open() {
    await mount(
      <SettlementsTab
        tenantId={7}
        shortName="KASU"
        schoolName="Kaduna State University"
      />
    )
  }

  it("stands the seven drawn headers, in the drawn order", async () => {
    withLines([line()])
    await open()

    const text = host.textContent ?? ""
    const headers = [
      "STUDENT · PAYMENT",
      "FEE · CATEGORY",
      "PAYMENT",
      "GATEWAY",
      "RATE",
      "COMM.",
      "TO SCHOOL",
    ]

    let at = -1
    for (const header of headers) {
      const next = text.indexOf(header, at + 1)
      expect(next, `${header} is missing or out of order`).toBeGreaterThan(at)
      at = next
    }
  })

  it("draws one row per payment, with its figures", async () => {
    withLines([line()])
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("A. Bello · U/2026/001")
    expect(text).toContain("PAY-9001 → INV-2201")
    expect(text).toContain("Tuition")
    expect(text).toContain("TUITION")
    expect(text).toContain("−₦1,800")
    expect(text).toContain("2.5%")
    expect(text).toContain("−₦3,000")
    expect(text).toContain("₦115,200")
  })

  /**
   * THE PAYMENT COLUMN IS THE SCHOOL'S SHARE, NOT THE WHOLE PAYMENT.
   *
   * On a split fee the two are different numbers, and on every other line
   * they are the same — which is why a fixture where they agree cannot tell
   * the right column from the wrong one. A mutation swapping them survived
   * until this case existed.
   */
  it("shows what the school got, not what the student paid", async () => {
    withLines([
      line({
        revenueOwner: "SPLIT",
        qverseSplitPct: 30,
        paidMinor: 120_000_00,
        schoolShareMinor: 84_000_00,
        netMinor: 79_200_00,
      }),
    ])
    await open()

    const text = host.textContent ?? ""

    // The school's 70%, in the PAYMENT column.
    expect(text).toContain("₦84,000")
    // And the whole payment only where the sub-line explains the share.
    expect(text).toContain("KASU's 70% share of a ₦120,000 payment")
  })

  it("says the month collected nothing rather than drawing an empty table", async () => {
    withLines([])
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("No school fees were collected in this month.")
    // The headers stay: the table is empty, not absent.
    expect(text).toContain("STUDENT · PAYMENT")
  })

  it("renders the server's late sentence verbatim", async () => {
    // Three readings share this field and the server composes all three.
    // Re-wording any of them here would be a second author on one sentence.
    withLines([
      line({
        late: "Late · paid 4 Nov 2026, after October 2026 was issued",
      }),
    ])
    await open()

    expect(host.textContent).toContain(
      "Late · paid 4 Nov 2026, after October 2026 was issued"
    )
  })

  it("explains a split line's share under its fee", async () => {
    withLines([line({ revenueOwner: "SPLIT", qverseSplitPct: 30 })])
    await open()

    expect(host.textContent).toContain("KASU's 70% share of a ₦120,000 payment")
  })

  it("names the invoice behind a part payment", async () => {
    withLines([line({ paidMinor: 40_000_00, schoolShareMinor: 40_000_00 })])
    await open()

    expect(host.textContent).toContain("of a ₦120,000 invoice")
  })

  it("keeps a refund and its payment apart", async () => {
    /*
     * A refund is the reversal OF a payment and carries the same
     * `paymentId`, so the row key is composite. That key is NOT covered by
     * this test and nothing else covers it either: React renders both rows
     * under a duplicate key and, in this setup, does not even warn — so
     * every assertion available here passes with the key right and with it
     * wrong. A mutation collapsing it to `key={line.paymentId}` survives,
     * knowingly, rather than being dressed in a check that proves nothing.
     *
     * What IS asserted is that both rows reach the screen and that the
     * reversal is marked as one.
     */
    withLines([line(), line({ refund: true, netMinor: -115_200_00 })])
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("Refund · Tuition")
    expect(text).toContain("−₦115,200")
  })

  it("carries the whole explanation of the arrangement", async () => {
    withLines([line()])
    await open()

    expect(host.textContent).toContain(
      "Each line is one payment, on the statement for the month it was accepted"
    )
    expect(host.textContent).toContain(
      "Qverse-owned fees, like the access fee, never appear on a school's statement."
    )
  })
})

/**
 * S7.8a-4 MOUNTED — issue, remit and the CSV (:98, :101-108).
 *
 * The pure half is in SettlementsTab.test.ts: which act a month is waiting
 * for, and what the file is called. This presses the buttons.
 */
describe("§ issuing, remitting and downloading", () => {
  const FIGURES = {
    grossMinor: 1_240_000_00,
    gatewayFeeMinor: 18_600_00,
    commissionMinor: 31_000_00,
    netMinor: 1_190_400_00,
    carriedMinor: 0,
  }

  function month(over: Record<string, unknown> = {}) {
    return {
      period: "2026-10",
      status: "DRAFT",
      statusLabel: "DRAFT",
      reference: null,
      carriedForward: false,
      closedWithNothingToRemit: false,
      closedNettingToZero: false,
      pinned: false,
      auditSentence: null,
      gatewayFeeBearer: "school",
      remitTo: "Zenith · 1023456789",
      payableTo: null,
      shortName: "KASU",
      figures: FIGURES,
      lines: [],
      directPaid: [],
      issuedAt: null,
      issuedByName: null,
      remittedAt: null,
      remittedReference: null,
      withdrawn: [],
      ...over,
    }
  }

  /**
   * A SPLIT-REVENUE LINE, deliberately, because the whole refund panel
   * turns on the two money figures DISAGREEING.
   *
   * `paidMinor` ₦120,000 is what the student paid and what the server caps
   * a refund at; `schoolShareMinor` ₦84,000 is the school's 70% and what
   * the drawn box opens holding. On an unsplit line those are the same
   * number and every assertion below would pass whichever field the code
   * read — which is exactly the fixture that proves nothing.
   */
  const SPLIT_LINE = {
    paymentId: 9001,
    paymentReference: "PAY-77120",
    invoiceNumber: "INV-77120",
    payerName: "Ada Okafor",
    matricNumber: "KASU/2026/00001",
    feeName: "Tuition",
    settlementCategory: "TUITION",
    eventAt: "2026-10-11T09:12:00+01:00",
    late: null,
    invoiceAmountMinor: 120_000_00,
    paidMinor: 120_000_00,
    schoolShareMinor: 84_000_00,
    gatewayFeeMinor: 1_800_00,
    revenueOwner: "SPLIT",
    qverseSplitPct: 30,
    commissionBps: 250,
    commissionMinor: 2_100_00,
    netMinor: 80_100_00,
    payerBoreCharge: false,
  }

  let issued: ReturnType<typeof vi.fn>
  let remitted: ReturnType<typeof vi.fn>
  let exported: ReturnType<typeof vi.fn>
  let withdrawn: ReturnType<typeof vi.fn>
  let opened: ReturnType<typeof vi.fn>
  let refunded: ReturnType<typeof vi.fn>

  beforeEach(() => {
    issued = vi.fn()
    remitted = vi.fn()
    exported = vi.fn()
    withdrawn = vi.fn()
    opened = vi.fn()
    refunded = vi.fn()

    mocks.refund.mockReturnValue(actMock(refunded))
    mocks.issue.mockReturnValue(actMock(issued))
    mocks.remit.mockReturnValue(actMock(remitted))
    mocks.csv.mockReturnValue(actMock(exported))
    mocks.withdraw.mockReturnValue(actMock(withdrawn))
    mocks.document.mockReturnValue(actMock(opened))

    mocks.statements.mockReturnValue({
      data: [
        {
          period: "2026-10",
          status: "DRAFT",
          statusLabel: "DRAFT",
          carriedForward: false,
          netMinor: 1_190_400_00,
          reference: null,
          issuedAt: null,
        },
      ],
      isPending: false,
      error: null,
    })
    mocks.statement.mockReturnValue({
      data: month(),
      isPending: false,
      error: null,
    })

    mocks.grants.current = [
      "settlements.read",
      "settlements.issue",
      "settlements.remit",
    ]
  })

  afterEach(() => {
    mocks.grants.current = ["settlements.read"]
  })

  async function open() {
    await mount(
      <SettlementsTab
        tenantId={7}
        shortName="KASU"
        schoolName="Kaduna State University"
      />
    )
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === label
    )
  }

  it("offers the issue on an unissued month", async () => {
    await open()

    expect(button("Issue statement")).toBeDefined()
    expect(button("Mark remitted")).toBeUndefined()
  })

  it("issues the month it is showing", async () => {
    await open()

    await act(async () => {
      button("Issue statement")!.click()
    })

    expect(issued).toHaveBeenCalledTimes(1)
    expect(issued.mock.calls[0]![0]).toEqual({ tenantId: 7, period: "2026-10" })
  })

  it("offers the transfer, and its reference box, once issued", async () => {
    mocks.statement.mockReturnValue({
      data: month({
        pinned: true,
        status: "ISSUED",
        statusLabel: "ISSUED · TO PAY",
        reference: "RS-KASU-202610",
        issuedAt: "2026-11-01 09:00:00",
      }),
      isPending: false,
      error: null,
    })

    await open()

    expect(button("Mark remitted")).toBeDefined()
    expect(button("Issue statement")).toBeUndefined()
    expect(
      host.querySelector('input[aria-label="Bank transfer reference"]')
    ).not.toBeNull()
  })

  it("sends the reference that was typed, trimmed", async () => {
    mocks.statement.mockReturnValue({
      data: month({ pinned: true, reference: "RS-KASU-202610" }),
      isPending: false,
      error: null,
    })

    await open()

    const field = host.querySelector(
      'input[aria-label="Bank transfer reference"]'
    ) as HTMLInputElement

    await act(async () => {
      // React keeps its own value tracker on the node, so assigning `.value`
      // directly makes it treat the input event as a no-change. The native
      // setter is what the tracker watches.
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )!.set!

      setter.call(field, "  ZEN-TRF-88213  ")
      field.dispatchEvent(new Event("input", { bubbles: true }))
    })

    await act(async () => {
      button("Mark remitted")!.click()
    })

    expect(remitted.mock.calls[0]![0]).toEqual({
      tenantId: 7,
      period: "2026-10",
      payload: { reference: "ZEN-TRF-88213" },
    })
  })

  it("offers no act at all on a month that owes nothing", async () => {
    mocks.statement.mockReturnValue({
      data: month({
        pinned: true,
        statusLabel: "CLOSED · NOTHING TO REMIT",
        reference: "RS-KASU-202610",
        figures: { ...FIGURES, netMinor: 0 },
      }),
      isPending: false,
      error: null,
    })

    await open()

    expect(button("Mark remitted")).toBeUndefined()
    expect(button("Issue statement")).toBeUndefined()
    expect(host.textContent).toContain("Nothing to remit to KASU")
  })

  it("offers no act to a reader, but still the file", async () => {
    mocks.grants.current = ["settlements.read"]

    await open()

    expect(button("Issue statement")).toBeUndefined()
    expect(button("Download CSV")).toBeDefined()
  })

  it("names the downloaded file as the server names it", async () => {
    mocks.statement.mockReturnValue({
      data: month({ pinned: true, reference: "RS-KASU-202610" }),
      isPending: false,
      error: null,
    })

    const click = vi.fn()
    const created = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x")
    const revoked = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {})
    const made = vi.spyOn(document, "createElement")

    try {
      await open()

      await act(async () => {
        button("Download CSV")!.click()
      })

      const anchor = { href: "", download: "", click } as unknown as HTMLElement
      made.mockReturnValue(anchor)

      const onSuccess = exported.mock.calls[0]![1].onSuccess as (
        blob: Blob
      ) => void

      await act(async () => {
        onSuccess(new Blob(["a,b"]))
      })

      expect((anchor as unknown as HTMLAnchorElement).download).toBe(
        "RS-KASU-202610.csv"
      )
      expect(click).toHaveBeenCalled()
      expect(created).toHaveBeenCalled()
      expect(revoked).toHaveBeenCalledWith("blob:x")
    } finally {
      made.mockRestore()
      created.mockRestore()
      revoked.mockRestore()
    }
  })

  it("says the server's refusal when an act is refused", async () => {
    await open()

    await act(async () => {
      button("Issue statement")!.click()
    })

    const onError = issued.mock.calls[0]![1].onError as (e: unknown) => void

    await act(async () => {
      onError(
        new ApiClientError(
          "Choose a verified account to remit to before issuing.",
          undefined,
          409,
          {
            message: "Choose a verified account to remit to before issuing.",
            error: { code: "STATEMENT_NO_REMIT_ACCOUNT" },
          }
        )
      )
    })

    expect(host.textContent).toContain(
      "Choose a verified account to remit to before issuing."
    )
  })

  it("renders the server's history sentence and never its own", async () => {
    mocks.statement.mockReturnValue({
      data: month({
        pinned: true,
        reference: "RS-KASU-202610",
        auditSentence:
          "Issued 1 Nov 2026 by A. Rivera · email held until the PDF is available",
      }),
      isPending: false,
      error: null,
    })

    await open()

    expect(host.textContent).toContain(
      "Issued 1 Nov 2026 by A. Rivera · email held until the PDF is available"
    )
  })

  /**
   * ALL THREE HELD CONTROLS NOW SHIP, and this case records it.
   *
   * "Open statement" had a renderer and no route and "Void statement" had
   * an endpoint and no way to show what had been voided — both landed with
   * B106 §B3 and §B4. "Record refund" had no web data layer; B100.3 §1's
   * route, gate and money writer were already live and only the lift was
   * missing.
   */
  it("draws all three acts once the operator can perform them", async () => {
    mocks.grants.current = ["settlements.read", "settlements.remit"]
    mocks.statement.mockReturnValue({
      data: month({
        pinned: true,
        reference: "RS-KASU-202610",
        lines: [SPLIT_LINE],
      }),
      isPending: false,
      error: null,
    })

    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("Open statement")
    expect(text).toContain("Void statement")
    expect(text).toContain("Record refund")
  })

  describe("recording a refund · B100.3 §1", () => {
    function withLines(lines: unknown[] = [SPLIT_LINE]) {
      mocks.statement.mockReturnValue({
        data: month({ lines }),
        isPending: false,
        error: null,
      })
    }

    /**
     * BY ACCESSIBLE NAME, not by text. The per-line trigger and the
     * panel's submit both READ "Record refund" — the trigger carries an
     * aria-label naming its payment, and matching on text alone finds the
     * trigger first and re-opens the panel instead of submitting it.
     */
    function named(label: string) {
      return Array.from(host.querySelectorAll("button")).find(
        (b) =>
          (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === label
      )
    }

    function trigger() {
      return named("Record refund · PAY-77120")
    }

    function amountBox() {
      return host.querySelector<HTMLInputElement>(
        'input[aria-label="Amount refunded in naira"]'
      )
    }

    /** React tracks an input's value; assigning `.value` does not move it. */
    async function type(into: HTMLInputElement, text: string) {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value"
      )?.set

      await act(async () => {
        setter?.call(into, text)
        into.dispatchEvent(new Event("input", { bubbles: true }))
      })
    }

    async function openPanel() {
      await act(async () => {
        trigger()?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      })
    }

    async function press(label: string) {
      const button = named(label)

      expect(button, `no "${label}" button`).toBeDefined()

      await act(async () => {
        button?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      })
    }

    beforeEach(() => {
      mocks.grants.current = ["settlements.read", "settlements.remit"]
      withLines()
    })

    /**
     * THE GATE IS `settlements.remit`, NOT "can act".
     *
     * B101 §F1 gates this button on `.remit` per-button. The shipped
     * `viewOnly()` helper is "neither issue nor remit", so an issue-only
     * operator passes it — and the route would answer 403 to a control
     * they were offered. The canvas's own `!viewOnly` has this looseness;
     * the ruling is what the lift follows.
     */
    it("offers the control only to an operator who holds remit", async () => {
      mocks.grants.current = ["settlements.read", "settlements.issue"]

      await open()

      expect(trigger()).toBeUndefined()

      // Still an operator who can act — the draft's own act is there.
      expect(host.textContent).toContain("Issue statement")
    })

    it("offers it to a remit holder", async () => {
      await open()

      expect(trigger()).toBeDefined()
    })

    /** A refund line is the reversal, not the payment — it offers nothing. */
    it("offers nothing on the refund line itself", async () => {
      withLines([{ ...SPLIT_LINE, refund: true, paymentId: 9001 }])

      await open()

      expect(trigger()).toBeUndefined()
    })

    /**
     * THE BOX OPENS ON THE SCHOOL'S SHARE AND THE SENTENCE SAYS THE
     * PAYMENT — two different figures on one panel, which is what the
     * split fixture exists to tell apart.
     */
    it("opens holding the school's share, beside what was received", async () => {
      await open()
      await openPanel()

      expect(amountBox()?.value).toBe("84000")
      expect(host.textContent).toContain(
        "Ada Okafor · Tuition · PAY-77120 · KASU received ₦120,000"
      )
    })

    it("carries the ruled explainer whole", async () => {
      await open()
      await openPanel()

      expect(host.textContent).toContain(
        "This is a record only — pay the student back outside Qverse. It goes on the next open statement as a negative line, netting this payment's fixed figures in proportion to the amount."
      )
    })

    /**
     * THE ×100, END TO END. The operator types naira; the request carries
     * kobo. Sending the typed figure raw is accepted by the server
     * (`integer|min:1`) and refunds a hundredth of it, so this assertion
     * is the only thing standing between a typo and quiet money loss.
     */
    it("sends kobo for the naira that was typed", async () => {
      await open()
      await openPanel()

      const box = amountBox()
      expect(box).not.toBeNull()
      if (box !== null) await type(box, "5000")

      await press("Record refund")

      expect(refunded).toHaveBeenCalledWith(
        {
          tenantId: 7,
          paymentId: 9001,
          payload: { amountMinor: 500_000 },
        },
        expect.anything()
      )
    })

    it("refuses an empty amount in the drawn words, without asking", async () => {
      await open()
      await openPanel()

      const box = amountBox()
      if (box !== null) await type(box, "")

      await press("Record refund")

      expect(host.textContent).toContain("Enter the amount refunded.")
      expect(refunded).not.toHaveBeenCalled()
    })

    /**
     * THE CEILING IS WHAT WAS RECEIVED, not the school's share — so a
     * figure BETWEEN the two must be let through. A client capped at the
     * share would stop ₦100,000 here, which the server accepts.
     */
    it("stops above what was received and lets the band below it through", async () => {
      await open()
      await openPanel()

      const box = amountBox()
      if (box !== null) await type(box, "130000")

      await press("Record refund")

      expect(host.textContent).toContain(
        "A refund can't be more than was received for this payment (₦120,000)."
      )
      expect(refunded).not.toHaveBeenCalled()

      if (box !== null) await type(box, "100000")
      await press("Record refund")

      expect(refunded).toHaveBeenCalledWith(
        expect.objectContaining({ payload: { amountMinor: 10_000_000 } }),
        expect.anything()
      )
    })

    /** The box takes digits and nothing else (:318). */
    it("keeps only digits in the box", async () => {
      await open()
      await openPanel()

      const box = amountBox()
      if (box !== null) await type(box, "₦84,000.50")

      expect(amountBox()?.value).toBe("8400050")
    })

    /**
     * THE SERVER'S SENTENCE, VERBATIM — and it must reach the panel from
     * EITHER status. The four-eyes bar is 403 and the writer's four are
     * 409, so a client branching on the status rather than the code would
     * show one of them and swallow the other.
     */
    it.each([
      [
        403,
        "STATEMENT_ISSUER_CANNOT_REFUND",
        "A. Rivera issued the statement this payment is on — a different person must record the refund.",
      ],
      [
        409,
        "SETTLEMENT_REFUND_ALREADY_RECORDED",
        "This payment has already been refunded (₦84,000 on 2026-10-18).",
      ],
      [
        409,
        "SETTLEMENT_REFUND_EXCEEDS_PAYMENT",
        "A refund cannot be more than the payment.",
      ],
    ])("renders the %i refusal %s verbatim", async (status, code, message) => {
      refunded.mockImplementation(
        (_vars: unknown, handlers: { onError: (error: unknown) => void }) => {
          /* (message, code, status, data) — the status goes THIRD. A
             three-arg call puts it in the `code` slot, and because the
             panel falls back to `errorMessage()` the sentence still
             renders, so the mistake is invisible from the assertion. */
          handlers.onError(
            new ApiClientError(message, undefined, status, {
              message,
              error: { code },
            })
          )
        }
      )

      await open()
      await openPanel()
      await press("Record refund")

      expect(host.textContent).toContain(message)
    })

    it("closes the panel once the refund is recorded", async () => {
      refunded.mockImplementation(
        (_vars: unknown, handlers: { onSuccess: () => void }) => {
          handlers.onSuccess()
        }
      )

      await open()
      await openPanel()

      expect(amountBox()).not.toBeNull()

      await press("Record refund")

      expect(amountBox()).toBeNull()
    })

    it("keeps the panel and says nothing more after Cancel", async () => {
      await open()
      await openPanel()
      await press("Cancel")

      expect(amountBox()).toBeNull()
      expect(refunded).not.toHaveBeenCalled()
    })
  })

  it("offers no document on a month that has not been issued", async () => {
    // There is a reading, but nothing to open: the document route renders
    // the standing statement and a draft is not one anybody has been sent.
    await open()

    expect(button("Open statement")).toBeUndefined()
  })

  it("opens the document in a tab, written from the server's own HTML", async () => {
    const tab = {
      document: { open: vi.fn(), write: vi.fn(), close: vi.fn() },
      close: vi.fn(),
    }
    const opener = vi
      .spyOn(window, "open")
      .mockReturnValue(tab as unknown as Window)

    try {
      mocks.statement.mockReturnValue({
        data: month({ pinned: true, reference: "RS-KASU-202610" }),
        isPending: false,
        error: null,
      })

      await open()

      await act(async () => {
        button("Open statement")!.click()
      })

      // The tab is opened BEFORE the request, synchronously with the press
      // — one opened after an await is what a pop-up blocker stops.
      expect(opener).toHaveBeenCalled()
      expect(opened.mock.calls[0]![0]).toEqual({
        tenantId: 7,
        period: "2026-10",
      })

      const onSuccess = opened.mock.calls[0]![1].onSuccess as (
        html: string
      ) => void

      await act(async () => {
        onSuccess("<html><body>RS-KASU-202610</body></html>")
      })

      expect(tab.document.write).toHaveBeenCalledWith(
        "<html><body>RS-KASU-202610</body></html>"
      )
      expect(tab.document.close).toHaveBeenCalled()
    } finally {
      opener.mockRestore()
    }
  })

  it("closes the tab it opened when the document is refused", async () => {
    const tab = {
      document: { open: vi.fn(), write: vi.fn(), close: vi.fn() },
      close: vi.fn(),
    }
    const opener = vi
      .spyOn(window, "open")
      .mockReturnValue(tab as unknown as Window)

    try {
      mocks.statement.mockReturnValue({
        data: month({ pinned: true, reference: "RS-KASU-202610" }),
        isPending: false,
        error: null,
      })

      await open()
      await act(async () => {
        button("Open statement")!.click()
      })

      const onError = opened.mock.calls[0]![1].onError as (e: unknown) => void

      await act(async () => {
        onError(new ApiClientError("Server error (500)", undefined, 500, {}))
      })

      // A blank tab left standing is worse than no tab: it looks like the
      // document failed to render rather than like the request failed.
      expect(tab.close).toHaveBeenCalled()
      expect(host.textContent).toContain("Something went wrong on our side")
    } finally {
      opener.mockRestore()
    }
  })

  describe("voiding", () => {
    function issued(over: Record<string, unknown> = {}) {
      mocks.statement.mockReturnValue({
        data: month({
          pinned: true,
          status: "ISSUED",
          statusLabel: "ISSUED · TO PAY",
          reference: "RS-KASU-202610",
          issuedAt: "2026-11-01 09:00:00",
          issuedByName: "A. Rivera",
          ...over,
        }),
        isPending: false,
        error: null,
      })
    }

    it("offers the void on an issued month that has not been remitted", async () => {
      issued()
      await open()

      expect(button("Void statement")).toBeDefined()
    })

    it("offers none once the transfer is recorded", async () => {
      // The money has gone; B100 §5e allows a withdrawal on ISSUED alone.
      issued({
        remittedAt: "2026-11-04 10:00:00",
        remittedReference: "ZEN-TRF-1",
        statusLabel: "REMITTED",
      })
      await open()

      expect(button("Void statement")).toBeUndefined()
    })

    it("offers none to a reader", async () => {
      mocks.grants.current = ["settlements.read"]
      issued()
      await open()

      expect(button("Void statement")).toBeUndefined()
    })

    it("asks for a reason before it will do anything", async () => {
      issued()
      await open()

      await act(async () => {
        button("Void statement")!.click()
      })

      const text = host.textContent ?? ""

      expect(text).toContain("Void RS-KASU-202610?")
      expect(text).toContain("so no money moves")
      expect(
        host.querySelector('input[aria-label="Reason for voiding"]')
      ).not.toBeNull()

      // Nothing has been sent by opening the panel.
      expect(withdrawn).not.toHaveBeenCalled()
    })

    /**
     * The drawn sentence ends "can be re-issued as {reRef}". The next
     * reference comes from an issue preview that does not exist (B106 §B2),
     * and composing one here would duplicate `referenceFor`. The clause
     * stops short rather than inventing a number.
     */
    it("does not promise a reference it cannot know", async () => {
      issued()
      await open()
      await act(async () => {
        button("Void statement")!.click()
      })

      const text = host.textContent ?? ""

      expect(text).toContain("can be re-issued.")
      expect(text).not.toMatch(/re-issued as RS/)
    })

    it("sends the reason, trimmed, and keeps the panel out of the way", async () => {
      issued()
      await open()
      await act(async () => {
        button("Void statement")!.click()
      })

      const field = host.querySelector(
        'input[aria-label="Reason for voiding"]'
      ) as HTMLInputElement

      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value"
        )!.set!

        setter.call(field, "  wrong account selected  ")
        field.dispatchEvent(new Event("input", { bubbles: true }))
      })

      await act(async () => {
        host.querySelectorAll("button").forEach((b) => {
          if (
            b.textContent?.trim() === "Void statement" &&
            b.style.background === "var(--neg)"
          ) {
            b.click()
          }
        })
      })

      expect(withdrawn.mock.calls[0]![0]).toEqual({
        tenantId: 7,
        period: "2026-10",
        payload: { reason: "wrong account selected" },
      })
    })

    it("puts the panel away on Keep it, having sent nothing", async () => {
      issued()
      await open()
      await act(async () => {
        button("Void statement")!.click()
      })

      await act(async () => {
        button("Keep it")!.click()
      })

      expect(
        host.querySelector('input[aria-label="Reason for voiding"]')
      ).toBeNull()
      expect(withdrawn).not.toHaveBeenCalled()
    })

    /**
     * B106 §A2 — VOID shows ONLY inside the history line. A month shows its
     * standing statement, or DRAFT.
     */
    it("reads the history of what this month has already lost", async () => {
      mocks.statement.mockReturnValue({
        data: month({
          status: "DRAFT",
          statusLabel: "DRAFT",
          reference: null,
          pinned: false,
          withdrawn: [
            {
              ref: "RS-KASU-202610",
              reason: "wrong account selected",
              by: "K. Okafor",
              at: "2026-11-04 10:00:00",
              to: "bursary@kasu.edu.ng",
            },
          ],
        }),
        isPending: false,
        error: null,
      })

      await open()

      const text = host.textContent ?? ""

      expect(text).toContain(
        "RS-KASU-202610 VOID · 4 Nov 2026 by K. Okafor — wrong account selected · withdrawal emailed to bursary@kasu.edu.ng"
      )

      // The month itself is a draft and says so; VOID is in the history
      // line and nowhere else.
      expect(text).toContain("Remittance statement · draft")
    })

    it("says the server's refusal when a void is refused", async () => {
      issued()
      await open()
      await act(async () => {
        button("Void statement")!.click()
      })

      await act(async () => {
        host.querySelectorAll("button").forEach((b) => {
          if (
            b.textContent?.trim() === "Void statement" &&
            b.style.background === "var(--neg)"
          ) {
            b.click()
          }
        })
      })

      const onError = withdrawn.mock.calls[0]![1].onError as (
        e: unknown
      ) => void

      await act(async () => {
        onError(
          new ApiClientError(
            "A. Rivera issued this statement — a different person must void it.",
            undefined,
            403,
            {
              message:
                "A. Rivera issued this statement — a different person must void it.",
              error: { code: "STATEMENT_ISSUER_CANNOT_VOID" },
            }
          )
        )
      })

      // The four-eyes rule is the SERVER's — the read carries a name and
      // never an actor id, so nothing here pre-computes it.
      expect(host.textContent).toContain("a different person must void it")
    })
  })
})

describe("§ B132 §3's signpost row, and where it belongs", () => {
  /*
   * The per-tenant reads this pane makes, seeded only so the component gets
   * past them — the subject here is the header above them, not the statements.
   */
  beforeEach(() => {
    mocks.statements.mockReturnValue({
      data: [],
      isPending: false,
      error: null,
    })
    mocks.statement.mockReturnValue({
      data: undefined,
      isPending: false,
      error: null,
    })
    mocks.issue.mockReturnValue(actMock(vi.fn()))
    mocks.remit.mockReturnValue(actMock(vi.fn()))
    mocks.csv.mockReturnValue(actMock(vi.fn()))
    mocks.withdraw.mockReturnValue(actMock(vi.fn()))
    mocks.document.mockReturnValue(actMock(vi.fn()))
    mocks.refund.mockReturnValue(actMock(vi.fn()))
  })

  /*
   * ===================================================================
   * THE REGRESSION THESE TWO CASES EXIST FOR
   * ===================================================================
   * `6e8a641` closed the audit's high finding by adding the signpost row —
   * and derived "am I in the drawer?" from `tenantId !== undefined`. The
   * full-screen route mounts this component WITH a tenantId as soon as an
   * operator picks a school, so the row rendered there too: a 15px
   * "Settlements" and a second purpose line under the page's own 22px head,
   * and `href` pointing at the page it was already on.
   *
   * Three written rulings said not to, and none of them was enough on its
   * own, because the test that should have caught it could not fail. The
   * page's own suite mocks this component out entirely AND renders with no
   * school picked, so its `not.toContain("Open full screen")` was passing
   * against a `<div data-tab="1" />`.
   *
   * So the pair below is the discriminating signal: the SAME tenantId, the
   * flag the only difference, and the opposite answer each way. A case that
   * only asserted the absent link would pass against a component that never
   * draws one.
   */
  it("draws the row, with the link, inside the drawer", async () => {
    await mount(<SettlementsTab tenantId={41} inDrawer />)

    expect(host.textContent).toContain("Open full screen")

    const link = host.querySelector("a")

    expect(link).not.toBeNull()
    expect(link?.getAttribute("href")).toBe("/platform/settlements?tenant=41")
  })

  it("draws no row at all on the full-screen route", async () => {
    await mount(<SettlementsTab tenantId={41} />)

    // Not merely no LINK: the page draws its own head and purpose, so the
    // whole row would say the same thing twice.
    expect(host.textContent).not.toContain("Open full screen")
    expect(
      host.textContent,
      "the pane's purpose line is the page's own, one level up"
    ).not.toContain(SETTLEMENTS_PANE_PURPOSE)
  })
})
