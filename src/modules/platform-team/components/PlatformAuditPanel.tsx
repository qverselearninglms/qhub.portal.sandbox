"use client"

import { useEffect, useState } from "react"

import { addDays, clockSecondsWat, todayWat } from "@/lib/datetime"
import {
  AUDIT_DATE_PRESETS,
  chooseAuditPreset,
  chooseAuditRange,
  clearAuditRange,
  type AuditDateFilter,
  type AuditDatePreset,
} from "@/modules/institutions/drawer/AuditTab"
import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import {
  DateRangeChip,
  DateRangeModal,
} from "@/modules/platform-shared/DateRangeModal"
import {
  usePlatformAudit,
  usePlatformAuditLive,
} from "@/modules/platform-team/hooks/use-platform-team"
import {
  AUDIT_DEFAULT_PAGE_SIZE,
  AUDIT_PAGE_SIZES,
  matchesAuditFilters,
  nextAuditCursor,
  shouldStreamAudit,
  useAuditLiveStore,
} from "@/modules/platform-team/store/audit-live"
import type { PlatformAuditEntry } from "@/modules/platform-team/types"

/**
 * The actor-class segments, as drawn: All, Tenant, QHub, System (MI:7748).
 *
 * "Tenant" is an institution acting inside its own portal. That trail lives in
 * the institution's own database, so it reaches this table as a mirrored copy
 * of each tenant-side write, merged into the feed as actorClass 'Tenant'
 * (PlatformTeamController::tenantAuditRows, README 348-351 / G28). The segment
 * needs nothing of its own: like QHub and System it sends `actorClass`, and
 * the merged read drops whichever half of the union cannot answer it.
 */
export const ACTORS = ["All", "Tenant", "QHub", "System"] as const
const CATEGORIES = [
  "All",
  "Data",
  "Sync",
  "Security",
  "Access",
  "Platform",
  "Billing",
] as const

/**
 * The value the tenant select holds when it is not narrowing anything.
 *
 * Bundle 67 ruling 30 — "Draw both filters (tenant select + date range) —
 * README 350 stands" — names the control and writes no string for it, so the
 * option that means every institution is the console's own shipped one
 * (MediaLibrary's institution select, `<option value="">All institutions`).
 */
export const ALL_INSTITUTIONS = "All institutions"

/**
 * How far back each preset reaches, in whole days.
 *
 * The drawer's rule (AuditTab's PRESET_DAYS, MI:5106) said in the terms this
 * surface filters in: the drawer keeps its 200-row window in the browser and
 * asks "is this row inside the preset", while the fleet log filters in the
 * database over the whole history, so the same rule is sent as the `from` day
 * the read already understands.
 */
const PRESET_DAYS: Record<AuditDatePreset, number | null> = {
  "All time": null,
  Today: 0,
  "Last 7 days": 7,
}

/** What Reset puts the date filter back to — clearing the range with it. */
const AUDIT_DATES_CLEARED: AuditDateFilter = chooseAuditPreset("All time")

/** Every filter on the fleet log's row at once (README 350). */
export type FleetAuditFilters = {
  search: string
  actor: string
  category: string
  /** The institution's id as the select holds it; "" is every institution. */
  tenant: string
  dates: AuditDateFilter
}

/** Nothing narrowed: what the page opens on and what Reset puts back. */
export const FLEET_AUDIT_CLEARED: FleetAuditFilters = {
  search: "",
  actor: "All",
  category: "All",
  tenant: "",
  dates: AUDIT_DATES_CLEARED,
}

/**
 * The filter row, as the paged read takes it.
 *
 * Every filter on this surface is a query parameter, because the read is
 * server-side over the whole history rather than over the page on screen.
 * `tenantId`, `from` and `to` are the three the endpoint has understood since
 * D-12 and nothing was sending (PlatformTeamController::platformAuditRows and
 * ::tenantAuditRows).
 *
 * A preset and a custom range can never both be on — choosing either clears
 * the other — but a range still wins here if one somehow were, which is the
 * way the drawer draws it too: the preset pill is not lit while a range has
 * the date filter.
 */
