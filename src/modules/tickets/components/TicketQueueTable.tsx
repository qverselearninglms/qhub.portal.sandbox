"use client"

import { useMemo, useState, type ReactNode } from "react"

import { dayWat } from "@/lib/datetime"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"
import { TableFooter } from "@/modules/platform-shared/TableFooter"
import {
  useBulkTicketAction,
  useTicketQueue,
} from "@/modules/tickets/hooks/use-tickets"
import type {
  BulkTicketFailure,
  BulkTicketResult,
  TicketQueuePage,
  TicketQueueParams,
} from "@/modules/tickets/services/tickets.service"
import { priorityDisplay, type Ticket } from "@/modules/tickets/types"

const GRID =
  "26px 104px minmax(0,1.7fr) minmax(0,1.1fr) 84px 130px 140px 120px 40px"

type QueueMeta = TicketQueuePage["meta"]

/** The draft's tabs, in its order (MI:7853). */
export const QUEUE_TABS = [
  "Open",
  "Unassigned",
  "Breaching",
  "Resolved",
  "All",
] as const
export type QueueTab = (typeof QUEUE_TABS)[number]

/**
 * Rows a page. Bundle 12 states 8/16/32; the canvas pager draws 6/12/24.
 * The stated numbers win (D-41).
 */
export const QUEUE_PAGE_SIZES = [8, 16, 32]

/**
 * Each tab is a filter the API applies. The browser only holds one page, so
 * a tab filtered here would miss every matching ticket on the other pages.
 */
export function queueTabParams(tab: QueueTab): TicketQueueParams {
  switch (tab) {
    case "Open":
      return { status: "active" }
    case "Unassigned":
      return { status: "active", assignedTo: "unassigned" }
    case "Breaching":
      return { sla: "breaching" }
    case "Resolved":
      return { status: "RESOLVED" }
    case "All":
      return {}
  }
}

/** The request for one page of one tab. */
export function queueParams(
  tab: QueueTab,
  page: number,
  perPage: number
): TicketQueueParams {
  return { ...queueTabParams(tab), page, perPage }
}

/** A tab's count, from the API's estate-wide counts. */
export function tabCount(
  tab: QueueTab,
  meta: QueueMeta | undefined
): number | undefined {
  switch (tab) {
    case "Open":
      return meta?.openCount
    case "Unassigned":
      return meta?.unassignedCount
    case "Breaching":
      return meta?.breachingCount
    case "Resolved":
      return meta?.resolvedCount
    case "All":
      return meta?.allCount
  }
}

/** A figure the API sent, or "—" for one it did not. Never zero for unknown. */
export function figure(n: number | undefined): string {
  return typeof n === "number" ? String(n) : "—"
}

/** The line under the title, in the draft's words (tSubtitle, MI:7844). */
export function queueSubtitle(meta: QueueMeta | undefined): string {
  return (
    figure(meta?.openCount) +
    " open across all tenants · " +
    figure(meta?.breachingCount) +
    " breaching first-response SLA · " +
    figure(meta?.unassignedCount) +
    " unassigned"
  )
}

/**
 * The stat strip, labelled as drawn (tStats, MI:7845-7852).
 *
 * The draft's figures are demo numbers. Only what the API counts is shown;
 * the rest render "—". Open's drawn note is one the API now measures, so it
 * carries the real count of tickets opened today. Notes that are a figure
 * nothing measures ("target 30m", "+12%") are still left out rather than made
 * up, and so is "exam week", which is a claim about the calendar rather than
 * a note — and one that would be false most weeks of the year.
 */
export function queueStats(meta: QueueMeta | undefined): Array<{
  label: string
  value: string
  delta: string
  color: string
  deltaColor: string
}> {
  return [
    {
      label: "Open",
      value: figure(meta?.openCount),
      delta:
        typeof meta?.openedTodayCount === "number"
          ? "+" + meta.openedTodayCount + " today"
          : "—",
      deltaColor: "var(--neg)",
      color: "var(--txt)",
    },
    {
      label: "Breaching SLA",
      value: figure(meta?.breachingCount),
      delta: "act now",
      deltaColor: "var(--neg)",
      color: "var(--neg)",
    },
    {
      label: "P1 critical",
      value: figure(meta?.p1Count),
      delta: "",
      deltaColor: "var(--warn)",
      color: "var(--txt)",
    },
    {
      label: "Unassigned",
      value: figure(meta?.unassignedCount),
      delta: "grab one",
      deltaColor: "var(--warn)",
      color: "var(--txt)",
    },
    {
      label: "Median first response",
      value: "—",
      delta: "",
      deltaColor: "var(--accent)",
      color: "var(--txt)",
    },
    {
      label: "Resolved this week",
      value: "—",
      delta: "",
      deltaColor: "var(--accent)",
      color: "var(--txt)",
    },
  ]
}

