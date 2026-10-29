import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The console's assisted roll import: ROLL PENDING → PREVIEW → INGESTING →
 * RESULT, over the drawer's Students tab (console-modules-2:G01).
 *
 * These pin the four cards the draft draws (MI:2385-2508, logic MI:6748-6828)
 * with D-25 applied — "Rows updated" for the canvas's "Duplicates skipped",
 * and email + admission ref in the preview's sample — and the two things the
 * cards deliberately do NOT say: a method the console cannot read, and an
 * audit log the school has no row in.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

const { answer } = vi.hoisted(() => ({ answer: { current: null as unknown } }))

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
  // The card's only query is the run it is watching; calling the function is
  // what proves it asks for nothing when it has no run to ask about.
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

    return {
      data: queryKey[0] === "platform-programmes" ? [] : answer.current,
      isPending: false,
      isError: false,
      error: null,
    }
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
  operationsService: { directory: () => Promise.resolve(null) },
}))

import {
  IngestingCard,
  PreviewCard,
  ResultCard,
  RollImportCards,
  fileSize,
  isOpenRun,
  ownerTone,
  progressReading,
  rejectedRowsCsv,
  rejectedRowsFileName,
  resultStats,
  runFinished,
  sampleCell,
} from "@/modules/institutions/drawer/RollImportCards"
import type {
  RejectedRow,
  RollPreview,
  RollRun,
} from "@/modules/institutions/drawer/RollImportCards"
import { PeopleTab, rollPending } from "@/modules/institutions/drawer/PeopleTab"

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/RollImportCards.tsx"
  ),
  "utf8"
)

/** The source with whole-line comments dropped and its wrapping flattened. */
const CODE = SOURCE.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\s+/g, " ")

function preview(over: Partial<RollPreview> = {}): RollPreview {
  return {
    file: {
      name: "student_roll_2026.xlsx",
      columnsMatched: 6,
      columnsUnmatched: 1,
    },
    stats: {
      rowsInSheet: 18462,
      lookValid: 18450,
      willBeChecked: 12,
      alreadyOnRoll: 38,
    },
    mapping: [
      {
        theirs: "MATRIC_NO",
        ours: "matric no",
        field: "matric_number",
        note: "matched automatically",
        matched: true,
      },
      {
        theirs: "PHONE_2",
        ours: null,
        field: null,
        note: "no matching field — ignored unless you map it",
        matched: false,
      },
    ],
    fields: [{ field: "email", label: "email", required: true }],
    sampleColumns: [
      "email",
      "matric_number",
      "name",
      "programme",
      "level",
      "status",
      "admission_reference",
    ],
    sample: [
      [
        "a.okafor@gmail.com",
        "MAK/2024/50871",
        "Nakato Namuli",
        "Computer Science",
        "100",
        "ACTIVE",
        "ADM-2026-8841",
      ],
    ],
    ...over,
  }
}

function rejected(over: Partial<RejectedRow> = {}): RejectedRow {
  return {
    row: "Row 2114",
    rowNumber: 2114,
    reason:
      "Level “Year 7” — not a level this institution was provisioned with",
    fix: "Fix the level or add it in settings",
    owner: "REGISTRY",
    ...over,
  }
}

function run(over: Partial<RollRun> = {}): RollRun {
  return {
    ref: "ROLL-2026-0912",
    status: "COMPLETED",
    source: "CONSOLE",
    file: { name: "student_roll_2026.xlsx" },
    startedAt: "2026-09-12T08:55:00Z",
    finishedAt: "2026-09-12T09:00:00Z",
    progress: { rowsProcessed: 18462, percent: 100 },
    stats: {
      rowsInSheet: 18462,
      accepted: 18459,
      rejected: 3,
      rowsUpdated: 1,
    },
    failure: null,
    rejectedRows: [rejected()],
    ...over,
  }
}

