import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * B219 §34, confirmed by B222 §3.2 — "school", not "institution", everywhere a
 * school reads about itself. "One word, everywhere a school reads it."
 *
 * ===================================================================
 * WHY THESE FILES, AND WHY THEY WERE MISSED TWICE
 * ===================================================================
 * The original §34 sweep enumerated fifteen strings across nine files and
 * rewrote them. It never enumerated `(dashboard)` or `program-setup` at all —
 * the clause was read as being about the portal module, and these pages sit
 * outside it. They are nonetheless reached ONLY on the tenant host
 * (`src/proxy.ts:56-59`: "Only the tenant host reaches this — the platform
 * host has already sent everything outside the console to /platform above"),
 * so every word on them is a word a school reads about itself.
 *
 * THE CONSOLE IS NOT IN SCOPE AND IS NOT ASSERTED HERE. §34 keeps
 * "Institution" in the platform console, which is `src/app/(platform)` and
 * `src/modules/institutions` — a different audience looking at many schools at
 * once.
 *
 * ===================================================================
 * COMMENTS ARE EXCLUDED, DELIBERATELY
 * ===================================================================
 * Docblocks in this repo QUOTE §34's own wording, including the phrase "in the
 * institution portal" (`src/lib/tenant/chrome.ts:26-28`). A check that policed
 * every occurrence would force whoever next runs the sweep to corrupt a
 * citation to make it pass, so it reads the drawn text only — the same
 * discipline the shipped sweep commits used.
 */
const DRAWN = [
  "../../../modules/program-setup/components/ProgramSetupWizard.tsx",
  "../../../app/(dashboard)/admin/(routes)/academics/program-setup/page.tsx",
  "../../../app/(dashboard)/manager/(routes)/academics/program-setup/page.tsx",
] as const

/** The file with its comments stripped, so a quoted ruling is not read as copy. */
function drawnText(relative: string): string {
  const source = readFileSync(path.join(__dirname, relative), "utf8")

  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
}

describe("B219 §34 — a school is called a school on its own pages", () => {
  it.each(DRAWN)(
    "%s draws no 'institution' a school would read",
    (relative) => {
      /*
       * `label="Institution"` IS NOT IN THIS SET and must not be swept into it.
       * On an academic-record row it names the applicant's PREVIOUS institution —
       * a secondary school or polytechnic they attended, which is not the school
       * reading the page. Those live in my-application and review-applications,
       * neither of which is listed above.
       */
      expect(drawnText(relative)).not.toMatch(/\binstitution('s)?\b/i)
    }
  )

  /*
   * THE REPLACEMENTS THEMSELVES, so that deleting the sentences would also pass
   * the negative check above. A dropped sentence is not a fixed one.
   */
  it("says 'school' in the three sentences that used to say 'institution'", () => {
    const wizard = drawnText(DRAWN[0])

    expect(wizard).toContain(
      "No structure has been created for this school yet."
    )
    expect(wizard).toContain(
      "off unless the school issues GPA-bearing transcripts for it."
    )

    for (const page of [DRAWN[1], DRAWN[2]]) {
      expect(drawnText(page)).toContain(
        "Configure a programme for this school."
      )
    }
  })
})