/**
 * The footer: the sentence about the whole set (tFooter, MI:7909) and the
 * pager's position, both from the API's answer rather than the page asked for.
 */
export function queueFooter(
  tab: QueueTab,
  page: number,
  meta: QueueMeta | undefined
): { summary: string; label: string; canPrev: boolean; canNext: boolean } {
  const current = meta?.currentPage ?? page

  return {
    summary:
      "Showing " +
      figure(meta?.total) +
      " of " +
      figure(meta?.allCount) +
      " tickets in view · " +
      tab,
    label: "Page " + current + " of " + figure(meta?.lastPage),
    canPrev: current > 1,
    canNext: meta !== undefined && current < meta.lastPage,
  }
}

/** The selection bar's count, as the draft words it. */
export function selectionText(n: number): string {
  return n + (n === 1 ? " ticket selected" : " tickets selected")
}

/**
 * Resolve selected goes through the shared confirm, in the draft's words.
 *
 * Minus one sentence of them: the draft promises each tenant "the standard
 * resolution message on their thread", and there is no such message. A bulk
 * resolve writes the status, the timestamps and an audit row; nothing is
 * posted to any thread. A confirm that tells an operator the tenant has been
 * told is worse than one that says less.
 *
 * Bundle 67 rules on the RESULT banner (ruling 14) and says nothing about
 * this body, so the withhold stands. The sentence goes back in when — and
 * only when — something posts the message; bulk-resolve.test.ts pins its
 * absence so a later lift cannot quietly re-promise it.
 */
export function resolveConfirm(n: number): ConfirmRequest {
  return {
    title: "Resolve " + n + " tickets?",
    body: "Tickets can be reopened individually if a tenant replies.",
    label: "Resolve selected",
    danger: false,
  }
}

/**
 * Failures named in the banner before it stops naming them (README:1488-1489).
 */
export const BULK_RESOLVE_LINE_CAP = 5

/** The control inside the overflow line, as the ruling words it. */
const DOWNLOAD_THE_LIST = "download the list"

/**
 * The banner above the queue once a bulk resolve comes back.
 *
 * Every ticket the API refused gets a line of its OWN — bundle 67 ruling 14
 * (README:1488-1489): "one line per failure, each \"{ref} was not —
 * {reason}\", capped at 5 + \"and {n} more (download the list)\"". That
 * supersedes D-39, which repeated the drawn sentence into one flat string:
 * forty refusals were one run-on paragraph, and there was no way to read the
 * ones past the first few. The sentence body itself is still the drawn one
 * (MI:8138), including dropping the API reason's closing full stop — the
 * drawn sentence supplies its own.
 *
 * The lines stop at five; the rest are counted, and the whole list — past the
 * cap included — leaves as a file through the overflow line's control.
 */
export function bulkResolveBanner(result: BulkTicketResult): {
  lead: string
  lines: string[]
  more: string | null
  color: string
  background: string
} {
  if (result.failed.length === 0) {
    return {
      lead: result.applied + " tickets resolved.",
      lines: [],
      more: null,
      color: "var(--accent)",
      background: "var(--good-bg)",
    }
  }

  const hidden = result.failed.length - BULK_RESOLVE_LINE_CAP

  return {
    lead: result.applied + " resolved.",
    lines: result.failed
      .slice(0, BULK_RESOLVE_LINE_CAP)
      .map(
        (f) =>
          f.reference +
          " was not — " +
          f.reason.trim().replace(/\.+$/, "") +
          ". It stays selected-state open in the queue."
      ),
    more:
      hidden > 0 ? "and " + hidden + " more (" + DOWNLOAD_THE_LIST + ")" : null,
    color: "var(--series2)",
    background: "var(--warn-bg)",
  }
}

/**
 * Columns of the not-resolved file, named for the fields they carry — the
 * console's other row exports name theirs the same way.
 */
const NOT_RESOLVED_COLUMNS = ["reference", "reason"]

