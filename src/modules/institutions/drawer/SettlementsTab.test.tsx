// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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
const mocks = vi.hoisted(() => ({ read: vi.fn() }))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: ["settlements.read"],
    can: (permission: string) => permission === "settlements.read",
  }),
}))

vi.mock(
  "@/modules/platform-settlements/hooks/use-platform-settlements",
  () => ({
    useEstateRevenue: (query: unknown, enabled: boolean) =>
      mocks.read(query, enabled),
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
