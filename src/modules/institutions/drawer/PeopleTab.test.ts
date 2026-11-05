import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The institution drawer's People tab: the student roll and the teaching
 * staff table (G27).
 *
 * These pin what the draft draws and the shipped tab did not — the title
 * "Teaching staff", the staff-ID placeholder, "DAYS SEEN · MONTH" read as
 * "{n} of {days in the Lagos month}", the live dot beside LAST ACTIVE, the
 * drawn load scale in the --warn token, the status segment keyed on the
 * status an institution actually stores (with no "Probation", D-06), the
 * programmes dropdown, and a pager that asks the API for a page instead of
 * reading two hundred rows and slicing them here.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { answer, asked } = vi.hoisted(() => ({
  answer: { current: null as unknown },
  asked: { current: null as Record<string, unknown> | null },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

/**
 * B139 §6d's "Add lecturer" renders inside the Lecturers tab now, and it reads
 * the operator's grants. Mocked HOLDING `institutions.update`, so these tests
 * exercise the tab as the operator who can actually invite sees it — the
 * card's own suite is where the refusal posture is asserted.
 */
vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: ["institutions.update"],
    can: (permission: string) => permission === "institutions.update",
  }),
}))

/**
 * AND ITS DEPARTMENT SELECT'S READ. Both suites drive `useQuery` by CALLING
 * `queryFn`, so the card's own read runs here against a stubbed `apiClient`
 * that has no `get` — mocked at the service, as the operations read beside it
 * already is.
 */
vi.mock(
  "@/modules/platform-programmes/services/platform-programmes.service",
  () => ({
    platformProgrammesService: { departments: () => Promise.resolve([]) },
    platformProgrammeKeys: {
      all: ["platform-programmes"] as const,
      departments: (tenantId: number) =>
        ["platform-programmes", "departments", tenantId] as const,
    },
  })
)

vi.mock("@tanstack/react-query", () => ({
  // Calling the query function is what records the page the tab asked the API
  // for; the answer is handed back synchronously.
  /*
   * KEYED NOW, because the Lecturers tab holds a SECOND read — B139 §6d's
   * department select, under `["platform-programmes", …]`. Handing that one
   * the directory's envelope would give the card an object where it expects a
   * list, and the tab would throw rather than fail an assertion.
   */
  useQuery: ({
    queryKey,
    queryFn,
  }: {
    queryKey: readonly unknown[]
    queryFn: () => unknown
  }) => {
    queryFn()

    return queryKey[0] === "platform-programmes"
      ? { data: [], isPending: false }
      : { data: answer.current, isPending: false }
  },
  /*
   * §6d's invite is a mutation, and the card calls both of these at render.
   * Stubbed rather than driven: what the invite DOES is asserted in the
   * card's own suite, and these tests are about the tab around it.
   */
  useMutation: () => ({ mutate: () => {}, isPending: false }),
  useQueryClient: () => ({ invalidateQueries: () => {} }),
}))

vi.mock("@/modules/platform-operations/services/operations.service", () => ({
  operationsService: {
    directory: (_tenantId: number, params: Record<string, unknown>) => {
      asked.current = params

      return Promise.resolve(answer.current)
    },
  },
}))

import {
  PeopleTab,
  STUDENT_STATUSES,
  daysInMonthWat,
  daysSeenCell,
  lastActiveCell,
  loadBar,
  peopleFooter,
  programmeOptions,
} from "@/modules/institutions/drawer/PeopleTab"
import type {
  DirectoryPage,
  DirectoryPerson,
} from "@/modules/platform-operations/types"

const SOURCE = readFileSync(
  path.resolve(process.cwd(), "src/modules/institutions/drawer/PeopleTab.tsx"),
  "utf8"
)

/** The source with its line breaks flattened, so prettier's wrapping is not a test. */
const FLAT = SOURCE.replace(/\s+/g, " ")

/**
 * The same, with whole-line comments dropped first, so a handler reads as the
 * calls it makes and the sentence explaining why is not part of the assertion.
 */