/**
 * EVERY ticket the run refused, not the five the banner had room for. The
 * download exists because the banner stops at five; a file that stopped there
 * too would answer nothing.
 *
 * Quoted and doubled the way the console's other row exports are, for the
 * same reason: an API reason such as `Level "Year 7" is not provisioned`
 * carries quotes and commas of its own.
 */
export function notResolvedCsv(failed: BulkTicketFailure[]): string {
  const cells = (f: BulkTicketFailure) => [f.reference, f.reason]

  return [NOT_RESOLVED_COLUMNS, ...failed.map(cells)]
    .map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
    )
    .join("\n")
}

export const NOT_RESOLVED_FILE_NAME = "tickets-not-resolved.csv"

/**
 * The support queue, lifted from the draft.
 *
 * The SLA column has three states, not two: on time, breached, and NO TARGET
 * for tickets opened before response targets existed. The draft is explicit
 * that no-target must never render as healthy — an untracked ticket and a
 * comfortable one look nothing alike to somebody deciding what to pick up.
 */
export function TicketQueueTable({
  onOpen,
  selectedId,
  action,
}: {
  onOpen: (id: number) => void
  selectedId: number | null
  /** Drawn at the right of the title row (the draft's Log ticket button). */
  action?: ReactNode
}) {
  const [tab, setTab] = useState<QueueTab>("Open")
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(QUEUE_PAGE_SIZES[0])
  const [selected, setSelected] = useState<number[]>([])
  const [resolved, setResolved] = useState<BulkTicketResult | null>(null)

  const bulk = useBulkTicketAction()
  const confirm = useConfirm()

  const resolveSelected = async () => {
    // The ids the operator confirmed, not whatever is ticked by the time the
    // dialog closes.
    const ticketIds = selected

    if (!(await confirm(resolveConfirm(ticketIds.length)))) return

    // The last run's banner is about the last run. If this one fails, leaving
    // "3 tickets resolved." standing over it reads as if it had worked.
    setResolved(null)

    bulk.mutate(
      { ticketIds, action: "resolve" },
      {
        onSuccess: (result) => {
          setSelected([])
          setResolved(result)
        },
      }
    )
  }

  const queue = useTicketQueue(queueParams(tab, page, perPage))
  const tickets = useMemo(() => queue.data?.data ?? [], [queue.data])

  const meta = queue.data?.meta

  // The counts are estate-wide: every tab's answer carries the same ones. So
  // the last ones received stand while the next tab loads, rather than every
  // figure on the screen blanking to "—" on each switch. Rows are not kept
  // this way — those are the tab's own, and showing another tab's would be a
  // different and much worse lie.
  //
  // Held in state rather than a ref: a ref read during render is what the
  // counts are, and the lint rule against that is right — the figures have to
  // re-render when a newer answer arrives. Adjusting state during render is
  // the same thing the page correction below does.
  const [lastMeta, setLastMeta] = useState<QueueMeta | undefined>(undefined)

  if (meta && meta !== lastMeta) setLastMeta(meta)

  const counts = meta ?? lastMeta

  // The footer is per tab, not estate-wide: total, currentPage and lastPage
  // describe this tab's own page, so they wait for this tab's answer.
  const footer = queueFooter(tab, page, meta)

  // The tab shrank under this page — a bulk resolve emptied the last page, or
  // the minute's refresh did — so fall back to its new last page. Only this
  // request's own answer counts: a placeholder is the previous page's.
  if (meta && !queue.isPlaceholderData && page > meta.lastPage) {
    setPage(meta.lastPage)
  }

  const toggle = (id: number) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div>
          <h1
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              color: "var(--txt)",
              margin: 0,
            }}
          >
            Tickets
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            {queueSubtitle(counts)}
          </div>
        </div>

        {action && (
          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              gap: 9,
              alignItems: "center",
            }}
          >
            {action}
          </div>
        )}
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(6, 1fr)",
        }}
      >
        {queueStats(counts).map((stat) => (
          <Stat key={stat.label} {...stat} />
        ))}
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            padding: "14px 18px 0",
            flexWrap: "wrap",
          }}
        >
          {QUEUE_TABS.map((value) => (
            <TabPill
              key={value}
              label={value}
              count={figure(tabCount(value, counts))}
              active={tab === value}
              onClick={() => {
                setTab(value)
                // Page 3 of one tab is not page 3 of another.
                setPage(1)
                setSelected([])
              }}
            />
          ))}
        </div>

        {resolved && (
          <BulkResolveBanner
            result={resolved}
            onClose={() => setResolved(null)}
          />
        )}

        {selected.length > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              margin: "12px 18px 0",
              background: "var(--accent-soft)",
              border: "1px solid var(--accent-brd)",
              borderRadius: 12,
              padding: "9px 16px",
            }}
          >
            <div
              style={{ fontSize: 12.5, fontWeight: 500, color: "var(--txt)" }}
            >
              {selectionText(selected.length)}
            </div>

            <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              <button
                type="button"
                disabled={bulk.isPending}
                onClick={() =>
                  bulk.mutate(
                    { ticketIds: selected, action: "assign_to_me" },
                    { onSuccess: () => setSelected([]) }
                  )
                }
                style={{
                  border: "1px solid var(--accent)",
                  color: "var(--accent)",
                  background: "var(--card)",
                  fontSize: 11.5,
                  fontWeight: 500,
                  padding: "6px 12px",
                  borderRadius: 9,
                  cursor: bulk.isPending ? "default" : "pointer",
                  fontFamily: "inherit",
                }}
              >
                Assign to me
              </button>

              <button
                type="button"
                disabled={bulk.isPending}
                onClick={() => void resolveSelected()}
                style={{
                  background: "var(--accent)",
                  color: "#fff",
                  border: "none",
                  fontSize: 11.5,
                  fontWeight: 500,
                  padding: "6px 12px",
                  borderRadius: 9,
                  cursor: bulk.isPending ? "default" : "pointer",
                  fontFamily: "inherit",
                }}
              >
                Resolve selected
              </button>

              <button
                type="button"
                onClick={() => setSelected([])}
                style={{
                  fontSize: 11.5,
                  color: "var(--txt3)",
                  background: "none",
                  border: "none",
                  padding: "6px 8px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        <div style={{ overflowX: "auto" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: GRID,
              columnGap: 16,
              padding: "16px 24px 10px",
              fontSize: 10.5,
              letterSpacing: ".09em",
              color: "var(--txt4)",
              minWidth: 1040,
              boxSizing: "border-box",
            }}
          >
            <div />
            <div>REF</div>
            <div>SUBJECT</div>
            <div>INSTITUTION</div>
            <div>PRIORITY</div>
            <div>ASSIGNEE</div>
            <div>SLA</div>
            <div>UPDATED</div>
            <div />
          </div>

          {queue.isPending && <Empty>Loading…</Empty>}

          {!queue.isPending && tickets.length === 0 && (
            <Empty>No tickets match these filters.</Empty>
          )}

          {tickets.map((t) => (
            <Row
              key={t.id}
              ticket={t}
              active={selectedId === t.id}
              checked={selected.includes(t.id)}
              onCheck={() => toggle(t.id)}
              onOpen={() => onOpen(t.id)}
            />
          ))}
        </div>

        <TableFooter
          {...footer}
          prev={() => setPage((meta?.currentPage ?? page) - 1)}
          next={() => setPage((meta?.currentPage ?? page) + 1)}
          size={perPage}
          sizes={QUEUE_PAGE_SIZES}
          setSize={(n) => {
            setPerPage(n)
            // Back to the first page: page 4 at eight a page is somewhere
            // else entirely at thirty-two.
            setPage(1)
          }}
        />
      </div>
    </div>
  )
}

