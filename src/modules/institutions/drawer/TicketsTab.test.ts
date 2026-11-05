import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The institution drawer's Tickets tab draws priority P1–P3, like every other
 * ticket surface, through the one shared map in tickets/types.
 *
 * It used to print the stored enum (URGENT, HIGH, NORMAL) with its own
 * two-tone rule, and its composer offered LOW–URGENT pills. These pin the
 * canvas P map on the rows, the P-labels on the pills, and the write going
 * back out as the enum.
 *
 * They also pin what the tab filters by: the drawn date presets and the
 * shared custom range, which clear each other, over one page of the API's
 * answer rather than the whole queue.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { rows, asked, meta } = vi.hoisted(() => ({
  rows: { current: [] as unknown[] },
  asked: { current: null as Record<string, unknown> | null },
  meta: { current: null as Record<string, number> | null },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/tickets/hooks/use-tickets", () => ({
  useTicketQueue: (params: Record<string, unknown>) => {
    asked.current = params

    return {
      data: {
        data: rows.current,
        meta: meta.current ?? {
          total: rows.current.length,
          currentPage: 1,
          lastPage: 1,
          openCount: rows.current.length,
          unassignedCount: 0,
        },
      },
    }
  },
  useLogTicketForTenant: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/modules/tickets/components/TicketDrawer", () => ({
  TicketDrawer: () => null,
}))

import {
  DATE_PRESETS,
  TicketsTab,
  chooseRange,
  choosePreset,
  clearRange,
  newTicketPayload,
  tabFooter,
  withinDateFilter,
  type DateFilter,
} from "@/modules/institutions/drawer/TicketsTab"
import type { Ticket, TicketPriority } from "@/modules/tickets/types"

const SOURCE = readFileSync(
  path.resolve(process.cwd(), "src/modules/institutions/drawer/TicketsTab.tsx"),
  "utf8"
)

/** The source with its line breaks flattened, so prettier's wrapping is not a test. */
const FLAT = SOURCE.replace(/\s+/g, " ")

/**
 * The same, with whole-line comments dropped first, so a handler reads as the
 * calls it makes and the sentence explaining why is not part of the assertion.
 */
const CODE = SOURCE.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\s+/g, " ")

function ticket(id: number, priority: TicketPriority): Ticket {
  return {
    id,
    reference: `TKT-${4400 + id}`,
    subject: `Subject ${id}`,
    category: "GENERAL",
    priority,
    status: "OPEN",
    raisedBy: null,
    createdAt: null,
    lastActivityAt: null,
  }
}

function render() {
  return renderToStaticMarkup(
    createElement(TicketsTab, {
      tenantId: 7,
      institution: "University of Lagos",
    })
  )
}

/** The PRIORITY column chip of each rendered row, in row order. */
function priorityChips(...priorities: TicketPriority[]) {
  rows.current = priorities.map((p, i) => ticket(i + 1, p))

  return [
    ...render().matchAll(
      /<span class="qhub-mono" style="font-size:10px;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/g
    ),
  ].map(([, color, background, label]) => ({ label, color, background }))
}

describe("the drawer Tickets tab PRIORITY column", () => {
  it("renders an URGENT row as P1 in the canvas P1 tone", () => {
    expect(priorityChips("URGENT")).toEqual([
      { label: "P1", color: "var(--neg)", background: "var(--neg-bg)" },
    ])
  })

  it("renders HIGH as P2 and NORMAL as P3 in their canvas tones", () => {
    expect(priorityChips("HIGH", "NORMAL")).toEqual([
      { label: "P2", color: "var(--warn)", background: "var(--warn-bg)" },
      { label: "P3", color: "var(--txt3)", background: "var(--panel)" },
    ])
  })

  /**
   * Bundle 67 ruling 13 (README:1487) puts the "· low" in the drawer meta,
   * not on the pill — so the fold stays byte-identical here, and this row
   * chip is what pins that it was not carried onto the chips as well.
   */
  it("folds a LOW row into P3, like every other ticket chip (README:1487)", () => {
    expect(priorityChips("LOW")).toEqual([
      { label: "P3", color: "var(--txt3)", background: "var(--panel)" },
    ])
    expect(priorityChips("LOW")).toEqual(priorityChips("NORMAL"))
  })
})