describe("ROLL PENDING (MI:2387-2414)", () => {
  const card = () =>
    renderToStaticMarkup(
      createElement(RollImportCards, { tenantId: 7, rollPending: true })
    )

  it("opens the tab with the drawn badge and headline", () => {
    expect(card()).toContain("ROLL PENDING")
    expect(card()).toContain(
      "No students yet — the pipeline is armed, waiting on the registry"
    )
  })

  it("states the D3 column contract and the registered-account rule (D-25)", () => {
    const markup = card()

    expect(markup).toContain(
      "columns: email, matric no, name, programme, level, status, admission ref"
    )
    expect(markup).toContain(
      "a row must reference a registered account with an accepted admission"
    )
  })

  it("draws the three-step tracker, done / now / next", () => {
    const markup = card()

    expect(markup).toContain("Template issued")
    expect(markup).toContain("Awaiting the sheet")
    expect(markup).toContain("Validate &amp; import")
    // The step in progress is the accented one, and only that one.
    expect(markup.match(/background:var\(--accent-soft\)/g) ?? []).toHaveLength(
      1
    )
  })

  it("offers the upload and withholds the method switch the API has no verb for", () => {
    const markup = card()

    expect(markup).toContain("Upload the sheet now")
    expect(markup).not.toContain("Switch method")
  })

  it("says who validates what, in the drawn words", () => {
    expect(card()).toContain(
      "Every row validates against this school&#x27;s levels and programs · partial success names the rows that failed"
    )
  })

  it("is not drawn for an institution whose roll is not pending", () => {
    const markup = renderToStaticMarkup(
      createElement(RollImportCards, { tenantId: 7, rollPending: false })
    )

    expect(markup).not.toContain("ROLL PENDING")
    expect(markup).not.toContain("Upload the sheet now")
  })

  it("asks the API for nothing while it has no run to watch", () => {
    // The query function runs on every render in this mock; with no run
    // reference it must not reach the client, which is not there to reach.
    expect(() => card()).not.toThrow()
    expect(CODE).toContain("queryFn: () => (ref === null ? null : showRun(")
  })
})

describe("the tab's own reading of a pending roll (MI:6749)", () => {
  const page = {
    total: 0,
    perPage: 8,
    currentPage: 1,
    lastPage: 1,
    windowLimited: false,
  }

  it("is a roll with nobody on it, unfiltered and already answered", () => {
    expect(
      rollPending("students", false, false, { data: [], total: 0, meta: page })
    ).toBe(true)
  })

  it("is never a filter that happened to match nobody", () => {
    expect(
      rollPending("students", true, false, { data: [], total: 0, meta: page })
    ).toBe(false)
  })

  it("waits for the answer rather than announcing an empty roll while loading", () => {
    expect(rollPending("students", false, true, undefined)).toBe(false)
    expect(rollPending("students", false, false, undefined)).toBe(false)
  })

  it("says nothing about an institution whose database could not be read", () => {
    expect(
      rollPending("students", false, false, {
        data: [],
        total: 0,
        error: "SQLSTATE[HY000]",
      })
    ).toBe(false)
  })

  it("never draws over the staff table", () => {
    expect(
      rollPending("lecturers", false, false, { data: [], total: 0, meta: page })
    ).toBe(false)
  })

  it("reads the roll's whole total, not the page in front of it", () => {
    expect(
      rollPending("students", false, false, {
        data: [],
        total: 0,
        meta: { ...page, total: 40_000 },
      })
    ).toBe(false)
  })
})

describe("PREVIEW (MI:2416-2456)", () => {
  const card = (
    over: Partial<RollPreview> = {},
    size: string | null = "4.1 MB"
  ) =>
    renderToStaticMarkup(
      createElement(PreviewCard, {
        preview: preview(over),
        size,
        onCancel: () => {},
        onWrite: () => {},
      })
    )

  it("names the file, the rows read and that nothing has been written", () => {
    expect(card()).toContain(
      "student_roll_2026.xlsx — 18,462 rows read · nothing written yet"
    )
    expect(card()).toContain("4.1 MB")
  })

  it("prints the API's own note against each mapped column", () => {
    const markup = card()

    expect(markup).toContain("MATRIC_NO")
    expect(markup).toContain("matched automatically")
  })

  it("reads an unmatched column as ignored rather than as an error", () => {
    const markup = card()

    expect(markup).toContain("— not imported")
    expect(markup).toContain("no matching field — ignored unless you map it")
  })

  it("samples the drawn four columns AND D-25's email and admission ref", () => {
    const markup = card()

    expect(markup).toContain("a.okafor@gmail.com")
    expect(markup).toContain("MAK/2024/50871")
    expect(markup).toContain("Nakato Namuli")
    expect(markup).toContain("Computer Science")
    expect(markup).toContain("ADM-2026-8841")
  })

  it("counts the rows on the button that writes them", () => {
    expect(card()).toContain("Write 18,462 rows to the roll")
    expect(card()).toContain("Cancel — nothing was written")
  })

  it("states the idempotence rule on the card, as drawn", () => {
    expect(card()).toContain(
      "rows are matched on matric number; an existing student is updated, never created twice"
    )
  })

  it("commits the file and no column mapping — the importer cannot honour one", () => {
    expect(CODE).toContain('form.append("file", file)')
    expect(CODE).not.toContain('form.append("mapping"')
  })

  it("leaves the size off when the file it came from is not in hand", () => {
    expect(card({}, null)).not.toContain("MB")
  })
})