const CODE = SOURCE.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\s+/g, " ")

function person(over: Partial<DirectoryPerson> = {}): DirectoryPerson {
  return {
    id: 1,
    identifier: "UNN/2023/40112",
    name: "Ada Obi",
    email: null,
    affiliation: "Computer Science",
    status: "ACTIVE",
    level: "200",
    cgpa: 4.12,
    lastActive: null,
    faculty: "Faculty of Physical Sciences",
    teachingCount: 3,

    /*
     * Served since S8.12 and typed at S8.15, when the console's lecturer load
     * row became the first surface to read them. This fixture names them so
     * the shape is complete; PeopleTab draws none of the three.
     */
    teachingUnits: 9,
    coordinating: null,
    designation: null,
    teachingCodes: ["CSC 201"],
    studentLoad: 420,
    mediaCount: 2,
    daysSeenThisMonth: 12,
    ...over,
  }
}

function page(over: Partial<DirectoryPage> = {}): DirectoryPage {
  return {
    total: 4,
    perPage: 8,
    currentPage: 1,
    lastPage: 1,
    windowLimited: false,
    ...over,
  }
}

function render(
  kind: "students" | "lecturers",
  rows: DirectoryPerson[] = [],
  meta: DirectoryPage = page()
) {
  answer.current = { data: rows, total: meta.total, meta }

  return renderToStaticMarkup(
    createElement(PeopleTab, { tenantId: 7, kind, shortName: "KASU" })
  )
}

describe("the teaching staff table's drawn strings (G27, MI:2579-2591)", () => {
  it("is titled Teaching staff, not Lecturers", () => {
    const markup = render("lecturers", [person()])

    expect(markup).toContain("Teaching staff")
    expect(markup).not.toContain(">Lecturers<")
  })

  it("searches by staff ID, as the canvas writes the placeholder", () => {
    const markup = render("lecturers", [person()])

    expect(markup).toContain('placeholder="Search name, staff ID, department…"')
    expect(markup).not.toContain("staff no")
  })

  it("names the month the days were seen in, in the column head", () => {
    const markup = render("lecturers", [person()])

    expect(markup).toContain("DAYS SEEN · MONTH")
    expect(markup).not.toContain(">DAYS SEEN<")
  })

  it("keeps the roll's own title and placeholder", () => {
    const markup = render("students", [person()])

    expect(markup).toContain("Student roll")
    expect(markup).toContain('placeholder="Search name, matric no, programme…"')
  })
})

describe("DAYS SEEN · MONTH (MI:7418)", () => {
  it("reads the count against the days that month has", () => {
    // 19 Sep 2026: September has 30.
    expect(daysSeenCell(12, new Date("2026-09-19T09:00:00Z"))).toBe("12 of 30")
  })

  it("counts the month the Lagos clock is in, not the browser's", () => {
    // 23:30Z on 31 January is already 1 February in Lagos — a 28-day month,
    // not January's 31.
    expect(daysInMonthWat(new Date("2026-01-31T23:30:00Z"))).toBe(28)
    expect(daysInMonthWat(new Date("2026-01-31T21:30:00Z"))).toBe(31)
  })

  it("knows a leap February from an ordinary one", () => {
    expect(daysInMonthWat(new Date("2024-02-10T09:00:00Z"))).toBe(29)
    expect(daysInMonthWat(new Date("2026-02-10T09:00:00Z"))).toBe(28)
  })

  it("says nothing it was not told, and never prints a nought", () => {
    expect(daysSeenCell(null, new Date("2026-09-19T09:00:00Z"))).toBe("—")
    expect(daysSeenCell(0, new Date("2026-09-19T09:00:00Z"))).toBe("—")
  })

  it("renders the cell in the row, mono and grey", () => {
    const markup = render("lecturers", [person({ daysSeenThisMonth: 12 })])
    const month = daysInMonthWat()

    expect(markup).toContain(`12 of ${month}`)
    expect(markup).not.toMatch(/>12<\/div>/)
  })
})

