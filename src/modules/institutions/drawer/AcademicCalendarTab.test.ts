import { createElement } from "react"
import { sessionDates } from "@/modules/institutions/drawer/AcademicCalendarTab"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * THE ACADEMIC CALENDAR TAB — B134 §4 and B135 §1-2.
 *
 * WHAT THIS TAB IS FOR, which is a gap the backend opened. Provisioning now
 * writes a DRAFT session with NO dates, gated so nothing bills until somebody
 * agrees them — and the only route that could set them took a TENANT user's
 * token, which a school being onboarded has not got. Every new school arrived
 * holding a session nobody at Qverse could finish.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  serverWords: () => null,
}))

let grants: string[] = ["infrastructure.manage"]

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: grants,
    can: (p: string) => grants.includes(p),
  }),
}))

let payload: unknown

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: payload, isLoading: false, error: null }),
  useMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const session = (over: Record<string, unknown> = {}) => ({
  id: 1,
  name: "2026/2027",
  startDate: null,
  endDate: null,
  isActive: true,
  state: "DRAFT",
  status: "DRAFT",
  rejectionReason: null,
  drivesBilling: false,
  ...over,
})

const period = (over: Record<string, unknown> = {}) => ({
  id: 10,
  academicSessionId: 1,
  name: "First Semester",
  startDate: null,
  endDate: null,
  isActive: true,
  ...over,
})

const calendar = (over: Record<string, unknown> = {}) => ({
  data: {
    owner: "qverse",
    ownerSetBy: null,
    ownerSetAt: null,
    sessions: [session()],
    ...over,
  },
})

async function render(
  state: unknown,
  can: string[] = ["infrastructure.manage"]
) {
  payload = state
  grants = can

  const { AcademicCalendarTab } = await import("./AcademicCalendarTab")

  return renderToStaticMarkup(
    createElement(AcademicCalendarTab, { tenantId: 7, schoolShortName: "EBSU" })
  )
}

