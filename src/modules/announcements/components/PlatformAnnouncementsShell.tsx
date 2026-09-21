"use client"

import { useMemo, useState } from "react"

import { dayTimeWat } from "@/lib/datetime"
import { AnnouncementComposer } from "@/modules/announcements/components/AnnouncementComposer"
import { AnnouncementViewer } from "@/modules/announcements/components/AnnouncementViewer"
import {
  useAnnouncements,
  useCancelAnnouncementSchedule,
  useDeleteAnnouncement,
  useSendAnnouncementNow,
} from "@/modules/announcements/hooks/use-announcements"
import type {
  AnnouncementListParams,
  AnnouncementType,
  PlatformAnnouncement,
  PlatformAnnouncementRow,
} from "@/modules/announcements/types"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"

const GRID = "108px minmax(0,1.8fr) minmax(0,1.1fr) 168px 108px 92px 160px"

export type Tab = "all" | "scheduled" | "sent"

/** The drawn type chips, in the drawn order (canvas MI:7324). */
export const TYPE_FILTERS = [
  "All",
  "General",
  "Maintenance",
  "Incident",
  "Feature",
] as const

export type TypeFilter = (typeof TYPE_FILTERS)[number]

/** The chip tones, straight off the canvas AN map (MI:5112-5117). */
const TYPE_TONE: Record<
  AnnouncementType,
  { color: string; background: string }
> = {
  MAINTENANCE: { color: "var(--warn)", background: "var(--warn-bg)" },
  INCIDENT: { color: "var(--neg)", background: "var(--neg-bg)" },
  FEATURE: { color: "var(--accent)", background: "var(--accent-soft)" },
  GENERAL: { color: "var(--txt3)", background: "var(--panel)" },
}

/**
 * What a row's STATUS pill says.
 *
 * SCHEDULED means a clock is holding it, and nothing else. An unpublished
 * announcement nobody has put on a clock is a draft — calling that SCHEDULED
 * told operators a send was coming that nothing would ever trigger.
 */
export type RowStatus = "SENT" | "SCHEDULED" | "DRAFT"

const STATUS_TONE: Record<RowStatus, { color: string; background: string }> = {
  SENT: { color: "var(--accent)", background: "var(--good-bg)" },
  SCHEDULED: { color: "var(--warn)", background: "var(--warn-bg)" },
  // No draft row is drawn; this is the console's own neutral pill, the tone
  // the canvas gives a General chip and the portal gives a DRAFT mark.
  DRAFT: { color: "var(--txt3)", background: "var(--panel)" },
}

export function statusOf(a: PlatformAnnouncement): RowStatus {
  if (a.isPublished) return "SENT"
  if (a.isScheduled) return "SCHEDULED"

  return "DRAFT"
}

/** "General", "Maintenance" — the stored enum as the chips spell it. */
export function typeLabel(type: AnnouncementType): string {
  return type.charAt(0) + type.slice(1).toLowerCase()
}

/**
 * The READ column.
 *
 * Both sides of the fraction are institutions: `readCount` is how many of them
 * have read it, `recipientCount` how many it went to. Nothing unsent has a
 * read rate, and neither has anything that reached nobody — those are "—"
 * rather than "0% read", which would claim a measurement that was never made.
 */
export function readText(a: PlatformAnnouncementRow): string {
  if (!a.isPublished || a.recipientCount <= 0) return "—"

  // Capped because the two counts are gathered separately: an institution
  // archived after reading stays in the numerator and leaves the denominator,
  // and "104% read" would be read as a bug in the count rather than in the
  // estate.
  const pct = Math.min(100, Math.round((a.readCount / a.recipientCount) * 100))

  return `${pct}% read`
}

/** The DELIVERY column: when it went, or when it is going. */
export function deliveryText(a: PlatformAnnouncement): string {
  if (a.publishedAt !== null) return dayTimeWat(a.publishedAt)
  if (a.scheduledFor !== null) return dayTimeWat(a.scheduledFor)

  return "not sent"
}

/** The AUDIENCE column's first line. */
export function audienceText(a: PlatformAnnouncementRow): string {
  if (a.audience === "ALL") return "All institutions"

  return `${a.recipientCount} institution${a.recipientCount === 1 ? "" : "s"}`
}

/**
 * The AUDIENCE column's second line.
 *
 * The canvas names the targeted institutions here. The list payload carries
 * how many an announcement reaches but not which — resolving names per row is
 * a query per row, which is why the endpoint does not — so a targeted row
 * shows "—" rather than a count repeated in two lines. A CATEGORY audience
 * does have something true to say, and says it in this surface's own words.
 */