describe("the live dot beside LAST ACTIVE (MI:2616-2618)", () => {
  it("takes the accent for somebody seen today", () => {
    const cell = lastActiveCell(
      "2026-09-19T08:00:00Z",
      new Date("2026-09-19T17:00:00Z")
    )

    expect(cell.dot).toBe("var(--accent)")
  })

  it("reads 'today' on the Lagos calendar, not the browser's", () => {
    // 23:30Z on the 18th is 00:30 on the 19th in Lagos, so a reader looking
    // on the 19th sees somebody who has been seen today.
    const cell = lastActiveCell(
      "2026-09-18T23:30:00Z",
      new Date("2026-09-19T10:00:00Z")
    )

    expect(cell.dot).toBe("var(--accent)")
  })

  it("mutes the dot for somebody seen before today", () => {
    const cell = lastActiveCell(
      "2026-09-17T08:00:00Z",
      new Date("2026-09-19T10:00:00Z")
    )

    expect(cell).toEqual({ text: "17 Sep", dot: "var(--txt4)" })
  })

  it("says plainly when somebody has never signed in", () => {
    expect(lastActiveCell(null)).toEqual({
      text: "never",
      dot: "var(--txt4)",
    })
  })

  it("draws the dot on the staff row and leaves the roll's cell alone", () => {
    const staff = render("lecturers", [
      person({ lastActive: new Date().toISOString() }),
    ])

    expect(staff).toContain(
      'style="width:6px;height:6px;border-radius:999px;background:var(--accent);flex:0 0 6px"'
    )

    const roll = render("students", [
      person({ lastActive: new Date().toISOString() }),
    ])

    expect(roll).not.toContain(
      "border-radius:999px;background:var(--accent);flex:0 0 6px"
    )
  })
})

describe("STUDENT LOAD's scale and its amber (MI:7415-7416)", () => {
  it("runs the bar against the drawn ceiling of 2,500", () => {
    expect(loadBar(2500).pct).toBe(100)
    expect(loadBar(1250).pct).toBe(50)
    expect(loadBar(3000).pct).toBe(100)
  })

  it("goes amber past 1,800, not at it", () => {
    expect(loadBar(1800).heavy).toBe(false)
    expect(loadBar(1801).heavy).toBe(true)
  })

  it("colours the bar in the --warn token and never the count", () => {
    const markup = render("lecturers", [person({ studentLoad: 2000 })])

    expect(markup).toContain("background:var(--warn)")
    expect(markup).not.toContain("var(--series2)")
    expect(markup).toContain(">2,000</div>")
    expect(FLAT).not.toContain("series2")
  })
})

describe("the roll's status segment (MI:6829, D-06)", () => {
  it("offers the four drawn segments and no Probation", () => {
    const markup = render("students", [person()])

    expect(markup).toContain(">All</button>")
    expect(markup).toContain(">Active</button>")
    expect(markup).toContain(">Suspended</button>")
    expect(markup).toContain(">Graduated</button>")
    expect(markup).not.toContain("Probation")
  })

  it("is keyed on the status the institution stores, not on the label", () => {
    expect(STUDENT_STATUSES.map((s) => s.key)).toEqual([
      "",
      "ACTIVE",
      "SUSPENDED",
      "GRADUATED",
    ])
    expect(STUDENT_STATUSES.map((s) => s.label)).toEqual([
      "All",
      "Active",
      "Suspended",
      "Graduated",
    ])
  })

  it("narrows the roll through the request, never over the page", () => {
    // The defect this closes: the segment was applied to the rows the API had
    // already sent, so on a page of eight ACTIVE students "Suspended" drew
    // the empty line for an institution holding hundreds of suspended ones.
    // It is a parameter now, applied by the server before its limit.
    expect(CODE).toContain("...(status ? { status } : {})")
    expect(CODE).not.toContain("matchesFilters")
    expect(CODE).not.toContain("pageRows.filter(")
    expect(CODE).toContain("const rows = pageRows")
  })

  it("files the answer under the segment that asked for it", () => {
    // Left out of the key, every segment would read the last one's rows.
    expect(CODE).toContain("kind, search, status, programme, page, perPage,")
  })

  it("holds the last answer for a page turn and for nothing else", () => {
    // Now that the segment and the dropdown move the key, an ungated
    // placeholder would draw ACTIVE students under the "Suspended" segment
    // just pressed — the browser-side sweep's reading, reached another way.
    expect(CODE).toContain(
      "k[2] === tenantId && k[3] === kind && k[4] === search && k[5] === status && k[6] === programme && k[8] === perPage ? previous : undefined"
    )
    expect(CODE).not.toContain("placeholderData: (previous) => previous")
  })

  it("no longer builds the segments out of whatever the page happened to hold", () => {
    // The shipped tab read its segments off the rows, so a page without a
    // graduated student on it offered no Graduated segment at all.
    expect(CODE).not.toContain("new Set((data?.data ?? []).map")
    expect(CODE).toContain("STUDENT_STATUSES.map")
  })
})