export function auditFleetQuery(
  filters: FleetAuditFilters,
  now: Date = new Date()
): {
  tenantId?: number
  search?: string
  actorClass?: string
  category?: string
  from?: string
  to?: string
} {
  const search = filters.search.trim()
  const days = PRESET_DAYS[filters.dates.preset]
  const range = filters.dates.range

  return {
    ...(search === "" ? {} : { search }),
    ...(filters.actor === "All" ? {} : { actorClass: filters.actor }),
    ...(filters.category === "All" ? {} : { category: filters.category }),
    ...(filters.tenant === "" ? {} : { tenantId: Number(filters.tenant) }),
    ...(range !== null
      ? { from: range.from, to: range.to }
      : days === null
        ? {}
        : { from: addDays(todayWat(now), -days) }),
  }
}

/**
 * Whether the table is showing an answer rather than the log.
 *
 * Read off the query itself rather than restated, because the two must not be
 * able to disagree: `filtered` is what suppresses the live stream
 * (shouldStreamAudit), and a filter that narrowed the page while leaving this
 * false would interleave streamed rows the filter excludes — events that are
 * in the log, above a page that says they are not in the answer.
 */
export function auditFleetFiltered(
  filters: FleetAuditFilters,
  now: Date = new Date()
): boolean {
  return Object.keys(auditFleetQuery(filters, now)).length > 0
}

/**
 * The platform audit log, lifted from the draft.
 *
 * Append-only: there is no edit and no delete, and the footer says so because
 * that is the property the log is FOR. Filtering happens server-side so it
 * covers the whole history rather than the page on screen — a filter that
 * only searched the visible fifty rows would be worse than none, because it
 * looks like it worked.
 */
