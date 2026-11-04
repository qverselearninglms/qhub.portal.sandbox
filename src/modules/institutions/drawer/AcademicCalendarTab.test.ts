import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { sessionDates } from "@/modules/institutions/drawer/AcademicCalendarTab"

/**
 * THE ACADEMIC CALENDAR TAB — B134 §4, B135 §1-2, `Academic Calendar.dc.html`.
 *
 * WHAT THIS TAB IS FOR, which is a gap the backend opened. Provisioning now
 * writes a DRAFT session with NO dates, gated so nothing bills until somebody
 * agrees them — and the only route that could set them took a TENANT user's
 * token, which a school being onboarded has not got. Every new school arrived
 * holding a session nobody at Qverse could finish.
 *
 * WHAT CHANGED SINCE: the tab was a date-patcher and the canvas draws a
 * two-column session manager. Three drawn cards were missing (the editor, the
 * History card and the consequence preview), three control labels were
 * invented, and the pane's shared card constant inverted the drawn treatment
 * on three of four properties. This suite holds the layout and the list; the
 * editor has its own.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() },
}))

let grants: string[] = ["infrastructure.manage"]

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: grants,
    can: (p: string) => grants.includes(p),
  }),
}))

/*
 * TWO QUERIES ON THIS TAB, AND THEY ARE NOT INTERCHANGEABLE: the calendar and
 * the per-school trail the History card reads. The mock answers by key, so a
 * card reading the wrong one gets the wrong shape — which is how the first
 * version of this file found that the History card had to tolerate it.
 */
let calendar: unknown
let trail: unknown
let readFailed: unknown = null

vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: readonly unknown[] }) => {
    const history = queryKey.includes("config-history")

    return {
      data: history ? trail : readFailed === null ? calendar : undefined,
      isLoading: false,
      isError: !history && readFailed !== null,
      error: history ? null : readFailed,
    }
  },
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
  proposedBy: null,
  semesters: [],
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