describe("the programmes dropdown (MI:6834)", () => {
  it("opens on 'All programmes' and lists each programme once, in order", () => {
    expect(
      programmeOptions([
        person({ affiliation: "Law" }),
        person({ affiliation: "Computer Science" }),
        person({ affiliation: "Law" }),
        person({ affiliation: null }),
      ])
    ).toEqual([
      { key: "", label: "All programmes" },
      { key: "Computer Science", label: "Computer Science" },
      { key: "Law", label: "Law" },
    ])
  })

  it("filters the roll by the programme picked, server-side", () => {
    expect(CODE).toContain("...(programme ? { programme } : {})")
  })

  it("is drawn on the roll and not over the staff table", () => {
    expect(render("students", [person()])).toContain("All programmes")
    expect(render("lecturers", [person()])).not.toContain("All programmes")
  })
})

describe("server paging", () => {
  it("asks the API for a page rather than two hundred rows", () => {
    render("lecturers", [person()])

    expect(asked.current).toEqual({ kind: "lecturers", limit: 8, page: 1 })
  })

  it("pages at the sizes the console pages at everywhere (D-41)", () => {
    expect(CODE).toContain("const PAGE_SIZES = [8, 16, 32]")
  })

  it("varies the query by everything it asked for, so a page is not served stale", () => {
    expect(CODE).toContain(
      'queryKey: [ "platform", "directory", tenantId, kind, search, status, programme, page, perPage, ]'
    )
  })

  it("steps from the page the API says it served, not the one asked for", () => {
    expect(CODE).toContain(
      "prev={() => setPage((data?.meta?.currentPage ?? page) - 1)}"
    )
    expect(CODE).toContain(
      "next={() => setPage((data?.meta?.currentPage ?? page) + 1)}"
    )
  })

  it("returns to the first page whenever the set of people changes", () => {
    // Four handlers change what is being paged through: the search box, the
    // status segment, the programme dropdown and the page size.
    expect(CODE.match(/setPage\(1\)/g) ?? []).toHaveLength(4)
  })

  it("offers Previous and Next as the draft draws them", () => {
    const markup = render("lecturers", [person()], page({ lastPage: 3 }))

    expect(markup).toContain(">Previous</button>")
    expect(markup).toContain(">Next</button>")
    expect(markup).toContain("Page 1 of 3")
  })
})

