"use client"

import { useState } from "react"

import { addDays, isoDay, todayWat } from "@/lib/datetime"
import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import {
  useCreateSchedule,
  useGenerateReport,
} from "@/modules/platform-reports/hooks/use-platform-reports"
import {
  REPORT_RUNS_PATH,
  REPORT_SCHEDULES_PATH,
  type CreateReportPayload,
  type ScheduleReportPayload,
} from "@/modules/platform-reports/services/platform-reports.service"
import type {
  ReportFormat,
  ReportTemplate,
} from "@/modules/platform-reports/types"

/** Whose institutions a report covers (rbScopeSeg, MI:4437-4441). */
export type ReportScope = "all" | "select"

export const SCOPE_SEGMENTS: ReadonlyArray<{
  value: ReportScope
  label: string
}> = [
  { value: "all", label: "All institutions" },
  { value: "select", label: "Select institutions" },
]

/** The drawn period chips, in the drawn order (rbPeriodChips, MI:6188). */
export const PERIOD_PRESETS = [
  "Last 7 days",
  "Last 30 days",
  "Last quarter",
  "Year to date",
] as const
export type PeriodPreset = (typeof PERIOD_PRESETS)[number]

/** The drawn RUNS chips (rbFreqSeg, MI:6196). */
export const RUN_FREQUENCIES = ["Once", "Weekly", "Monthly"] as const
export type RunFrequency = (typeof RUN_FREQUENCIES)[number]

/**
 * How far back each preset reaches, in whole days.
 *
 * Counted the way the console's other date presets are counted — the tenant
 * drawer's "Last 7 days" takes the seven whole days back from today
 * (PRESET_DAYS, TicketsTab) — so two screens showing "Last 7 days" show the
 * same seven days. A quarter is ninety of them: the chip sits in a row of
 * rolling windows, not calendar ones, and "the last quarter" meaning "the
 * quarter before this one" would be the only chip in the row that skipped
 * the days since it ended.
 */
const PRESET_DAYS: Record<Exclude<PeriodPreset, "Year to date">, number> = {
  "Last 7 days": 7,
  "Last 30 days": 30,
  "Last quarter": 90,
}

/**
 * The two dates a preset stands for, as the API takes them ("YYYY-MM-DD").
 *
 * Both ends are read on the Lagos calendar (bundle 63, ruling 8): a report
 * asked for at 00:30 in Lagos covers up to that Lagos day, not the UTC one
 * still an hour behind it.
 */
export function periodRange(
  preset: PeriodPreset,
  now: Date = new Date()
): { start: string; end: string } {
  const end = todayWat(now)

  if (preset === "Year to date") {
    return { start: isoDay(Number(end.slice(0, 4)), 0, 1), end }
  }

  return { start: addDays(end, -PRESET_DAYS[preset]), end }
}

/**
 * The scope, as the summary sentence names it (rbScopeText, MI:5576).
 *
 * A count rather than a list of names: the sentence is one line under the
 * footer, and eight institution names do not fit in it.
 */
export function scopeText(scope: ReportScope, selectedCount: number): string {
  if (scope === "all") return "All institutions"

  return `${selectedCount} institution${selectedCount === 1 ? "" : "s"}`
}

/** The note under the section chips (rbSecNote, MI:6177). */
export function sectionsNote(
  includedCount: number,
  sectionCount: number,
  hasTemplate: boolean
): string {
  return hasTemplate
    ? `${includedCount} of ${sectionCount} sections included — click to exclude`
    : "Pick a template to see its sections"
}

/**
 * The addresses typed into EMAIL TO (OPTIONAL), as the API takes them.
 *
 * Split on the separators people actually paste — the drawn placeholder's
 * comma, Outlook's semicolon, and plain whitespace. No address contains any
 * of them, so nothing is split that should not be.
 */
export function parseRecipients(value: string): string[] {
  return value
    .split(/[,;\s]+/)
    .map((r) => r.trim())
    .filter((r) => r !== "")
}

/** Everything the footer sentence and the submit button read. */
export type ReportForm = {
  /** Null until a template chip is picked — the draft opens with none. */
  templateTitle: string | null
  scope: ReportScope
  selectedCount: number
  includedCount: number
  period: PeriodPreset
  format: ReportFormat
  frequency: RunFrequency
  recipients: string[]
}

