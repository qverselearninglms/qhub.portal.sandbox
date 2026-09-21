import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  REPORTS_FOOTER,
  REPORT_STATUS_SEGMENTS,
  deleteReportConfirm,
  scheduleNextRun,
  scheduleTone,
  statusLabel,
  statusTone,
} from "@/modules/platform-reports/components/ReportsPage"
import {
  VIEWER_FAILED,
  VIEWER_FOOTER,
  VIEWER_FOOTER_UNRENDERED,
  rendersArtefact,
  viewerFailure,
  viewerFooter,
} from "@/modules/platform-reports/components/ReportViewer"
import {
  RUNS_POLL_MS,
  runsRefetchInterval,
} from "@/modules/platform-reports/hooks/use-platform-reports"
import type { ReportSchedule } from "@/modules/platform-reports/types"

/** A schedule with only the fields the next-run column reads set on purpose. */
function schedule(overrides: Partial<ReportSchedule> = {}): ReportSchedule {
  return {
    id: 1,
    template: "fleet-health",
    title: "Fleet health summary",
    frequency: "WEEKLY",
    format: "HTML",
    recipients: ["ops@qhub.io"],
    isActive: true,
    nextRunAt: "2026-09-21T05:00:00Z",
    lastRunAt: null,
    ...overrides,
  }
}

describe("the status filter", () => {
  it("is the five drawn segments, in the drawn order", () => {
    expect(REPORT_STATUS_SEGMENTS.map((s) => s.label)).toEqual([
      "All",
      "Ready",
      "Running",
      "Scheduled",
      "Failed",
    ])
  })

  it("asks the server for QUEUED when the reader picks Scheduled", () => {
    const scheduled = REPORT_STATUS_SEGMENTS.find(
      (s) => s.label === "Scheduled"
    )

    expect(scheduled?.value).toBe("QUEUED")
  })

  it("sends no status at all for All, so the server filters nothing", () => {
    expect(REPORT_STATUS_SEGMENTS.find((s) => s.label === "All")?.value).toBe(
      ""
    )
  })

  it("sends each other label's own wire status", () => {
    expect(
      Object.fromEntries(REPORT_STATUS_SEGMENTS.map((s) => [s.label, s.value]))
    ).toEqual({
      All: "",
      Ready: "READY",
      Running: "RUNNING",
      Scheduled: "QUEUED",
      Failed: "FAILED",
    })
  })
})