export function PlatformAuditPanel() {
  const live = useAuditLiveStore((state) => state.live)
  const toggleLive = useAuditLiveStore((state) => state.toggleLive)
  const setConnected = useAuditLiveStore((state) => state.setConnected)

  const [search, setSearch] = useState("")
  const [actor, setActor] = useState<string>("All")
  const [category, setCategory] = useState<string>("All")
  const [tenant, setTenant] = useState<string>(FLEET_AUDIT_CLEARED.tenant)
  const [dates, setDates] = useState<AuditDateFilter>(AUDIT_DATES_CLEARED)
  const [picking, setPicking] = useState(false)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState<number>(AUDIT_DEFAULT_PAGE_SIZE)

  /*
   * A page of one hundred, the shape the console's other tenant picker already
   * asks for (SubscriptionList's NewSubscriptionDialog). The endpoint's default
   * page is twenty-five (TenantController::index paginates on
   * `perPage` default 25, ordered by id desc), and this select is the filter
   * ruling 30 requires, not a convenience: on an estate larger than one default
   * page it would silently offer the newest twenty-five tenants and give no way
   * to filter for any of the rest. It costs one request the unfiltered query key
   * no longer answers from cache, which is the trade the ruling forces.
   */
  const { data: institutionPage } = useInstitutions({ perPage: 100 })
  const institutions = institutionPage?.data ?? []

  const filters: FleetAuditFilters = { search, actor, category, tenant, dates }
  const filtered = auditFleetFiltered(filters)

  const {
    data,
    dataUpdatedAt,
    isError,
    isPlaceholderData,
    refetch,
    isFetching,
  } = usePlatformAudit({
    page,
    perPage,
    ...auditFleetQuery(filters),
  })

  const pageRows = data?.data ?? []
  const meta = data?.meta
  const summary = meta?.summary

  /*
   * Only an unfiltered page one streams, and only once the page under it is
   * the real one — see shouldStreamAudit for why each of the four matters.
   */
  const streaming = shouldStreamAudit({
    live,
    page,
    placeholder: isPlaceholderData,
    filtered,
  })

  /*
   * Where the run of streamed events starts: the head of QHub's own trail, as
   * the page that was just fetched reports it (`meta.liveCursor`).
   *
   * It used to be the newest row on the page, which stopped being an answer
   * the moment the feed grew a second source. An institution's mirrored row
   * carries an id from the mirror's own space, offset clear of the platform
   * ids so the two cannot collide (PlatformTeamController::TENANT_ROW_ID_BASE),
   * and the cursor endpoint takes a `platform_audit_logs` id. A page whose
   * newest row was an institution's therefore asked to stream after an id no
   * platform row will reach for a very long time: the endpoint accepts it and
   * answers empty on every poll, so the feed goes quiet while the console goes
   * on drawing LIVE. The server now says where the head is, on every page and
   * under every filter, and the page reads that instead of guessing.
   *
   * Until the page has answered there is no id to start after. Zero is a real
   * answer rather than a missing one — the server sends the largest id it
   * holds, so an empty log says 0 and the first event to arrive streams.
   */
  const from =
    data === undefined
      ? null
      : // Defensive: an older API than this console answers no cursor at all,
        // and "after 0" there would fetch the oldest forty events in the
        // estate and mark every one of them as having just arrived.
        (meta?.liveCursor ?? nextAuditCursor(null, pageRows))

  const {
    data: stream,
    isError: streamDropped,
    refetch: refetchStream,
  } = usePlatformAuditLive(from, dataUpdatedAt, streaming)

  const streamed = stream?.rows ?? []

  const lost = isError || (streaming && streamDropped)

  useEffect(() => {
    setConnected(!lost)
  }, [lost, setConnected])

  // Leaving the page ends the poll, and a connection nothing is polling cannot
  // be reported as lost — the nav dot would otherwise keep flagging a drop
  // that no longer has anything to drop.
  useEffect(() => () => setConnected(true), [setConnected])

  /*
   * Events the page below does not already hold.
   *
   * A refetch that lands mid-generation brings the streamed events back down
   * into the page; showing them in both places would count them twice and
   * print them twice.
   */
  const unfolded = streamed.filter(
    (row) => !pageRows.some((held) => held.id === row.id)
  )

  /*
   * Three filters, not five, and deliberately: nothing streams while the page
   * is filtered at all (shouldStreamAudit reads `filtered`, which now counts
   * the tenant and the date too), so a streamed row can only ever arrive with
   * every filter off — there is no tenant and no date here to judge it by.
   */
  const prepended = unfolded.filter((row) =>
    matchesAuditFilters(row, { search, actor, category })
  )

  /*
   * The rows still wearing the fresh mark: the last poll's arrivals, not the
   * whole run.
   *
   * MI:4737 clears `fresh` off every previously streamed event in the same
   * setState that adds the new one, so at most one tick's worth is marked at a
   * time. Marking the whole held run instead would leave up to forty rows in
   * the accent until the next paged fetch — which, now that the table no
   * longer re-polls itself, may be minutes away.
   */
  const latest = new Set(stream?.latest ?? [])

  const security24h =
    (summary?.security24h ?? 0) +
    unfolded.filter((row) => row.category === "Security").length

  // The count over the table counts what is on the table: the server's total
  // as of the last fetch, plus the events that have arrived since.
  const total = (meta?.total ?? 0) + prepended.length

  const reset = () => {
    setSearch(FLEET_AUDIT_CLEARED.search)
    setActor(FLEET_AUDIT_CLEARED.actor)
    setCategory(FLEET_AUDIT_CLEARED.category)
    setTenant(FLEET_AUDIT_CLEARED.tenant)
    // The preset clears the range with it: a Reset that left a range chip lit
    // would be a filter the reader cannot turn off with the control named
    // after turning filters off (AUDIT_FILTERS_CLEARED, AuditTab).
    setDates(FLEET_AUDIT_CLEARED.dates)
    setPage(1)
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1
              style={{
                fontSize: 20,
                fontWeight: 600,
                letterSpacing: "-0.015em",
                margin: 0,
              }}
            >
              Platform audit log
            </h1>

            <span
              className="qhub-mono"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 10,
                letterSpacing: ".08em",
                padding: "4px 9px",
                borderRadius: 999,
                color: live ? "var(--accent)" : "var(--warn)",
                background: live ? "var(--good-bg)" : "var(--warn-bg)",
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 999,
                  background: live ? "var(--accent)" : "var(--warn)",
                }}
              />
              {live ? "LIVE" : "PAUSED"}
            </span>
          </div>

          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            Every action on the platform, append-only · exports are themselves
            logged
          </div>
        </div>

        {lost && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              background: "var(--warn-bg)",
              border: "1px solid var(--warn)",
              borderRadius: 12,
              padding: "11px 16px",
              fontSize: 12.5,
              color: "var(--txt)",
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--warn)"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
              style={{ flex: "0 0 14px" }}
            >
              <path d="M12 8v5M12 16.5v.5" />
              <circle cx="12" cy="12" r="9" />
            </svg>
            Connection lost — showing events up to the last received (cursor
            poll, every 6s). Nothing is missing from the log itself; the feed
            resumes when the connection returns.
            {/* An explicit retry, because waiting six seconds for the next
                poll is a long time to sit looking at a warning with nothing
                to press. */}
            <button
              type="button"
              onClick={() => {
                void refetch()
                void refetchStream()
              }}
              disabled={isFetching}
              style={{
                marginLeft: "auto",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12,
                fontWeight: 500,
                fontFamily: "inherit",
                border: "none",
                padding: "7px 14px",
                borderRadius: 9,
                cursor: isFetching ? "default" : "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {isFetching ? "Retrying…" : "Retry now"}
            </button>
          </div>
        )}

        <div style={{ marginLeft: "auto" }}>
          <button
            type="button"
            onClick={toggleLive}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              border: "1px solid var(--line-strong)",
              color: "var(--txt2)",
              background: "transparent",
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 16px",
              borderRadius: 11,
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            {live ? "Pause stream" : "Resume stream"}
          </button>
        </div>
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
        {/*
          The figures are a snapshot taken when the page was fetched, so the
          two that a streamed event changes count the streamed events too —
          otherwise "Events (24h)" would sit still while events visibly
          arrived underneath it (MI:7734, MI:7735).
        */}
        <Stat
          label="Events (24h)"
          value={(summary?.events24h ?? 0) + unfolded.length}
          delta={live ? "live" : "paused"}
          deltaColor={live ? "var(--accent)" : "var(--warn)"}
        />
        <Stat
          label="Active actors"
          value={summary?.actors24h ?? 0}
          delta={`across ${summary?.tenants24h ?? 0} tenant${summary?.tenants24h === 1 ? "" : "s"}`}
        />
        <Stat
          label="Security events"
          value={security24h}
          delta="24h"
          deltaColor={security24h > 0 ? "var(--neg)" : "var(--txt4)"}
        />
        <Stat
          label="Exports logged"
          value={summary?.dataEvents24h ?? 0}
          delta="all attributed"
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
            gap: 10,
            padding: "16px 24px 0",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              width: 250,
            }}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--txt4)"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search tenant, actor, action, IP…"
              aria-label="Search the audit log"
              style={{
                flex: 1,
                minWidth: 0,
                background: "transparent",
                // Drawn borderless inside the bordered search box, so the ruled
                // ring — "2px accent outline, 2px offset" (bundle 65 ruling #8,
                // README:1418-1419) — is the only focus state this field has,
                // and the inline `outline: "none"` that sat here beat it
                // outright. The border stays gone; the defeat does not.
                border: "none",
                fontSize: 12.5,
                color: "var(--txt)",
                fontFamily: "inherit",
              }}
            />
          </div>

          {/*
            The tenant filter, in README 350's order — "search +
            tenant/actor/category/date filters". The control is the console's
            own institution select and its chrome is this row's own field, so
            nothing here is drawn twice or drawn new.
          */}
          <select
            value={tenant}
            onChange={(e) => {
              setTenant(e.target.value)
              setPage(1)
            }}
            aria-label="Filter by institution"
            style={{
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              fontSize: 12.5,
              color: "var(--txt)",
              // No inline `outline`: the ruled ring — "2px accent outline, 2px
              // offset" (bundle 65 ruling #8, README:1418-1419) — is a
              // stylesheet rule in platform-tokens.css, and an inline outline
              // beats it outright.
              fontFamily: "inherit",
            }}
          >
            <option value="">{ALL_INSTITUTIONS}</option>
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>

          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {ACTORS.map((a) => {
              const on = actor === a

              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => {
                    setActor(a)
                    setPage(1)
                  }}
                  style={{
                    fontSize: 12,
                    fontWeight: on ? 600 : 400,
                    color: on ? "var(--txt)" : "var(--txt3)",
                    background: on ? "var(--card)" : "transparent",
                    boxShadow: on ? "var(--shadow-sm)" : "none",
                    padding: "6px 11px",
                    borderRadius: 8,
                    border: "none",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {a}
                </button>
              )
            })}
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {CATEGORIES.map((c) => {
              const on = category === c

              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setCategory(c)
                    setPage(1)
                  }}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 500,
                    color: on ? "var(--accent)" : "var(--txt2)",
                    border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                    background: on ? "var(--accent-soft)" : "transparent",
                    padding: "5px 11px",
                    borderRadius: 999,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {c}
                </button>
              )
            })}
          </div>

          {/*
            The date filter, lifted whole from the drawer's Audit tab: the
            preset pills, then the chip that opens the shared range modal.
            One date control, not two — a preset is never lit while a range
            has the filter, and choosing either clears the other
            (chooseAuditPreset / chooseAuditRange).
          */}
          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {AUDIT_DATE_PRESETS.map((preset) => {
              // Never lit while a range has taken the date filter over.
              const on = dates.preset === preset && dates.range === null

              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setDates(chooseAuditPreset(preset))
                    setPage(1)
                  }}
                  style={{
                    fontSize: 12,
                    fontWeight: on ? 600 : 400,
                    color: on ? "var(--txt)" : "var(--txt3)",
                    background: on ? "var(--card)" : "transparent",
                    boxShadow: on ? "var(--shadow-sm)" : "none",
                    padding: "6px 11px",
                    borderRadius: 8,
                    border: "none",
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
              setDates(clearAuditRange(dates))
              setPage(1)
            }}
          />

          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                whiteSpace: "nowrap",
              }}
            >
              {total.toLocaleString()} event{total === 1 ? "" : "s"}
            </div>
            <button
              type="button"
              onClick={reset}
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
                padding: 0,
              }}
            >
              Reset
            </button>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "82px minmax(0,1.2fr) 160px minmax(0,2fr) 104px 116px",
              columnGap: 16,
              padding: "16px 24px 10px",
              fontSize: 10.5,
              letterSpacing: ".09em",
              color: "var(--txt4)",
              minWidth: 960,
              boxSizing: "border-box",
            }}
          >
            <div>WHEN</div>
            <div>TENANT</div>
            <div>ACTOR</div>
            <div>ACTION</div>
            <div>CATEGORY</div>
            <div>SOURCE IP</div>
          </div>

          {/*
            Events that arrived by poll sit above the page they arrived after
            until the next paged fetch folds them in; the ones the last poll
            brought carry the fresh mark.
          */}
          {prepended.map((entry) => (
            <Row key={entry.id} entry={entry} fresh={latest.has(entry.id)} />
          ))}

          {pageRows.map((entry) => (
            <Row key={entry.id} entry={entry} fresh={false} />
          ))}

          {prepended.length + pageRows.length === 0 && (
            <div
              style={{
                padding: "26px 24px",
                borderTop: "1px solid var(--line2)",
                fontSize: 13,
                color: "var(--txt3)",
              }}
            >
              No audit events match these filters.
            </div>
          )}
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
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            New events stream in every few seconds while live · append-only,
            nothing can be edited or deleted.
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>Rows:</div>

            {AUDIT_PAGE_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => {
                  setPerPage(size)
                  setPage(1)
                }}
                style={{
                  fontSize: 12,
                  fontWeight: perPage === size ? 600 : 400,
                  color: perPage === size ? "var(--txt)" : "var(--txt4)",
                  padding: "4px 6px",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {size}
              </button>
            ))}

            <div
              style={{ width: 1, height: 16, background: "var(--divider)" }}
            />

            <div style={{ fontSize: 12, color: "var(--txt4)" }}>
              Page {meta?.currentPage ?? 1} of {meta?.lastPage ?? 1}
            </div>

            <button
              type="button"
              disabled={(meta?.currentPage ?? 1) <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={pager((meta?.currentPage ?? 1) > 1)}
            >
              Previous
            </button>

            <button
              type="button"
              disabled={(meta?.currentPage ?? 1) >= (meta?.lastPage ?? 1)}
              onClick={() => setPage((p) => p + 1)}
              style={pager((meta?.currentPage ?? 1) < (meta?.lastPage ?? 1))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/*
        The shared picker, on its fleet scope line. It is fixed to the
        viewport, so it sits outside this column's flow wherever it is
        written.
      */}
      {picking && (
        <DateRangeModal
          target="gaudit"
          value={dates.range}
          onCancel={() => setPicking(false)}
          onApply={(range) => {
            setDates(chooseAuditRange(range))
            setPage(1)
            setPicking(false)
          }}
        />
      )}
    </div>
  )
}