const payload = (over: Record<string, unknown> = {}) => ({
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
  calendar = state
  grants = can

  const { AcademicCalendarTab } = await import("./AcademicCalendarTab")

  return renderToStaticMarkup(
    createElement(AcademicCalendarTab, { tenantId: 7, schoolShortName: "EBSU" })
  )
}

beforeEach(() => {
  trail = { data: [] }
  readFailed = null
})

describe("the academic calendar tab", () => {
  /**
   * "Dates not set", NOT AN EM DASH — B135 §2 gives the reason in as many
   * words: "not set is an instruction, a dash looks like data".
   */
  it("says a dateless session has no dates, as an instruction", async () => {
    const html = await render(payload())

    expect(html).toContain("Dates not set")
    expect(html).not.toContain("—</div>")
  })

  /**
   * THE ONE BADGE THAT NAMES `is_active` (:131). A school has exactly one
   * current session, and saying CURRENT on every row would make the word
   * meaningless — so this is asserted against its opposite.
   */
  it("marks only the current draft as CURRENT", async () => {
    const current = await render(payload())
    expect(current).toContain("DRAFT · CURRENT")

    const notCurrent = await render(
      payload({ sessions: [session({ isActive: false })] })
    )
    expect(notCurrent).toContain("DRAFT")
    expect(notCurrent).not.toContain("DRAFT · CURRENT")
  })

  /**
   * THE DERIVED BADGES, which B135 §1 separates from the stored state: a
   * PENDING row reads AWAITING QVERSE and a REJECTED one SENT BACK, because
   * the column's own word would make an operator guess.
   */
  it("draws the derived status, not the stored state", async () => {
    const pending = await render(
      payload({
        sessions: [
          session({
            id: 4,
            name: "2027/2028",
            state: "PENDING",
            status: "PENDING",
            startDate: "2027-09-13",
            endDate: "2028-08-12",
            isActive: false,
          }),
        ],
      })
    )

    expect(pending).toContain("AWAITING QVERSE")
    expect(pending).not.toContain(">PENDING<")
  })

  /**
   * THE DRAWN INTRO (:31), which is `calendar.js`'s and not the pane
   * signpost's: the signpost says what the pane is for, this says what a date
   * typed here DOES. It is the sentence that makes the tab worth reading
   * before typing.
   */
  it("says what the dates drive, in the drawn words", async () => {
    const html = await render(payload())

    expect(html).toContain("session fees are raised on the start date")
    expect(html).toContain("the LMS re-locks for anyone with an unpaid access")
    // And the signpost's own purpose line is still there — two sentences in
    // two slots, not one standing in for the other.
    expect(html).toContain("Choose who sets this school")
  })

  /**
   * THE OWNER PICKER'S RADIO DOT (:37), which was dropped — selection was
   * signalled only by a wash and a weight bump. On a disabled picker the wash
   * is the only difference between the three options, so the dot is the
   * difference between reading the setting and guessing at it.
   */
  it("names the three owners and marks the chosen one with the drawn dot", async () => {
    const html = await render(payload())

    expect(html).toContain("Qverse staff")
    expect(html).toContain("The school&#x27;s registry")
    expect(html).toContain("The school, with Qverse approval")
    expect(html).toContain("Chosen by Qverse per school. Currently: Qverse")

    /*
     * Three rings, and exactly one filled centre: the chosen owner's. Matched
     * on the DOT's own style and not on `background:var(--accent)` alone —
     * the save button carries that too, so the loose pattern counted two and
     * would have passed just as happily on a picker with no dot at all.
     */
    const dot = /width:7px;height:7px;border-radius:99px;background:([^"]+?)"/g
    const centres = [...html.matchAll(dot)].map((m) => m[1])

    expect(centres).toEqual(["var(--accent)", "transparent", "transparent"])
  })

  /** The drawn grid (:36), not the vertical stack that shipped. */
  it("lays the owners out as the drawn auto-fitting grid", async () => {
    const html = await render(payload())

    expect(html).toContain("repeat(auto-fit, minmax(220px, 1fr))")
  })

  /**
   * THE DRAWN CARD TREATMENT (:34, :46, :52, :60): an 18px radius and the
   * card shadow, and no border. The shipped constant was `1px solid
   * var(--line-strong)` with no radius and no shadow — three of four
   * properties inverted on every card in the pane.
   */
  it("draws its cards with the radius and shadow, and no border", async () => {
    const html = await render(payload())

    /*
     * EVERY CARD, counted — four of them on a school with one session:
     * the owner picker, Sessions, History and the editor. Asserting the two
     * properties are PRESENT somewhere would pass on one card out of four,
     * and `not.toContain("border:1px solid var(--line-strong)")` over the
     * whole document would fail on the editor's five INPUTS, which are drawn
     * with exactly that border (:68).
     */
    const cards = html.match(/background:var\(--card\);[^"]*/g) ?? []

    expect(cards.length).toBe(4)

    for (const card of cards) {
      expect(card).toContain("border-radius:18px")
      expect(card).toContain("box-shadow:var(--shadow-card)")
      expect(card).not.toContain("border:")
    }
  })

  it("lets a reader look without offering an edit", async () => {
    const html = await render(payload(), ["institutions.read"])

    expect(html).toContain("Qverse staff")
    expect(html).not.toContain("+ New session")
    // `roLine` (:41) — the one of the canvas's three forms this surface can
    // reach, because `can()` admits the console for all three owners.
    expect(html).toContain("View only — your role can&#x27;t change")
  })

  it("survives a payload with no sessions key", async () => {
    const html = await render({ data: { owner: "school" } })

    expect(html).toContain("Who sets session dates")
    // The editor's own empty title (:139), which is where the canvas puts it.
    expect(html).toContain("No sessions yet")
    expect(html).not.toContain("No sessions yet.")
  })

  /**
   * §6a's READ STATES, through the estate's own helper. Two authored
   * sentences stood here — "Reading the calendar…" and "That calendar could
   * not be read." — neither drawn, both bypassing a drawn answer that already
   * exists.
   */
  it("says §6a's sentence when the read fails, with its retry", async () => {
    readFailed = { status: 500, data: {} }

    const html = await render(payload())

    expect(html).toContain("This didn&#x27;t load. Try again.")
    expect(html).toContain("Try again</button>")
    expect(html).not.toContain("Reading the calendar")
    expect(html).not.toContain("could not be read")
  })

  /**
   * AND A 403 GETS THE GRANT, not the retry — the order is the whole design:
   * offering Try again for a refusal retrying cannot fix is the exact reading
   * §6a was written to prevent.
   */
  it("names the grant on a refusal instead of offering a retry", async () => {
    /*
     * `missingPermission` reads `error.code === "MISSING_PERMISSION"` and the
     * envelope's `permission` — the estate's one extractor — and the grant has
     * to be one §A2 has drawn a LABEL for, or the composer falls through to
     * the generic failure on purpose (see `grants.labelled.test.ts`).
     * `infrastructure.read` is the read route's own gate and is labelled.
     */
    readFailed = {
      status: 403,
      data: {
        error: {
          code: "MISSING_PERMISSION",
          permission: "infrastructure.read",
        },
      },
    }

    const html = await render(payload())

    expect(html).toContain("Infrastructure · view")
    expect(html).not.toContain("This didn&#x27;t load")
    expect(html).not.toContain("Try again</button>")
  })

  /**
   * THE DRAWN ORDER (:129): newest first, with an UNDATED session above every
   * dated one. The undated session is the one needing attention, so it sorts
   * to the top rather than wherever a null date happens to land.
   */
  it("puts an undated session above the dated ones", async () => {
    const html = await render(
      payload({
        sessions: [
          session({
            id: 1,
            name: "2025/2026",
            startDate: "2025-09-15",
            endDate: "2026-08-14",
            state: "APPROVED",
            status: "CLOSED",
            isActive: false,
          }),
          session({ id: 2, name: "2026/2027" }),
          session({
            id: 3,
            name: "2024/2025",
            startDate: "2024-09-15",
            endDate: "2025-08-14",
            state: "APPROVED",
            status: "CLOSED",
            isActive: false,
          }),
        ],
      })
    )

    expect(html.indexOf("2026/2027")).toBeLessThan(html.indexOf("2025/2026"))
    expect(html.indexOf("2025/2026")).toBeLessThan(html.indexOf("2024/2025"))
  })

  /**
   * A ROW IS A REAL BUTTON — bundle 65 ruling #8's second clause. The canvas
   * draws a `div` with an `onClick` and a pointer cursor; lifting that
   * verbatim would put the selection of a school's billing session out of a
   * keyboard's reach.
   */
  it("makes every session row reachable from a keyboard", async () => {
    const html = await render(
      payload({
        sessions: [session({ id: 1 }), session({ id: 2, name: "2027/2028" })],
      })
    )

    expect(
      (html.match(/<button type="button" aria-pressed=/g) ?? []).length
    ).toBe(2)
  })

  /**
   * WHICH SESSION THE EDITOR OPENS ON (:130) — the ACTIVE one, not the first
   * row. An operator arriving here is almost always here about the session
   * running now.
   */
  it("opens the editor on the active session, not the top row", async () => {
    const html = await render(
      payload({
        sessions: [
          session({ id: 9, name: "2028/2029", isActive: false }),
          session({
            id: 5,
            name: "2026/2027",
            startDate: "2026-09-14",
            endDate: "2027-08-13",
            state: "APPROVED",
            status: "ACTIVE",
            isActive: true,
            semesters: [
              period({ startDate: "2026-09-14", endDate: "2027-02-12" }),
            ],
          }),
        ],
      })
    )

    /*
     * Asserted on the EDITOR's own fields, not on the list: the list draws
     * both names either way, so only the editor's content discriminates. The
     * start date is the sharper half — it exists on exactly one of the two
     * sessions, so a tab that opened on the top row would render it empty.
     */
    expect(html).toContain('aria-label="Starts" disabled="" style=')
    expect(html).toMatch(/aria-label="Starts"[^>]*value="2026-09-14"/)
    // And the row it picked says so to a screen reader.
    expect(html).toMatch(/aria-pressed="true"[\s\S]{0,400}>2026\/2027</)
  })

  /** The periods are the editor's rows now, each with its own three fields. */
  it("gives every period of the selected session a name and two dates", async () => {
    const html = await render(
      payload({
        sessions: [
          session({
            semesters: [
              period({ id: 10, name: "First Semester" }),
              period({ id: 11, name: "Second Semester" }),
            ],
          }),
        ],
      })
    )

    expect(html).toContain('aria-label="Semester 1 name"')
    expect(html).toContain('aria-label="Semester 1 start date"')
    expect(html).toContain('aria-label="Semester 2 end date"')
    expect(html).toContain("First Semester")
    expect(html).toContain("Second Semester")
  })

  /**
   * THE THREE INVENTED LABELS ARE GONE. "Set dates", "Change dates" and
   * "Save dates" were a disclose-then-edit interaction the canvas does not
   * draw and three control labels nobody wrote; the drawn editor is always
   * open and its button says what the press will DO.
   */
  it("names no control the canvas does not draw", async () => {
    const html = await render(payload())

    expect(html).not.toContain("Set dates")
    expect(html).not.toContain("Change dates")
    expect(html).not.toContain("Save dates")
  })
})

describe("a session's dates line", () => {
  it("formats both ends as the canvas does, joined by a spaced en dash", () => {
    expect(sessionDates("2025-09-15", "2026-08-14")).toBe(
      "15 Sep 2025 – 14 Aug 2026"
    )
  })

  it("does not put the raw wire values on screen", () => {
    const said = sessionDates("2025-09-15", "2026-08-14")

    expect(said).not.toContain("2025-09-15")
    expect(said).not.toContain("2026-08-14")
  })

  it("joins with an en dash and NOT an arrow", () => {
    const said = sessionDates("2025-09-15", "2026-08-14")

    expect(said).toContain(" – ")
    expect(said).not.toContain("→")
  })

  it("says the words when EITHER end is missing, not half a range", () => {
    expect(sessionDates(null, "2026-08-14")).toBe("Dates not set")
    expect(sessionDates("2025-09-15", null)).toBe("Dates not set")
    expect(sessionDates(null, null)).toBe("Dates not set")
  })

  it("never draws an em dash in place of a missing end", () => {
    expect(sessionDates("2025-09-15", null)).not.toContain("—")
  })

  it("says the words for a day the calendar never had", () => {
    expect(sessionDates("2026-02-30", "2026-08-14")).toBe("Dates not set")
  })

  it("reads the day off the string, so no zone can move it", () => {
    // 1 January is the day a zone conversion would move backwards into the
    // previous year.
    expect(sessionDates("2026-01-01", "2026-12-31")).toBe(
      "1 Jan 2026 – 31 Dec 2026"
    )
  })
})
