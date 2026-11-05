import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { DrawerTableFooter } from "@/modules/institutions/drawer/DrawerTableFooter"
import {
  TableFooter,
  type TableFooterProps,
} from "@/modules/platform-shared/TableFooter"

/**
 * The drawer's paging footer, and the console's, which are two drawings.
 *
 * The drawer draws this footer tighter and smaller than the console draws its
 * own — `padding:11px 22px` against `14px 24px`, 12px type against 12.5px,
 * `5px 11px`/`8px` buttons against `6px 12px`/`9px` — and the shipped drawer
 * panes were rendering the console's. The fix is a SECOND component, because
 * two of the shared footer's four consumers are console surfaces and changing
 * its constants would un-lift seven drawn footers to fix two drawer panes.
 *
 * So the load-bearing assertion in this file is not that the drawer footer is
 * now right. It is that BOTH are right at once: a fix that reached into
 * `platform-shared/TableFooter` would satisfy every drawer assertion here and
 * fail the console block at the bottom.
 */

const ROOT = process.cwd()
const MODULE = path.join(ROOT, "src/modules")

function source(rel: string): string {
  return readFileSync(path.join(MODULE, rel), "utf8")
}

/** D-41's three, as every console table offers them. */
const PROPS: TableFooterProps = {
  summary: "8 of 118 students",
  label: "Page 1 of 15",
  canPrev: false,
  canNext: true,
  prev: () => {},
  next: () => {},
  size: 8,
  sizes: [8, 16, 32],
  setSize: () => {},
}

const drawer = renderToStaticMarkup(createElement(DrawerTableFooter, PROPS))
const console_ = renderToStaticMarkup(createElement(TableFooter, PROPS))

/* ------------------------------------------- the drawer's drawn measurements */

describe("the drawer footer carries the drawer's drawing (MI:2865, MI:2924)", () => {
  it("is padded 11px 22px, not the console's 14px 24px", () => {
    expect(drawer).toContain("padding:11px 22px")
    expect(drawer).not.toContain("padding:14px 24px")
  })

  it("sets 12px type on the whole footer, not 12.5px", () => {
    expect(drawer).toContain("font-size:12px")
    expect(drawer).not.toContain("font-size:12.5px")
  })

  it("rules it off the table above with the drawn line, in the drawn colour", () => {
    expect(drawer).toContain("border-top:1px solid var(--line2)")
    expect(drawer).toContain("color:var(--txt3)")
  })

  it("draws Previous and Next at 5px 11px with an 8px radius", () => {
    // Both buttons, counted: an assertion on one would pass on a footer that
    // left the other on the console's measurements.
    expect((drawer.match(/padding:5px 11px/g) ?? []).length).toBe(2)
    expect((drawer.match(/border-radius:8px/g) ?? []).length).toBe(2)
    expect(drawer).not.toContain("padding:6px 12px")
    expect(drawer).not.toContain("border-radius:9px")
    expect(drawer).toContain(">Previous</button>")
    expect(drawer).toContain(">Next</button>")
  })

  it("sets the page label at 11.5px, where the console sets 12px", () => {
    expect(drawer).toMatch(
      /font-size:11\.5px;color:var\(--txt4\)[^>]*>Page 1 of 15</
    )
  })

  it("greys the end it is already at and lights the one it can reach", () => {
    // The canvas's own two colours (MI:6007-6008).
    expect(drawer).toMatch(/color:var\(--txt4\)[^>]*>Previous</)
    expect(drawer).toMatch(/color:var\(--txt2\)[^>]*>Next</)
    expect(drawer).toContain('disabled=""')
  })

  it("prints the sentence about the whole set, not only the page", () => {
    expect(drawer).toContain("8 of 118 students")
  })
})

/* --------------------------------------- the undrawn control the ruling keeps */

describe("the Rows control, undrawn here and ruled anyway (D-41)", () => {
  it("still offers the three sizes every console table offers", () => {
    // The drawn drawer footer has no size picker at all — only a page label
    // and the two buttons. Dropping it to match the drawing would fight
    // bundle 12's decision and redden `PeopleTab.test.ts`.
    expect(drawer).toContain(">Rows:</div>")
    expect(drawer).toContain(">8</button>")
    expect(drawer).toContain(">16</button>")
    expect(drawer).toContain(">32</button>")
  })

  it("marks the current size the way the canvas's own pager marks it", () => {
    // `pager()` (MI:6009-6012) derives `sizes` once for the console tables and
    // the drawer tables alike, so this treatment is lifted rather than chosen
    // for a control the drawer does not draw.
    expect(drawer).toMatch(/font-weight:600;color:var\(--accent\)[^>]*>8</)
    expect(drawer).toMatch(/font-weight:400;color:var\(--txt4\)[^>]*>16</)
    expect(drawer).toMatch(/font-weight:400;color:var\(--txt4\)[^>]*>32</)
  })
})

/* ------------------------------- the console's drawing, which must not move */

describe("the shared console footer is untouched by the drawer's fix", () => {
  it("still carries the console's padding and type size", () => {
    // MI:654, :727, :915, :1689, :2154, :2245, :2352 — seven drawn footers.
    expect(console_).toContain("padding:14px 24px")
    expect(console_).toContain("font-size:12.5px")
  })

  it("still draws its buttons at 6px 12px with a 9px radius", () => {
    expect((console_.match(/padding:6px 12px/g) ?? []).length).toBe(2)
    expect((console_.match(/border-radius:9px/g) ?? []).length).toBe(2)
  })

  it("still sets its page label at 12px", () => {
    expect(console_).toMatch(
      /font-size:12px;color:var\(--txt4\)[^>]*>Page 1 of 15</
    )
  })

  it("is a different drawing from the drawer's, not the same one twice", () => {
    // The whole point of the second component. If a later pass folds them
    // back together, this is the line that says so.
    expect(console_).not.toBe(drawer)
  })
})

/* --------------------------------------------------- who reads which drawing */

describe("each surface takes the footer drawn for it", () => {
  it.each([
    "institutions/drawer/PeopleTab.tsx",
    "institutions/drawer/TicketsTab.tsx",
  ])("%s takes the drawer's", (file) => {
    const code = source(file)

    expect(code).toContain(
      'from "@/modules/institutions/drawer/DrawerTableFooter"'
    )
    expect(code).toContain("<DrawerTableFooter")
    expect(code).not.toContain('from "@/modules/platform-shared/TableFooter"')
  })

  it.each([
    "platform-ops-overview/components/OperationsPage.tsx",
    "tickets/components/TicketQueueTable.tsx",
  ])("%s keeps the console's", (file) => {
    const code = source(file)

    expect(code).toContain('from "@/modules/platform-shared/TableFooter"')
    expect(code).not.toContain("DrawerTableFooter")
  })
})
