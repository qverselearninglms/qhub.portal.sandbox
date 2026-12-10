import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  lastActive,
  levelChips,
  levelLabel,
  rollFilters,
  rollFooter,
  rollPages,
  ROLL_PAGE_SIZE,
  ROLL_START,
  statusTone,
  toRollStudent,
  type RollView,
} from "@/modules/portal/data/students"
import type { CurriculumLevel } from "@/types/school"
import type { Student as ApiStudent, StudentStatus } from "@/types/users"

/**
 * The register of record: the status it prints, the date it prints, and the
 * request behind both. 13 September 2026, 10:00 WAT — the day the DATES
 * ruling is written against.
 */
const NOW = new Date("2026-09-13T09:00:00Z")

const student = (over: Partial<ApiStudent> = {}): ApiStudent =>
  ({
    id: 1,
    user_id: 11,
    matric_number: "UNILAG/2024/10455",
    program_id: 3,
    program_name: "Computer Science",
    department_name: "Computer Science",
    faculty_name: "Faculty of Physical Sciences",
    current_level: 200,
    current_level_id: 2,
    status: "ACTIVE",
    user: {
      id: 11,
      email: "a.okafor@unilag.edu.ng",
      username: "a.okafor",
      first_name: "Adaeze",
      middle_name: null,
      last_name: "Okafor",
      phone_number: null,
      avatar: null,
      is_active: true,
      is_verified: true,
      last_login_at: null,
    },
    ...over,
  }) as unknown as ApiStudent

const level = (id: number, numericValue: number): CurriculumLevel => ({
  id,
  name: `${numericValue} Level`,
  numericValue,
})

describe("statusTone", () => {
  /*
   * The canvas tones all six (IP:2950-2951). The roll used to collapse three
   * of them onto a neighbour's word before printing — a graduate read
   * "WITHDRAWN" — so each one is pinned here by name.
   */
  it("gives ACTIVE and GRADUATED the accent pair", () => {
    expect(statusTone("ACTIVE")).toEqual([
      "var(--accent)",
      "var(--accent-soft)",
    ])
    expect(statusTone("GRADUATED")).toEqual([
      "var(--accent)",
      "var(--accent-soft)",
    ])
  })

  it("gives SUSPENDED and DEFERRED the warn pair", () => {
    expect(statusTone("SUSPENDED")).toEqual(["var(--warn)", "var(--warn-bg)"])
    expect(statusTone("DEFERRED")).toEqual(["var(--warn)", "var(--warn-bg)"])
  })

  it("gives RUSTICATED the negative pair, which nothing else takes", () => {
    expect(statusTone("RUSTICATED")).toEqual(["var(--neg)", "var(--neg-bg)"])
  })

  it("gives WITHDRAWN — and anything unknown — the muted else-branch", () => {
    expect(statusTone("WITHDRAWN")).toEqual(["var(--txt4)", "var(--panel)"])
    expect(statusTone("EXPELLED")).toEqual(["var(--txt4)", "var(--panel)"])
  })

  it("does not hand a graduate the muted treatment a withdrawal gets", () => {
    expect(statusTone("GRADUATED")).not.toEqual(statusTone("WITHDRAWN"))
  })
})