/**
 * `fresh` is an event the last poll brought in — MI:4737 takes the mark off
 * the previous arrivals as it gives it to the new one.
 *
 * The leading dot is the mark for it and nothing else — the category already
 * has the chip four columns over (MI:7760-7761).
 */
function Row({ entry, fresh }: { entry: PlatformAuditEntry; fresh: boolean }) {
  const tone = categoryTone(entry.category)

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns:
          "82px minmax(0,1.2fr) 160px minmax(0,2fr) 104px 116px",
        columnGap: 16,
        alignItems: "center",
        padding: "11px 24px",
        fontSize: 12.5,
        borderTop: "1px solid var(--line2)",
        background: fresh ? "var(--accent-soft)" : "transparent",
        minWidth: 960,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <span
          style={{
            width: 5,
            height: 5,
            borderRadius: 999,
            background: fresh ? "var(--accent)" : "transparent",
            flex: "0 0 5px",
          }}
        />
        <span
          className="qhub-mono"
          style={{ fontSize: 11.5, color: "var(--txt3)" }}
        >
          {clock(entry.createdAt)}
        </span>
      </div>

      <div
        style={{
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {entry.institution ?? "— estate-wide"}
      </div>

      <div
        style={{
          color: "var(--txt2)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {entry.actor ?? "System"}
      </div>

      <div
        style={{
          color: "var(--txt2)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {readable(entry.action)}
        {entry.entityType !== null && (
          <span style={{ color: "var(--txt4)" }}>
            {" "}
            · {entry.entityType}
            {entry.entityId === null ? "" : ` ${entry.entityId}`}
          </span>
        )}
      </div>

      <div>
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 500,
            padding: "3px 8px",
            borderRadius: 6,
            color: tone.color,
            background: tone.background,
          }}
        >
          {entry.category}
        </span>
      </div>

      <div className="qhub-mono" style={{ fontSize: 11, color: "var(--txt4)" }}>
        {entry.ipAddress ?? "—"}
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  delta,
  deltaColor,
}: {
  label: string
  value: number
  delta: string
  deltaColor?: string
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
          className="qhub-mono"
          style={{
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: "var(--txt)",
          }}
        >
          {value.toLocaleString()}
        </div>
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 500,
            color: deltaColor ?? "var(--txt4)",
          }}
        >
          {delta}
        </div>
      </div>
    </div>
  )
}

function pager(enabled: boolean): React.CSSProperties {
  return {
    padding: "6px 12px",
    borderRadius: 9,
    background: "var(--panel)",
    border: "none",
    cursor: enabled ? "pointer" : "default",
    color: enabled ? "var(--txt2)" : "var(--txt4)",
    fontSize: 12,
    fontFamily: "inherit",
  }
}

function categoryTone(category: string): {
  color: string
  background: string
} {
  switch (category) {
    case "Security":
      return { color: "var(--neg)", background: "var(--neg-bg)" }
    case "Data":
      return { color: "var(--warn)", background: "var(--warn-bg)" }
    case "Access":
      return { color: "var(--accent)", background: "var(--accent-soft)" }
    default:
      return { color: "var(--txt3)", background: "var(--panel)" }
  }
}

/**
 * The sentence the ACTION column reads.
 *
 * The canvas writes each row's verb out by hand and in the active past tense,
 * with the institution left to the TENANT column and the person to the ACTOR
 * column — "Rotated production API key · old key expires in 24h", "Invited 3
 * departmental admin accounts", "MFA policy scan — 2 admin accounts flagged
 * without MFA" (MI:5228-5240). None of the twelve drawn rows is one of these
 * actions, so each sentence below continues that pattern on the same surface
 * rather than waiting for a row to be drawn for it.
 *
 * Everything with no sentence of its own falls back to the machine name made
 * readable (TENANT_DATA_EXPORT → Tenant data export), which is what the whole
 * table used to do.
 */
export function readable(action: string): string {
  switch (action) {
    /*
     * The acronym, not "Mfa policy scan" — MI:5240 and MI:5100 both write it
     * as MFA.
     *
     * The drawn row carries the finding as well: "MFA policy scan — 2 admin
     * accounts flagged without MFA". The count is in the row's new_values
     * (MfaPolicyScan writes `flagged` and `activeAccounts`), and neither the
     * paged fleet read nor the cursor feed serves that column, so the clause
     * is left off rather than written with a number this table does not have.
     */
    case "MFA_POLICY_SCAN":
      return "MFA policy scan"

    // The four provisioning events. Each names the tenant it is about in
    // entityType/entityId, which the row already prints after the sentence,
    // so none of them repeats the institution.
    case "TENANT_PROVISIONING_STARTED":
      return "Provisioning started"
    case "TENANT_PRIMARY_ADMIN_INVITED":
      return "Invited the primary admin"
    case "TENANT_PROVISIONED":
      return "Provisioning completed"
    case "TENANT_PROVISIONING_FAILED":
      return "Provisioning failed"

    // "Revoke" is the control's own label on the console People row (D-28),
    // in the drawn active past tense here.
    case "PLATFORM_INVITE_REVOKED":
      return "Revoked a platform invitation"

    // Which secret it was is the entity the row already prints — the setting
    // key, credo_secret_key and the rest (D-22).
    case "TENANT_SECRET_SET":
      return "Stored a tenant secret"

    default: {
      const words = action.toLowerCase().replace(/_/g, " ")

      return words.charAt(0).toUpperCase() + words.slice(1)
    }
  }
}

function clock(iso: string | null): string {
  if (iso === null) return "—"

  return clockSecondsWat(iso)
}
