import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  PERIOD_PRESETS,
  RUN_FREQUENCIES,
  SCOPE_SEGMENTS,
  parseRecipients,
  periodRange,
  reportReady,
  reportRequest,
  reportSummary,
  reportTitle,
  scopeText,
  sectionsNote,
  submitLabel,
  type ReportForm,
} from "@/modules/platform-reports/components/NewReportDialog"

/** A form with a template picked, every section in, and nobody emailed. */
function form(overrides: Partial<ReportForm> = {}): ReportForm {
  return {
    templateTitle: "Fleet health summary",
    scope: "all",
    selectedCount: 0,
    includedCount: 5,
    period: "Last 30 days",
    format: "HTML",
    frequency: "Once",
    recipients: [],
    ...overrides,
  }
}

/** Noon UTC on a Saturday — the same day in Lagos, an hour ahead. */
const NOON = new Date("2026-09-19T12:00:00Z")

describe("the drawn chips and segments", () => {
  it("offers the two scopes, in the drawn order", () => {
    expect(SCOPE_SEGMENTS.map((s) => s.label)).toEqual([
      "All institutions",
      "Select institutions",
    ])
  })

  it("offers the four period presets, in the drawn order", () => {
    expect([...PERIOD_PRESETS]).toEqual([
      "Last 7 days",
      "Last 30 days",
      "Last quarter",
      "Year to date",
    ])
  })

  it("offers the three run frequencies, in the drawn order", () => {
    expect([...RUN_FREQUENCIES]).toEqual(["Once", "Weekly", "Monthly"])
  })
})

describe("a period preset's two dates", () => {
  it("ends on today and reaches back the whole days it names", () => {
    expect(periodRange("Last 7 days", NOON)).toEqual({
      start: "2026-09-12",
      end: "2026-09-19",
    })
    expect(periodRange("Last 30 days", NOON)).toEqual({
      start: "2026-08-20",
      end: "2026-09-19",
    })
  })

  it("counts a quarter as ninety days, not the calendar quarter before", () => {
    expect(periodRange("Last quarter", NOON)).toEqual({
      start: "2026-06-21",
      end: "2026-09-19",
    })
  })

  it("starts Year to date on the first of January", () => {
    expect(periodRange("Year to date", NOON)).toEqual({
      start: "2026-01-01",
      end: "2026-09-19",
    })
  })

  it("reads both ends on the Lagos day, not the browser's", () => {
    // 23:30Z is 00:30 the next day in Lagos, so the period ends on the 20th.
    expect(
      periodRange("Last 7 days", new Date("2026-09-19T23:30:00Z"))
    ).toEqual({ start: "2026-09-13", end: "2026-09-20" })
  })
})

describe("the scope, as the summary names it", () => {
  it("is the drawn phrase for every institution", () => {
    expect(scopeText("all", 0)).toBe("All institutions")
  })

  it("counts the picked ones, singular for one", () => {
    expect(scopeText("select", 1)).toBe("1 institution")
    expect(scopeText("select", 3)).toBe("3 institutions")
  })
})

describe("the note under the section chips", () => {
  it("counts what is in and says how to take one out", () => {
    expect(sectionsNote(4, 5, true)).toBe(
      "4 of 5 sections included — click to exclude"
    )
  })

  it("asks for a template before there are any sections to count", () => {
    expect(sectionsNote(0, 0, false)).toBe(
      "Pick a template to see its sections"
    )
  })
})

describe("the recipients field", () => {
  it("splits the drawn placeholder into two addresses", () => {
    expect(parseRecipients("ops@qhub.io, f.eze@qhub.io")).toEqual([
      "ops@qhub.io",
      "f.eze@qhub.io",
    ])
  })

  it("takes semicolons and stray whitespace too", () => {
    expect(parseRecipients(" ops@qhub.io ;  f.eze@qhub.io\n")).toEqual([
      "ops@qhub.io",
      "f.eze@qhub.io",
    ])
  })

  it("is empty when nothing was typed, rather than one empty address", () => {
    expect(parseRecipients("")).toEqual([])
    expect(parseRecipients("  ,  ")).toEqual([])
  })
})

describe("whether the button is live", () => {
  it("needs a template", () => {
    expect(reportReady(form({ templateTitle: null }))).toBe(false)
  })

  it("needs at least one institution once the scope is a selection", () => {
    expect(reportReady(form({ scope: "select", selectedCount: 0 }))).toBe(false)
    expect(reportReady(form({ scope: "select", selectedCount: 2 }))).toBe(true)
  })

  it("needs at least one section left in", () => {
    expect(reportReady(form({ includedCount: 0 }))).toBe(false)
  })

  it("is live on a template, all institutions and a section", () => {
    expect(reportReady(form())).toBe(true)
  })
})