describe("toRollStudent", () => {
  it("prints the status the enrolment holds, not a neighbour's", () => {
    const statuses: StudentStatus[] = [
      "ACTIVE",
      "GRADUATED",
      "WITHDRAWN",
      "SUSPENDED",
      "RUSTICATED",
      "DEFERRED",
    ]

    for (const status of statuses) {
      expect(toRollStudent(student({ status })).status).toBe(status)
    }
  })

  it("reads name, matric, programme and level onto the drawn row", () => {
    expect(toRollStudent(student())).toEqual({
      matric: "UNILAG/2024/10455",
      name: "Adaeze Okafor",
      prog: "Computer Science",
      level: "200L",
      status: "ACTIVE",
      last: "—",
      // B126 §8. This fixture carries no programme category and no flag, so
      // both read false — which is the answer that withholds the chip.
      postgraduate: false,
      teachingAssistant: false,
    })
  })

  it("reads false for a flag the payload never carried", () => {
    /*
     * THE HOLE A TYPE CANNOT SEE. `Student` declares
     * `is_teaching_assistant: boolean`, so TypeScript treats it as present —
     * but a Student built by any path that omits it (a fixture, a seed, an
     * older cached payload) is `undefined` at runtime, and the row would carry
     * `teachingAssistant: undefined` into a chip that reads it as "not a TA"
     * by accident rather than by rule.
     *
     * Found by the shape assertion above, which is why it is worth a case of
     * its own: `=== true` is what makes the type's claim true at the boundary.
     */
    const withoutFlag = student()
    delete (withoutFlag as unknown as Record<string, unknown>)
      .is_teaching_assistant

    expect(toRollStudent(withoutFlag).teachingAssistant).toBe(false)
  })

  it("marks a postgraduate row, and only a postgraduate row", () => {
    /*
     * Compared against the CLOSED vocabulary. `degree_type` is free text the
     * API's own seeders spell two ways ('BSC' and 'B.Sc'), so a chip branching
     * on it would be matching spellings; `program_category` is
     * Program::CATEGORIES.
     */
    expect(
      toRollStudent(student({ program_category: "POSTGRADUATE" })).postgraduate
    ).toBe(true)

    for (const category of [
      "DEGREE",
      "CERTIFICATE",
      "SECONDARY_SCHOOL",
      null,
    ]) {
      expect(
        toRollStudent(student({ program_category: category })).postgraduate
      ).toBe(false)
    }
  })

  it("falls back to the matric number when no name was stored", () => {
    const nameless = student({
      user: { ...student().user, first_name: null, last_name: "   " },
    })

    expect(toRollStudent(nameless).name).toBe("UNILAG/2024/10455")
  })
})

describe("levelLabel", () => {
  it("writes the registry's own label", () => {
    expect(levelLabel(100)).toBe("100L")
  })

  it("dashes a record that carries no level", () => {
    expect(levelLabel(0)).toBe("—")
  })
})

describe("lastActive", () => {
  it("names the first week in the canvas's own words", () => {
    expect(lastActive("2026-09-13T08:00:00Z", NOW)).toBe("Today")
    expect(lastActive("2026-09-12T08:00:00Z", NOW)).toBe("Yesterday")
    expect(lastActive("2026-09-11T08:00:00Z", NOW)).toBe("2d ago")
    expect(lastActive("2026-09-08T08:00:00Z", NOW)).toBe("5d ago")
  })

  it("dates a sign-in a week or more old, day-first", () => {
    // The bug this closes: everything past a week read "This week", so a
    // student dormant since August was indistinguishable from a recent one.
    expect(lastActive("2026-09-06T08:00:00Z", NOW)).toBe("6 Sep")
    expect(lastActive("2026-08-12T08:00:00Z", NOW)).toBe("12 Aug")
    expect(lastActive("2026-07-03T08:00:00Z", NOW)).toBe("3 Jul")
  })

  it("adds the year when the sign-in is not from this one", () => {
    expect(lastActive("2025-09-11T08:00:00Z", NOW)).toBe("11 Sep 2025")
    expect(lastActive("2024-01-02T08:00:00Z", NOW)).toBe("2 Jan 2024")
  })

  it("never reads a year-old sign-in as a recent one", () => {
    expect(lastActive("2025-09-13T08:00:00Z", NOW)).not.toBe("This week")
    expect(lastActive("2025-09-13T08:00:00Z", NOW)).toBe("13 Sep 2025")
  })

  it("counts Lagos days, not the reader's — 23:30 WAT is still today", () => {
    // 22:30Z is 23:30 on the Lagos clock of the same day; a reader further
    // west must not see that sign-in dated to yesterday.
    expect(lastActive("2026-09-13T22:30:00Z", NOW)).toBe("Today")
    // And 00:30 WAT on the 13th — 23:30Z on the 12th — is today too.
    expect(lastActive("2026-09-12T23:30:00Z", NOW)).toBe("Today")
  })

  it("dashes a student who has never signed in, and an unreadable instant", () => {
    expect(lastActive(null, NOW)).toBe("—")
    expect(lastActive("", NOW)).toBe("—")
    expect(lastActive("not-a-date", NOW)).toBe("—")
  })
})

