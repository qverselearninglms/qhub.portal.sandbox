"use client"

import { useState } from "react"

import { daysFromToday, watDay } from "@/lib/datetime"
import {
  litRow,
  litRowHandlers,
} from "@/modules/institutions/components/PlatformShell"
import { DrawerTableFooter } from "@/modules/institutions/drawer/DrawerTableFooter"
import {
  DateRangeChip,
  DateRangeModal,
  inDateRange,
  type DateRange,
} from "@/modules/platform-shared/DateRangeModal"
import {
  useLogTicketForTenant,
  useTicketQueue,
} from "@/modules/tickets/hooks/use-tickets"
import { TicketDrawer } from "@/modules/tickets/components/TicketDrawer"
import {
  logTicketPayload,
  type TicketQueuePage,
} from "@/modules/tickets/services/tickets.service"
import {
  PRIORITY_LEVELS,
  PRIORITY_TONES,
  priorityDisplay,
  type PriorityLevel,
  type Ticket,
} from "@/modules/tickets/types"

/**
 * The drawn order — `dsTabs: ["All", "Open", "Resolved"]`, canvas:8175.
 *
 * It shipped Open, All, Resolved with Open as the default. Both the order and
 * the default come from the draft, and the canvas's own initial state is
 * `dTixStatus: "All"` (canvas:5281) — so a school's whole ticket history is
 * what the tab opens on, and the two counts beside the head describe exactly
 * what is in front of the operator.
 */
const STATUS_TABS = [
  { key: "", label: "All" },
  { key: "open", label: "Open" },
  { key: "RESOLVED", label: "Resolved" },
] as const

/** Rows a page, as bundle 12 states them (D-41), same as the queue's. */
const PAGE_SIZES = [8, 16, 32]

/** The date presets drawn in this row (ddTabs, MI:7265). */
export const DATE_PRESETS = [
  "All time",
  "Today",
  "Last 7 days",
  "Last 30 days",
] as const
export type DatePreset = (typeof DATE_PRESETS)[number]

/** How far back each preset reaches, in whole days (MI:5055). */
const PRESET_DAYS: Record<DatePreset, number | null> = {
  "All time": null,
  Today: 0,
  "Last 7 days": 7,
  "Last 30 days": 30,
}

/**
 * The tab's date filter: a preset pill, or a custom range — never both.
 *
 * The draft holds them as two pieces of state that clear each other
 * (ddTabs MI:7268, rgApply MI:7233), so a chip reading "26 Aug – 3 Sep" can
 * never sit beside a lit "Last 7 days" pill describing a different set of
 * days from the one on screen.
 */
export type DateFilter = { preset: DatePreset; range: DateRange | null }

/** Picking a preset clears the custom range (ddTabs, MI:7268). */
export function choosePreset(preset: DatePreset): DateFilter {
  return { preset, range: null }
}

/** Applying a range resets the preset to "All time" (rgApply, MI:7233). */
export function chooseRange(range: DateRange): DateFilter {
  return { preset: "All time", range }
}

/** Clearing the chip leaves the preset where it is — back to all time. */
export function clearRange(filter: DateFilter): DateFilter {
  return { preset: filter.preset, range: null }
}

/**
 * Whether a ticket was opened inside the date filter.
 *
 * Read on the Lagos day it was opened, like every other date the console
 * shows. A ticket whose opening time cannot be read passes only when nothing
 * is being filtered for: it cannot be claimed for a range it might not be in.
 */
export function withinDateFilter(
  ticket: Ticket,
  filter: DateFilter,
  now: Date = new Date()
): boolean {
  const day = ticket.createdAt === null ? "" : watDay(ticket.createdAt)

  if (day === "") return filter.preset === "All time" && filter.range === null

  const days = PRESET_DAYS[filter.preset]

  if (days !== null && -daysFromToday(day, now) > days) return false

  return inDateRange(day, filter.range)
}

/** A figure the API sent, or "—" for one it did not. Never zero for unknown. */
function figure(n: number | undefined): string {
  return typeof n === "number" ? String(n) : "—"
}

/**
 * The footer under this tenant's tickets, worded as the queue's is
 * (queueFooter, MI:7909): what is on screen, out of the set the API filtered,
 * and where in it this page sits.
 *
 * The position comes from the API's answer rather than the page asked for, so
 * a page past the end reads as the page actually served.
 */
export function tabFooter(
  shown: number,
  page: number,
  meta: TicketQueuePage["meta"] | undefined,
  statusLabel: string
): { summary: string; label: string; canPrev: boolean; canNext: boolean } {
  const current = meta?.currentPage ?? page

  return {
    summary:
      "Showing " +
      shown +
      " of " +
      figure(meta?.total) +
      " tickets in view · " +
      statusLabel,
    label: "Page " + current + " of " + figure(meta?.lastPage),
    canPrev: current > 1,
    canNext: meta !== undefined && current < meta.lastPage,
  }
}