describe("the live summary", () => {
  it("says what a one-off will do, in the drawn order", () => {
    expect(reportSummary(form())).toBe(
      "Generates now: Fleet health summary · All institutions · Last 30 days · HTML"
    )
  })

  it("moves with every selection", () => {
    expect(
      reportSummary(
        form({
          templateTitle: "Billing & collections",
          scope: "select",
          selectedCount: 2,
          period: "Year to date",
          format: "XLSX",
        })
      )
    ).toBe(
      "Generates now: Billing & collections · 2 institutions · Year to date · XLSX"
    )
  })

  it("names the addresses a one-off will reach", () => {
    expect(
      reportSummary(form({ recipients: ["ops@qhub.io", "f.eze@qhub.io"] }))
    ).toBe(
      "Generates now: Fleet health summary · All institutions · Last 30 days · HTML · emailed to ops@qhub.io, f.eze@qhub.io"
    )
  })

  it("says it schedules, and drops the period a schedule does not take", () => {
    expect(reportSummary(form({ frequency: "Weekly" }))).toBe(
      "Schedules weekly: Fleet health summary · All institutions · HTML · add recipients or it only lands here"
    )
    expect(reportSummary(form({ frequency: "Monthly" }))).toBe(
      "Schedules monthly: Fleet health summary · All institutions · HTML · add recipients or it only lands here"
    )
  })

  it("drops the warning once a schedule has somewhere to send to", () => {
    expect(
      reportSummary(form({ frequency: "Weekly", recipients: ["ops@qhub.io"] }))
    ).toBe(
      "Schedules weekly: Fleet health summary · All institutions · HTML · emailed to ops@qhub.io"
    )
  })

  it("asks for what is missing rather than describing a run it cannot make", () => {
    expect(reportSummary(form({ templateTitle: null }))).toBe(
      "Pick a template."
    )
    expect(reportSummary(form({ scope: "select", selectedCount: 0 }))).toBe(
      "Pick at least one institution."
    )
  })

  it("says which of the three is missing, not whichever came first", () => {
    // All institutions with every section struck through is not a scope
    // problem, so it is not answered with the institutions sentence.
    expect(reportSummary(form({ includedCount: 0 }))).toBe(
      "Include at least one section."
    )
  })
})

describe("the submit button's label", () => {
  it("generates for Once and schedules for the other two", () => {
    expect(submitLabel("Once")).toBe("Generate report")
    expect(submitLabel("Weekly")).toBe("Schedule report")
    expect(submitLabel("Monthly")).toBe("Schedule report")
  })
})

describe("where a submission goes", () => {
  const base = {
    templateKey: "fleet_health",
    templateTitle: "Fleet health summary",
    sections: ["Health scores", "Sync outcomes"],
    scope: "all" as const,
    tenantIds: [],
    period: "Last 30 days" as const,
    format: "HTML" as const,
    frequency: "Once" as const,
    recipients: [] as string[],
    now: NOON,
  }

  it("asks for a run when it runs once, with the preset's two dates", () => {
    expect(reportRequest(base)).toEqual({
      route: "/platform/reports",
      payload: {
        template: "fleet_health",
        title: "Fleet health summary — Last 30 days",
        sections: ["Health scores", "Sync outcomes"],
        periodStart: "2026-08-20",
        periodEnd: "2026-09-19",
        format: "HTML",
        tenantIds: [],
        recipients: [],
      },
    })
  })

  it("sends the picked institutions only when the scope is a selection", () => {
    expect(
      reportRequest({ ...base, scope: "select", tenantIds: [4, 9] }).payload
    ).toMatchObject({ tenantIds: [4, 9] })

    // All institutions is an empty list, which is how the API reads "every".
    expect(reportRequest({ ...base, tenantIds: [4, 9] }).payload).toMatchObject(
      { tenantIds: [] }
    )

    // A schedule carries them too: the summary counts the institutions back
    // to the reader, and its runs have to cover the ones it counted.
    expect(
      reportRequest({
        ...base,
        frequency: "Weekly",
        scope: "select",
        tenantIds: [4, 9],
      }).payload
    ).toMatchObject({ tenantIds: [4, 9] })
  })

  it("asks for a schedule when it runs weekly, on the schedules route", () => {
    expect(reportRequest({ ...base, frequency: "Weekly" })).toEqual({
      route: "/platform/reports/schedules",
      payload: {
        template: "fleet_health",
        title: "Fleet health summary — Last 30 days",
        sections: ["Health scores", "Sync outcomes"],
        frequency: "WEEKLY",
        format: "HTML",
        tenantIds: [],
        recipients: [],
      },
    })
  })

  it("asks for a monthly one on the same route", () => {
    const request = reportRequest({ ...base, frequency: "Monthly" })

    expect(request.route).toBe("/platform/reports/schedules")
    expect(request.payload).toMatchObject({ frequency: "MONTHLY" })
  })

  it("sends a schedule no period, because each run derives its own", () => {
    expect(
      reportRequest({ ...base, frequency: "Weekly" }).payload
    ).not.toHaveProperty("periodStart")
  })

  it("carries the recipients to either route", () => {
    expect(
      reportRequest({ ...base, recipients: ["ops@qhub.io"] }).payload
    ).toMatchObject({ recipients: ["ops@qhub.io"] })
    expect(
      reportRequest({
        ...base,
        frequency: "Weekly",
        recipients: ["ops@qhub.io"],
      }).payload
    ).toMatchObject({ recipients: ["ops@qhub.io"] })
  })

  it("names the run for its template and the period it covers", () => {
    expect(reportTitle("Ticket SLA performance", "Last 7 days")).toBe(
      "Ticket SLA performance — Last 7 days"
    )
  })
})