describe("the footer under each table", () => {
  it("counts the roll against the institution's own total (MI:6849)", () => {
    expect(
      peopleFooter("students", 8, 1, page({ total: 40_000 })).summary
    ).toBe(
      "Showing 8 of 40000 students · search and filters run against the full roll server-side"
    )
  })

  it("says the drawn clause now that every filter is the server's", () => {
    // Withheld while the segment and the dropdown swept the page here; the
    // endpoint takes all three narrowings now, so the draft's closing clause
    // is a fact rather than a falsehood.
    expect(peopleFooter("students", 8, 1, page()).summary).toContain(
      "search and filters run against the full roll server-side"
    )
  })

  it("says of the faculty what is now true of it (MI:7423)", () => {
    expect(peopleFooter("lecturers", 4, 1, page()).summary).toBe(
      "Showing 4 · the full faculty directory is paginated server-side"
    )
  })

  it("reads its place from the answer, not from the page asked for", () => {
    const footer = peopleFooter(
      "students",
      8,
      9,
      page({ currentPage: 3, lastPage: 250 })
    )

    expect(footer.label).toBe("Page 3 of 250")
    expect(footer.canPrev).toBe(true)
    expect(footer.canNext).toBe(true)
  })

  it("greys Next at the last page the endpoint will answer", () => {
    const footer = peopleFooter(
      "students",
      8,
      250,
      page({ currentPage: 250, lastPage: 250 })
    )

    expect(footer.canNext).toBe(false)
    expect(footer.canPrev).toBe(true)
  })

  it("never invents a figure an older API did not send", () => {
    const footer = peopleFooter("students", 3, 1, undefined)

    expect(footer.summary).toBe(
      "Showing 3 of — students · search and filters run against the full roll server-side"
    )
    expect(footer.label).toBe("Page 1 of —")
    expect(footer.canNext).toBe(false)
    expect(footer.canPrev).toBe(false)
  })
})

describe("what the tab still says when it has nothing", () => {
  it("keeps the drawn empty lines", () => {
    expect(render("students", [])).toContain("match these")
    expect(render("lecturers", [])).toContain("match these")
  })

  it("reports an unreadable institution database rather than an empty roll", () => {
    answer.current = { data: [], total: 0, error: "SQLSTATE[HY000]" }

    const markup = renderToStaticMarkup(
      createElement(PeopleTab, {
        tenantId: 7,
        kind: "students",
        shortName: "KASU",
      })
    )

    expect(markup).toContain("could not be read")
  })
})

describe("the two tables are drawn differently, and now measure differently", () => {
  /**
   * ===================================================================
   * THE STAFF ROW WAS WEARING THE STUDENT ROW'S MEASUREMENTS
   * ===================================================================
   * Both tables render through one `Row`, and every geometry it set was the
   * STUDENT's. The student row is a byte-exact lift of MI:2848 — which is
   * precisely what made the staff row specific: this was not a house style
   * overriding the drawing, it was one row inheriting another's numbers.
   *
   * Seven of the staff grid's eight tracks differed, and so did the gutter,
   * the minimum width, the row padding, the avatar and the faculty
   * sub-line's offset. Pinned track by track against MI:2893, because a
   * single `toContain` on the grid string would pass on a template that had
   * drifted in any one column.
   */
  it("gives the student table MI:2848's geometry, exactly", () => {
    expect(SOURCE).toContain(
      '"140px minmax(0,1.4fr) minmax(0,1.2fr) 70px 70px 100px 110px"'
    )
    expect(SOURCE).toContain("columnGap: 16")
    expect(SOURCE).toContain('rowPadding: "11px 22px"')
    expect(SOURCE).toContain("minWidth: 900")
    expect(SOURCE).toContain("avatar: 28")
    expect(SOURCE).toContain("avatarFont: 10.5")
  })

  it("gives the staff table MI:2893's, which is not the student's", () => {
    expect(SOURCE).toContain(
      '"110px minmax(0,1.5fr) minmax(0,1.1fr) minmax(0,1.3fr) 150px 70px 95px 105px"'
    )
    expect(SOURCE).toContain("columnGap: 14")
    expect(SOURCE).toContain('rowPadding: "12px 22px"')
    expect(SOURCE).toContain("minWidth: 1060")
    expect(SOURCE).toContain("avatar: 30")
    expect(SOURCE).toContain("avatarFont: 11")
  })

  /** And none of the values it had taken from the student table survive. */
  it("keeps none of the measurements that leaked", () => {
    for (const leaked of ["minWidth: 1120", "minmax(0,1fr) 120px 70px 90px"]) {
      expect(
        SOURCE,
        `${leaked} is the staff row wearing the wrong number`
      ).not.toContain(leaked)
    }
  })

  /**
   * THE HEADER READS THE SAME GEOMETRY AS THE BODY, so a column cannot drift
   * out of alignment with its own heading — which is how this started: two
   * literals, one per place, and nothing holding them together.
   */
  it("measures the header and the body from one source", () => {
    const uses = SOURCE.match(/GEOMETRY\[kind\]\.grid/g) ?? []

    expect(uses.length).toBe(2)
    expect(SOURCE).not.toContain("STUDENT_GRID")
    expect(SOURCE).not.toContain("LECTURER_GRID")
  })

  /**
   * `margin-top:2px` at MI:2901. It is a small thing and it is the difference
   * between a two-line cell and two lines of text — the faculty sits UNDER
   * the department, and a department name alone is ambiguous across a
   * university of any size.
   */
  it("offsets the faculty line from the department above it", () => {
    expect(SOURCE).toContain("marginTop: 2")
  })
})