describe("levelChips", () => {
  it("offers the registry's levels in ascending order", () => {
    expect(levelChips([level(4, 400), level(1, 100), level(2, 200)])).toEqual([
      { label: "100L", id: 1 },
      { label: "200L", id: 2 },
      { label: "400L", id: 4 },
    ])
  })

  it("carries the Level id, which is what the server filters on", () => {
    expect(levelChips([level(7, 300)])[0]).toEqual({ label: "300L", id: 7 })
  })

  it("leaves out a level with no numeric value rather than offering '—'", () => {
    expect(levelChips([level(9, 0), level(1, 100)])).toEqual([
      { label: "100L", id: 1 },
    ])
  })

  it("collapses two rows sharing a numeric value to one chip", () => {
    expect(levelChips([level(1, 100), level(5, 100)])).toEqual([
      { label: "100L", id: 1 },
    ])
  })

  it("is empty before the registry's levels have arrived", () => {
    expect(levelChips(undefined)).toEqual([])
  })
})

describe("rollFilters", () => {
  const view = (over: Partial<RollView> = {}): RollView => ({
    ...ROLL_START,
    ...over,
  })

  it("asks for one page at the drawn size", () => {
    expect(rollFilters(ROLL_START)).toEqual({ page: 1, limit: ROLL_PAGE_SIZE })
    expect(ROLL_PAGE_SIZE).toBe(10)
  })

  it("asks the server for the page the pager is on", () => {
    expect(rollFilters(view({ page: 6 })).page).toBe(6)
  })

  it("sends the search to the server, trimmed", () => {
    expect(rollFilters(view({ query: "  okafor " })).search).toBe("okafor")
  })

  it("leaves search off entirely when the box is empty or blank", () => {
    expect(rollFilters(view({ query: "   " }))).not.toHaveProperty("search")
    expect(rollFilters(ROLL_START)).not.toHaveProperty("search")
  })

  it("sends the chosen level as the Level FK the endpoint validates", () => {
    // Not the numeric value: ListStudentsRequest takes `currentLevelId`, and
    // a numeric `level` is dropped — the chip would filter nothing.
    expect(
      rollFilters(view({ level: { label: "200L", id: 2 } })).current_level_id
    ).toBe(2)
  })

  it("leaves the level off for 'All'", () => {
    expect(rollFilters(ROLL_START)).not.toHaveProperty("current_level_id")
  })

  it("sends a status when one is chosen, and omits it otherwise", () => {
    expect(rollFilters(view({ status: "SUSPENDED" })).status).toBe("SUSPENDED")
    expect(rollFilters(ROLL_START)).not.toHaveProperty("status")
  })

  it("carries every filter together, so the server applies them before its limit", () => {
    expect(
      rollFilters({
        page: 3,
        query: "okafor",
        level: { label: "400L", id: 4 },
        status: "GRADUATED",
      })
    ).toEqual({
      page: 3,
      limit: 10,
      search: "okafor",
      current_level_id: 4,
      status: "GRADUATED",
    })
  })
})

describe("rollPages", () => {
  it("divides the server's count by the page size", () => {
    expect(rollPages(184206)).toBe(18421)
    expect(rollPages(20)).toBe(2)
    expect(rollPages(21)).toBe(3)
  })

  it("is one page when nothing matches, never zero", () => {
    expect(rollPages(0)).toBe(1)
  })
})

describe("rollFooter", () => {
  it("counts the whole roll, not the page in front of the reader", () => {
    // The sentence's last clause has always been drawn; the count beside it
    // used to be the size of one fetch, which made the clause a lie.
    expect(rollFooter(1, 184206)).toBe(
      "Page 1 of 18421 · 184,206 students shown · full roll paginates server-side"
    )
  })

  it("says which page of how many", () => {
    expect(rollFooter(3, 45)).toBe(
      "Page 3 of 5 · 45 students shown · full roll paginates server-side"
    )
  })

  it("reads as the last page that exists when asked for one past the end", () => {
    expect(rollFooter(9, 12)).toBe(
      "Page 2 of 2 · 12 students shown · full roll paginates server-side"
    )
  })

  it("stays on page 1 of 1 when no student matches", () => {
    expect(rollFooter(1, 0)).toBe(
      "Page 1 of 1 · 0 students shown · full roll paginates server-side"
    )
  })
})

/*
 * The roll's wiring, read off the source.
 *
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * page or the table; these guard that the request carries the filters, that
 * the count comes from the server, and that the client-side sweep the table
 * used to do has not come back. The convention is W3-P-1's.
 */