/** Whether the submit button is live (rbReady, MI:5577). */
export function reportReady(form: ReportForm): boolean {
  return (
    form.templateTitle !== null &&
    (form.scope === "all" || form.selectedCount > 0) &&
    form.includedCount > 0
  )
}

/**
 * The live summary (rbSummary, MI:6203-6207): what this will do, before it
 * does it.
 *
 * The draft's unready branch is two sentences — "Pick a template." and "Pick
 * at least one institution." — and covers two of the three ways the form can
 * be unready. The third, every section struck through, is the page's own
 * shipped sentence rather than a new one, and it is said instead of the
 * institution one because a scope of All institutions with no sections left
 * would otherwise be answered with a sentence about institutions that is not
 * true of it.
 */
export function reportSummary(form: ReportForm): string {
  if (form.templateTitle === null) return "Pick a template."
  if (form.scope === "select" && form.selectedCount === 0) {
    return "Pick at least one institution."
  }
  if (form.includedCount === 0) return "Include at least one section."

  const scope = scopeText(form.scope, form.selectedCount)
  const emailed =
    form.recipients.length > 0
      ? ` · emailed to ${form.recipients.join(", ")}`
      : ""

  if (form.frequency === "Once") {
    return `Generates now: ${form.templateTitle} · ${scope} · ${form.period} · ${form.format}${emailed}`
  }

  return (
    `Schedules ${form.frequency.toLowerCase()}: ${form.templateTitle} · ${scope} · ${form.format}` +
    (emailed || " · add recipients or it only lands here")
  )
}

/** The submit button's label (rbGoLabel, MI:6210). */
export function submitLabel(frequency: RunFrequency): string {
  return frequency === "Once" ? "Generate report" : "Schedule report"
}

/** The run's name: the template and the period it covers (rbGo, MI:6214). */
export function reportTitle(
  templateTitle: string,
  period: PeriodPreset
): string {
  return `${templateTitle} — ${period}`
}

/**
 * Where a submission goes, and with what.
 *
 * Once asks for a run; Weekly and Monthly ask for a schedule, which is a
 * different route holding a different shape — no period, because a
 * schedule's window is the frequency it runs at and each run derives its own.
 */
export type ReportRequest =
  | { route: typeof REPORT_RUNS_PATH; payload: CreateReportPayload }
  | { route: typeof REPORT_SCHEDULES_PATH; payload: ScheduleReportPayload }

export function reportRequest(input: {
  templateKey: string
  templateTitle: string
  /** The sections left included — the struck-through ones are already gone. */
  sections: string[]
  scope: ReportScope
  tenantIds: number[]
  period: PeriodPreset
  format: ReportFormat
  frequency: RunFrequency
  recipients: string[]
  now?: Date
}): ReportRequest {
  const title = reportTitle(input.templateTitle, input.period)

  if (input.frequency !== "Once") {
    return {
      route: REPORT_SCHEDULES_PATH,
      payload: {
        template: input.templateKey,
        title,
        sections: input.sections,
        frequency: input.frequency === "Weekly" ? "WEEKLY" : "MONTHLY",
        format: input.format,
        // Read the same way a run's list is — empty means every institution.
        // The summary line counts these institutions back to the reader, so a
        // schedule sent without them promises a scope its runs never had.
        tenantIds: input.scope === "select" ? input.tenantIds : [],
        recipients: input.recipients,
      },
    }
  }

  const period = periodRange(input.period, input.now ?? new Date())

  return {
    route: REPORT_RUNS_PATH,
    payload: {
      template: input.templateKey,
      title,
      sections: input.sections,
      periodStart: period.start,
      periodEnd: period.end,
      format: input.format,
      // Empty is how the API is told "every institution": it reads the list's
      // emptiness as the scope, so an all-institutions run sends none rather
      // than sending all of their ids.
      tenantIds: input.scope === "select" ? input.tenantIds : [],
      recipients: input.recipients,
    },
  }
}

/**
 * The New report modal, lifted from the draft (rbOpenFlag, MI:4416-4483).
 *
 * Everything it asks for is a chip or a segment: the report is built from
 * live platform data at generation time, so there is nothing to type except
 * who it should reach.
 */
