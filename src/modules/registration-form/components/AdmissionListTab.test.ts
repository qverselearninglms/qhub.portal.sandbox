import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE ADMISSION LIST ON THE CONSOLE — B143 §5, plus the two things that had to
 * be true before §5's card could mean anything.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const mocks = vi.hoisted(() => ({
  host: {
    current: { kind: "registry" } as
      | { kind: "registry" }
      | { kind: "console"; tenantId: number },
  },
  list: {
    current: {
      data: undefined as unknown,
      isError: false,
      error: null as unknown,
    },
  },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("sonner", () => ({ toast: { error: () => {}, success: () => {} } }))

/**
 * THE HOST IS MOCKED AT THE CONTEXT READ, not supplied through the provider.
 *
 * `createElement(Provider, { host, children })` was the first shape and it is
 * a lint error (`react/no-children-prop`); passing the child as the third
 * argument instead is a TYPE error, because React's `createElement` overload
 * requires every prop of P — `children` included — in the props object.
 *
 * `importOriginal` resolves both and keeps the thing actually under test
 * REAL: only `useRegistrationFormHost` is replaced, so
 * `admissionListIsWritable` and the two base functions still run their own
 * code against the host these tests name.
 */
vi.mock("@/modules/registration-form/host", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/modules/registration-form/host")>()

  return { ...actual, useRegistrationFormHost: () => mocks.host.current }
})

vi.mock("@/modules/registration-form/hooks/use-registration-form", () => ({
  useAdmissionList: () => mocks.list.current,
  useAdmissionUploads: () => ({ data: [], isError: false }),
  useCheckAdmissionList: () => ({ mutate: () => {}, isPending: false }),
  useImportAdmissionList: () => ({ mutate: () => {}, isPending: false }),
}))

import { AdmissionListTab } from "@/modules/registration-form/components/AdmissionListTab"
import {
  LIST_COLUMNS,
  NO_STUDENTS_MATCH,
  UPLOAD_HEADING,
  UPLOAD_HISTORY_HEADING,
} from "@/modules/registration-form/components/admission-list"
import {
  REGISTRY_HOST,
  consoleHost,
  type RegistrationFormHost,
} from "@/modules/registration-form/host"
import {
  GRANT_LABELS,
  READ_FAILED,
  READ_FAILED_BUTTON,
  grantRefusal,
} from "@/modules/platform-fee-collection/drawn"

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/registration-form/components/AdmissionListTab.tsx"
  ),
  "utf8"
)

/** The source with every comment dropped and its wrapping flattened. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\s+/g, " ")

/** The refused read, exactly as `EnsurePlatformPermission` sends it. */
const REFUSED = {
  status: 403,
  data: {
    message: "This action requires the contracts.read permission.",
    error: { code: "MISSING_PERMISSION", permission: "contracts.read" },
  },
}

const SERVED = {
  students: [],
  total: 0,
  registered: 0,
  matching: 0,
  fields: { matric: "Matric no" },
  limit: 60,
}

function tab(
  host: RegistrationFormHost = REGISTRY_HOST,
  draft: unknown = undefined,
  schoolIsLive = false
) {
  mocks.host.current = host

  return renderToStaticMarkup(
    createElement(AdmissionListTab, {
      draft: draft as never,
      mayWrite: true,
      schoolIsLive,
    })
  )
}

/** The markup with the entities React writes turned back into characters. */
function text(markup: string): string {
  return markup
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
}

beforeEach(() => {
  mocks.list.current = { data: SERVED, isError: false, error: null }
})