describe("the drawn row hover (MI:2848 students, MI:2893 lecturers)", () => {
  it("takes the console shell's two helpers rather than a second answer", () => {
    // Tolerant of prettier's trailing comma, not of a different module.
    expect(CODE).toMatch(
      /import \{ litRow, litRowHandlers,? \} from "@\/modules\/institutions\/components\/PlatformShell"/
    )
  })

  it("tracks the pointer and the keyboard apart", () => {
    // One boolean would put the wash out under a row the keyboard is still on
    // — `litRow`'s own rule, and the reason a bare `onMouseEnter` is forbidden
    // across this module by `focus-ring.test.ts`.
    expect(CODE).toContain(
      "const [hovered, setHovered] = useState<string | null>(null)"
    )
    expect(CODE).toContain(
      "const [focused, setFocused] = useState<string | null>(null)"
    )
    expect(CODE).not.toContain("onMouseEnter=")
  })

  it("gives the row all four listeners in one spread", () => {
    expect(CODE).toContain(
      "{...litRowHandlers(String(p.id), setHovered, setFocused)}"
    )
  })

  it("washes off the combined answer, in the drawn token", () => {
    expect(CODE).toContain(
      'litRow(hovered, focused) === String(p.id) ? "var(--row-hover)" : "transparent"'
    )
  })

  /*
   * Rendered, and read off the END of the row's own style attribute rather
   * than off the string "transparent", which the search box also sets. Each
   * table's drawn min-width identifies which row is being looked at, so one
   * table wired and the other left flat fails here — the shipped bug was on
   * both at once, and a half-fix has to be visible.
   */
  it("paints the students row's ground rather than leaving it unset", () => {
    expect(render("students", [person()])).toContain(
      "min-width:900px;box-sizing:border-box;background:transparent"
    )
  })

  it("paints the staff row's ground rather than leaving it unset", () => {
    expect(render("lecturers", [person()])).toContain(
      "min-width:1060px;box-sizing:border-box;background:transparent"
    )
  })
})

describe("the footer under both tables is the drawer's, not the console's", () => {
  it("renders at the drawn 11px 22px with 12px type", () => {
    const markup = render("students", [person()])

    expect(markup).toContain("padding:11px 22px")
    expect(markup).not.toContain("padding:14px 24px")
  })

  it("still offers D-41's three sizes, which this footer does not draw", () => {
    const markup = render("students", [person()])

    expect(markup).toContain(">Rows:</div>")
    expect(markup).toContain(">32</button>")
  })
})

/*
 * The staff row's own cell type (MI:2893-2916).
 *
 * The audit filed this as "three staff-table cells change font family or
 * size". There are FIVE, and one of them is the row's only NON-mono figure,
 * which is the kind of difference a reader corrects in the wrong direction.
 *
 * Every assertion below is rendered, and every one is DISCRIMINATING against
 * the students table — which is drawn differently in four of these five
 * places and must not move with them.
 */
