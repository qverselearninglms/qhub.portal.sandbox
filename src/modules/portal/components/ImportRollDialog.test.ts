import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  commitLabel,
  csvNotice,
  failedNotice,
  importedNotice,
  isOpenRollRun,
  openRollRun,
  ownerTone,
  previewLine,
  previewStats,
  progressReading,
  rejectedRowsFileName,
  resultHeadline,
  resultStats,
  resultSub,
  rollPhase,
  sampleLine,
  ROLL_ACCEPT,
} from "@/modules/portal/components/ImportRollDialog"
import type { RollPreview, RollRejectedRow, RollRun } from "@/services/usersApi"

/**
 * "Import roll" — the four states, and the machine that decides which one.
 *
 * The suite runs without a DOM (vitest.config.ts says why), so the state
 * machine is driven as the function it is and the markup is read rather than
 * rendered. What it exists to catch is the pair of failures this surface is
 * exposed to: a phase that disagrees with the data behind it — a result card
 * over a run that is still going, a picker over a run that has finished — and
 * a drawn sentence quietly retyped into something the canvas does not say.
 */

const read = (file: string) =>
  readFileSync(path.resolve(process.cwd(), file), "utf8")

const source = read("src/modules/portal/components/ImportRollDialog.tsx")
const roll = read("src/modules/portal/components/StudentRoll.tsx")
const api = read("src/services/usersApi.ts")

/** The markup with the explaining comments stripped out. */
const code = source
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

/** The same, as one line — JSX collapses its own line breaks into spaces. */
const flat = code.replace(/\s+/g, " ")