describe("B143 §5, as B144 §A2 re-rules it · no contracts.read", () => {
  /**
   * §5's FIRST LINE is the whole ruling: "Neither an empty list nor a zero:
   * it's a refusal that names the grant."
   *
   * THE DISCRIMINATING PAIR. Asserting the sentence appears would pass even if
   * the empty list were drawn underneath it; asserting the empty line is
   * ABSENT is what proves the body was replaced. `NO_STUDENTS_MATCH` is an
   * assertion about the school's roll, and over a 403 it is false.
   */
  it("replaces the body with a refusal that names the grant", () => {
    mocks.list.current = { data: undefined, isError: true, error: REFUSED }

    const markup = text(tab(consoleHost(7)))

    expect(markup).toContain(grantRefusal("contracts.read"))

    expect(markup).not.toContain(NO_STUDENTS_MATCH)
    expect(markup).not.toContain(UPLOAD_HEADING)

    /* The column headings are a claim about a roll too — all four go. */
    for (const column of LIST_COLUMNS) {
      expect(markup).not.toContain(`>${column}<`)
    }
  })

  /**
   * B144 §A2 — THE SHARED COMPOSER'S WORDS, and not this surface's own.
   *
   * §5 quoted a body naming the surface ("…to see the admission list") while
   * calling it "the standard grant-refusal card"; §4, same bundle, said the
   * composer composes. §A2 withdraws §5's wording.
   *
   * BOTH HALVES ARE ASSERTED: the composer's sentence is present, AND the
   * withdrawn one is gone — the second is what proves the withdrawal
   * happened rather than the two being rendered together.
   */
  it("says what the shared composer says, and not §5's own wording", () => {
    mocks.list.current = { data: undefined, isError: true, error: REFUSED }

    const markup = text(tab(consoleHost(7)))

    expect(markup).toContain(
      `Your role can't see this. Ask a platform owner for ${GRANT_LABELS["contracts.read"]}.`
    )

    expect(markup).not.toContain("to see the admission list")
  })

  /** §5 — "There's no Try again." It is an absence, so it is scanned for. */
  it("offers no retry, because a 403 is not a failure a button clears", () => {
    mocks.list.current = { data: undefined, isError: true, error: REFUSED }

    const markup = tab(consoleHost(7))

    expect(markup).not.toContain("<button")
    expect(markup).not.toContain(READ_FAILED_BUTTON)
    expect(markup).not.toContain(READ_FAILED)
  })

  /**
   * AND A GRANT WITH NO DRAWN LABEL FALLS THROUGH, which is §6a's rule in its
   * own words: such a grant "falls through to the generic failure rather than
   * being given an invented label".
   *
   * MEASURED, NOT ASSUMED. Mutating the gate to hand an unlabelled grant the
   * card with an empty label SURVIVED every other test in this file — so the
   * rule the refactor was written to preserve was not asserted anywhere, and
   * the card would have rendered "You need  to see the admission list." with a
   * hole in it. `institutions.update` is the live example: it is the console's
   * main write grant and it has no entry in `GRANT_LABELS`.
   */
  it("falls through for a grant nobody drew a label for", () => {
    /*
     * `institutions.suspend`, NOT `institutions.update` — and the swap is the
     * point.
     *
     * This test used `institutions.update` as its unlabelled example, with a
     * comment calling it "the live example: it is the console's main write
     * grant and it has no entry in `GRANT_LABELS`". B144 §A2 gave it one
     * ("Institutions · edit"), so the example stopped being unlabelled and
     * this test would have gone on passing for the wrong reason — the branch
     * it guards would now be taken, not skipped.
     *
     * `institutions.suspend` is one of the 37 grants a console route checks
     * that §A2 rules must have a label and that B144 does not word. See
     * `grants.labelled.test.ts`, which pins that list so this example stays
     * honest as Design words them.
     */
    mocks.list.current = {
      data: undefined,
      isError: true,
      error: {
        status: 403,
        data: {
          message: "This action requires the institutions.suspend permission.",
          error: {
            code: "MISSING_PERMISSION",
            permission: "institutions.suspend",
          },
        },
      },
    }

    const markup = text(tab(consoleHost(7)))

    expect(GRANT_LABELS["institutions.suspend"]).toBeUndefined()
    expect(markup).not.toContain("Ask a platform owner")
  })

  /**
   * AND A REFUSAL IS NOT EVERY FAILURE. An unreadable school database, a 500
   * or a dropped connection carries no `permission`, so §5's card must not be
   * drawn over it — the operator would be told to ask for a grant they already
   * hold. The ordinary body comes back.
   */
  it("draws the ordinary body for a failure that names no grant", () => {
    mocks.list.current = {
      data: undefined,
      isError: true,
      error: { status: 500, data: { message: "Server error (500)" } },
    }

    const markup = text(tab(consoleHost(7)))

    expect(markup).not.toContain("Ask a platform owner for it.")
  })
})