/**
 * What Create ticket sends. The composer shows P1–P3 and the API only takes
 * the stored enum, so the level goes out through the shared map — never as
 * the label, and never as LOW. The drawer composer has no assignee field, so
 * the ticket lands unassigned.
 */
export function newTicketPayload(form: {
  tenantId: number
  subject: string
  body: string
  priority: PriorityLevel
}) {
  return logTicketPayload({ ...form, assignedTo: null, assignedEmail: "" })
}

/**
 * This institution's tickets, lifted from the draft.
 *
 * "New ticket" logs one on the institution's behalf — for issues staff spot
 * before the institution reports them. The API records those as channel
 * PLATFORM, so the queue can tell "they asked us" from "we noticed", which
 * are different facts about the same institution.
 *
 * The list is paged by the API rather than read as one unpaged page: an
 * institution with more tickets than a page holds had the rest of them
 * unreachable from here, with nothing on screen saying so.
 */
export function TicketsTab({
  tenantId,
  institution,
}: {
  tenantId: number
  institution: string
}) {
  const [status, setStatus] = useState<string>("")
  const [dates, setDates] = useState<DateFilter>({
    preset: "All time",
    range: null,
  })
  const [picking, setPicking] = useState(false)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(PAGE_SIZES[0]!)
  const [openId, setOpenId] = useState<number | null>(null)

  const [composing, setComposing] = useState(false)
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [newPriority, setNewPriority] = useState<PriorityLevel>("P2")

  const log = useLogTicketForTenant()

  const { data: queue } = useTicketQueue({
    tenantId,
    ...(status === "" ? {} : { status }),
    page,
    perPage,
  })

  // The API has no date filter, so the dates are applied to the page it
  // served. The pager's sentence counts the set the API filtered, which is
  // what "in view" means there.
  const rows = (queue?.data ?? []).filter((t) => withinDateFilter(t, dates))

  const unresolved = rows.filter(
    (t) => t.status !== "RESOLVED" && t.status !== "CLOSED"
  ).length

  /** The page-local fallback for the drawn count's second half. */
  const resolvedOnPage = rows.filter((t) => t.status === "RESOLVED").length

  const statusLabel = STATUS_TABS.find((t) => t.key === status)?.label ?? "All"

  const footer = tabFooter(rows.length, page, queue?.meta, statusLabel)

  const ready = subject.trim().length > 0 && body.trim().length > 0

  /** Cancel drops the draft rather than keeping it (ntCancel, MI:7237). */
  const discardDraft = () => {
    setComposing(false)
    setSubject("")
    setBody("")
    setNewPriority("P2")
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        // Drawn with the clip (canvas MI:2843), and it stays: the room the
        // ruled ring needs is taken on the rows instead. The card cannot pad
        // and hand the room back with a negative margin the way the console
        // shell's nav does — the drawer's tab body is a scroll container
        // (InstitutionDrawer.tsx: `overflowY: "auto"`, which computes both
        // axes to `auto`), so a card grown 4px outward would be clipped by
        // the body in exactly the band the ring paints in, and would put a
        // horizontal scrollbar under the drawer besides.
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          padding: "16px 22px 0",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          Tickets raised by this tenant
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 14,
          }}
        >
          <div style={{ fontSize: 12, color: "var(--txt3)" }}>
            {/*
              `{N} open · {M} resolved` OVER THE WHOLE SET — `dTixNote`
              (canvas:8184) counts `dTixAll`, both halves.

              It shipped `{N} open · {M} shown`, where the second figure was
              the length of the current page after client-side date
              filtering — a different thing counted, and on the old "Open"
              default there were no resolved rows on the page to count at
              all. The API answers both, scoped to this school
              (`tenantOpenCount` / `tenantResolvedCount`); the page-local
              `unresolved` is the fallback for a console reading an older
              API, which at least counts tickets rather than rows shown.
            */}
            {queue?.meta.tenantOpenCount ?? unresolved} open ·{" "}
            {queue?.meta.tenantResolvedCount ?? resolvedOnPage} resolved
          </div>

          <button
            type="button"
            onClick={() => setComposing((c) => !c)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              background: "var(--accent)",
              color: "#fff",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 14px",
              borderRadius: 10,
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            New ticket
          </button>
        </div>
      </div>

      {composing && (
        <div
          style={{
            margin: "14px 22px 4px",
            border: "1px solid var(--line-strong)",
            borderRadius: 14,
            background: "var(--panel)",
            padding: "16px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject — what is broken, and for whom"
              aria-label="Subject"
              style={{
                flex: 1,
                minWidth: 0,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "10px 13px",
                fontSize: 13.5,
                color: "var(--txt)",
                // No inline `outline`: the ruled ring — "2px accent outline,
                // 2px offset" (bundle 65 ruling #8, README:1418-1419) — is a
                // stylesheet rule in platform-tokens.css, and an inline outline
                // beats it outright.
                fontFamily: "inherit",
              }}
            />

            <div style={{ display: "flex", gap: 6 }}>
              {PRIORITY_LEVELS.map((p) => {
                const on = newPriority === p
                const tone = PRIORITY_TONES[p]

                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setNewPriority(p)}
                    aria-pressed={on}
                    className="qhub-mono"
                    style={{
                      fontSize: 11,
                      letterSpacing: ".05em",
                      padding: "9px 12px",
                      borderRadius: 9,
                      border: `1px solid ${on ? tone.color : "var(--line-strong)"}`,
                      color: on ? tone.color : "var(--txt3)",
                      background: on ? tone.background : "transparent",
                      cursor: "pointer",
                    }}
                  >
                    {p}
                  </button>
                )
              })}
            </div>
          </div>

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="What you observed, when it started, and what the tenant has been told so far…"
            aria-label="Description"
            style={{
              resize: "vertical",
              background: "var(--card)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "11px 13px",
              fontSize: 13,
              lineHeight: 1.55,
              color: "var(--txt)",
              // No inline `outline`: the ruled ring — "2px accent outline, 2px
              // offset" (bundle 65 ruling #8, README:1418-1419) — is a
              // stylesheet rule in platform-tokens.css, and an inline outline
              // beats it outright.
              fontFamily: "inherit",
              boxSizing: "border-box",
            }}
          />

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
              Opens against {institution} · first-response SLA starts when you
              create it
            </div>

            <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={discardDraft}
                style={{
                  border: "1px solid var(--line-strong)",
                  color: "var(--txt2)",
                  background: "transparent",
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
                disabled={!ready || log.isPending}
                onClick={() =>
                  log.mutate(
                    newTicketPayload({
                      tenantId,
                      subject,
                      body,
                      priority: newPriority,
                    }),
                    {
                      onSuccess: () => {
                        setSubject("")
                        setBody("")
                        setNewPriority("P2")
                        setComposing(false)
                      },
                    }
                  )
                }
                style={{
                  background: ready ? "var(--accent)" : "var(--line-strong)",
                  color: ready ? "#fff" : "var(--txt4)",
                  border: "none",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "8px 16px",
                  borderRadius: 10,
                  cursor: ready ? "pointer" : "default",
                  fontFamily: "inherit",
                }}
              >
                {log.isPending ? "Creating…" : "Create ticket"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 22px 0",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            background: "var(--panel)",
            borderRadius: 10,
            padding: 3,
          }}
        >
          {STATUS_TABS.map((t) => {
            const on = status === t.key

            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setStatus(t.key)
                  // Another filter is another set of tickets: page 3 of the
                  // old one is nowhere in particular in the new one.
                  setPage(1)
                }}
                style={{
                  fontSize: 12,
                  fontWeight: on ? 600 : 400,
                  color: on ? "var(--txt)" : "var(--txt3)",
                  background: on ? "var(--card)" : "transparent",
                  boxShadow: on ? "var(--shadow-sm)" : "none",
                  padding: "6px 12px",
                  borderRadius: 8,
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {t.label}
              </button>
            )
          })}
        </div>

        <div style={{ width: 1, height: 18, background: "var(--divider)" }} />

        <div style={{ display: "flex", gap: 6 }}>
          {DATE_PRESETS.map((preset) => {
            const on = dates.preset === preset && dates.range === null

            return (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setDates(choosePreset(preset))
                  // Same reason as the status tabs: a narrower date is a
                  // different set of tickets, and page 3 of the old one is
                  // nowhere in particular in the new one.
                  setPage(1)
                }}
                style={{
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: on ? "var(--accent)" : "var(--txt3)",
                  border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "transparent",
                  padding: "5px 11px",
                  borderRadius: 999,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                {preset}
              </button>
            )
          })}
        </div>

        <DateRangeChip
          range={dates.range}
          onOpen={() => setPicking(true)}
          onClear={() => {
            setDates(clearRange(dates))
            setPage(1)
          }}
        />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "104px minmax(0,1fr) 84px 130px 140px 40px",
          columnGap: 16,
          padding: "14px 22px 8px",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
        }}
      >
        <div>REF</div>
        <div>SUBJECT</div>
        <div>PRIORITY</div>
        <div>ASSIGNEE</div>
        <div>SLA</div>
        <div />
      </div>

      {rows.map((ticket) => (
        // The row rule is drawn full-bleed, at the card's own width (canvas
        // MI:2901), so it sits out here rather than on the row: the row itself
        // has to come 4px inside the card's clip for its focus ring to
        // survive (see `Row`), and a rule drawn on the row would come in with
        // it and end 4px short at both ends.
        <div key={ticket.id} style={{ borderTop: "1px solid var(--line2)" }}>
          <Row ticket={ticket} onOpen={() => setOpenId(ticket.id)} />
        </div>
      ))}

      {rows.length === 0 && (
        <div
          style={{
            padding: "26px 22px",
            borderTop: "1px solid var(--line2)",
            fontSize: 13,
            color: "var(--txt3)",
          }}
        >
          No tickets match these filters.
        </div>
      )}

      <DrawerTableFooter
        {...footer}
        prev={() => setPage((queue?.meta.currentPage ?? page) - 1)}
        next={() => setPage((queue?.meta.currentPage ?? page) + 1)}
        size={perPage}
        sizes={PAGE_SIZES}
        setSize={(n) => {
          setPerPage(n)
          // Back to the first page: page 4 at eight a page is somewhere else
          // entirely at thirty-two.
          setPage(1)
        }}
      />

      {picking && (
        <DateRangeModal
          target="tix"
          value={dates.range}
          onCancel={() => setPicking(false)}
          onApply={(range) => {
            setDates(chooseRange(range))
            setPage(1)
            setPicking(false)
          }}
        />
      )}

      {openId !== null && (
        <TicketDrawer ticketId={openId} onClose={() => setOpenId(null)} />
      )}
    </div>
  )
}