const preview = (over: Partial<RollPreview> = {}): RollPreview => ({
  file: { name: "2026-27-roll.xlsx", columnsMatched: 6, columnsUnmatched: 1 },
  stats: {
    rowsInSheet: 412,
    lookValid: 396,
    willBeChecked: 16,
    alreadyOnRoll: 38,
  },
  mapping: [
    {
      theirs: "Mat. No",
      ours: "matric no",
      field: "matric_number",
      note: "matched · rows are keyed on this",
      matched: true,
    },
    {
      theirs: "Hostel Block",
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
  sample: [],
  ...over,
})

const run = (over: Partial<RollRun> = {}): RollRun => ({
  ref: "RUN-2026-0912",
  status: "COMPLETED",
  source: "PORTAL",
  file: { name: "2026-27-roll.xlsx" },
  startedAt: "2026-09-12T09:00:00.000Z",
  finishedAt: "2026-09-12T09:04:00.000Z",
  progress: { rowsProcessed: 412, percent: 100 },
  stats: { rowsInSheet: 412, accepted: 404, rejected: 6, rowsUpdated: 2 },
  failure: null,
  rejectedRows: null,
  ...over,
})

const rejectedRow = (over: Partial<RollRejectedRow> = {}): RollRejectedRow => ({
  row: "Row 41",
  rowNumber: 41,
  reason:
    "No account for a.bello@gmail.com — a student row must reference someone who already registered and holds an accepted admission.",
  fix: "Ask the student to register, or correct the email.",
  owner: "REGISTRY",
  ...over,
})

describe("PICK · PREVIEW · INGESTING · RESULT", () => {
  it("opens on the file, with nothing in hand", () => {
    expect(rollPhase({ run: null, preview: null })).toBe("pick")
  })

  it("describes the sheet once it has been read", () => {
    expect(rollPhase({ run: null, preview: preview() })).toBe("preview")
  })

  it("ingests while the run can still change", () => {
    expect(rollPhase({ run: run({ status: "QUEUED" }), preview: null })).toBe(
      "busy"
    )
    expect(rollPhase({ run: run({ status: "RUNNING" }), preview: null })).toBe(
      "busy"
    )
  })

  it("reports once the run is finished", () => {
    expect(rollPhase({ run: run(), preview: null })).toBe("done")
  })

  it("lets the run outrank the description it was started from", () => {
    // The preview is history the moment the file is on the queue — and a
    // commit that left it behind would draw "nothing is written yet" over an
    // import writing rows.
    expect(
      rollPhase({ run: run({ status: "RUNNING" }), preview: preview() })
    ).toBe("busy")
    expect(rollPhase({ run: run(), preview: preview() })).toBe("done")
  })

  it("draws no result card for a run that broke down", () => {
    // README 1237-1238 defers the failed-run card to the next bundle, and the
    // console's shipped cards withhold it for the same reason. The result
    // card would say "Roll imported — 0 students now live" over a run that
    // imported nothing, which is worse than the file it came from.
    expect(
      rollPhase({
        run: run({ status: "FAILED", stats: { ...run().stats, accepted: 0 } }),
        preview: null,
      })
    ).toBe("pick")
  })
})

describe("the run a tab comes back to", () => {
  it("adopts a run that is still going", () => {
    const open = run({ ref: "RUN-2026-0913", status: "RUNNING" })

    expect(openRollRun([open, run()])?.ref).toBe("RUN-2026-0913")
  })

  it("adopts nothing once every run has finished", () => {
    // Otherwise "Import roll" would reopen this morning's result over a
    // registrar holding this afternoon's sheet.
    expect(openRollRun([run(), run({ status: "FAILED" })])).toBeNull()
    expect(openRollRun([])).toBeNull()
    expect(openRollRun(undefined)).toBeNull()
  })

  it("knows which runs are worth asking about again", () => {
    expect(isOpenRollRun(run({ status: "QUEUED" }))).toBe(true)
    expect(isOpenRollRun(run({ status: "RUNNING" }))).toBe(true)
    expect(isOpenRollRun(run())).toBe(false)
    expect(isOpenRollRun(run({ status: "FAILED" }))).toBe(false)
    expect(isOpenRollRun(null)).toBe(false)
  })
})

describe("the bar, before anything can be measured", () => {
  it("reads an unmeasured run as “—”, never 0%", () => {
    // A nought is a measurement of no progress; null is no measurement. The
    // difference is the whole first second of every import.
    const reading = progressReading(
      run({ status: "QUEUED", progress: { rowsProcessed: 0, percent: null } })
    )

    expect(reading.label).toBe("—")
    expect(reading.percent).toBeNull()
  })

  it("reads a measured nought as 0%", () => {
    const reading = progressReading(
      run({ status: "RUNNING", progress: { rowsProcessed: 0, percent: 0 } })
    )

    expect(reading.label).toBe("0%")
    expect(reading.percent).toBe(0)
  })

  it("reads a run in flight as its own percentage", () => {
    expect(
      progressReading(
        run({
          status: "RUNNING",
          progress: { rowsProcessed: 300, percent: 72 },
        })
      ).label
    ).toBe("72%")
  })

  it("sweeps rather than sitting at nothing while unmeasured", () => {
    expect(code).toContain('width: percent === null ? "40%" : `${percent}%`')
    expect(code).toContain("portal-roll-sweep")
    expect(code).toContain("prefers-reduced-motion: reduce")
  })
})

describe("PREVIEW", () => {
  it("says which file, how long, and how it mapped (IP:518)", () => {
    expect(previewLine(preview())).toBe(
      "2026-27-roll.xlsx · 412 rows read · 6 columns matched, 1 unmatched"
    )
  })

  it("says how much the button is about to write (IP:557)", () => {
    expect(commitLabel(preview())).toBe("Import 412 rows")
  })

  it("draws the four stats the canvas draws, in its order", () => {
    expect(previewStats(preview()).map((s) => s.label)).toEqual([
      "Rows in sheet",
      "Look valid",
      "Will be checked",
      "Already on the roll",
    ])
    expect(previewStats(preview()).map((s) => s.value)).toEqual([
      "412",
      "396",
      "16",
      "38",
    ])
  })

  it("prints an unanswered “already on the roll” as “—”", () => {
    // Null is the API's "the sheet carries no matric column at all", which is
    // not the same as an answer of none.
    const stats = previewStats(
      preview({
        stats: {
          rowsInSheet: 412,
          lookValid: 396,
          willBeChecked: 16,
          alreadyOnRoll: null,
        },
      })
    )

    expect(stats[3]?.value).toBe("—")
  })

  it("prints a sample row as the canvas writes one (IP:554)", () => {
    expect(
      sampleLine([
        "a.okafor@gmail.com",
        "CSC/2026/0412",
        "Adaeze Okafor",
        "Computer Science",
        "100",
        "ACTIVE",
        "ADM-2026-8841",
      ])
    ).toBe(
      "a.okafor@gmail.com · CSC/2026/0412 · Adaeze Okafor · Computer Science · 100 · ACTIVE · ADM-2026-8841"
    )
  })

  it("prints a column the sheet does not carry as “—”", () => {
    expect(sampleLine(["a.okafor@gmail.com", null, ""])).toBe(
      "a.okafor@gmail.com · — · —"
    )
  })
})

describe("RESULT", () => {
  it("says what landed and under which run (IP:560-561)", () => {
    expect(resultHeadline(run())).toBe("Roll imported — 404 students now live")
    expect(resultSub(run())).toBe(
      "Accepted rows stay regardless of the rejects · run RUN-2026-0912 · written to the audit log"
    )
  })

  it("labels the fourth stat “Rows updated”, not “Duplicates skipped”", () => {
    // README 1235-1236 over the canvas's own IP:2928 wording: a matric
    // already on the roll is an UPDATE (Q21), so nothing was skipped.
    const stats = resultStats(run())

    expect(stats.map((s) => s.label)).toEqual([
      "Rows in sheet",
      "Accepted",
      "Rejected",
      "Rows updated",
    ])
    expect(stats.map((s) => s.value)).toEqual(["412", "404", "6", "2"])
    expect(code).not.toContain("Duplicates skipped")
    expect(code).not.toContain("duplicates skipped")
  })

  it("keeps the strip's own arithmetic", () => {
    const { rowsInSheet, accepted, rejected, rowsUpdated } = run().stats

    expect(accepted + rejected + rowsUpdated).toBe(rowsInSheet)
  })

  it("tells REGISTRY's move from QHUB's (IP:2934-2935)", () => {
    expect(ownerTone("REGISTRY")).toEqual({
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
    expect(ownerTone("QHUB")).toEqual({
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("names the download after its run", () => {
    expect(rejectedRowsFileName("RUN-2026-0912")).toBe(
      "RUN-2026-0912-rejected-rows.csv"
    )
  })
})

describe("what the bell is told", () => {
  it("carries the run's counts with “rows updated” (IP:2928 + README 1235)", () => {
    expect(importedNotice(run())).toBe(
      "Roll imported — 404 accepted, 6 rejected, 2 rows updated · run RUN-2026-0912 · the rejected rows stay downloadable here"
    )
  })

  it("carries the download's own sentence (IP:2938)", () => {
    expect(csvNotice([rejectedRow(), rejectedRow({ rowNumber: 87 })])).toBe(
      "rejected-rows.csv downloading — 2 rows with their reasons and fixes · re-upload just these once corrected"
    )
  })

  it("says a run broke down rather than leaving a registrar waiting", () => {
    expect(failedNotice(run({ status: "FAILED" }))).toBe(
      "That roll could not be imported. Run RUN-2026-0912."
    )
  })
})

describe("the drawn copy, lifted rather than retyped", () => {
  it("carries PICK's two sentences (IP:512-516)", () => {
    expect(flat).toContain("Import the student roll")
    expect(flat).toContain(
      "An Excel or CSV export from whatever you already run. Rows are validated server-side against your programmes, levels and existing accounts — a row must reference someone who already registered and holds an accepted admission."
    )
    expect(flat).toContain("Choose a file — .xlsx, .xls or .csv")
    expect(flat).toContain(
      "Columns: email · matric no · name · programme · level · status · admission ref — header names don&apos;t need to match; you map them next"
    )
    expect(flat).toContain(
      "Uploading the same file twice never duplicates a student — rows match on matric number; an existing student is updated, not recreated."
    )
  })

  it("carries PREVIEW's headings (IP:517, 525, 553)", () => {
    expect(flat).toContain("Preview — nothing is written yet")
    expect(flat).toContain("Column mapping")
    expect(flat).toContain("Sample of parsed rows")
    expect(flat).toContain("Different file")
  })

  it("carries INGESTING's promise (IP:571-572)", () => {
    expect(flat).toContain("Importing…")
    expect(flat).toContain(
      "Validating each row against programmes, levels and registered accounts — this continues if you close this window; the result lands in your bell."
    )
  })

  it("carries RESULT's heading and its three actions (IP:570, 586-590)", () => {
    expect(flat).toContain("Rejected rows — each names whose move it is")
    expect(flat).toContain("Download rejected rows (.csv)")
    expect(flat).toContain("Re-upload the fixed rows")
    expect(flat).toContain("> Done </button>")
  })

  it("offers the file types the API validates", () => {
    expect(ROLL_ACCEPT).toBe(".xlsx,.xls,.csv")
  })
})

describe("the control on the roll's own header (IP:387-388)", () => {
  it("says “Import roll”", () => {
    expect(roll).toContain("Import roll")
  })

  it("is withheld rather than disabled when it is not offered", () => {
    // The whole pipeline is gated on users.manage server-side; a control the
    // server would refuse is not drawn (product rule 1).
    expect(roll).toContain("onImport !== undefined && (")
    expect(roll).not.toContain("disabled={!onImport}")
  })
})

describe("the picker the pipeline cannot honour yet", () => {
  it("does not offer an unmatched column a mapping override", () => {
    // RollImportController validates and stores `mapping`, but RunRollImport
    // logs a warning and uses the automatic mapping — so a picker here would
    // change nothing, which is the same lie as a button the server refuses.
    // The unmatched row still draws, with the parser's own note.
    expect(code).not.toContain("pickChips")
    expect(code).toContain("row.ours ?? ")
    expect(code).toContain("{row.note}")
  })

  it("sends no mapping with the file", () => {
    const start = api.slice(api.indexOf("async startRollImport"))

    expect(start.slice(0, 600)).not.toContain('form.append("mapping"')
  })
})

describe("the wire the four states read", () => {
  it("uses the paths the controller declares", () => {
    expect(api).toContain('"/users/students/roll/preview"')
    expect(api).toContain('"/users/students/roll/runs"')
    expect(api).toContain("`/users/students/roll/runs/${ref}`")
    expect(api).toContain(
      "`/users/students/roll/runs/${ref}/rejected-rows.csv`"
    )
  })

  it("no longer asks for a student route that was never built", () => {
    // routes/api/user.php declares /{student} with whereNumber, so "me"
    // matched nothing and every caller 404'd whatever it did.
    expect(api).not.toContain('"/users/students/me"')
    expect(api).toContain('}>("/auth/me", AUTH)')
    expect(api).toContain("`/users/students/${id}`")
  })

  it("unwraps the envelope that route answers with", () => {
    // StudentController::show ends in BaseUserController::resourceResponse —
    // `response()->json(['data' => ...])` — and apiClient hands back the raw
    // body. Read the wrapper as the student and mapStudent maps `{data}`:
    // every field `undefined`, and the call still RESOLVES, so `isError`
    // stops being the signal that the id was not resolved. The behaviour is
    // driven in usersApi.test.ts; this pins that the read is typed for it.
    expect(api).toContain("apiClient.get<{ data: WireStudent }>(")
    expect(api).not.toContain("apiClient.get<WireStudent>(")
  })
})