describe("§6e · when the console may write this list", () => {
  /**
   * WITHHELD, NOT DISABLED — and the condition changed under that rule.
   *
   * It used to be the HOST: `platform.php` had no `check`, `import` or
   * `uploads` on the console at all, so a disabled Choose file would have been
   * an affordance no backend could satisfy. All three exist now, and the
   * condition is the SCHOOL's state: B139 §6e keeps the console read-only once
   * a school passes go-live, and the server answers 409 there. Withholding is
   * still right for that state, and for the same reason — the capability is
   * not this host's for this school.
   */
  it("draws the three write cards for a school that is not live yet", () => {
    for (const markup of [
      text(tab(REGISTRY_HOST)),
      text(tab(consoleHost(7), undefined, false)),
    ]) {
      expect(markup).toContain(UPLOAD_HEADING)
      expect(markup).toContain(UPLOAD_HISTORY_HEADING)
    }
  })

  it("withholds them from the console once the school is live", () => {
    const live = text(tab(consoleHost(7), undefined, true))

    expect(live).not.toContain(UPLOAD_HEADING)
    expect(live).not.toContain(UPLOAD_HISTORY_HEADING)
  })

  /** The registrar keeps them after go-live; the list is the school's own. */
  it("keeps them on the registry after go-live", () => {
    const live = text(tab(REGISTRY_HOST, undefined, true))

    expect(live).toContain(UPLOAD_HEADING)
    expect(live).toContain(UPLOAD_HISTORY_HEADING)
  })

  /**
   * AND THE LIST TAKES THE ROW WHEN THEY GO. The canvas draws a two-column
   * tab; a `2 1 520px` basis with no sibling leaves the list in a narrow
   * strip with the page empty beside it.
   */
  it("gives the list the full width only when the write column is gone", () => {
    expect(tab(consoleHost(7), undefined, true)).toContain("flex:1 1 100%")
    expect(tab(consoleHost(7), undefined, false)).toContain("flex:2 1 520px")
    expect(tab(REGISTRY_HOST)).toContain("flex:2 1 520px")
  })

  /** Both hosts still read the list itself — §5 gates it, §7 does not. */
  it("reads the list on both hosts", () => {
    for (const host of [REGISTRY_HOST, consoleHost(7)]) {
      const markup = text(tab(host))

      for (const column of LIST_COLUMNS) {
        expect(markup).toContain(`>${column}<`)
      }

      expect(markup).toContain(NO_STUDENTS_MATCH)
    }
  })
})

describe("the order the refusal is checked in", () => {
  /**
   * THE GRANT CHECK RUNS BEFORE ANYTHING IS DERIVED FROM THE READ, which is
   * the same ordering `readState` keeps and for the same reason. Every line
   * after it reads `list.data` — `undefined` on a 403 — so the cap note, the
   * column headings and the empty state would each compose from nothing.
   *
   * Scanned in the source because the consequence is not visible in either
   * rendering: with the check late, the card still appears, having already
   * computed a page of claims about a roll nobody was allowed to read.
   */
  it("computes the refusal before the derived list state", () => {
    const refusal = CODE.indexOf("const refusedGrant")
    const derived = CODE.indexOf("const columns = list.data")

    expect(refusal).toBeGreaterThan(-1)
    expect(derived).toBeGreaterThan(-1)
    expect(refusal).toBeLessThan(derived)
  })
})