export function NewReportDialog({
  templates,
  formats,
  seedTemplate,
  onClose,
}: {
  templates: ReportTemplate[]
  formats: ReportFormat[]
  /** The template a card's "Use template" opened this with, if any. */
  seedTemplate: string | null
  onClose: () => void
}) {
  const { data: institutionPage } = useInstitutions()
  const institutions = institutionPage?.data ?? []

  const generate = useGenerateReport()
  const schedule = useCreateSchedule()

  const [templateKey, setTemplateKey] = useState<string | null>(seedTemplate)
  const [excluded, setExcluded] = useState<string[]>([])
  const [scope, setScope] = useState<ReportScope>("all")
  const [tenantIds, setTenantIds] = useState<number[]>([])
  const [period, setPeriod] = useState<PeriodPreset>("Last 30 days")
  const [format, setFormat] = useState<ReportFormat>("HTML")
  const [frequency, setFrequency] = useState<RunFrequency>("Once")
  const [recipientsText, setRecipientsText] = useState("")

  const template = templates.find((t) => t.key === templateKey) ?? null
  const sections = template?.sections ?? []
  const included = sections.filter((s) => !excluded.includes(s))
  const recipients = parseRecipients(recipientsText)

  const form: ReportForm = {
    templateTitle: template?.title ?? null,
    scope,
    selectedCount: tenantIds.length,
    includedCount: included.length,
    period,
    format,
    frequency,
    recipients,
  }

  const ready = reportReady(form)
  const pending = generate.isPending || schedule.isPending

  function submit() {
    if (!ready || template === null || templateKey === null) return

    const request = reportRequest({
      templateKey,
      templateTitle: template.title,
      sections: included,
      scope,
      tenantIds,
      period,
      format,
      frequency,
      recipients,
    })

    if (request.route === REPORT_SCHEDULES_PATH) {
      schedule.mutate(request.payload, { onSuccess: onClose })

      return
    }

    generate.mutate(request.payload, { onSuccess: onClose })
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="New report"
        style={{
          position: "relative",
          width: 640,
          maxWidth: "calc(94vw / var(--zoom))",
          maxHeight: "calc(88vh / var(--zoom))",
          overflow: "auto",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 26,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          New report
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          Built from live platform data at generation time.
        </div>

        <Label top={20}>TEMPLATE</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {templates.map((t) => (
            <Chip
              key={t.key}
              label={t.title}
              on={templateKey === t.key}
              onClick={() => {
                setTemplateKey(t.key)
                setExcluded([])
              }}
            />
          ))}
        </div>

        <Label top={18}>SECTIONS</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {sections.map((s) => {
            const off = excluded.includes(s)

            return (
              <button
                key={s}
                type="button"
                onClick={() =>
                  setExcluded((prev) =>
                    prev.includes(s)
                      ? prev.filter((x) => x !== s)
                      : [...prev, s]
                  )
                }
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  color: off ? "var(--txt4)" : "var(--accent)",
                  border: `1px solid ${off ? "var(--line-strong)" : "var(--accent)"}`,
                  background: off ? "transparent" : "var(--accent-soft)",
                  textDecoration: off ? "line-through" : "none",
                  padding: "7px 12px",
                  borderRadius: 999,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                {s}
              </button>
            )
          })}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
          {sectionsNote(included.length, sections.length, template !== null)}
        </div>

        <div
          style={{
            display: "flex",
            gap: 24,
            marginTop: 18,
            flexWrap: "wrap",
          }}
        >
          <div>
            <Label top={0}>SCOPE</Label>
            <Segments>
              {SCOPE_SEGMENTS.map((s) => (
                <Segment
                  key={s.value}
                  label={s.label}
                  on={scope === s.value}
                  onClick={() => setScope(s.value)}
                />
              ))}
            </Segments>
          </div>

          <div>
            <Label top={0}>PERIOD</Label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {PERIOD_PRESETS.map((p) => (
                <Chip
                  key={p}
                  label={p}
                  on={period === p}
                  onClick={() => setPeriod(p)}
                  tight
                />
              ))}
            </div>
          </div>
        </div>

        {scope === "select" && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              marginTop: 12,
            }}
          >
            {institutions.map((i) => (
              <Chip
                key={i.id}
                label={i.name}
                on={tenantIds.includes(i.id)}
                onClick={() =>
                  setTenantIds((prev) =>
                    prev.includes(i.id)
                      ? prev.filter((p) => p !== i.id)
                      : [...prev, i.id]
                  )
                }
                tight
              />
            ))}
          </div>
        )}

        <div
          style={{
            display: "flex",
            gap: 24,
            marginTop: 18,
            flexWrap: "wrap",
          }}
        >
          <div>
            <Label top={0}>
              FORMAT · HTML opens anywhere and prints to PDF
            </Label>
            <Segments>
              {formats.map((f) => (
                <Segment
                  key={f}
                  label={f}
                  on={format === f}
                  onClick={() => setFormat(f)}
                  title="HTML opens in any browser and prints to PDF"
                />
              ))}
            </Segments>
          </div>

          <div>
            <Label top={0}>RUNS</Label>
            <Segments>
              {RUN_FREQUENCIES.map((f) => (
                <Segment
                  key={f}
                  label={f}
                  on={frequency === f}
                  onClick={() => setFrequency(f)}
                />
              ))}
            </Segments>
          </div>

          <div style={{ flex: 1, minWidth: 220 }}>
            <Label top={0}>EMAIL TO (OPTIONAL)</Label>
            <input
              value={recipientsText}
              onChange={(e) => setRecipientsText(e.target.value)}
              placeholder="ops@qhub.io, f.eze@qhub.io"
              aria-label="Email to (optional)"
              style={{
                width: "100%",
                boxSizing: "border-box",
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "9px 12px",
                fontSize: 12.5,
                color: "var(--txt)",
                // No inline `outline`: the ruled ring — "2px accent outline,
                // 2px offset" (bundle 65 ruling #8, README:1418-1419) — is a
                // stylesheet rule in platform-tokens.css, and an inline outline
                // beats it outright.
                fontFamily: "inherit",
              }}
            />
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
          }}
        >
          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              lineHeight: 1.5,
              maxWidth: 330,
            }}
          >
            {reportSummary(form)}
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                border: "1px solid var(--line-strong)",
                background: "transparent",
                color: "var(--txt2)",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 10,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!ready || pending}
              style={{
                background: ready ? "var(--accent)" : "var(--line-strong)",
                color: ready ? "#fff" : "var(--txt4)",
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 16px",
                borderRadius: 10,
                cursor: ready && !pending ? "pointer" : "not-allowed",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              {submitLabel(frequency)}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** A field label in the modal (MI:4421). */
function Label({ children, top }: { children: React.ReactNode; top: number }) {
  return (
    <div
      style={{
        fontSize: 11,
        letterSpacing: ".07em",
        color: "var(--txt4)",
        marginTop: top,
        marginBottom: 8,
      }}
    >
      {children}
    </div>
  )
}

/** The modal's pill (rbTplChips, MI:4423-4425). */
function Chip({
  label,
  on,
  onClick,
  tight,
}: {
  label: string
  on: boolean
  onClick: () => void
  /** The period and institution rows draw a shade shorter (MI:4446, 4458). */
  tight?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 12,
        fontWeight: 500,
        color: on ? "var(--accent)" : "var(--txt2)",
        border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
        background: on ? "var(--accent-soft)" : "transparent",
        padding: tight ? "6px 12px" : "7px 12px",
        borderRadius: 999,
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}

/** The tray a segmented control sits in (MI:4439). */
function Segments({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        background: "var(--panel)",
        borderRadius: 11,
        padding: 3,
        width: "fit-content",
      }}
    >
      {children}
    </div>
  )
}

/** One segment of one (rbScopeSeg, MI:4441). */
function Segment({
  label,
  on,
  onClick,
  title,
}: {
  label: string
  on: boolean
  onClick: () => void
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      style={{
        fontSize: 12.5,
        fontWeight: on ? 600 : 400,
        color: on ? "var(--txt)" : "var(--txt3)",
        background: on ? "var(--card)" : "transparent",
        boxShadow: on ? "var(--shadow-sm)" : "none",
        border: "none",
        padding: "7px 13px",
        borderRadius: 9,
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}