describe("the tab's filter row", () => {
  it("offers the drawn date presets, in the drawn order (ddTabs)", () => {
    rows.current = []

    const html = render()

    expect(DATE_PRESETS).toEqual([
      "All time",
      "Today",
      "Last 7 days",
      "Last 30 days",
    ])
    for (const preset of DATE_PRESETS) {
      expect(html).toContain(`>${preset}</button>`)
    }
    expect(html).toContain("Custom range")
  })

  /**
   * The "Any priority / P1 / P2 / P3" row this tab used to draw is in no
   * canvas: the draft puts the date presets and the range chip in that spot
   * (MI:2735-2746). The rows' own chips still carry the stored enum through
   * the shared map — that is what the PRIORITY column cases above pin — but
   * no filter pill is keyed on it here, because there is no such filter.
   */
  it("drops the undrawn priority filter row, pills and enum keys alike", () => {
    rows.current = []

    const html = render()

    expect(html).not.toContain(">Any priority</button>")
    expect(html).not.toContain(">P1</button>")
    expect(FLAT).not.toContain("PRIORITY_PILLS")
    expect(FLAT).not.toContain("PRIORITY_TO_ENUM")
    for (const word of ["Urgent", "High", "Normal"]) {
      expect(html).not.toContain(`>${word}</button>`)
    }
  })
})

describe("a preset and a custom range clear each other", () => {
  const range = { from: "2026-09-03", to: "2026-09-09" }

  it("drops the range when a preset is picked (ddTabs, MI:7268)", () => {
    expect(choosePreset("Last 7 days")).toEqual({
      preset: "Last 7 days",
      range: null,
    })
  })

  it("resets the preset to All time when a range is applied (rgApply)", () => {
    expect(chooseRange(range)).toEqual({ preset: "All time", range })
  })

  it("leaves nothing filtered once the range chip is cleared", () => {
    expect(clearRange({ preset: "All time", range })).toEqual({
      preset: "All time",
      range: null,
    })
  })

  it("never lights a preset pill while a range is on", () => {
    // What the row draws from: the pill is on only when its preset is the
    // chosen one AND no range has taken over.
    expect(FLAT).toContain(
      "const on = dates.preset === preset && dates.range === null"
    )
  })
})

describe("which tickets the date filter keeps", () => {
  const now = new Date("2026-09-19T09:00:00Z")

  function opened(createdAt: string | null): Ticket {
    return { ...ticket(1, "NORMAL"), createdAt }
  }

  function keeps(filter: DateFilter, createdAt: string | null): boolean {
    return withinDateFilter(opened(createdAt), filter, now)
  }

  const allTime: DateFilter = { preset: "All time", range: null }

  it("keeps everything on All time with no range", () => {
    expect(keeps(allTime, "2020-01-01T00:00:00Z")).toBe(true)
    expect(keeps(allTime, null)).toBe(true)
  })

  it("reads the preset on the Lagos day the ticket was opened", () => {
    const today: DateFilter = { preset: "Today", range: null }

    // 23:30Z on the 18th is already the 19th in Lagos.
    expect(keeps(today, "2026-09-18T23:30:00Z")).toBe(true)
    expect(keeps(today, "2026-09-18T09:00:00Z")).toBe(false)
  })

  it("reaches back the drawn number of days, and no further", () => {
    const week: DateFilter = { preset: "Last 7 days", range: null }

    expect(keeps(week, "2026-09-12T09:00:00Z")).toBe(true)
    expect(keeps(week, "2026-09-11T09:00:00Z")).toBe(false)
  })

  it("takes both ends of a custom range", () => {
    const filter: DateFilter = {
      preset: "All time",
      range: { from: "2026-09-03", to: "2026-09-09" },
    }

    expect(keeps(filter, "2026-09-03T06:00:00Z")).toBe(true)
    expect(keeps(filter, "2026-09-09T22:00:00Z")).toBe(true)
    expect(keeps(filter, "2026-09-10T06:00:00Z")).toBe(false)
  })

  it("never claims a ticket with no readable opening time for a range", () => {
    const filter: DateFilter = {
      preset: "All time",
      range: { from: "2026-09-03", to: "2026-09-09" },
    }

    expect(keeps(filter, null)).toBe(false)
    expect(keeps({ preset: "Today", range: null }, null)).toBe(false)
  })
})

