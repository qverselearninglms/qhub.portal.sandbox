"use client"

import { useState } from "react"
import { toast } from "sonner"

import { CompleteEnrolmentPanel } from "@/modules/registration-form/components/CompleteEnrolmentPanel"
import {
  GO_LIVE_TEST_LINE,
  enrolmentRefusalSentence,
  goLiveTestLineShown,
  repairPanelShown,
  studentRecordCreatedLine,
  studentRecordLineShown,
} from "@/modules/registration-form/components/complete-enrolment"
import {
  SUBMISSION_COLUMNS,
  SUBMISSION_EMPTY,
  SUBMISSION_EXPORT,
  SUBMISSION_INVOICES_HEADING,
  SUBMISSION_SEARCH_PLACEHOLDER,
  type SubmissionFilter,
  submissionChips,
  submissionDetailLine,
  submissionInvoiceView,
  submissionKpis,
  submissionRowView,
  submissionStatusChip,
  submissionsExportedToast,
  submissionsFilename,
} from "@/modules/registration-form/components/submissions"
import {
  useCompleteEnrolment,
  useExportSubmissions,
  useSubmission,
  useSubmissions,
} from "@/modules/registration-form/hooks/use-registration-form"
import type { RegistrationDraft } from "@/modules/registration-form/types"

/** `:363` / `:366` — the heading row and every registration row share one grid. */
const GRID = {
  display: "grid",
  gridTemplateColumns:
    "130px minmax(0,1.3fr) minmax(0,1.1fr) minmax(170px,1fr) 120px 160px",
  columnGap: 12,
} as const

const MONO = { fontFamily: "'Geist Mono', monospace" } as const

/** The pill the status is drawn in (`:372`), shared by the row and the modal. */
const PILL = (tone: { color: string; background: string }) =>
  ({
    ...MONO,
    fontSize: 9.5,
    letterSpacing: ".07em",
    padding: "3px 9px",
    borderRadius: 999,
    whiteSpace: "nowrap",
    color: tone.color,
    background: tone.background,
  }) as const

/**
 * WHO HAS REGISTERED — S9A.10, canvas markup `:351-391`.
 *
 * ===================================================================
 * THE FILTER AND THE SEARCH ARE THE SERVER'S WORK
 * ===================================================================
 * The canvas filters a local array (`:576`). This cannot: the four KPIs are
 * sums over the WHOLE intake and each chip carries its own count, so a client
 * filtering a page of rows could not label a chip it is not on. Both go to
 * the endpoint, which answers the rows, the summary and the three counts
 * together.
 *
 * ===================================================================
 * A ROW IS A BUTTON, NOT A CLICKABLE DIV
 * ===================================================================
 * The canvas draws `<div onClick>`, which no keyboard reaches. These are
 * real buttons with their chrome reset, so the grid still lays out as drawn
 * and tabbing through the list works.
 */