const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the portal page's student roll", () => {
  const page = code("app/(portal)/portal/page.tsx")

  it("asks the server for the filtered page, not a fixed first hundred", () => {
    expect(page).toMatch(
      /usersQueryOptions\.students\.roll\(admin, rollFilters\(rollView\)\)/
    )
    expect(page).not.toMatch(/students\.roll\(admin, \{ limit: 100 \}\)/)
  })

  it("hands the table the server's total and the view it reads", () => {
    expect(page).toMatch(/total=\{rollTotal\}/)
    expect(page).toMatch(/view=\{rollView\}/)
    expect(page).toMatch(/onView=\{setRollView\}/)
    expect(page).toMatch(/rollTotal = studentsQuery\.data\?\.total \?\? 0/)
  })

  it("builds the chips from the registry's levels, not from the page", () => {
    expect(page).toMatch(/levels=\{levelChips\(levelsQuery\.data\?\.data\)\}/)
    expect(page).not.toMatch(/levelsPresent/)
  })

  it("holds no previous answer under a new question", () => {
    // The key under this query moves with the shell (list/mine), with every
    // filter and with the session. A placeholder is the observer's own last
    // answer and qc.clear() does not reach it, so holding one would put
    // 100L's rows and 100L's total under the 200L chip just pressed, and one
    // person's roll in front of whoever signs in next.
    const from = page.indexOf("const studentsQuery = useQuery({")
    const to = page.indexOf("const roll = (studentsQuery.data")

    expect(from).toBeGreaterThan(-1)
    expect(to).toBeGreaterThan(from)
    expect(page.slice(from, to)).not.toMatch(/placeholderData/)
  })

  it("opens every session and every shell on an unfiltered first page", () => {
    // The typed search, the level chip and the page number are state, not
    // cache: clearing the query client does not touch them. Carried across a
    // sign-out they greet the next person with a stranger's search term;
    // carried across a shell switch they ask "My students" for page 5 of a
    // roll of three.
    const switchFrom = page.indexOf("onSwitchRole={")
    const switchTo = page.indexOf("notices={portalBell(")
    // The teardown is `endPortalSession` now, not the body of the onSignOut
    // prop: the session-timeout ruling (bundle 46 §71) ends a session two more
    // ways — 60 minutes idle and the 12-hour cap — and all three run the same
    // reset. Which is the point of this test rather than a complication of it:
    // there is one place the roll is reset, and every ending goes through it.
    // Memoised since the onUnauthorized hook came to depend on its identity.
    const signOutFrom = page.indexOf(
      "const endPortalSession = useCallback(() => {"
    )
    const signOutTo = page.indexOf('cardsDispatch({ type: "signOut" })')

    expect(switchTo).toBeGreaterThan(switchFrom)
    expect(switchFrom).toBeGreaterThan(-1)
    expect(signOutTo).toBeGreaterThan(signOutFrom)
    expect(signOutFrom).toBeGreaterThan(-1)

    expect(page.slice(switchFrom, switchTo)).toMatch(
      /setRollView\(ROLL_START\)/
    )
    expect(page.slice(signOutFrom, signOutTo)).toMatch(
      /setRollView\(ROLL_START\)/
    )

    // And both endings reach it: the avatar's Sign out, and the engine's
    // onEnd — which is the idle timeout and the absolute cap alike.
    expect(page).toMatch(/onSignOut=\{\(\) => \{[\s\S]*?endPortalSession\(\)/)
    expect(page).toMatch(/onEnd: endPortalSession,/)
  })
})

describe("the student roll table", () => {
  const table = code("modules/portal/components/StudentRoll.tsx")

  it("draws the rows the server sent, sweeping none of them itself", () => {
    // The defect: the table filtered and sliced the rows it was handed, so
    // a level chip reached one fetch and the footer counted that fetch.
    expect(table).not.toMatch(/students\.filter\(/)
    expect(table).not.toMatch(/\.slice\(p \* size/)
    expect(table).toMatch(/const rows = students/)
  })

  it("takes its pill tones from the status map, not a three-status one", () => {
    expect(table).toMatch(/statusTone\(s\.status\)/)
    expect(table).not.toMatch(/STATUS\[s\.status\]/)
  })

  it("pages through the view, and stops at the server's last page", () => {
    expect(table).toMatch(/enabled=\{view\.page > 1\}/)
    expect(table).toMatch(/enabled=\{view\.page < pages\}/)
    expect(table).toMatch(/rollFooter\(view\.page, total\)/)
  })
})