export function audienceDetail(
  a: PlatformAnnouncementRow,
  reachable: number
): string {
  if (a.audience === "ALL") return `Fleet-wide · ${reachable} tenants`

  if (a.audience === "CATEGORY" && a.audienceCategory !== null) {
    return `Category · ${a.audienceCategory}`
  }

  return "—"
}

/** One page of rows at a time — the drawn pager's own page size. */
export const PER_PAGE = 8

/**
 * What the console asks the API for.
 *
 * The tab and the chips used to be applied here, over whatever the endpoint
 * returned — the newest hundred rows — so the footer, the tab counts and the
 * stats were exact only up to a hundred announcements and the hundred-and-
 * first could not be paged to at all. They are a request now.
 *
 * The chips filter on the announcement's TYPE. They used to filter on its
 * severity while calling themselves types, so picking "Critical" hid every
 * incident that had been written calmly — which is why the chip is sent as
 * the stored type enum and never as a severity.
 */
export function listParams(
  tab: Tab,
  typeFilter: TypeFilter,
  page: number
): AnnouncementListParams {
  return {
    status: tab === "all" ? undefined : tab,
    type:
      typeFilter === "All"
        ? undefined
        : (typeFilter.toUpperCase() as AnnouncementType),
    page,
    limit: PER_PAGE,
  }
}

export function subtitle(scheduled: number, sent: number): string {
  return `${scheduled} scheduled · ${sent} sent · announcements post to tenant consoles and email digests`
}

export function footerText(shown: number, total: number): string {
  return `Showing ${shown} of ${total} announcements`
}

/**
 * The Scheduled stat's delta: the next send that is actually coming.
 *
 * Which send that is, is the API's answer — it can see every scheduled
 * announcement, where this page holds eight rows.
 */
export function nextScheduledText(next: string | null): string {
  return next === null ? "—" : `next ${dayTimeWat(next)}`
}

/**
 * The Avg read rate stat.
 *
 * Already averaged and rounded over every sent announcement by the API, which
 * is the only place that can see them all. Null, never zero, when nothing sent
 * can be measured: "—" rather than "0%", which would claim a measurement that
 * was never made.
 */
export function avgReadRateText(pct: number | null): string {
  return pct === null ? "—" : `${pct}%`
}

// --- The three confirms -----------------------------------------------------

/** How many institutions a confirm says it is about to reach. */
function reach(a: PlatformAnnouncementRow, reachable: number): string {
  return a.audience === "ALL"
    ? `all ${reachable} institutions`
    : `${a.recipientCount} institutions`
}

export function sendNowConfirm(
  a: PlatformAnnouncementRow,
  reachable: number
): ConfirmRequest {
  return {
    title: "Send this announcement now?",
    body: `“${a.title}” goes to ${reach(a, reachable)} immediately instead of its scheduled time. Sent announcements cannot be recalled.`,
    label: "Send now",
  }
}

export function cancelConfirm(a: PlatformAnnouncementRow): ConfirmRequest {
  return {
    title: "Cancel this scheduled announcement?",
    body: `“${a.title}” will not be sent. Recipients are never notified of a cancellation. This can't be undone — recreate it if you change your mind.`,
    label: "Cancel announcement",
    danger: true,
  }
}

export function deleteConfirm(a: PlatformAnnouncementRow): ConfirmRequest {
  return {
    title: "Delete this announcement?",
    body: `“${a.title}” disappears from this console and from tenant consoles. Copies already delivered by email cannot be recalled. The send stays in the audit log.`,
    label: "Delete announcement",
    danger: true,
  }
}

/**
 * Announcements from the platform to the institutions it hosts, lifted from
 * the draft.
 *
 * Not the same thing as an institution announcing to its own students — same
 * word, opposite direction.
 */