describe("the staff row's drawn cell type", () => {
  const staff = () =>
    render("lecturers", [
      person({ studentLoad: 1234, mediaCount: 7, teachingCodes: ["CSC 201"] }),
    ])

  it("sets the teaching-codes line at 10.5px, not 11px", () => {
    /*
     * MI:2905. Scoped to the mono, because the FACULTY sub-line two cells
     * earlier is `font-size:11px; color:var(--txt4)` and IS drawn at 11px
     * (MI:2901) — a bare negative on "11px;color:var(--txt4)" would be
     * asserting against the wrong line and could only be satisfied by
     * breaking it.
     */
    const markup = staff()

    expect(markup).toContain(
      'class="qhub-mono" style="font-size:10.5px;color:var(--txt4)'
    )
    expect(markup).not.toContain(
      'class="qhub-mono" style="font-size:11px;color:var(--txt4)'
    )
  })

  it("leaves the faculty sub-line at its own drawn 11px", () => {
    // MI:2901, and it is the cell with no mono on it.
    expect(staff()).toContain(
      '<div style="font-size:11px;color:var(--txt4);white-space:nowrap'
    )
  })

  it("draws the student-load figure at 12.5px with NO mono", () => {
    /*
     * MI:2908 is `font-size:12.5px; color:var(--txt2)` and sets no
     * font-family, where the three cells beside it do. Asserted on the
     * figure's own TEXT, because the "{n} courses" line above it carries the
     * identical style — a match on the style alone would pass on a row where
     * only that line was right.
     */
    const markup = staff()

    expect(markup).toContain(
      '<div style="font-size:12.5px;color:var(--txt2)">1,234</div>'
    )
    expect(markup).not.toContain(
      '<div class="qhub-mono" style="font-size:12px;color:var(--txt2)">1,234</div>'
    )
  })

  it("sets the load bar off the figure by the drawn 5px", () => {
    // MI:2909. 4px shipped, and the bar is the only `margin-top` in the row.
    expect(staff()).toContain("margin-top:5px")
  })

  it("sets the MEDIA cell at 12.5px", () => {
    /*
     * MI:2913. Scoped to the cell's own mono class AND its value: three cells
     * in this row render `font-size:12.5px;color:var(--txt2)` once this fix
     * lands, so the bare style says nothing about which of them is right.
     */
    expect(staff()).toContain(
      '<div class="qhub-mono" style="font-size:12.5px;color:var(--txt2)">7</div>'
    )
  })

  it("sets the staff LAST ACTIVE cell at 12.5px", () => {
    // MI:2915 — and it is the only `gap:7px` in either row.
    expect(staff()).toMatch(/gap:7px;font-size:12\.5px;color:var\(--txt3\)/)
  })

  it("leaves the STUDENTS LAST ACTIVE cell at its own drawn 12px", () => {
    /*
     * MI:2857 draws 12px there. The guard that matters: a pass that "unified"
     * the two tables on 12.5px would satisfy every assertion above and fail
     * this one. The students row has no `gap:7px` live dot beside it, so the
     * two cells are told apart by the dot rather than by the size.
     */
    const markup = render("students", [person({ lastActive: null })])

    expect(markup).toContain('<div style="font-size:12px;color:var(--txt3)">')
    expect(markup).not.toMatch(/gap:7px;font-size/)
  })

  it("keeps the three cells the canvas DOES draw as monos", () => {
    // So the non-mono finding above cannot be "fixed" by taking the class off
    // the row wholesale: staff ID (MI:2894), teaching codes (MI:2905) and
    // DAYS SEEN (MI:2914) are all drawn `'Geist Mono', monospace`.
    const markup = staff()

    expect(markup).toContain(
      '<div class="qhub-mono" style="font-size:11.5px;color:var(--txt3)">UNN/2023/40112</div>'
    )
    expect(markup).toContain('class="qhub-mono" style="font-size:10.5px')
    expect(markup).toContain(
      '<div class="qhub-mono" style="font-size:12px;color:var(--txt3)">12 of'
    )
  })
})