function Row({ ticket, onOpen }: { ticket: Ticket; onOpen: () => void }) {
  /*
   * THE DRAWN ROW HOVER (MI:3089, `style-hover="background:var(--row-hover)"`),
   * which this row did not have — the third of the three tables the audit's
   * "all three tables" names, the other two being the People pane's. Media is
   * NOT one of them: MI:3729 draws that row with no `style-hover`.
   *
   * TWO SOURCES, NOT ONE — `litRow`'s rule. It earns its keep here more than
   * anywhere else in the drawer: this row is `role="button"` with
   * `tabIndex={0}`, so a keyboard really does land on it, and a wash painted
   * out of a lone hover boolean would leave it flat while it was focused. The
   * ruled ring arrives beside this wash rather than instead of it — see the
   * inset below and `focus-ring.test.ts`.
   */
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)

  const priority = priorityDisplay(ticket.priority)

  return (
    <div
      {...litRowHandlers(String(ticket.id), setHovered, setFocused)}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onOpen()
      }}
      style={{
        display: "grid",
        gridTemplateColumns: "104px minmax(0,1fr) 84px 130px 140px 40px",
        columnGap: 16,
        alignItems: "center",
        // 4px in from the card's edge, with those 4px taken off the drawn 22px
        // so every column lands exactly where MI:2901 puts it. The ruled ring
        // is painted 2px outside this border box and is itself 2px wide, and
        // the card clips at its padding box — so without the inset the side
        // strokes are cut off and a keyboard arriving on a row gets two
        // orphaned horizontal bars instead of a ring (bundle 65 ruling #8,
        // README:1418-1419). The row rule that was here is on the wrapper
        // above, where it keeps the full width it is drawn at.
        margin: "0 4px",
        padding: "12px 18px",
        fontSize: 13,
        cursor: "pointer",
        background:
          litRow(hovered, focused) === String(ticket.id)
            ? "var(--row-hover)"
            : "transparent",
      }}
    >
      <div className="qhub-mono" style={{ fontSize: 12, color: "var(--txt2)" }}>
        {ticket.reference}
      </div>

      <div
        style={{
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {ticket.subject}
      </div>

      <div>
        <span
          className="qhub-mono"
          style={{
            fontSize: 10,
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

      <div
        style={{
          fontSize: 12,
          color:
            ticket.awaitingAcceptance === true
              ? "var(--warn)"
              : ticket.assignedTo || ticket.assignedEmail
                ? "var(--txt2)"
                : "var(--txt4)",
        }}
      >
        {ticket.assignedTo ?? ticket.assignedEmail ?? "Unassigned"}
      </div>

      <div
        style={{
          fontSize: 12,
          fontWeight: 500,
          color: sla(ticket).color,
        }}
      >
        {sla(ticket).label}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          color: "var(--txt4)",
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </div>
    </div>
  )
}

/** All derived from the clock — a stored breach flag needs a sweep to stay true. */
function sla(ticket: Ticket): { label: string; color: string } {
  if (ticket.firstRespondedAt != null)
    return { label: "Met", color: "var(--accent)" }

  if (ticket.slaBreached === true)
    return { label: "Breached", color: "var(--neg)" }

  const remaining = ticket.slaMinutesRemaining ?? null

  if (remaining === null) return { label: "—", color: "var(--txt4)" }

  return {
    label:
      remaining >= 60
        ? `${Math.round(remaining / 60)}h left`
        : `${remaining}m left`,
    color: remaining < 60 ? "var(--warn)" : "var(--txt2)",
  }
}