export function SubmissionsTab({
  draft,
  mayWrite = true,
}: {
  draft: RegistrationDraft | undefined
  /**
   * NET-NEW ON THIS TAB, and it is A2 that needed it. Every other writing
   * tab has taken it since B110; this one did not, because its only verb was
   * the export — which reads. "Complete enrolment" puts somebody on the
   * school's roll, and the endpoint is gated on `admissions.manage`, so a
   * read-only role must not be offered the button at all.
   *
   * DEFAULTED TRUE to match the screen's own default (`:70`) rather than
   * failing closed. The gate that matters is the server's; this one stops a
   * role being shown a press that would 403, and a default of false would
   * hide the repair from every caller that has not been updated — including
   * the three the screen already passes it to.
   */
  mayWrite?: boolean
}) {
  const [filter, setFilter] = useState<SubmissionFilter>("all")
  const [search, setSearch] = useState("")
  const [open, setOpen] = useState<number | null>(null)

  const list = useSubmissions(filter, search)
  const detail = useSubmission(open)
  const exporting = useExportSubmissions()
  const repair = useCompleteEnrolment()

  const summary = list.data?.summary
  const counts = list.data?.counts ?? { all: 0, wait: 0, done: 0 }
  const rows = (list.data?.rows ?? []).map(submissionRowView)

  const short = draft?.short ?? ""

  /*
   * HOISTED SO TYPESCRIPT CAN NARROW IT ONCE. The repair blocks below are
   * each guarded on the detail having arrived, but the submit handler is a
   * closure — narrowing from an enclosing JSX conditional does not reach
   * inside one, so reading `detail.data.id` there needs a fallback, and the
   * only honest fallback for a submission id is no request at all. A const
   * narrows for the closure too, and the fallback disappears.
   */
  const openRow = detail.data

  const download = () => {
    exporting.mutate(undefined, {
      onSuccess: (blob) => {
        /*
         * THE OBJECT URL IS REVOKED AFTER THE CLICK, not before: revoking it
         * synchronously can race the browser's own fetch of the blob, and the
         * canvas's own 2-second delay (`:584`) exists for the same reason.
         */
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")

        link.href = url
        link.download = submissionsFilename(draft?.slug ?? "")
        link.click()

        setTimeout(() => URL.revokeObjectURL(url), 2000)

        toast.success(submissionsExportedToast(summary?.submitted ?? 0))
      },
      /*
       * NO SECOND LINE — B144 §A5(b). This used to show the server's own
       * sentence under the headline.
       *
       * THE HEADLINE IS NOT §A5's. An export is not a write, and "That change
       * didn't save" would describe something this action never tried to do.
       * No bundle has worded an export failure, so this stays the engineer's
       * line until one does.
       */
      onError: () => toast.error("The export did not run."),
    })
  }

  return (
    <div
      style={{
        marginTop: 16,
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      {/* `:354-356` — the four figures, one card, one border between each. */}
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
        }}
      >
        {submissionKpis(
          summary ?? {
            submitted: 0,
            complete: 0,
            awaiting: 0,
            outstandingMinor: 0,
            collectedMinor: 0,
          },
          draft?.settings?.session ?? ""
        ).map((kpi) => (
          <div
            key={kpi.label}
            style={{
              padding: "14px 16px",
              borderRight: "1px solid var(--line)",
            }}
          >
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>
              {kpi.label}
            </div>
            <div
              style={{
                fontSize: 21,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                marginTop: 5,
              }}
            >
              {kpi.value}
            </div>
            <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "16px 18px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          {submissionChips(filter, counts).map((chip) => (
            <button
              key={chip.key}
              type="button"
              aria-pressed={chip.active}
              onClick={() => setFilter(chip.key)}
              style={{
                fontSize: 12,
                fontWeight: chip.fontWeight,
                color: chip.color,
                background: chip.background,
                border: `1px solid ${chip.border}`,
                padding: "6px 11px",
                borderRadius: 9,
                whiteSpace: "nowrap",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {chip.label}
            </button>
          ))}

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={SUBMISSION_SEARCH_PLACEHOLDER}
            aria-label="Search the registrations"
            style={{
              marginLeft: "auto",
              width: 240,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 11px",
              fontSize: 12.5,
              color: "var(--txt)",
              /* The canvas's `outline:none` (`:360`) is not lifted: the
                 product-wide focus-ring guard forbids it, and killing the
                 ring on a text input is an accessibility regression rather
                 than a visual decision. */
              fontFamily: "inherit",
            }}
          />

          <button
            type="button"
            onClick={download}
            disabled={exporting.isPending || rows.length === 0}
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              background: "none",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              cursor:
                exporting.isPending || rows.length === 0
                  ? "not-allowed"
                  : "pointer",
              whiteSpace: "nowrap",
              flex: "0 0 auto",
              fontFamily: "inherit",
              opacity: exporting.isPending || rows.length === 0 ? 0.55 : 1,
            }}
          >
            {SUBMISSION_EXPORT}
          </button>
        </div>

        <div
          style={{
            ...GRID,
            padding: "14px 4px 8px",
            borderBottom: "1px solid var(--line-strong)",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          {SUBMISSION_COLUMNS.map((column, index) => (
            <div
              key={column}
              style={
                index === SUBMISSION_COLUMNS.length - 1
                  ? { textAlign: "right" }
                  : undefined
              }
            >
              {column}
            </div>
          ))}
        </div>

        {rows.length === 0 ? (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt4)",
              padding: "18px 4px",
            }}
          >
            {SUBMISSION_EMPTY}
          </div>
        ) : null}

        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setOpen(row.id)}
            style={{
              ...GRID,
              alignItems: "center",
              padding: "10px 4px",
              borderBottom: "1px solid var(--line)",
              fontSize: 12.5,
              cursor: "pointer",
              width: "100%",
              background: "none",
              border: "none",
              borderBottomWidth: 1,
              borderBottomStyle: "solid",
              borderBottomColor: "var(--line)",
              textAlign: "left",
              color: "var(--txt)",
              fontFamily: "inherit",
            }}
          >
            <div style={{ ...MONO, fontSize: 11, color: "var(--txt3)" }}>
              {row.reference}
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.name}
              </div>
              <div style={{ ...MONO, fontSize: 11, color: "var(--txt4)" }}>
                {row.matric}
              </div>
            </div>
            <div
              style={{
                color: "var(--txt2)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {row.programme}
            </div>
            <div style={{ ...MONO, fontSize: 12, whiteSpace: "nowrap" }}>
              {row.fees}
            </div>
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>{row.when}</div>
            <div style={{ textAlign: "right" }}>
              <span style={PILL(row.status)}>{row.status.text}</span>
            </div>
          </button>
        ))}
      </div>

      {/* `:379-391` — one registration, whole. */}
      {open !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registration"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(10,14,20,.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              width: 640,
              maxWidth: "100%",
              maxHeight: "88vh",
              overflow: "auto",
              background: "var(--surface-solid)",
              borderRadius: 20,
              boxShadow: "var(--shadow-pop)",
              padding: "22px 24px",
              color: "var(--txt)",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 17, fontWeight: 600 }}>
                  {detail.data?.name ?? ""}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: "var(--txt3)",
                    marginTop: 3,
                  }}
                >
                  {detail.data === undefined
                    ? ""
                    : submissionDetailLine(detail.data)}
                </div>
              </div>

              {detail.data === undefined ? null : (
                <span
                  style={PILL(
                    submissionStatusChip(
                      detail.data.status,
                      detail.data.enrolment.state
                    )
                  )}
                >
                  {
                    submissionStatusChip(
                      detail.data.status,
                      detail.data.enrolment.state
                    ).text
                  }
                </span>
              )}

              <button
                type="button"
                onClick={() => setOpen(null)}
                title="Close"
                aria-label="Close"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 9,
                  border: "1px solid var(--line-strong)",
                  background: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "var(--txt3)",
                  fontFamily: "inherit",
                }}
              >
                ✕
              </button>
            </div>

            {/*
             * THE REPAIR BLOCKS SIT BETWEEN THE HEADER AND "INVOICES RAISED",
             * which is the canvas's own order: `:404` the panel, `:412` the
             * dup panel (A3), `:419` its success line, `:421` the go-live
             * line, `:422` this one, `:423` the invoices heading. A registrar
             * opening a broken row reads what to do about it before reading
             * what it was billed.
             *
             * ONE STATE PICKS ONE BLOCK. The three gates below are mutually
             * exclusive because they test one served enum, which is not true
             * of the canvas: `ceOn` (`:667`) has no go-live term, so a
             * go-live row would draw the panel AND the sentence saying the
             * panel isn't offered. The canvas was never exercised in that
             * state — `goLiveTest` appears nowhere in `regform.js` — and the
             * sixth enrolment state is what makes the gates disjoint here.
             */}
            {openRow === undefined ||
            !repairPanelShown(openRow.enrolment.state) ? null : (
              <CompleteEnrolmentPanel
                key={openRow.id}
                detail={openRow}
                mayWrite={mayWrite}
                pending={repair.isPending}
                onSubmit={(body, onRefused) =>
                  repair.mutate(
                    { id: openRow.id, body },
                    {
                      onError: (error) =>
                        onRefused(enrolmentRefusalSentence(error)),
                    }
                  )
                }
              />
            )}

            {openRow === undefined ||
            !goLiveTestLineShown(openRow.enrolment.state) ? null : (
              <div
                style={{
                  fontSize: 12.5,
                  /*
                   * NEUTRAL, NOT WARN — B168 §4, drawn at `:422`. The first
                   * lift took `var(--warn)` from the b167 canvas, which drew
                   * this sentence as a warning; §4 rules the go-live row
                   * "neither finished nor broken" and the b168 canvas moves
                   * both the tag and this sentence to the third tone.
                   */
                  color: "var(--txt2)",
                  background: "var(--panel)",
                  borderRadius: 8,
                  padding: "8px 11px",
                  marginTop: 12,
                  lineHeight: 1.5,
                }}
              >
                {GO_LIVE_TEST_LINE}
              </div>
            )}

            {openRow === undefined ||
            !studentRecordLineShown(openRow.enrolment.state) ? null : (
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--accent)",
                  marginTop: 12,
                }}
              >
                {studentRecordCreatedLine(openRow.reference)}
              </div>
            )}

            {(detail.data?.invoices ?? []).length === 0 ? null : (
              <>
                <div style={{ fontSize: 13, fontWeight: 600, marginTop: 16 }}>
                  {SUBMISSION_INVOICES_HEADING}
                </div>
                {(detail.data?.invoices ?? []).map((invoice) => {
                  const line = submissionInvoiceView(invoice, short)

                  return (
                    <div
                      key={invoice.invoiceNumber}
                      style={{
                        display: "flex",
                        gap: 10,
                        padding: "8px 0",
                        borderBottom: "1px solid var(--line)",
                        fontSize: 12.5,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div>{line.name}</div>
                        <div
                          style={{
                            ...MONO,
                            fontSize: 11,
                            color: "var(--txt4)",
                          }}
                        >
                          {line.line}
                        </div>
                      </div>
                      <span style={MONO}>{line.amount}</span>
                      <span
                        style={{
                          ...MONO,
                          fontSize: 10,
                          width: 56,
                          textAlign: "right",
                          color: line.color,
                        }}
                      >
                        {line.status}
                      </span>
                    </div>
                  )
                })}
              </>
            )}

            {(detail.data?.groups ?? []).map((group) => (
              <div key={group.title}>
                <div style={{ fontSize: 13, fontWeight: 600, marginTop: 16 }}>
                  {group.title}
                </div>
                {group.rows.map((answer) => (
                  <div
                    key={answer.label}
                    style={{
                      display: "flex",
                      gap: 12,
                      padding: "6px 0",
                      borderBottom: "1px solid var(--line)",
                      fontSize: 12.5,
                    }}
                  >
                    <span
                      style={{
                        width: "42%",
                        flex: "0 0 42%",
                        color: "var(--txt3)",
                      }}
                    >
                      {answer.label}
                    </span>
                    <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      {answer.value}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
