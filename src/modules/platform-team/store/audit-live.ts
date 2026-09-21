import { create } from "zustand"

import type { PlatformAuditEntry } from "@/modules/platform-team/types"

/**
 * The audit feed's live/paused state, held outside the page.
 *
 * The nav item draws a live dot for the audit log (MI:244-247) while the page
 * that owns the stream draws the LIVE/PAUSED pill (MI:1885). They are the same
 * fact in two places, and the nav is rendered by the shell — a sibling of the
 * page, not a parent — so the fact cannot live in the page's own state. It
 * lives here and both read it.
 */

/**
 * Page sizes for the audit table: 8 / 16 / 32, opening on 8.
 *
 * Bundle 12's stated numbers rule "table page sizes 8/16/32 (visible control)"
 * (README:1497); the canvas's pager is a bare `pager(gaShown, "ga", 10)`
 * (MI:5399), a demo pagination helper rather than a drawn control. The README
 * ruling wins over an undrawn default, so the list is the ruled one (D-41).
 */
export const AUDIT_PAGE_SIZES = [8, 16, 32] as const
export const AUDIT_DEFAULT_PAGE_SIZE = AUDIT_PAGE_SIZES[0]

/**
 * How many streamed events the page holds in front of the paged table before
 * dropping the oldest — the canvas keeps forty (MI:4737, `.slice(0, 40)`), and
 * the cursor endpoint's own default limit is the same forty.
 */
export const AUDIT_STREAM_CAP = 40

/**
 * Three states, not two.
 *
 * The canvas colours the dot from `gaLiveColor`: `var(--accent)` while live,
 * `var(--warn)` while paused (MI:7742). The third state is the designed
 * connection-lost one (README:352-354) — the stream is meant to be running and
 * is not. The canvas never draws a dot for it, so it takes the muted `--txt4`
 * ruled for it: neither a healthy feed nor a deliberate pause.
 */
export type AuditFeedStatus = "live" | "paused" | "lost"

export const AUDIT_LIVE_DOT_COLOR: Record<AuditFeedStatus, string> = {
  live: "var(--accent)",
  paused: "var(--warn)",
  lost: "var(--txt4)",
}

interface AuditLiveState {
  /** The operator's own switch — the Pause stream / Resume stream button. */
  live: boolean
  /** Whether the last cursor poll came back. */
  connected: boolean
  setLive: (live: boolean) => void
  toggleLive: () => void
  setConnected: (connected: boolean) => void
}

export const useAuditLiveStore = create<AuditLiveState>((set) => ({
  live: true,
  connected: true,
  setLive: (live) => set({ live }),
  toggleLive: () => set((state) => ({ live: !state.live })),
  setConnected: (connected) => set({ connected }),
}))

/**
 * A paused feed is paused, not lost.
 *
 * Nothing is polling while the operator has the stream paused, so there is no
 * connection to have dropped: reporting "lost" there would invent a fault out
 * of their own button press.
 */
export function auditFeedStatus(state: {
  live: boolean
  connected: boolean
}): AuditFeedStatus {
  if (!state.live) return "paused"

  return state.connected ? "live" : "lost"
}

/** The state the nav dot and the page pill both read. */
export function useAuditFeedStatus(): AuditFeedStatus {
  return useAuditLiveStore(auditFeedStatus)
}

/** MI:247 — the 7px dot on the Audit log nav item, in `gaLiveColor`. */
export function useAuditLiveDotColor(): string {
  return AUDIT_LIVE_DOT_COLOR[useAuditFeedStatus()]
}

/**
 * Whether the page should be cursor-polling at this moment.
 *
 * Three of the four conditions are about where the operator is standing: the
 * stream is theirs to pause (MI:7745), new events belong at the top of the log
 * and page three is not the top, and while a page change is in flight the
 * table is still showing the last one — whose newest row is the wrong place
 * for the next page's run to start.
 *
 * The fourth is about what the cursor endpoint can answer. It takes an id and
 * no filters (`auditSince`, PlatformLiveFeedService.php), and the paged
 * response says nothing about where the head of the log is — so under a filter
 * the newest row on screen is NOT the head. Polling after it walks the
 * backlog forty rows at a time, and every row it turns up is an event that
 * was already in the log when the page was fetched and is therefore already
 * inside the strip's own 24h figures. The table would still look right — a
 * streamed row is re-filtered before it is drawn — but "Events (24h)" and
 * "Security events" would each be overstated, permanently, by the width of
 * the window. Nothing correct can be streamed under a filter until the paged
 * response carries the head id, so nothing is.
 */