describe("the status pill", () => {
  it("says SCHEDULED for a run the backend is holding as QUEUED", () => {
    expect(statusLabel("QUEUED")).toBe("SCHEDULED")
  })

  it("leaves the other three alone", () => {
    expect(statusLabel("READY")).toBe("READY")
    expect(statusLabel("RUNNING")).toBe("RUNNING")
    expect(statusLabel("FAILED")).toBe("FAILED")
  })

  it("gives a queued run the warn treatment, not the failure one", () => {
    expect(statusTone("QUEUED")).toEqual({
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
    expect(statusTone("QUEUED")).not.toEqual(statusTone("FAILED"))
  })

  it("keeps the ready and failed tones", () => {
    expect(statusTone("READY")).toEqual({
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
    expect(statusTone("FAILED")).toEqual({
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
  })
})

describe("the list footer", () => {
  it("states the retention and the audit rule", () => {
    expect(REPORTS_FOOTER).toBe(
      "Reports are kept 12 months · every generation and download is logged to the audit trail"
    )
  })
})

describe("the delete confirm", () => {
  const request = deleteReportConfirm("Ticket SLA performance — Aug")

  it("asks the question and names the act", () => {
    expect(request.title).toBe("Delete this report?")
    expect(request.label).toBe("Delete report")
    expect(request.danger).toBe(true)
  })

  it("quotes the report by name in curly quotes", () => {
    expect(request.body).toContain("“Ticket SLA performance — Aug”")
  })

  it("says what survives: the audit record and the schedule", () => {
    expect(request.body).toBe(
      "“Ticket SLA performance — Aug” is removed from the console for everyone. The generation record stays in the audit log, and a scheduled report's future runs are not affected."
    )
  })
})

describe("a schedule's next run", () => {
  it("is the Lagos day and clock while the schedule is active", () => {
    // 05:00Z is 06:00 WAT.
    expect(scheduleNextRun(schedule())).toBe("21 Sep · 06:00")
  })

  it("is a dash once the schedule is paused, even with a date on it", () => {
    expect(scheduleNextRun(schedule({ isActive: false }))).toBe("—")
  })

  it("is a dash when the scheduler has not set one", () => {
    expect(scheduleNextRun(schedule({ nextRunAt: null }))).toBe("—")
  })
})

describe("a schedule's status pill", () => {
  it("gives ACTIVE the good background", () => {
    expect(scheduleTone(true)).toEqual({
      color: "var(--accent)",
      background: "var(--good-bg)",
    })
  })

  it("leaves PAUSED on the flat panel", () => {
    expect(scheduleTone(false)).toEqual({
      color: "var(--txt3)",
      background: "var(--panel)",
    })
  })
})

/**
 * The functions above are tested directly; this guards the other half — that
 * the page still renders through them rather than round its own copies.
 */
describe("the page's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-reports/components/ReportsPage.tsx"
    ),
    "utf8"
  )

  it("renders the segments from the drawn list", () => {
    expect(code).toMatch(/REPORT_STATUS_SEGMENTS\.map\(\(segment\) => \(/)
  })

  it("renders the footer from the drawn sentence", () => {
    expect(code).toContain("<div>{REPORTS_FOOTER}</div>")
  })

  it("no longer counts rows in the footer", () => {
    expect(code).not.toContain("{runs?.meta.total ?? 0} report")
    expect(code.replace(/\s+/g, " ")).not.toContain(
      "kept until their retention date"
    )
  })

  it("routes Delete through the shared confirm dialog", () => {
    expect(code).toMatch(/confirm\(\s*deleteReportConfirm\(/)
    expect(code).toMatch(/if \(ok\) remove\.mutate\(run\.id\)/)
  })

  it("has dropped the inline two-step confirm", () => {
    expect(code).not.toContain("Delete the file too")
    expect(code).not.toContain("setConfirming")
  })

  it("offers Re-run only on a finished run", () => {
    expect(code).toContain(
      'canManage && (run.status === "READY" || run.status === "FAILED")'
    )
    expect(code).not.toContain('run.status !== "RUNNING"')
  })

  it("renders the Scheduled reports card whether or not any exist", () => {
    expect(code).not.toContain("schedules && schedules.length > 0")
    expect(code).toContain("{(schedules ?? []).map((s) => (")
  })

  it("draws the pill through statusLabel, not the raw wire status", () => {
    expect(code).toContain("{statusLabel(run.status)}")
  })
})

/* ------------------------------------------------------------------ *
 * The viewer's failure branch, and the list's polling.
 *
 * Two silent failures on this surface, both in files with no suite of their
 * own: a read that failed rendered as "Building the report…" for ever, and a
 * QUEUED run stopped the list polling before it could ever refresh. Both
 * behaviours live in exported pure functions, because vitest.config.ts runs
 * node with no JSX — the rendering half is pinned by reading the source.
 * ------------------------------------------------------------------ */

describe("a report that could not be read", () => {
  it("shows the refusal's own words rather than a report still building", () => {
    expect(
      viewerFailure({
        status: 403,
        message: "Forbidden",
        data: {
          error: {
            code: "MISSING_PERMISSION",
            message: "Missing permission: reports.read",
          },
        },
      })
    ).toBe("Missing permission: reports.read")
  })

  it("lets a failure that never reached the server speak for itself", () => {
    // Why errorMessage and not the module's envelopeMessage: a dropped
    // connection has no status, and api-error.ts rules those speak.
    expect(viewerFailure(new Error("Network Error"))).toBe("Network Error")
  })

  it("falls back to the drawer's line when the server gave no words", () => {
    expect(viewerFailure({ status: 500, message: "Server error (500)" })).toBe(
      VIEWER_FAILED
    )
    expect(VIEWER_FAILED).toBe("That report could not be opened.")
  })

  it("is nothing at all while nothing is wrong", () => {
    expect(viewerFailure(null)).toBeNull()
    expect(viewerFailure(undefined)).toBeNull()
  })
})

describe("the drawer's footer", () => {
  it("makes the drawn claim when the report itself is on screen", () => {
    expect(viewerFooter(true)).toBe(VIEWER_FOOTER)
    expect(viewerFooter(true)).toContain("what you download is exactly this")
  })

  it("drops that claim — and only that claim — when nothing was rendered", () => {
    expect(viewerFooter(false)).toBe("Opening it was logged.")
    expect(viewerFooter(false)).not.toContain(
      "what you download is exactly this"
    )
    expect(viewerFooter(false)).not.toContain("This preview renders")
    // The half that survives is the drawn sentence's own tail, not new copy.
    expect(VIEWER_FOOTER).toContain(VIEWER_FOOTER_UNRENDERED)
  })

  it("makes no download claim on a read that failed", () => {
    // A failure leaves no loaded run behind the footer, and the claim is
    // about what a loaded run would download.
    expect(viewerFooter(rendersArtefact(undefined))).toBe(
      VIEWER_FOOTER_UNRENDERED
    )
    expect(viewerFooter(rendersArtefact(undefined))).not.toContain(
      "what you download is exactly this"
    )
  })
})

describe("whether the report itself is on screen", () => {
  const contents = {
    kpis: [{ label: "Tickets", value: "12" }],
    tables: [{ columns: ["Ref"], rows: [["RPT-1"]] }],
  }

  it("is the run's own contents when the backend says they were kept", () => {
    expect(rendersArtefact({ ...contents, contentsStored: true })).toBe(true)
  })

  it("is not, for a finished run that kept none", () => {
    // The drawer is showing the backend's "contents were not kept" sentence.
    expect(
      rendersArtefact({ kpis: [], tables: [], contentsStored: false })
    ).toBe(false)
  })

  it("is not, for a run that never finished", () => {
    expect(
      rendersArtefact({ kpis: [], tables: [], contentsStored: null })
    ).toBe(false)
  })

  it("is not, while nothing has loaded", () => {
    expect(rendersArtefact(undefined)).toBe(false)
  })

  it("reads what arrived when the answer carries no such field", () => {
    expect(rendersArtefact(contents)).toBe(true)
    expect(rendersArtefact({ kpis: [], tables: [] })).toBe(false)
  })
})

describe("the generated-reports list's polling", () => {
  it("keeps asking while a run is only queued", () => {
    expect(runsRefetchInterval([{ status: "QUEUED" }])).toBe(3000)
    expect(runsRefetchInterval([{ status: "QUEUED" }])).toBe(RUNS_POLL_MS)
  })

  it("keeps asking while a run is running", () => {
    expect(runsRefetchInterval([{ status: "RUNNING" }])).toBe(RUNS_POLL_MS)
  })

  it("keeps asking when a queued run sits among settled ones", () => {
    expect(
      runsRefetchInterval([
        { status: "READY" },
        { status: "QUEUED" },
        { status: "FAILED" },
      ])
    ).toBe(RUNS_POLL_MS)
  })

  it("stops once every run has settled", () => {
    expect(
      runsRefetchInterval([{ status: "READY" }, { status: "FAILED" }])
    ).toBe(false)
  })

  it("stops on an empty list, and before the first answer", () => {
    expect(runsRefetchInterval([])).toBe(false)
    expect(runsRefetchInterval(undefined)).toBe(false)
  })
})

/** The rendering half, which the node runner cannot mount. */
describe("the viewer's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-reports/components/ReportViewer.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  const flat = code.replace(/\s+/g, " ")

  it("reads the read's error, not just its data", () => {
    expect(code).toContain(
      "const { data, isPending, error } = useReportRun(runId)"
    )
    expect(code).toContain("const failure = viewerFailure(error)")
  })

  it("branches on the failure before the building state", () => {
    expect(flat.indexOf("{failure !== null && (")).toBeGreaterThan(-1)
    expect(flat.indexOf("{failure !== null && (")).toBeLessThan(
      flat.indexOf("Building the report…")
    )
  })

  it("never shows a failure as a report still being built", () => {
    expect(flat).toContain("{failure === null && isPending && (")
    expect(flat).not.toContain("{isPending && (")
  })

  it("wears the drawn note treatment rather than a second panel", () => {
    expect(flat).toContain("<div style={{ ...note, marginTop: 20 }}>{failure}")
    expect(flat).toContain(
      "{data.notes.map((n, i) => ( <div key={i} style={note}>"
    )
  })

  it("withholds the report body and its Download on a failure", () => {
    expect(flat).toContain("{failure === null && data !== undefined && (")
    expect(flat).toContain("{data !== undefined && failure === null && (")
  })

  it("keeps the footer behind the loaded run, so a failure never reaches it", () => {
    const failureBranch = flat.indexOf("{failure !== null && (")
    const loaded = flat.indexOf("{failure === null && data !== undefined && (")
    const footer = flat.indexOf("{viewerFooter(rendersArtefact(data))}")

    expect(failureBranch).toBeGreaterThan(-1)
    expect(failureBranch).toBeLessThan(loaded)
    expect(footer).toBeGreaterThan(loaded)
  })

  it("prints the footer only as far as it is true", () => {
    expect(flat).toContain("{viewerFooter(rendersArtefact(data))}")
    // The drawn sentence is still in the file, as the constant it prints.
    expect(flat).toContain(
      "This preview renders the HTML artefact itself — what you download is exactly this (XLSX/CSV runs carry the same tables as data). Opening it was logged."
    )
  })
})

describe("the polling hook's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-reports/hooks/use-platform-reports.ts"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  const flat = code.replace(/\s+/g, " ")

  it("asks the shared predicate rather than testing a status inline", () => {
    expect(flat).toContain(
      "refetchInterval: (query) => runsRefetchInterval(query.state.data?.data)"
    )
  })

  it("no longer stops polling on everything that is not RUNNING", () => {
    expect(flat).not.toContain('.some((r) => r.status === "RUNNING")')
    expect(flat).toContain(
      'const UNSETTLED: ReadonlyArray<ReportRun["status"]> = ["QUEUED", "RUNNING"]'
    )
  })
})
