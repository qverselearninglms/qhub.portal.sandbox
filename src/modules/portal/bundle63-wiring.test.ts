import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * Rulings 6 and 7 of README bundle 63 live in pure functions, tested beside
 * them (discussions.test.ts, courses.test.ts, platform-media/copy.test.ts).
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * components that call them; this guards the other half — that the components
 * still do, and have not gone back to the calendar or the copy those
 * functions replaced.
 */

const SRC = path.resolve(process.cwd(), "src")

function source(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
}

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return source(rel)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("Start discussion's date control (ruling 6)", () => {
  const start = code("modules/portal/components/StartDiscussion.tsx")

  it("draws its cells from closingDays, so Ungraded is inert", () => {
    expect(start).toMatch(/\bclosingDays\(isGraded,/)
    expect(start).not.toMatch(/\bcalDays\(/)
  })

  it("draws the note under the grid from dueNote, so Ungraded says it never closes", () => {
    expect(start).toMatch(/\bdueNote\(isGraded,/)
    expect(start).not.toMatch(/\bclosingDateNote\(/)
  })

  it('keeps the label "Closes on" as drawn (IP39:1639)', () => {
    expect(start).toContain(
      '<div style={{ fontSize: 12, color: "var(--txt3)" }}>Closes on</div>'
    )
  })

  it("clears the picked day when Ungraded is chosen", () => {
    expect(start).toMatch(/\bpickGrading\(/)
  })
})

describe("the catalogue's copy (ruling 7)", () => {
  it("draws the empty line from catalogueEmptyLine", () => {
    const catalogue = code("modules/portal/components/CourseCatalogue.tsx")

    // Bundle 67's ruling 42 adds the reader's role: ruling 7's sentence is
    // the admin's, and a lecturer with nothing assigned gets their own.
    expect(catalogue).toMatch(/\bcatalogueEmptyLine\(q, isAdmin\)/)
    expect(catalogue).not.toMatch(/\bSIS\b/)
  })

  it("draws the page's sub-line and footer from catalogueSub and catalogueFooter", () => {
    const page = code("app/(portal)/portal/page.tsx")

    expect(page).toContain("sub={catalogueSub(admin, catalogue.length)}")
    expect(page).toContain("footer={catalogueFooter(admin)}")
    expect(page).not.toMatch(/\bSIS\b/)
  })

  it("draws the upload dialog's no-match line from its constant", () => {
    const dialog = code(
      "modules/platform-media/components/UploadMediaDialog.tsx"
    )

    expect(dialog).toContain("empty={COURSE_NOT_IN_CATALOGUE}")
    expect(dialog).not.toMatch(/\bSIS\b/)
  })
})
