import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * One sweep for the apostrophe ruling, over every console/portal/learn module.
 *
 * README:484-485: "Copy is design: straight quotes stay straight; multi-line
 * instructions stay multi-line. 'Improving' copy while lifting is a
 * substitution error." Every lifted string whose canvas source is a straight
 * apostrophe has to render one.
 *
 * `&rsquo;` is the right-single-quotation-mark entity — it renders U+2019, a
 * curly apostrophe. `&apos;` renders U+0027, the straight one the canvases
 * draw. Both satisfy react/no-unescaped-entities, so the rule is no reason to
 * prefer the curly entity; only the raw apostrophe in JSX text is forbidden.
 * The drawings settle which of the two is correct, and the Marketing
 * Intelligence canvas contains 461 straight apostrophes and not one curly.
 *
 * Three per-file pins already guard the sites closed in waves 1-4
 * (LogUpgradeDialog, ProvisioningPanel, MediaTab). This is the file-agnostic
 * backstop: a new `&rsquo;` anywhere under src/modules reddens here, whether
 * or not that surface ever gets a pin of its own.
 */

const MODULES = "src/modules"

/**
 * Comments are stripped before the search, the same way the shipped MediaTab
 * pin strips them (MediaTab.test.ts, `source`). The ruling is about what the
 * surface renders; prose *about* the entity is not a render of it, and
 * MediaTab.tsx's docblock quotes `&rsquo;` precisely to explain why its
 * footnote avoids it.
 */
const withoutComments = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

function sourceFiles(dir: string): string[] {
  const out: string[] = []

  for (const entry of readdirSync(path.resolve(process.cwd(), dir), {
    withFileTypes: true,
  })) {
    const rel = `${dir}/${entry.name}`

    if (entry.isDirectory()) {
      out.push(...sourceFiles(rel))
      continue
    }

    if (!/\.tsx?$/.test(entry.name)) continue
    // The suites themselves quote both entities, in assertions and in the
    // prose explaining them. They are not rendered copy.
    if (/\.test\.tsx?$/.test(entry.name)) continue

    out.push(rel)
  }

  return out
}

const FILES = sourceFiles(MODULES)

const carrying = (pattern: RegExp): string[] =>
  FILES.filter((file) =>
    pattern.test(
      withoutComments(readFileSync(path.resolve(process.cwd(), file), "utf8"))
    )
  )

/**
 * Sites the sweep knows about and is not asserting away.
 *
 * Nothing is excused for being hard to change: each entry says why the fix
 * does not belong to this sweep, and the entry goes when the reason does.
 *
 * Both exception lists are a FLOOR, not an exact match: the assertions below
 * subtract them and require the remainder to be empty. That is deliberate and
 * it is the only shape that is safe here, because neither exception file
 * belongs to this slice — SecretsCard.tsx is held by W5-A11Y-1-CONSOLE-DRAWER
 * and ScheduleLiveClass.tsx by W5-A11Y-1-PORTAL, both in flight. An exact
 * `toEqual` would be strict in both directions, so the correct fix by the
 * slice that owns the file (exactly the swap the SecretsCard note below
 * invites) would redden a suite neither of us owns and neither of us may
 * edit. It would also be order-sensitive, so a second exception added out of
 * readdir order would fail for nothing.
 *
 * The cost is that a cleared entry is no longer auto-detected as stale. That
 * is the right trade: a new curly apostrophe anywhere still reddens (the
 * assertion stays load-bearing in the direction that matters), and a stale
 * entry is inert prose. The staleness that IS worth catching — an entry
 * naming a file that no longer exists — is still asserted, below.
 */
const KNOWN_CURLY_ENTITY: Record<string, string> = {
  // Ruled, NOT fixed here: "on this school&rsquo;s live host". The file is
  // held by another slice of this wave (W5-A11Y-1-CONSOLE-DRAWER), so the
  // one-entity edit would collide with work in flight.
  //
  // The reason recorded when this site was first skipped — that &apos; would
  // trip react/no-unescaped-entities — is wrong, and was already disproved by
  // the code around it. The rule forbids a raw apostrophe in JSX text, not the
  // entity: ProvisioningPanel.tsx has shipped "the form&apos;s answers" past
  // it since wave 1, and ComputeCard.tsx, two files along in this same drawer,
  // shipped "institution&apos;s name" before this sweep touched anything.
  // Whoever holds the file next makes the swap, with no design question in it,
  // and deletes this entry in the same change. The sweep will not flag the
  // entry as stale on its own — see the floor note above for why it cannot.
  "src/modules/institutions/drawer/SecretsCard.tsx":
    "held by W5-A11Y-1-CONSOLE-DRAWER; ruled straight, swap still owed",
}

/**
 * A literal U+2019 is a different case from the entity: sometimes it is the
 * lift. The canvases are not uniform, so each site is checked against its own
 * drawing rather than swept.
 */