export function PlatformAnnouncementsShell() {
  const [tab, setTab] = useState<Tab>("all")
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("All")
  const [page, setPage] = useState(1)
  const [composing, setComposing] = useState(false)
  const [viewing, setViewing] = useState<PlatformAnnouncement | null>(null)
  const [editing, setEditing] = useState<PlatformAnnouncement | null>(null)

  const confirm = useConfirm()
  const { data, isPending } = useAnnouncements(
    listParams(tab, typeFilter, page)
  )
  const remove = useDeleteAnnouncement()
  const sendNow = useSendAnnouncementNow()
  const cancelSchedule = useCancelAnnouncementSchedule()

  // One page of rows, already narrowed to the tab and the chip by the API.
  const pageRows = useMemo(() => data?.data ?? [], [data])

  // Every number drawn around the list is counted over the whole console, not
  // over the rows in hand — the rows in hand are eight of them.
  const meta = data?.meta
  const lastPage = Math.max(1, meta?.lastPage ?? 1)
  const matching = meta?.total ?? 0
  const total = meta?.allCount ?? 0
  const scheduled = meta?.scheduledCount ?? 0
  const sent = meta?.sentCount ?? 0
  const reachable = meta?.reachableInstitutions ?? 0

  const select = (next: Tab) => {
    setTab(next)
    setPage(1)
  }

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
            Announcements
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            {subtitle(scheduled, sent)}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setComposing(true)}
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 9,
            background: "var(--accent)",
            color: "#fff",
            fontSize: 13.5,
            fontWeight: 500,
            padding: "11px 18px",
            borderRadius: 11,
            border: "none",
            cursor: "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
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
            <path d="M12 5v14M5 12h14" />
          </svg>
          New announcement
        </button>
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
        }}
      >
        <Stat
          label="Scheduled"
          value={String(scheduled)}
          delta={nextScheduledText(meta?.nextScheduledFor ?? null)}
          deltaColor="var(--warn)"
        />
        <Stat
          label="Sent (30d)"
          value={String(meta?.sentLast30Days ?? 0)}
          delta="fleet + targeted"
          deltaColor="var(--txt4)"
        />
        <Stat
          label="Avg read rate"
          value={avgReadRateText(meta?.avgReadRatePct ?? null)}
          delta="of sent"
          deltaColor="var(--accent)"
        />
        <Stat
          label="Reachable institutions"
          value={String(reachable)}
          delta="all regions"
          deltaColor="var(--txt4)"
          last
        />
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
          <TabPill
            label="All"
            count={total}
            active={tab === "all"}
            onClick={() => select("all")}
          />
          <TabPill
            label="Scheduled"
            count={scheduled}
            active={tab === "scheduled"}
            onClick={() => select("scheduled")}
          />
          <TabPill
            label="Sent"
            count={sent}
            active={tab === "sent"}
            onClick={() => select("sent")}
          />

          <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
            {TYPE_FILTERS.map((label) => (
              <TypeChip
                key={label}
                label={label}
                active={typeFilter === label}
                onClick={() => {
                  setTypeFilter(label)
                  setPage(1)
                }}
              />
            ))}
          </div>
        </div>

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
              minWidth: 960,
              boxSizing: "border-box",
            }}
          >
            <div>TYPE</div>
            <div>ANNOUNCEMENT</div>
            <div>AUDIENCE</div>
            <div>DELIVERY</div>
            <div>STATUS</div>
            <div>READ</div>
            <div />
          </div>

          {isPending && <Empty>Loading…</Empty>}

          {!isPending && pageRows.length === 0 && (
            <Empty>No announcements match these filters.</Empty>
          )}

          {pageRows.map((a) => (
            <Row
              key={a.id}
              announcement={a}
              reachable={reachable}
              onView={() => setViewing(a)}
              onEdit={() => setEditing(a)}
              onSendNow={async () => {
                if (await confirm(sendNowConfirm(a, reachable))) {
                  sendNow.mutate(a.id)
                }
              }}
              onCancelSchedule={async () => {
                if (await confirm(cancelConfirm(a))) {
                  cancelSchedule.mutate(a.id)
                }
              }}
              onDelete={async () => {
                if (await confirm(deleteConfirm(a))) remove.mutate(a.id)
              }}
              deleting={remove.isPending}
              sending={sendNow.isPending}
            />
          ))}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 24px",
            borderTop: "1px solid var(--line2)",
            fontSize: 12.5,
            color: "var(--txt3)",
          }}
        >
          <div>{footerText(matching, total)}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 12, color: "var(--txt4)" }}>
              Page {page} of {lastPage}
            </div>
            <Pager
              label="Previous"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            />
            <Pager
              label="Next"
              disabled={page >= lastPage}
              onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
            />
          </div>
        </div>
      </div>

      <AnnouncementComposer open={composing} onOpenChange={setComposing} />

      {viewing !== null && (
        <AnnouncementViewer
          announcement={viewing}
          onClose={() => setViewing(null)}
        />
      )}

      {editing !== null && (
        <AnnouncementComposer
          open
          editing={editing}
          onOpenChange={(next) => {
            if (!next) setEditing(null)
          }}
        />
      )}
    </div>
  )
}