describe("the tab reads one page of the API's answer", () => {
  it("asks for a page of this tenant's tickets, not the first 32 of all", () => {
    rows.current = []
    render()

    /*
     * `status: ""` — THE DRAWN DEFAULT. `dsTabs` is `["All", "Open",
     * "Resolved"]` (canvas:8175) and the canvas's initial state is
     * `dTixStatus: "All"` (canvas:5281), so a school's whole ticket history
     * is what the tab opens on. It opened on "open" before, which also meant
     * the two counts beside the head could never see a resolved ticket.
     *
     * NO `status` KEY AT ALL, because "All" is the ABSENCE of the filter and
     * not a value for it: the hook drops the empty key, so the API answers
     * the school's whole history rather than being asked for `status=""` and
     * having to interpret it. The segments are internal state and this file
     * renders to a static string, so the other two are covered by the order
     * guard below rather than by driving a click here.
     *
     * The `tenantId` is the part this case is named for and is unchanged: a
     * page of THIS school's tickets, not the first 32 of the estate's.
     */
    expect(asked.current).toEqual({
      tenantId: 7,
      page: 1,
      perPage: 8,
    })
  })

  it("draws the pager, worded off the API's own counts", () => {
    rows.current = [ticket(1, "HIGH")]
    meta.current = {
      total: 23,
      currentPage: 2,
      lastPage: 3,
      openCount: 90,
      unassignedCount: 4,
    }

    const html = render()

    // "· All" because that is the drawn default segment, not "· Open".
    expect(html).toContain("Showing 1 of 23 tickets in view · All")
    expect(html).toContain("Page 2 of 3")

    meta.current = null
  })

  it("reads its position from the answer, not from the page asked for", () => {
    expect(
      tabFooter(
        8,
        4,
        {
          total: 23,
          currentPage: 2,
          lastPage: 3,
          openCount: 0,
          unassignedCount: 0,
        },
        "Open"
      )
    ).toEqual({
      summary: "Showing 8 of 23 tickets in view · Open",
      label: "Page 2 of 3",
      canPrev: true,
      canNext: true,
    })
  })

  it("shows a dash for a count the API did not send, never a zero", () => {
    expect(tabFooter(0, 1, undefined, "All")).toEqual({
      summary: "Showing 0 of — tickets in view · All",
      label: "Page 1 of —",
      canPrev: false,
      canNext: false,
    })
  })
})

/**
 * Every control in the filter row narrows the list to a different set of
 * tickets, so every one of them has to send the reader back to page 1.
 *
 * The date filter used to be the exception. Because it is applied in the
 * browser to the page the API served, picking "Today" from page 3 filtered
 * page 3 alone and drew "No tickets match these filters." while today's
 * tickets sat on page 1 — the one screen where the filter looks broken rather
 * than merely narrow.
 *
 * The suite runs with no DOM (vitest.config.ts: environment "node", and the
 * React plugin cannot install against this dependency tree), so the handlers
 * cannot be clicked. These pin the wiring in the source instead, all five
 * resets together, so the next control added to the row has a shape to copy.
 */