export function shouldStreamAudit(view: {
  live: boolean
  page: number
  placeholder: boolean
  filtered: boolean
}): boolean {
  return view.live && view.page === 1 && !view.placeholder && !view.filtered
}

/**
 * The cursor only ever moves forward.
 *
 * The poll asks for everything after an id, so a cursor that went backwards
 * would re-deliver events the page already shows, and one that went backwards
 * far enough would do it every six seconds forever.
 */
export function nextAuditCursor(
  current: number | null,
  rows: readonly { id: number }[]
): number | null {
  const highest = rows.reduce(
    (max: number | null, row) => (max === null || row.id > max ? row.id : max),
    null
  )

  if (highest === null) return current
  if (current === null) return highest

  return Math.max(current, highest)
}

/**
 * Prepend a batch of streamed events, newest first.
 *
 * The cursor endpoint returns ascending ids (`orderBy('a.id')`), and the table
 * reads newest-at-the-top, so the batch is reversed on the way in. Ids already
 * held are dropped rather than duplicated: a cursor that did not advance — a
 * poll that raced a page refetch — must not double the rows on screen.
 *
 * Returns the same array when nothing was new, so a quiet poll does not
 * re-render the table.
 */
export function mergeStreamedAudit(
  streamed: PlatformAuditEntry[],
  batch: readonly PlatformAuditEntry[]
): PlatformAuditEntry[] {
  if (batch.length === 0) return streamed

  const held = new Set(streamed.map((row) => row.id))
  const incoming = batch.filter((row) => !held.has(row.id)).reverse()

  if (incoming.length === 0) return streamed

  return [...incoming, ...streamed].slice(0, AUDIT_STREAM_CAP)
}

/**
 * The ids a batch actually brought in — the ones not already held.
 *
 * This is what the fresh mark is for. The canvas marks the arrival and clears
 * the mark off everything that streamed in before it, in the same breath:
 * `[this.gaGen()].concat(st.gaExtra.map(e => ({ ...e, fresh: false })))`
 * (MI:4737), where the generated event is the only one carrying `fresh: true`
 * (MI:4759). So the mark means "this came in just now", not "this came in by
 * poll" — one tick's worth of rows, not the whole run of forty.
 *
 * A poll that brought nothing has nothing to hand over; the caller keeps the
 * previous batch marked, because MI:4737 only clears the mark when a new event
 * arrives to take it.
 */
export function newlyStreamedIds(
  streamed: readonly { id: number }[],
  batch: readonly { id: number }[]
): number[] {
  const held = new Set(streamed.map((row) => row.id))

  return batch.filter((row) => !held.has(row.id)).map((row) => row.id)
}

/**
 * The filters, applied to a streamed event.
 *
 * The cursor endpoint returns everything after an id — it takes no filters —
 * so an event that arrives while a filter is on has to be judged here or the
 * table would answer a question the operator did not ask. The canvas does the
 * same, running its streamed rows (`gaExtra`) through the same filter as the
 * rest (MI:7758).
 *
 * The search fields are the ones the server searches, so a filtered table
 * reads the same whether a row arrived by page or by poll: action, source IP,
 * entity type, actor username and tenant name.
 */
export function matchesAuditFilters(
  row: PlatformAuditEntry,
  filters: { search: string; actor: string; category: string }
): boolean {
  if (filters.actor !== "All" && row.actorClass !== filters.actor) return false
  if (filters.category !== "All" && row.category !== filters.category)
    return false

  const needle = filters.search.trim().toLowerCase()

  if (needle === "") return true

  return [
    row.action,
    row.ipAddress,
    row.entityType,
    row.actor,
    row.institution,
  ].some((field) => (field ?? "").toLowerCase().includes(needle))
}