describe("the sample's cells", () => {
  const columns = ["email", "matric_number", "name"]

  it("reads a cell by the field the answer names, not by its position", () => {
    expect(sampleCell(["a@b.ng", "MAK/1", "Ada"], columns, "name")).toBe("Ada")
    // A column added ahead of it moves the value; the lookup follows.
    expect(
      sampleCell(["X", "a@b.ng", "MAK/1", "Ada"], ["extra", ...columns], "name")
    ).toBe("Ada")
  })

  it("prints an em-dash for a column the sheet did not have", () => {
    expect(sampleCell(["a@b.ng"], ["email"], "admission_reference")).toBe("—")
    expect(
      sampleCell([null, "MAK/1"], ["email", "matric_number"], "email")
    ).toBe("—")
    expect(sampleCell(["", "MAK/1"], ["email", "matric_number"], "email")).toBe(
      "—"
    )
  })

  it("sizes the file against the ceiling the API validates in", () => {
    expect(fileSize(4.1 * 1024 * 1024)).toBe("4.1 MB")
  })
})

describe("INGESTING (MI:2458-2475)", () => {
  const card = (over: Partial<RollRun> = {}) =>
    renderToStaticMarkup(
      createElement(IngestingCard, {
        run: run({
          status: "RUNNING",
          finishedAt: null,
          progress: { rowsProcessed: 7000, percent: 38 },
          stats: {
            rowsInSheet: 18462,
            accepted: 6998,
            rejected: 2,
            rowsUpdated: 0,
          },
          rejectedRows: null,
          ...over,
        }),
      })
    )

  it("draws the drawn title, the percentage and the live counters", () => {
    const markup = card()

    expect(markup).toContain("Importing the roll — Excel / CSV upload")
    expect(markup).toContain("38%")
    expect(markup).toContain("6,998")
    expect(markup).toContain("accepted")
    expect(markup).toContain("rejected · named in the result")
  })

  it("reads an unmeasurable run as — and never as nought per cent", () => {
    const unmeasured = { rowsProcessed: 0, percent: null }

    expect(progressReading(run({ progress: unmeasured }))).toEqual({
      label: "—",
      percent: null,
    })

    const markup = card({ progress: unmeasured })

    expect(markup).toContain(">—</div>")
    expect(markup).not.toContain(">0%<")
    // The bar sweeps instead of sitting at nothing.
    expect(markup).toContain("animation:qhub-roll-sweep")
  })

  it("runs the bar to the percentage a measurable run reports", () => {
    expect(card()).toContain("width:38%")
    expect(card()).not.toContain("animation:qhub-roll-sweep")
  })

  it("says the import does not need the page open", () => {
    expect(card()).toContain(
      "Runs as a queued job — close this page and the import continues; the result waits here"
    )
  })

  it("takes the run the commit handed back until the first poll answers", () => {
    // Otherwise ROLL PENDING flashes back into the gap between committing and
    // reading the run for the first time.
    expect(CODE).toContain("opened.ref === ref ? opened : null")
    expect(CODE).toContain("setOpened(started)")
  })

  it("watches a run only while it can still change", () => {
    expect(isOpenRun(run({ status: "QUEUED" }))).toBe(true)
    expect(isOpenRun(run({ status: "RUNNING" }))).toBe(true)
    expect(isOpenRun(run({ status: "COMPLETED" }))).toBe(false)
    expect(isOpenRun(run({ status: "FAILED" }))).toBe(false)
    expect(isOpenRun(null)).toBe(false)
  })
})