describe("narrowing the list puts the reader back on page 1", () => {
  it("resets the page when the status tab changes", () => {
    expect(CODE).toContain("setStatus(t.key) setPage(1)")
  })

  it("resets the page when a date preset is picked", () => {
    expect(CODE).toContain("setDates(choosePreset(preset)) setPage(1)")
  })

  it("resets the page when the range chip is cleared", () => {
    expect(CODE).toContain("setDates(clearRange(dates)) setPage(1)")
  })

  it("resets the page when a custom range is applied", () => {
    expect(CODE).toContain("setDates(chooseRange(range)) setPage(1)")
  })

  it("resets the page when the page size changes", () => {
    expect(CODE).toContain("setPerPage(n) setPage(1)")
  })

  it("leaves no date-filter write that forgets the page", () => {
    // Everything each setDates call is followed by, within the handler.
    const tails = CODE.split("setDates(")
      .slice(1)
      .map((tail) => tail.slice(0, 80))

    expect(tails.length).toBe(3)
    expect(tails.filter((t) => !t.includes("setPage(1)"))).toEqual([])
  })
})

describe("the drawer composer's Create ticket", () => {
  it.each([
    ["P1", "URGENT"],
    ["P2", "HIGH"],
    ["P3", "NORMAL"],
  ] as const)("writes %s as %s", (level, stored) => {
    expect(
      newTicketPayload({
        tenantId: 7,
        subject: "  Video delivery failing  ",
        body: "  Since 03:02 WAT  ",
        priority: level,
      })
    ).toEqual({
      tenantId: 7,
      subject: "Video delivery failing",
      body: "Since 03:02 WAT",
      priority: stored,
    })
  })

  it("sends what newTicketPayload builds, starting on the drawn P2", () => {
    expect(SOURCE).toMatch(/log\.mutate\(\s*newTicketPayload\(/)
    expect(SOURCE).toMatch(/useState<PriorityLevel>\("P2"\)/)
    expect(SOURCE).not.toMatch(/"LOW"/)
  })

  /**
   * The composer's pills are the level's own tone, not the accent every other
   * pill on the surface uses: P1 red, P2 amber, P3 grey, so the priority
   * being written is readable from the pill rather than only from its letter.
   */
  it("draws the composer pills in the level's tone, not the accent", () => {
    expect(FLAT).toContain("const tone = PRIORITY_TONES[p]")
    expect(FLAT).toContain('color: on ? tone.color : "var(--txt3)"')
    expect(FLAT).toContain('background: on ? tone.background : "transparent"')
    expect(FLAT).toContain(
      'border: `1px solid ${on ? tone.color : "var(--line-strong)"}`'
    )
  })

  it("greys the disabled Create button on --line-strong, as drawn", () => {
    expect(FLAT).toContain(
      'background: ready ? "var(--accent)" : "var(--line-strong)"'
    )
  })

  it("drops the draft on Cancel rather than keeping it (ntCancel)", () => {
    expect(FLAT).toMatch(
      /const discardDraft = \(\) => \{ setComposing\(false\) setSubject\(""\) setBody\(""\) setNewPriority\("P2"\) \}/
    )
    expect(FLAT).toContain("onClick={discardDraft}")
  })

  it("says what creating the ticket starts, in the drawn words", () => {
    expect(FLAT).toContain(
      "Opens against {institution} · first-response SLA starts when you create it"
    )
    expect(FLAT).not.toContain("as raised by us, not by them")
  })
})

/* ──────────── the drawn segment order, default and count ───────────────── */

/**
 * Three findings in one head row. The order and the default both come from
 * the draft — `dsTabs: ["All", "Open", "Resolved"]` (canvas:8175) with
 * `dTixStatus: "All"` (canvas:5281) — and the count beside them was counting
 * a different thing from what it was drawn to count.
 */
describe("the Tickets head row as drawn", () => {
  it("offers the three segments in the drawn order", () => {
    rows.current = []

    const html = render()
    const order = ["All", "Open", "Resolved"].map((label) =>
      html.indexOf(label)
    )

    expect(order.every((at) => at > -1)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it("counts open AND resolved over the school's whole set", () => {
    /*
     * `dTixNote` (canvas:8184) counts `dTixAll`, both halves. It shipped
     * "{N} open · {M} shown", where the second figure was the length of the
     * page after client-side date filtering — a different thing counted, and
     * on the old "Open" default there were no resolved rows on the page to
     * count at all.
     *
     * The figures come from the API scoped to this school, because
     * `openCount` and `resolvedCount` beside them are the whole ESTATE's by
     * design — reusing those would print the estate's numbers on one
     * school's tab.
     */
    rows.current = [ticket(1, "HIGH")]
    meta.current = {
      total: 23,
      currentPage: 1,
      lastPage: 3,
      openCount: 90,
      unassignedCount: 4,
      tenantOpenCount: 4,
      tenantResolvedCount: 11,
    }

    const html = render()

    expect(html).toContain("4 open · 11 resolved")
    expect(html).not.toContain("shown")
    // The estate's 90 must not leak onto one school's tab.
    expect(html).not.toContain("90 open")
  })

  it("falls back to a page count, not to the estate's, on an older API", () => {
    // A console deployed ahead of the API loses precision, not correctness:
    // it counts tickets rather than rows shown, and still never the estate.
    rows.current = [ticket(1, "HIGH")]
    meta.current = {
      total: 23,
      currentPage: 1,
      lastPage: 3,
      openCount: 90,
      unassignedCount: 4,
    }

    const html = render()

    expect(html).toContain("1 open · 0 resolved")
    expect(html).not.toContain("90 open")
  })
})

describe("the drawn row hover (MI:3089)", () => {
  it("takes the console shell's two helpers rather than a second answer", () => {
    expect(CODE).toMatch(
      /import \{ litRow, litRowHandlers,? \} from "@\/modules\/institutions\/components\/PlatformShell"/
    )
  })

  it("tracks the pointer and the keyboard apart", () => {
    /*
     * It matters more on this row than anywhere else in the drawer: the row is
     * `role="button"` with `tabIndex={0}`, so a keyboard really does land on
     * it, and a wash painted out of a lone hover boolean would leave it flat
     * while it was focused.
     */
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
      "{...litRowHandlers(String(ticket.id), setHovered, setFocused)}"
    )
  })

  it("washes off the combined answer, in the drawn token", () => {
    expect(CODE).toContain(
      'litRow(hovered, focused) === String(ticket.id) ? "var(--row-hover)" : "transparent"'
    )
  })

  it("paints every row's ground rather than leaving it unset", () => {
    rows.current = [ticket(1, "HIGH"), ticket(2, "LOW")]

    // Read off the END of the row's own style attribute — `cursor:pointer`
    // precedes it there and nowhere else on this tab — and COUNTED, so one
    // row wired and the rest left flat fails here.
    const washed = render().match(/cursor:pointer;background:transparent/g)

    expect(washed?.length).toBe(2)
  })

  it("leaves the ruled focus ring alone while it paints", () => {
    // The wash goes on the row's own style object, where the ring's 4px inset
    // already lives; an inline `outline` here would beat the sheet by cascade
    // origin and is forbidden module-wide by `focus-ring.test.ts`.
    expect(CODE).not.toMatch(/outline:\s*["'`]/)
    expect(CODE).toContain('margin: "0 4px"')
  })
})

describe("the footer under the queue is the drawer's, not the console's", () => {
  it("renders at the drawn 11px 22px, with 12px type", () => {
    rows.current = [ticket(1, "HIGH")]

    const html = render()

    expect(html).toContain("padding:11px 22px")
    expect(html).not.toContain("padding:14px 24px")
  })

  it("still offers D-41's three sizes, which this footer does not draw", () => {
    rows.current = [ticket(1, "HIGH")]

    const html = render()

    expect(html).toContain(">Rows:</div>")
    expect(html).toContain(">32</button>")
  })
})