function Row({
  announcement: a,
  reachable,
  onView,
  onEdit,
  onSendNow,
  onCancelSchedule,
  onDelete,
  deleting,
  sending,
}: {
  announcement: PlatformAnnouncementRow
  reachable: number
  onView: () => void
  onEdit: () => void
  onSendNow: () => void
  onCancelSchedule: () => void
  onDelete: () => void
  deleting: boolean
  sending: boolean
}) {
  const status = statusOf(a)

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: GRID,
        columnGap: 16,
        alignItems: "center",
        padding: "14px 24px",
        fontSize: 13.5,
        borderTop: "1px solid var(--line2)",
        minWidth: 960,
        boxSizing: "border-box",
      }}
    >
      <div>
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 500,
            padding: "4px 9px",
            borderRadius: 7,
            ...TYPE_TONE[a.type],
          }}
        >
          {typeLabel(a.type)}
        </span>
      </div>

      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontWeight: 500,
            color: "var(--txt)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {a.title}
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 3,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {a.body}
        </div>
      </div>

      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12.5, color: "var(--txt2)" }}>
          {audienceText(a)}
        </div>
        <div
          style={{
            fontSize: 11.5,
            color: "var(--txt4)",
            marginTop: 2,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {audienceDetail(a, reachable)}
        </div>
      </div>

      <div
        style={{ fontSize: 12.5, color: "var(--txt2)", whiteSpace: "nowrap" }}
      >
        {deliveryText(a)}
      </div>

      <div>
        <span
          className="qhub-mono"
          style={{
            fontSize: 10,
            letterSpacing: ".05em",
            padding: "4px 8px",
            borderRadius: 7,
            ...STATUS_TONE[status],
          }}
        >
          {status}
        </span>
      </div>

      <div
        style={{ fontSize: 12.5, color: "var(--txt3)", whiteSpace: "nowrap" }}
      >
        {readText(a)}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
        {/* Always first, on every row whatever its state — the table truncates
            the body to one line, and this is the only way to read what was
            actually said. */}
        <button
          type="button"
          onClick={onView}
          title="View announcement"
          aria-label={`View ${a.title}`}
          style={{
            width: 29,
            height: 29,
            borderRadius: 9,
            border: "1px solid var(--line-strong)",
            background: "transparent",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            color: "var(--txt3)",
            flex: "0 0 29px",
          }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
          </svg>
        </button>

        {/* Edit is the one action a draft has here: it is not on a clock, so
            there is no schedule to cancel and nothing to send ahead of. */}
        {status === "DRAFT" && <Ghost onClick={onEdit}>Edit</Ghost>}

        {status === "SCHEDULED" && (
          <>
            <Ghost onClick={onEdit}>Edit</Ghost>
            <Ghost onClick={onSendNow} disabled={sending}>
              Send now
            </Ghost>
            {/* Cancelling discards it — the confirm says so before it happens. */}
            <Ghost tone="danger" onClick={onCancelSchedule}>
              Cancel
            </Ghost>
          </>
        )}

        {status === "SENT" && (
          <Ghost tone="muted" onClick={onDelete} disabled={deleting}>
            Delete
          </Ghost>
        )}
      </div>
    </div>
  )
}

// --- Small pieces -----------------------------------------------------------

function Stat({
  label,
  value,
  delta,
  deltaColor,
  last,
}: {
  label: string
  value: string
  delta: string
  deltaColor: string
  last?: boolean
}) {
  return (
    <div
      style={{
        padding: "18px 20px",
        borderRight: last ? "none" : "1px solid var(--line)",
      }}
    >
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
          className="qhub-mono"
          style={{
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: "var(--txt)",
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

function TabPill({
  label,
  count,
  active,
  onClick,
}: {
  label: string
  count: number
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
        fontWeight: active ? 600 : 500,
        color: active ? "var(--accent)" : "var(--txt3)",
        background: active ? "var(--accent-soft)" : "transparent",
        border: "none",
        cursor: "pointer",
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

function TypeChip({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 11.5,
        fontWeight: 500,
        color: active ? "var(--accent)" : "var(--txt3)",
        border: `1px solid ${active ? "var(--accent-brd)" : "var(--line-strong)"}`,
        background: active ? "var(--accent-soft)" : "transparent",
        padding: "5px 11px",
        borderRadius: 999,
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}

function Ghost({
  children,
  onClick,
  disabled,
  tone,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  tone?: "accent" | "danger" | "muted"
}) {
  const color =
    tone === "accent"
      ? "var(--accent)"
      : tone === "danger"
        ? "var(--neg)"
        : tone === "muted"
          ? "var(--txt4)"
          : "var(--txt2)"

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        border: "1px solid var(--line-strong)",
        borderRadius: 9,
        background: "transparent",
        color,
        fontSize: 11.5,
        fontWeight: 500,
        padding: "6px 11px",
        cursor: disabled ? "default" : "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {children}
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

function Pager({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: "6px 12px",
        borderRadius: 9,
        background: "var(--panel)",
        border: "none",
        color: disabled ? "var(--txt4)" : "var(--txt2)",
        fontSize: 12.5,
        cursor: disabled ? "default" : "pointer",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}