/**
 * B144 §E6's note — the console's withheld upload column, explained.
 *
 *   "the tab shows the list read-only. Note: 'Uploading from the console comes
 *    in a later update. {short}'s registry can upload the list in its own
 *    portal now.'"
 *
 * §7 WITHHOLDS THE THREE WRITE CARDS rather than disabling them, because the
 * console has no `check`, `import` or `uploads` route to satisfy them — and a
 * column that is simply absent reads as a screen that forgot something. The
 * note is what makes the absence legible, so it belongs in the same place the
 * withholding does.
 */
describe("B144 §C2(a) — the template's one line", () => {
  /**
   * THE HEADINGS ARE THE SERVER'S, and a source guard is what holds it.
   *
   * The download builds a Blob and clicks a link, so nothing a static render
   * can read says what went into the file — a mutant that handed `templateCsv`
   * a literal instead of `headings` survived every test in this suite, and
   * the file it produced would have had the wrong columns with the button
   * still working.
   *
   * `headings` is `Object.values(columns)` from `meta.fields`, which is why
   * the header row cannot drift from what the importer matches.
   */
  it("builds the file from the served headings and nothing else", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/registration-form/components/AdmissionListTab.tsx"
      ),
      "utf8"
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")

    expect(code).toContain("const body = templateCsv(headings)")

    /* And the sample row's inputs are gone with it. */
    expect(code).not.toContain("matricExample")
    expect(code).not.toContain('pinned("faculty")')
  })
})

/**
 * B139 §6e — WHICH SCHOOLS THE CONSOLE MAY UPLOAD FOR.
 *
 * This block used to be headed "why the console cannot upload" and asserted
 * the note on every console render. The note is now the AFTER-GO-LIVE state
 * only: §6e permits the console's upload until a school goes live and keeps it
 * read-only afterwards, and the three verbs exist on the console host now.
 *
 * The note's own words are kept rather than withdrawn — the capability moved,
 * so the state sentence stays for the state that still has it, which is what
 * the dropped-affordance rule asks for.
 */
describe("B139 §6e — which schools the console may upload for", () => {
  const DRAFT = { short: "KASU", settings: {}, steps: [] }

  it("tells a console operator which host does this once the school is live", () => {
    const markup = text(tab(consoleHost(7), DRAFT, true))

    expect(markup).toContain(
      "Uploading from the console comes in a later update. KASU's registry can upload the list in its own portal now."
    )
  })

  /*
   * THE PAIR THAT MATTERS. Before go-live the console gets the write cards and
   * not the note; a change that left the note on both states would read as the
   * capability never having arrived.
   */
  it("gives a console operator the upload itself before go-live", () => {
    const markup = text(tab(consoleHost(7), DRAFT, false))

    expect(markup).not.toContain("comes in a later update")
    expect(markup).toContain("Download template")
  })

  it("says nothing of the kind to the registry, which can always upload", () => {
    for (const live of [false, true]) {
      const markup = text(tab(REGISTRY_HOST, DRAFT, live))

      expect(markup).not.toContain("comes in a later update")
      /* The registry's own upload card is the proof it is not withheld there. */
      expect(markup).toContain("Download template")
    }
  })

  /**
   * NULL WITHOUT A SHORT NAME, because the second sentence names the school.
   * The first half would still be true on its own and is still not shipped
   * alone: half of a drawn sentence is a wording nobody drew.
   */
  it("draws nothing rather than half the sentence", () => {
    const markup = text(tab(consoleHost(7), { short: "  ", steps: [] }, true))

    expect(markup).not.toContain("comes in a later update")
    expect(markup).not.toContain("'s registry can upload")
  })
})