describe("RESULT (MI:2477-2508)", () => {
  const card = (over: Partial<RollRun> = {}) =>
    renderToStaticMarkup(
      createElement(ResultCard, {
        run: run(over),
        onDismiss: () => {},
        onReupload: () => {},
        onDownload: () => {},
      })
    )

  it("heads the card with the students that are now live", () => {
    expect(card()).toContain("Roll imported — 18,459 students now live")
    expect(card()).toContain("Accepted rows are already live on the roll")
  })

  it("does not claim a row in the school's audit log that an assisted run has not got", () => {
    // RunRollImport::record() early-returns without a starter, and a console
    // run has none by design — the platform trail holds it, the school's does
    // not. The drawn clause is withheld rather than reworded.
    expect(card()).not.toContain("audit log")
  })

  it("counts the four stats with D-25's relabel and never the canvas's", () => {
    const markup = card()

    expect(markup).toContain("Rows in the sheet")
    expect(markup).toContain("Accepted")
    expect(markup).toContain("Rejected")
    expect(markup).toContain("Rows updated")
    expect(markup).not.toContain("Duplicates skipped")
  })

  it("sub-lines the updated-rows stat in the words bundle 45 draws", () => {
    // MI:7073 draws label, value and sub together; ruling 40 (README:1546-
    // 1547) is the relabel. Nothing about this stat is written here.
    expect(resultStats(run())[3]).toEqual({
      label: "Rows updated",
      value: "1",
      sub: "already on the roll · refreshed, never duplicated",
      color: "var(--txt)",
    })
  })

  it("has dropped the sub the lift used to write for this stat", () => {
    // The stat's sub was the lift's own sentence until b45 drew one. The
    // preview card's "never created twice" IS drawn (MI:2561) and stays -
    // this pins that only the stat's sub went.
    expect(CODE).not.toContain("already on the roll · updated")
    expect(CODE).toContain(
      "an existing student is updated, never created twice."
    )
  })

  it("names every rejected row, with whose move it is", () => {
    const markup = card()

    expect(markup).toContain("1 ROW REJECTED")
    expect(markup).toContain("Row 2114")
    expect(markup).toContain("Fix the level or add it in settings")
    expect(markup).toContain("REGISTRY")
    expect(markup).toContain(
      "nothing partial about a row — each either landed or is named below"
    )
  })

  it("counts more than one rejection in the plural", () => {
    const markup = card({
      rejectedRows: [
        rejected(),
        rejected({ rowNumber: 9807, row: "Row 9807" }),
      ],
    })

    expect(markup).toContain("2 ROWS REJECTED")
    expect(markup).toContain("Re-upload the 2 fixed rows")
  })

  it("tells the two owners apart by their drawn tones", () => {
    expect(ownerTone("REGISTRY")).toEqual({
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
    expect(ownerTone("QHUB")).toEqual({
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("offers the fixed rows back as a file and as a re-upload", () => {
    const markup = card()

    expect(markup).toContain("Re-upload the 1 fixed row")
    expect(markup).toContain("Download rejected rows (.csv)")
  })

  it("shows no grid, and neither action, for a run with nothing rejected", () => {
    const markup = card({ rejectedRows: null })

    expect(markup).not.toContain("REJECTED")
    expect(markup).not.toContain("Download rejected rows")
    expect(markup).not.toContain("Re-upload")
    // The run itself is still named.
    expect(markup).toContain("REF ROLL-2026-0912")
  })

  it("dates the run on the Lagos clock rather than saying 'just now' forever", () => {
    expect(runFinished(run())).toBe(
      "Run finished 12 Sep · 10:00 · REF ROLL-2026-0912"
    )
  })

  it("carries the reference alone when there is no finish time to print", () => {
    expect(runFinished(run({ finishedAt: null }))).toBe("REF ROLL-2026-0912")
  })
})

describe("the rejected rows as a file", () => {
  it("quotes every field and doubles the quotes inside one", () => {
    const csv = rejectedRowsCsv([
      rejected({
        reason: 'Programme "Marine Biology" is not in the catalogue, at all',
      }),
    ])

    expect(csv.split("\n")[0]).toBe('"row","reason","fix","owner"')
    expect(csv).toContain(
      '"Programme ""Marine Biology"" is not in the catalogue, at all"'
    )
  })

  it("names the file after the run it came out of", () => {
    expect(rejectedRowsFileName("ROLL-2026-0912")).toBe(
      "ROLL-2026-0912-rejected-rows.csv"
    )
  })

  it("writes the byte order mark Excel needs to read it as UTF-8", () => {
    expect(CODE).toContain("`\\uFEFF${rejectedRowsCsv(")
  })
})

describe("the cards over the Students tab", () => {
  /** A school with nobody on its roll — the tab the four cards are for. */
  const tab = (kind: "students" | "lecturers") => {
    answer.current = {
      data: [],
      total: 0,
      meta: {
        total: 0,
        perPage: 8,
        currentPage: 1,
        lastPage: 1,
        windowLimited: false,
      },
    }

    return renderToStaticMarkup(
      createElement(PeopleTab, { tenantId: 7, kind, shortName: "KASU" })
    )
  }

  it("draws the import above the roll, not inside it", () => {
    const markup = tab("students")

    expect(markup.indexOf("ROLL PENDING")).toBeGreaterThan(-1)
    expect(markup.indexOf("ROLL PENDING")).toBeLessThan(
      markup.indexOf("Student roll")
    )
  })

  it("names the assisted path on the roll's own line (D-25, README 1240-1241)", () => {
    const markup = tab("students")

    expect(markup).toContain(
      "Read-only — the institution owns its records · the REGISTRY owns the import"
    )
    expect(markup).toContain(
      "this console runs the same flow on their behalf when asked"
    )
  })

  it("leaves the staff table's line unqualified — there is no assisted path into it", () => {
    const markup = tab("lecturers")

    expect(markup).toContain("Read-only — the institution owns its records<")
    expect(markup).not.toContain("ROLL PENDING")
  })
})