describe("the academic calendar tab", () => {
  /**
   * "Dates not set", NOT AN EM DASH — B135 §2 gives the reason in as many
   * words: "not set is an instruction, a dash looks like data".
   */
  it("says a dateless session has no dates, as an instruction", async () => {
    const html = await render(calendar())

    expect(html).toContain("Dates not set")
    expect(html).not.toContain("—</div>")
  })

  /**
   * THE ONE BADGE THAT NAMES `is_active` (B135 §2). A school has exactly one
   * current session, and saying CURRENT on every row would make the word
   * meaningless — so this is asserted against its opposite.
   */
  it("marks only the current draft as CURRENT", async () => {
    const current = await render(calendar())
    expect(current).toContain("DRAFT · CURRENT")

    const notCurrent = await render(
      calendar({ sessions: [session({ isActive: false })] })
    )
    expect(notCurrent).toContain("DRAFT")
    expect(notCurrent).not.toContain("DRAFT · CURRENT")
  })

  /**
   * THE WARN BANNER, verbatim. It is the only place an operator is told WHY a
   * school cannot be billed yet.
   */
  it("warns, in the drawn words, that go-live is blocked", async () => {
    const html = await render(calendar())

    expect(html).toContain("Set this session&#x27;s dates before go-live.")
    expect(html).toContain("EBSU")
    expect(html).toContain(
      "Fees can&#x27;t be billed to it until they&#x27;re set"
    )
  })

  /** And it goes away once the dates are set — the discriminating half. */
  it("drops the warning once the current session has dates", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            startDate: "2026-09-14",
            endDate: "2027-08-13",
            state: "APPROVED",
            status: "ACTIVE",
            drivesBilling: true,
          }),
        ],
      })
    )

    expect(html).not.toContain("before go-live")
    expect(html).toContain("ACTIVE")
    // The drawn form, not the wire value — `fd(x.start) + " – " + fd(x.end)`.
    expect(html).toContain("14 Sep 2026")
    expect(html).not.toContain("2026-09-14")
  })

  /**
   * THE DERIVED BADGES, which B135 §1 separates from the stored state: a
   * session APPROVED in June and starting in September is APPROVED and
   * SCHEDULED. The tab draws what time decided.
   */
  it("draws the derived status, not the stored state", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            startDate: "2027-09-13",
            endDate: "2028-08-11",
            state: "APPROVED",
            status: "SCHEDULED",
            isActive: false,
          }),
        ],
      })
    )

    expect(html).toContain("SCHEDULED")
    expect(html).not.toContain("APPROVED")
  })

  it("prints the reason a proposal was sent back", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            state: "REJECTED",
            status: "REJECTED",
            rejectionReason: "The second semester overlaps the first.",
          }),
        ],
      })
    )

    expect(html).toContain("SENT BACK")
    expect(html).toContain(
      "Sent back by Qverse: The second semester overlaps the first."
    )
  })

  it("names the three owners and marks the chosen one", async () => {
    const html = await render(calendar())

    expect(html).toContain("Qverse staff")
    expect(html).toContain("The school&#x27;s registry")
    expect(html).toContain("The school, with Qverse approval")
    expect(html).toContain(
      "Chosen by Qverse per school. Currently: Qverse staff."
    )
  })

  /**
   * A READER SEES EVERYTHING AND CHANGES NOTHING. Asserted against its
   * opposite, because a tab that disabled every control unconditionally would
   * pass a one-sided check.
   */
  it("lets a reader look without offering an edit", async () => {
    const readOnly = await render(calendar(), [])

    expect(readOnly).toContain("Dates not set")
    expect(readOnly).not.toContain("Set dates")

    const writable = await render(calendar())
    expect(writable).toContain("Set dates")
  })

  it("survives a payload with no sessions key", async () => {
    const html = await render({ data: { owner: "qverse" } })

    expect(html).toContain("No sessions yet.")
    expect(html).toContain("Who sets session dates")
  })

  /**
   * B134 §4's SEMESTER ROUTE FINALLY HAS A CALLER.
   *
   * `PUT .../academic-calendar/semesters/{semester}` shipped with the session
   * route and nothing called it, so a freshly provisioned school held periods
   * that no console screen could date — and `session_and_semesters` counts
   * only periods with a non-null start AND end, so the clause could not be
   * ticked from here at all.
   */
  it("draws each session's periods, with their own dates-not-set line", async () => {
    const html = await render(
      calendar({ sessions: [session({ semesters: [period()] })] })
    )

    expect(html).toContain("First Semester")

    /* The session and the period are BOTH undated, so twice. */
    expect(html.split("Dates not set").length - 1).toBe(2)
  })

  it("shows a dated period as a range", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            startDate: "2026-09-01",
            endDate: "2027-07-31",
            semesters: [
              period({ startDate: "2026-09-01", endDate: "2027-01-31" }),
            ],
          }),
        ],
      })
    )

    expect(html).toContain("1 Sep 2026 – 31 Jan 2027")
    expect(html).not.toContain("Dates not set")
  })

  /**
   * HALF-DATED IS NOT DATED. The clause counts periods with BOTH dates, so a
   * period with a start and no end must read as an instruction rather than as
   * a range ending in nothing — which is the shape the session row uses an em
   * dash for and B135 §2 forbids for an unset value.
   */
  it("treats a period with one date as not set", async () => {
    const html = await render(
      calendar({
        sessions: [
          session({
            startDate: "2026-09-01",
            endDate: "2027-07-31",
            /*
             * A DISTINCT START, deliberately. The first version of this test
             * gave the period the session's own start date and asserted that
             * date absent — which failed on the SESSION's range line, where it
             * belongs. The dates have to differ for the assertion to be about
             * the period at all.
             */
            semesters: [period({ startDate: "2026-10-05", endDate: null })],
          }),
        ],
      })
    )

    /* The session is dated, so this line can only be the period's. */
    expect(html.split("Dates not set").length - 1).toBe(1)
    expect(html).not.toContain("5 Oct 2026 –")
    expect(html).toContain("1 Sep 2026 – 31 Jul 2027")
  })

  /**
   * THE EDITOR IS BEHIND THE SAME GRANT AS THE SESSION'S, which is the one
   * the route enforces — `infrastructure.manage`.
   */
  it("offers no period editor to a reader", async () => {
    const html = await render(
      calendar({ sessions: [session({ semesters: [period()] })] }),
      ["infrastructure.read"]
    )

    expect(html).toContain("First Semester")
    expect(html).not.toContain("Set dates")
  })

  /**
   * AND A SESSION WITH NO PERIODS DRAWS NO EMPTY RAIL. The indent and its
   * border are the periods' container, so rendering it for a session that has
   * none would leave a line under the row pointing at nothing.
   */
  it("draws nothing for a session with no periods", async () => {
    const html = await render(calendar({ sessions: [session()] }))

    expect(html).not.toContain("First Semester")
    expect(html).not.toContain("borderLeft")
  })

  /**
   * THE OPENED EDITOR IS NOT ASSERTED HERE, and that is a limit of this
   * harness rather than a choice.
   *
   * `renderToStaticMarkup` draws one pass with no interaction, and both date
   * editors are behind an `editing`/`editingPeriod` state that only a press
   * sets — so the inputs never render. The session editor above has never been
   * asserted either, for the same reason.
   *
   * What it would catch, if this file ever gains a DOM: the period's two
   * `type=date` inputs carry `aria-label="{period} start date"` and
   * `"{period} end date"`, because a session editor and a period editor open
   * together would otherwise read "Start date" twice to a screen reader. The
   * labels are in the component; nothing here proves they reach the page.
   */
  it("offers a period editor to an operator who may edit", async () => {
    const html = await render(
      calendar({ sessions: [session({ semesters: [period()] })] })
    )

    /* Two "Set dates" presses: the session's and its period's. */
    expect(html.split(">Set dates<").length - 1).toBe(2)
  })
})

