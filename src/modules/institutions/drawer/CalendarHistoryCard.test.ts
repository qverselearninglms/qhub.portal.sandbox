import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE CALENDAR'S HISTORY CARD — `Academic Calendar.dc.html:52-55`.
 *
 * ===================================================================
 * THE CARD WAS DROPPED BECAUSE THE TRAIL DID NOT EXIST
 * ===================================================================
 * The canvas writes a log line for every mutation its screen performs and
 * draws the last twelve beside the session list. The shipped tab performed
 * three of those mutations and showed none of them back — and the reason was
 * not a UI omission: the academic calendar wrote NOTHING to the platform
 * trail. The settings row kept only the LAST owner change; the date writes
 * kept nothing at all, so a school's session start date could move with no
 * record of who moved it.
 *
 * The cases below are about the two things that would make the card lie: rows
 * from somewhere else appearing on it, and the calendar's own rows not.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn() },
}))

let trail: unknown
let asked: readonly unknown[] = []

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => {
    asked = queryKey

    return { data: trail, isLoading: false, isError: false, error: null }
  },
}))

type Row = {
  id: number
  action: string
  actor: string
  at: string | null
  entityType?: string | null
  entityId?: string | null
  newValues?: Record<string, unknown> | null
  oldValues?: Record<string, unknown> | null
}

const row = (over: Partial<Row> = {}): Row => ({
  id: 1,
  action: "TENANT_CALENDAR_SESSION_SAVED",
  actor: "A. Rivera",
  at: "2026-11-04T09:12:00+01:00",
  entityType: "AcademicSession",
  entityId: "3",
  newValues: {
    session: "2027/2028",
    startDate: "2027-09-13",
    endDate: "2028-08-12",
    state: "APPROVED",
  },
  ...over,
})

async function render(rows: Row[] | unknown) {
  trail = Array.isArray(rows) ? { data: rows } : rows

  const { CalendarHistoryCard } = await import("./CalendarHistoryCard")

  return renderToStaticMarkup(
    createElement(CalendarHistoryCard, { tenantId: 41 })
  )
}

beforeEach(() => {
  asked = []
})

describe("the calendar's History card", () => {
  it("draws the drawn head", async () => {
    const html = await render([])

    expect(html).toContain("History")
  })

  /**
   * THE SAME QUERY KEY the Audit pane's Configuration history card uses, so
   * one school's trail is one list however many cards are looking at it —
   * and so a write on this tab invalidating that key refreshes both.
   */
  it("reads the per-school trail, not a second endpoint", async () => {
    await render([])

    expect([...asked]).toEqual(["institutions", 41, "config-history"])
  })

  it("words a calendar row in the drawn sentence", async () => {
    const html = await render([row()])

    expect(html).toContain("2027/2028 changed · 2027-09-13 to 2028-08-12")
    expect(html).toContain("A. Rivera · 4 Nov 2026")
  })

  /**
   * ONLY THE CALENDAR'S EIGHT. The endpoint serves every change anybody made
   * to the school — some ninety actions — and this card is drawn beside the
   * session list as the calendar's own log. A quota change on it would read as
   * something the calendar did.
   */
  it("keeps the calendar's rows and no others", async () => {
    const html = await render([
      row({ id: 1 }),
      row({
        id: 2,
        action: "TENANT_QUOTA_SET",
        newValues: { key: "storage.gb", value: "200" },
      }),
      row({
        id: 3,
        action: "TENANT_FEATURE_SET",
        newValues: { label: "Accommodation", enabled: true },
      }),
    ])

    expect(html).toContain("2027/2028 changed")
    expect(html).not.toContain("Switched on Accommodation")
    expect(html).not.toContain("TENANT_QUOTA_SET")
  })

  /** Every one of the eight gets through, asserted per action. */
  it("keeps all eight of the calendar's actions", async () => {
    const actions = [
      "TENANT_CALENDAR_OWNER_SET",
      "TENANT_CALENDAR_SESSION_SCHEDULED",
      "TENANT_CALENDAR_SESSION_SAVED",
      "TENANT_CALENDAR_SESSION_DELETED",
      "TENANT_CALENDAR_SESSION_APPROVED",
      "TENANT_CALENDAR_SESSION_SENT_BACK",
      "TENANT_CALENDAR_SESSION_DATES_SET",
      "TENANT_CALENDAR_SEMESTER_DATES_SET",
    ]

    const html = await render(
      actions.map((action, at) =>
        row({ id: at + 1, action, actor: `actor-${at}` })
      )
    )

    for (const at of actions.keys()) {
      expect(html, actions[at]).toContain(`actor-${at}`)
    }
  })

  /**
   * TWELVE DEEP (:62), AND THE SLICE COMES AFTER THE FILTER. Twelve of the
   * whole school's trail would be twelve rows with no calendar line in them on
   * any school anybody has configured, so the card would read as a calendar
   * nobody has ever touched.
   */
  it("shows twelve calendar rows, not the first twelve rows", async () => {
    const noise = Array.from({ length: 30 }, (_, at) =>
      row({ id: 100 + at, action: "TENANT_QUOTA_SET", newValues: null })
    )

    const mine = Array.from({ length: 14 }, (_, at) =>
      row({ id: at + 1, actor: `actor-${at}` })
    )

    const html = await render([...noise, ...mine])

    expect((html.match(/actor-\d+/g) ?? []).length).toBe(12)
    expect(html).toContain("actor-0")
    expect(html).toContain("actor-11")
    expect(html).not.toContain("actor-12")
  })

  /**
   * B144 §G3's RULED FALLBACK, in mono, for the one action the canvas has no
   * sentence for. Not dropped: a row the card hides is a change nobody can
   * see happened.
   */
  it("names the event for an action nobody has worded", async () => {
    const html = await render([
      row({
        action: "TENANT_CALENDAR_SEMESTER_DATES_SET",
        newValues: { semester: "First semester" },
      }),
    ])

    expect(html).toContain("Recorded")
    // B171 §12 — readable, never the raw verb in capitals.
    expect(html).toContain("tenant calendar semester dates set")
    expect(html).not.toContain("TENANT_CALENDAR_SEMESTER_DATES_SET")
    // The mono SHAPE is B144 §G3's and §12 did not withdraw it; only what
    // goes inside it changed.
    expect(html).toContain('class="qhub-mono"')
  })

  /**
   * NO EMPTY STATE, which is the canvas's own shape: `sc-for` over `log` with
   * no empty branch, because the drawn calendar always has at least one line.
   * Inventing one is the exact deviation the audit found on the support-access
   * card.
   */
  it("draws no empty state the canvas does not draw", async () => {
    const html = await render([])

    expect(html).toContain("History")
    expect(html).not.toContain("yet")
    expect(html).not.toContain("No ")
  })

  /**
   * A BODY WHOSE `data` IS NOT A LIST must not take the pane down. This card
   * sits inside a drawer beside four others, and a payload shape is not a
   * reason for an operator to lose the screen.
   */
  it("survives a payload that is not a list", async () => {
    expect(await render({ data: { sessions: [] } })).toContain("History")
    expect(await render({})).toContain("History")
    expect(await render(undefined)).toContain("History")
  })
})