const KNOWN_CURLY_LITERAL: Record<string, string> = {
  // Faithful: Institution Portal.dc.html:1656 draws "the room’s own register"
  // with U+2019. (The same canvas draws it straight at :756 — the drawing is
  // inconsistent, the lift is not wrong.)
  "src/modules/portal/components/ScheduleLiveClass.tsx":
    "IP:1656 draws U+2019 here; the lift is faithful",
}

describe("the &rsquo; sweep (README:484-485)", () => {
  it("reads a whole tree of modules, not an empty list", () => {
    // The sweep is only worth its assertions if it actually walked something.
    // A recursive walk that quietly matches nothing passes every test under
    // it, which is the failure this project has already paid for twice with
    // shell globs that expanded to nothing.
    expect(FILES.length).toBeGreaterThan(200)
    expect(FILES).toContain(
      "src/modules/platform-media/components/UploadMediaDialog.tsx"
    )
    expect(FILES).not.toContain(
      "src/modules/platform-media/components/UploadMediaDialog.test.ts"
    )
  })

  it("leaves no &rsquo; in rendered copy outside the named exception", () => {
    expect(
      carrying(/&rsquo;/).filter((file) => !(file in KNOWN_CURLY_ENTITY))
    ).toEqual([])
  })

  it("names a reason for every exception it carries", () => {
    // Both lists, because both are floors now: an entry that survives its own
    // file being deleted or moved would silently widen the floor.
    for (const [file, reason] of [
      ...Object.entries(KNOWN_CURLY_ENTITY),
      ...Object.entries(KNOWN_CURLY_LITERAL),
    ]) {
      expect(
        FILES,
        `${file} is stale — it is no longer a module source`
      ).toContain(file)
      expect(reason.length).toBeGreaterThan(20)
    }
  })

  it("keeps a literal U+2019 only where the canvas draws one", () => {
    expect(
      carrying(/’/).filter((file) => !(file in KNOWN_CURLY_LITERAL))
    ).toEqual([])
  })
})

describe("the sites this sweep swept", () => {
  const source = (file: string) =>
    readFileSync(path.resolve(process.cwd(), file), "utf8")

  /**
   * Nine of the fifteen carry a canvas string, and every one of those nine
   * canvas lines draws U+0027. The other six are console-authored prose with
   * no drawing behind them; they take &apos; so the swept files are
   * consistent, which is the only claim being made about them.
   */
  it.each([
    ["src/modules/billing/components/RevenueSummary.tsx", "at today&apos;s"],
    ["src/modules/institutions/drawer/EscalateDialog.tsx", "tenant&apos;s"],
    ["src/modules/institutions/drawer/ComputeCard.tsx", "doesn&apos;t"],
    ["src/modules/institutions/drawer/ComputeCard.tsx", "institution&apos;s"],
    ["src/modules/institutions/drawer/ExportProfileDialog.tsx", "you&apos;ll"],
    [
      "src/modules/institutions/drawer/ExportProfileDialog.tsx",
      "it&apos;s ready",
    ],
    [
      "src/modules/platform-media/components/UploadMediaDialog.tsx",
      "school&apos;s catalogue",
    ],
    [
      "src/modules/platform-media/components/UploadMediaDialog.tsx",
      "school&apos;s platform",
    ],
    [
      "src/modules/platform-media/components/UploadMediaDialog.tsx",
      "you&apos;ll be notified",
    ],
  ])("%s renders the canvas apostrophe in %s", (file, fragment) => {
    expect(source(file)).toContain(fragment)
  })

  it.each([
    ["src/modules/institutions/drawer/FileStorageCard.tsx", "server&apos;s"],
    /*
     * `InfrastructureTab.tsx` / "InnoDB&apos;s" IS STRUCK, not forgotten.
     *
     * The sentence it named — "Row counts are InnoDB's own estimate, not a
     * count — exact totals are on the Students and Lecturers tabs" — was
     * console prose this surface authored. The canvas closes the Database
     * card after its table rows (MI:3185-3200) and draws nothing under them,
     * so the sentence went with the fidelity lift and the entry has to go
     * with it.
     *
     * Leaving a struck site on this list is how the list stops being read:
     * it reddens for a sentence nobody is supposed to restore, and the next
     * reader learns to re-add the prose rather than strike the row.
     */
    ["src/modules/billing/components/RateEditorDialog.tsx", "plan&apos;s"],
    [
      "src/modules/platform-operations/components/CourseImportPanel.tsx",
      "&apos;s own records",
    ],
    [
      "src/modules/platform-operations/components/DirectoryPanel.tsx",
      "institution&apos;s records",
    ],
    [
      "src/modules/platform-observability/components/InstitutionObservabilityPanel.tsx",
      "institution&apos;s database",
    ],
  ])("%s carries console prose with %s", (file, fragment) => {
    expect(source(file)).toContain(fragment)
  })
})