/**
 * The functions above are tested directly; this guards the other half — that
 * the modal is drawn through them, with the drawn copy on it.
 */
describe("the modal's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-reports/components/NewReportDialog.tsx"
    ),
    "utf8"
  )

  it("carries the drawn title and subtitle", () => {
    expect(code).toContain("New report")
    expect(code).toContain("Built from live platform data at generation time.")
  })

  /** A <Label> holding this text, however the formatter wrapped it. */
  function label(top: number, text: string) {
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

    return new RegExp(`<Label top=\\{${top}\\}>\\s*${escaped}\\s*</Label>`)
  }

  it("carries the drawn field labels", () => {
    expect(code).toMatch(label(20, "TEMPLATE"))
    expect(code).toMatch(label(18, "SECTIONS"))
    expect(code).toMatch(label(0, "SCOPE"))
    expect(code).toMatch(label(0, "PERIOD"))
    expect(code).toMatch(
      label(0, "FORMAT · HTML opens anywhere and prints to PDF")
    )
    expect(code).toMatch(label(0, "RUNS"))
    expect(code).toMatch(label(0, "EMAIL TO (OPTIONAL)"))
  })

  it("carries the drawn recipients placeholder", () => {
    expect(code).toContain('placeholder="ops@qhub.io, f.eze@qhub.io"')
  })

  it("draws the footer sentence and the button through the two functions", () => {
    expect(code).toContain("{reportSummary(form)}")
    expect(code).toContain("{submitLabel(frequency)}")
  })

  it("posts a schedule through the schedule mutation, not the run one", () => {
    expect(code).toMatch(
      /if \(request\.route === REPORT_SCHEDULES_PATH\) \{\s*schedule\.mutate\(/
    )
  })

  it("opens on the drawn defaults", () => {
    expect(code).toContain('useState<ReportScope>("all")')
    expect(code).toContain('useState<PeriodPreset>("Last 30 days")')
    expect(code).toContain('useState<ReportFormat>("HTML")')
    expect(code).toContain('useState<RunFrequency>("Once")')
  })
})

describe("the page's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-reports/components/ReportsPage.tsx"
    ),
    "utf8"
  )

  it("opens the modal rather than the old inline builder", () => {
    expect(code).toContain("<NewReportDialog")
    expect(code).not.toContain("function Builder(")
  })

  it("has dropped the date inputs and the format select the modal replaced", () => {
    expect(code).not.toContain('<Field label="PERIOD START">')
    expect(code).not.toContain('<Field label="FORMAT">')
    expect(code).not.toContain("SECTIONS · ")
  })

  it("opens New report on no template, and Use template on that one", () => {
    expect(code).toMatch(
      /setSeedTemplate\(null\)\s*\n\s*setBuilderOpen\(true\)/
    )
    expect(code).toMatch(
      /setSeedTemplate\(t\.key\)\s*\n\s*setBuilderOpen\(true\)/
    )
  })
})