describe("a session's dates line (Academic Calendar.dc.html:131)", () => {
  it("formats both ends as the canvas does, joined by a spaced en dash", () => {
    expect(sessionDates("2025-09-15", "2026-08-14")).toBe(
      "15 Sep 2025 – 14 Aug 2026"
    )
  })

  it("does not put the raw wire values on screen", () => {
    const said = sessionDates("2025-09-15", "2026-08-14")

    expect(said).not.toContain("2025-09-15")
    expect(said).not.toContain("-")
  })

  it("joins with an en dash and NOT an arrow", () => {
    // U+2013, as drawn. An arrow reads as a transition; a session is a range.
    const said = sessionDates("2025-09-15", "2026-08-14")

    expect(said).toContain(" – ")
    expect(said).not.toContain("→")
  })

  it("says the words when EITHER end is missing, not half a range", () => {
    // The canvas's test is `!x.start || !x.end`. A start with no end used to
    // draw `2025-09-15 → —`, and B135 §2 is explicit: "Not an em dash: 'not
    // set' is an instruction, a dash looks like data."
    expect(sessionDates("2025-09-15", null)).toBe("Dates not set")
    expect(sessionDates(null, "2026-08-14")).toBe("Dates not set")
    expect(sessionDates(null, null)).toBe("Dates not set")
  })

  it("never draws an em dash in place of a missing end", () => {
    expect(sessionDates("2025-09-15", null)).not.toContain("—")
  })

  it("says the words for a day the calendar never had", () => {
    // `fmtDayYear` answers "" for 30 February, and half a formatted range is
    // worse than the words.
    expect(sessionDates("2026-02-30", "2026-08-14")).toBe("Dates not set")
    expect(sessionDates("2025-09-15", "2026-13-01")).toBe("Dates not set")
  })

  it("reads the day off the string, so no zone can move it", () => {
    // A session date carries no time. Put through a Date in a zone behind UTC,
    // 1 January would render as 31 December.
    expect(sessionDates("2026-01-01", "2026-12-31")).toBe(
      "1 Jan 2026 – 31 Dec 2026"
    )
  })
})