function Row({
  ticket: t,
  active,
  checked,
  onCheck,
  onOpen,
}: {
  ticket: Ticket
  active: boolean
  checked: boolean
  onCheck: () => void
  onOpen: () => void
}) {
  const priority = priorityDisplay(t.priority)

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: GRID,
        columnGap: 16,
        alignItems: "center",
        padding: "13px 24px",
        fontSize: 13.5,
        borderTop: "1px solid var(--line2)",
        background: active ? "var(--row-open)" : "transparent",
        minWidth: 1040,
        boxSizing: "border-box",
      }}
    >
      <button
        type="button"
        onClick={onCheck}
        aria-label={`Select ${t.reference}`}
        aria-pressed={checked}
        style={{
          width: 17,
          height: 17,
          boxSizing: "border-box",
          borderRadius: 5,
          border: `1.5px solid ${checked ? "var(--accent)" : "var(--line-strong)"}`,
          background: checked ? "var(--accent)" : "transparent",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          padding: 0,
        }}
      >
        {checked && (
          <svg
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12l5 5L20 6" />
          </svg>
        )}
      </button>

      <button
        type="button"
        onClick={onOpen}
        className="qhub-mono"
        style={{
          fontSize: 12,
          color: "var(--txt2)",
          background: "none",
          border: "none",
          padding: 0,
          textAlign: "left",
          cursor: "pointer",
          fontFamily: "var(--font-mono), monospace",
        }}
      >
        {t.reference}
      </button>

      <button
        type="button"
        onClick={onOpen}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 9,
          minWidth: 0,
          background: "none",
          border: "none",
          padding: 0,
          textAlign: "left",
          cursor: "pointer",
          fontFamily: "inherit",
          color: "var(--txt)",
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: statusDot(t),
            flex: "0 0 6px",
          }}
        />
        <span
          style={{
            fontWeight: t.status === "OPEN" ? 500 : 400,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {t.subject}
        </span>
      </button>

      <div
        style={{
          color: "var(--txt2)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {t.institution ?? "—"}
      </div>

      <div>
        <span
          className="qhub-mono"
          style={{
            fontSize: 10.5,
            letterSpacing: ".05em",
            padding: "4px 8px",
            borderRadius: 7,
            color: priority.color,
            background: priority.background,
          }}
        >
          {priority.label}
        </span>
      </div>

      <div style={{ minWidth: 0 }}>
        {t.assignedEmail ? (
          <>
            <div
              className="qhub-mono"
              style={{
                fontSize: 11,
                color: "var(--txt2)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {t.assignedEmail}
            </div>
            <div style={{ fontSize: 10, color: "var(--txt4)", marginTop: 2 }}>
              by email · no staff account
            </div>
          </>
        ) : (
          <div
            style={{
              color: t.assignedTo ? "var(--txt2)" : "var(--txt4)",
              fontSize: 12.5,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {t.assignedTo ?? "unassigned"}
          </div>
        )}

        {t.awaitingAcceptance && (
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: ".05em",
              color: "var(--warn)",
              marginTop: 2,
            }}
          >
            NOT ACCEPTED YET
          </div>
        )}
      </div>

      <SlaCell ticket={t} />

      <div style={{ color: "var(--txt3)", fontSize: 12.5 }}>
        {t.lastActivityAt ? dayWat(t.lastActivityAt) : "—"}
      </div>

      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${t.reference}`}
        style={{
          display: "flex",
          justifyContent: "flex-end",
          color: "var(--txt4)",
          background: "none",
          border: "none",
          padding: 0,
          cursor: "pointer",
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  )
}

/**
 * The three SLA states.
 *
 * No target is its own chip with no bar. Drawing a full green bar for a
 * ticket nothing is measuring would be a lie in the most reassuring possible
 * direction.
 */
function SlaCell({ ticket: t }: { ticket: Ticket }) {
  if (!t.responseDueAt) {
    return (
      <div style={{ minWidth: 0 }}>
        <span
          className="qhub-mono"
          style={{
            fontSize: 9.5,
            letterSpacing: ".05em",
            padding: "3px 8px",
            borderRadius: 7,
            color: "var(--txt3)",
            background: "var(--panel)",
          }}
        >
          NO TARGET
        </span>
        <div style={{ fontSize: 10, color: "var(--txt4)", marginTop: 3 }}>
          opened before SLA targets
        </div>
      </div>
    )
  }

  const mins = t.slaMinutesRemaining ?? 0
  const breached = t.slaBreached === true
  const colour = breached
    ? "var(--neg)"
    : mins < 120
      ? "var(--warn)"
      : "var(--accent)"

  // Proportion of a nominal 24h target still left, clamped so a very old
  // ticket does not render a negative-width bar.
  const pct = breached ? 100 : Math.max(4, Math.min(100, (mins / 1440) * 100))

  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, color: colour, fontWeight: 500 }}>
        {breached
          ? "Breached"
          : t.firstRespondedAt
            ? "Answered"
            : `${formatMinutes(mins)} left`}
      </div>
      <div
        style={{
          height: 3,
          borderRadius: 999,
          background: "var(--line2)",
          marginTop: 4,
        }}
      >
        <div
          style={{
            height: 3,
            borderRadius: 999,
            background: colour,
            width: `${pct}%`,
          }}
        />
      </div>
    </div>
  )
}

// --- Small pieces -----------------------------------------------------------

function BulkResolveBanner({
  result,
  onClose,
}: {
  result: BulkTicketResult
  onClose: () => void
}) {
  const [hover, setHover] = useState(false)
  const banner = bulkResolveBanner(result)

  /*
   * The whole refusal list as a file, built here rather than fetched: the
   * rows came back with the bulk reply, and the API has no endpoint that
   * hands the same run's refusals back a second time.
   */
  const download = () => {
    // The BOM is what the console's other exports write, and for the same
    // reason: without it Excel reads a UTF-8 CSV as Latin-1.
    const url = URL.createObjectURL(
      new Blob([`﻿${notResolvedCsv(result.failed)}`], {
        type: "text/csv;charset=utf-8",
      })
    )
    const link = document.createElement("a")

    link.href = url
    link.download = NOT_RESOLVED_FILE_NAME
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  // The overflow line is one drawn string with a control inside it, so it is
  // split on the control's own words rather than re-typed around them.
  const cut = banner.more?.indexOf(DOWNLOAD_THE_LIST) ?? -1

  return (
    <div
      role="status"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        margin: "12px 18px 0",
        background: banner.background,
        borderRadius: 12,
        padding: "10px 16px",
      }}
    >
      {/* The draft's link treatment (MI:60-61), as the console's import tab
          already lifts it. A button, not an anchor: it builds its file on the
          spot rather than pointing at a URL. */}
      <style>{`
        .qhub-bulk-resolve-link {
          color: var(--accent);
          text-decoration: none;
          background: none;
          border: none;
          padding: 0;
          font: inherit;
          cursor: pointer;
        }
        .qhub-bulk-resolve-link:hover {
          color: var(--accent-link-hover);
          text-decoration: underline;
        }
      `}</style>

      <div style={{ fontSize: 12.5, color: banner.color, fontWeight: 500 }}>
        <div>{banner.lead}</div>
        {banner.lines.map((line) => (
          <div key={line}>{line}</div>
        ))}
        {banner.more !== null && cut >= 0 && (
          <div>
            {banner.more.slice(0, cut)}
            <button
              type="button"
              onClick={download}
              className="qhub-bulk-resolve-link"
            >
              {DOWNLOAD_THE_LIST}
            </button>
            {banner.more.slice(cut + DOWNLOAD_THE_LIST.length)}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        aria-label="Dismiss"
        style={{
          marginLeft: "auto",
          fontSize: 12,
          color: hover ? "var(--txt)" : "var(--txt4)",
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: "0 4px",
          fontFamily: "inherit",
        }}
      >
        ✕
      </button>
    </div>
  )
}

function formatMinutes(m: number): string {
  if (m <= 0) return "0m"
  if (m < 60) return `${m}m`
  if (m < 1440) return `${Math.round(m / 60)}h`

  return `${Math.round(m / 1440)}d`
}

function statusDot(t: Ticket): string {
  if (t.slaBreached) return "var(--neg)"
  if (t.status === "OPEN") return "var(--accent)"
  if (t.status === "PENDING") return "var(--warn)"

  return "var(--txt4)"
}

/** One cell of the stat strip, as drawn (MI:2071-2079). */
function Stat({
  label,
  value,
  delta,
  color,
  deltaColor,
}: {
  label: string
  value: string
  delta: string
  color: string
  deltaColor: string
}) {
  return (
    <div style={{ padding: "18px 20px", borderRight: "1px solid var(--line)" }}>
      <div style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}>
        {label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          whiteSpace: "nowrap",
        }}
      >
        <div
          style={{
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color,
          }}
        >
          {value}
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 500, color: deltaColor }}>
          {delta}
        </div>
      </div>
    </div>
  )
}

/** One status tab with its count, as drawn (MI:2084-2086, 7853-7856). */
function TabPill({
  label,
  count,
  active,
  onClick,
}: {
  label: string
  count: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        padding: "9px 15px",
        borderRadius: 999,
        fontSize: 12.5,
        fontWeight: active ? 600 : 400,
        color: active ? "var(--txt)" : "var(--txt3)",
        background: active ? "var(--panel)" : "transparent",
        border: "none",
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {label}
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: active ? "var(--accent)" : "var(--txt4)",
        }}
      >
        {count}
      </span>
    </button>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: "26px 24px",
        borderTop: "1px solid var(--line2)",
        fontSize: 13,
        color: "var(--txt3)",
      }}
    >
      {children}
    </div>
  )
}
