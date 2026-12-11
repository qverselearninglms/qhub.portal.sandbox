"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { dayWat, isTodayWat, watDay } from "@/lib/datetime"
import {
  litRow,
  litRowHandlers,
} from "@/modules/institutions/components/PlatformShell"
import { DrawerTableFooter } from "@/modules/institutions/drawer/DrawerTableFooter"
import { RollImportCards } from "@/modules/institutions/drawer/RollImportCards"
import { AddLecturerCard } from "@/modules/platform-lecturers/components/AddLecturerCard"
import { operationsService } from "@/modules/platform-operations/services/operations.service"
import type {
  DirectoryPage,
  DirectoryPerson,
  DirectoryResult,
} from "@/modules/platform-operations/types"

/**
 * ===================================================================
 * ONE GEOMETRY PER TABLE, BECAUSE THE TWO ARE DRAWN DIFFERENTLY
 * ===================================================================
 * The student row is lifted exactly (MI:2848): `140px minmax(0,1.4fr)
 * minmax(0,1.2fr) 70px 70px 100px 110px`, `column-gap:16px`,
 * `padding:11px 22px`, `min-width:900px`, and a 28px avatar at 10.5px.
 *
 * The STAFF row is drawn with its own values (MI:2893) and was taking the
 * student's through the shared `Row` — so seven of its eight tracks were
 * wrong, and so were the gutter, the minimum width, the row padding, the
 * avatar and the faculty sub-line's offset. That is what made the staff grid
 * specific: the table directly above it is byte-exact, so this was not a
 * house style, it was one row inheriting another's measurements.
 *
 * Keyed by kind and read by BOTH the header row and the body row, so a column
 * can no longer drift out of alignment with its own heading.
 */
const GEOMETRY = {
  students: {
    grid: "140px minmax(0,1.4fr) minmax(0,1.2fr) 70px 70px 100px 110px",
    columnGap: 16,
    rowPadding: "11px 22px",
    minWidth: 900,
    avatar: 28,
    avatarFont: 10.5,
  },
  lecturers: {
    // Staff ID · name · department+faculty · teaching · load · media ·
    // days seen · last active
    grid: "110px minmax(0,1.5fr) minmax(0,1.1fr) minmax(0,1.3fr) 150px 70px 95px 105px",
    columnGap: 14,
    rowPadding: "12px 22px",
    minWidth: 1060,
    avatar: 30,
    avatarFont: 11,
  },
} as const

/** Rows a page (D-41, bundle 12), same as every other console table. */
const PAGE_SIZES = [8, 16, 32]

/**
 * The segment over the roll, drawn at MI:6829.
 *
 * The labels are the draft's; the keys are the status the institution
 * actually stores (tenant students.status: ACTIVE, GRADUATED, WITHDRAWN,
 * SUSPENDED, RUSTICATED, DEFERRED), because a segment keyed on its own label
 * would filter nothing.
 *
 * "Probation" is drawn beside these and is deliberately not here: no such
 * student status exists, so the segment would always come back empty (D-06).
 */
export const STUDENT_STATUSES = [
  { key: "", label: "All" },
  { key: "ACTIVE", label: "Active" },
  { key: "SUSPENDED", label: "Suspended" },
  { key: "GRADUATED", label: "Graduated" },
] as const

/** A figure the API sent, or "—" for one it did not. Never zero for unknown. */
function figure(n: number | undefined): string {
  return typeof n === "number" ? String(n) : "—"
}

/** How many days the Lagos calendar month an instant falls in has. */
export function daysInMonthWat(now: Date = new Date()): number {
  const day = watDay(now)
  const year = Number(day.slice(0, 4))
  const month = Number(day.slice(5, 7))

  // Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/**
 * DAYS SEEN · MONTH — "12 of 30" (MI:7418).
 *
 * The count is only readable against the month it was counted in: "12" alone
 * is a different fact in February than in August, and the month is the Lagos
 * one, like every other date in the console.
 *
 * Grey and never coloured, and an em-dash for none: a count of sign-ins is a
 * measurement, not a verdict on a named member of staff.
 */
export function daysSeenCell(
  daysSeen: number | null,
  now: Date = new Date()
): string {
  if (daysSeen === null || daysSeen === 0) return "—"

  const inMonth = daysInMonthWat(now)

  // A clock we cannot read leaves the bare count rather than a made-up month.
  if (!Number.isFinite(inMonth)) return String(daysSeen)

  return `${daysSeen} of ${inMonth}`
}

/**
 * LAST ACTIVE, with the live dot the draft puts beside it (MI:2616-2618).
 *
 * The dot takes the accent for somebody seen today — the Lagos day, like the
 * rest of the console — and the muted tone otherwise, so a table of dates
 * reads at a glance as who is here now.
 */
export function lastActiveCell(
  lastActive: string | null,
  now: Date = new Date()
): { text: string; dot: string } {
  if (lastActive === null || lastActive === "") {
    return { text: "never", dot: "var(--txt4)" }
  }

  return {
    text: dayWat(lastActive),
    dot: isTodayWat(lastActive, now) ? "var(--accent)" : "var(--txt4)",
  }
}

/**
 * STUDENT LOAD: how far the bar runs, and whether it has gone amber.
 *
 * Scaled against a fixed ceiling rather than the biggest value on the page
 * (MI:7415): a relative bar makes the busiest person look saturated even when
 * the whole department is quiet, which is the opposite of what it is for.
 */
export function loadBar(load: number): { pct: number; heavy: boolean } {
  return { pct: Math.min(100, Math.round(load / 25)), heavy: load > 1800 }
}

/**
 * The programmes offered in the dropdown, drawn as "All programmes" over the
 * roll (MI:6834).
 *
 * The FILTER reaches the whole roll: `programme` travels as a parameter
 * beside `search` and `status`, and the server applies it before its limit,
 * so picking Law lists every Law student the institution holds and the count
 * beside it is theirs.
 *
 * KNOWN LIMITATION, and the reason the list can look short: no endpoint
 * lists an institution's programmes, so the OPTIONS are still the programmes
 * on the page in front of you. A programme nobody on this page reads is not
 * offered until a page that holds one is on screen, and while a programme is
 * picked the list narrows to it — "All programmes" is the way back. What
 * closes that is a programmes endpoint, not another predicate.
 */
export function programmeOptions(
  rows: DirectoryPerson[]
): { key: string; label: string }[] {
  const names = Array.from(
    new Set(
      rows
        .map((p) => p.affiliation)
        .filter((name): name is string => name !== null && name !== "")
    )
  ).sort((a, b) => a.localeCompare(b))

  return [
    { key: "", label: "All programmes" },
    ...names.map((name) => ({ key: name, label: name })),
  ]
}

/**
 * The footer under the table: what is on screen, and where in the directory
 * this page sits.
 *
 * The position comes from the API's answer rather than the page asked for, so
 * a page past the end reads as the page actually served.
 *
 * The roll's line is the draft's in full now (stFooter, MI:6849), closing
 * clause and all: search, the status segment and the programme dropdown are
 * all parameters of the request, applied by the server before its limit, and
 * the count beside them is `meta.total` — the whole roll under those
 * filters. The clause was held back while the segment and the dropdown swept
 * the page in the browser, because it would have been the one line on the tab
 * that was untrue. The faculty line is the draft's in full too (lcCount,
 * MI:7423).
 */
export function peopleFooter(
  kind: "students" | "lecturers",
  shown: number,
  page: number,
  meta?: DirectoryPage
): { summary: string; label: string; canPrev: boolean; canNext: boolean } {
  const current = meta?.currentPage ?? page

  return {
    summary:
      kind === "students"
        ? `Showing ${shown} of ${figure(meta?.total)} students · search and filters run against the full roll server-side`
        : `Showing ${shown} · the full faculty directory is paginated server-side`,
    label: `Page ${current} of ${figure(meta?.lastPage)}`,
    canPrev: current > 1,
    canNext: meta !== undefined && current < meta.lastPage,
  }
}

/**
 * Whether the Students tab opens on the ROLL PENDING card (MI:6749).
 *
 * A school that has sent no students AT ALL — the whole roll, and never a
 * filter's share of it: a Suspended segment that happens to match nobody is
 * not an institution waiting on its registry, and the card would be telling
 * an operator to import a roll that is already there.
 *
 * An institution whose database could not be read has not answered the
 * question either way, and neither has one still being asked.
 */
export function rollPending(
  kind: "students" | "lecturers",
  filtered: boolean,
  loading: boolean,
  data?: DirectoryResult | null
): boolean {
  if (kind !== "students" || filtered || loading) return false
  if (!data || data.error !== undefined) return false

  return (data.meta?.total ?? data.total) === 0
}

/**
 * The drawer's Students and Teaching staff tabs, lifted from the draft.
 *
 * Both are read-only and say so: the institution owns its records, and the
 * console is looking at them, not editing them.
 *
 * The staff table shows platform facts only — staff ID, department and when
 * they were last seen. No employment status, because the platform does not
 * manage institution staff and a column implying otherwise would invite
 * somebody to try.
 *
 * The list is paged by the API rather than read as one long page: an
 * institution with more people than a page holds had the rest of them
 * nowhere.
 */
export function PeopleTab({
  tenantId,
  kind,
  shortName,
}: {
  tenantId: number
  kind: "students" | "lecturers"
  /**
   * The school as §6d's note names it — "After go-live, {short} adds its own
   * lecturers in its portal."
   *
   * RESOLVED BY THE SERVER, and handed down by the drawer. It used to say
   * "resolved by the drawer, which hands every other per-school card
   * `shortName ?? name`" — that fallback is gone (B207 ask 11), because it
   * could never fire: the API resolves a stored short name, else the capitals
   * of the school's name, else the name cut to twenty, so `shortName` is
   * never null and the drawer was re-resolving a resolved value.
   *
   * The sentence's requirement is unchanged: it needs a non-empty name,
   * because a sentence with a blank in the middle of it is worse than the
   * school's full name, and this tab has no second read to get one from.
   */
  shortName: string
}) {
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("")
  const [programme, setProgramme] = useState("")
  const [progOpen, setProgOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(PAGE_SIZES[0]!)

  const { data, isPending } = useQuery({
    queryKey: [
      "platform",
      "directory",
      tenantId,
      kind,
      search,
      // The segment and the dropdown are part of the question now, so they
      // are part of the entry the answer is filed under.
      status,
      programme,
      page,
      perPage,
    ],
    queryFn: () =>
      operationsService.directory(tenantId, {
        kind,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(status ? { status } : {}),
        ...(programme ? { programme } : {}),
        limit: perPage,
        page,
      }),
    // Turning a page keeps the one being left on screen until the next
    // lands, rather than blanking the rows and the pager between. ONLY a page
    // turn: the segment and the dropdown are part of the key now, and holding
    // the old answer under them would leave the roll showing ACTIVE students
    // beneath the "Suspended" segment just pressed — the same reading the
    // browser-side sweep used to give, arrived at a different way.
    placeholderData: (previous, previousQuery) => {
      const k = previousQuery?.queryKey

      return k &&
        k[2] === tenantId &&
        k[3] === kind &&
        k[4] === search &&
        k[5] === status &&
        k[6] === programme &&
        k[8] === perPage
        ? previous
        : undefined
    },
  })

  const pageRows = data?.data ?? []

  /*
   * The rows are the page the API answered with, already narrowed. The
   * segment and the dropdown travel as parameters beside `search`
   * (PlatformTenantDataController::directory, PlatformTenantActionService
   * ::directory), so a click reaches the whole roll and `meta.total` beside
   * it is the size of the answer.
   *
   * There is deliberately no sweep here. One applied to the page would reach
   * eight people: on a page of eight ACTIVE students, "Suspended" would draw
   * the empty line for an institution holding hundreds of suspended ones.
   */
  const rows = pageRows

  const footer = peopleFooter(kind, rows.length, page, data?.meta)

  /*
   * The assisted import sits ABOVE the roll (MI:2385-2508) — the four cards
   * are what the tab is for while a school has sent nobody, and the empty
   * table under them is the thing they are about to fill.
   */
  const pending = rollPending(
    kind,
    search !== "" || status !== "" || programme !== "",
    isPending,
    data
  )

  return (
    <>
      {kind === "students" && (
        <RollImportCards tenantId={tenantId} rollPending={pending} />
      )}

      {/*
        B139 §6d — "a platform-host 'Add lecturer' in the drawer's Lecturers
        tab". ABOVE the table, like the assisted import above the roll: it is
        what the tab is for while a school being onboarded has no teaching
        staff, and the table under it is the thing it fills. The card withholds
        itself without `institutions.update`.
      */}
      {kind === "lecturers" && (
        <AddLecturerCard tenantId={tenantId} shortName={shortName} />
      )}

      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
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
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
            {kind === "students" ? "Student roll" : "Teaching staff"}
          </div>
          {/* D-25 / README 1240-1241: the roll's line now names the assisted
            path, in the wording D2 is already shipped in on the wizard's
            method cards. The staff table keeps the line unqualified — there
            is no assisted path into it. */}
          <div
            style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt3)" }}
          >
            {kind === "students"
              ? "Read-only — the institution owns its records · the REGISTRY owns the import, on their portal's Students screen; this console runs the same flow on their behalf when asked"
              : "Read-only — the institution owns its records"}
          </div>
        </div>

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
              alignItems: "center",
              gap: 8,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              width: 240,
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
                // Another search is another set of people; page 3 of the old
                // one is somewhere else entirely in the new.
                setPage(1)
              }}
              placeholder={
                kind === "students"
                  ? "Search name, matric no, programme…"
                  : "Search name, staff ID, department…"
              }
              aria-label="Search"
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

          {kind === "students" && (
            <div
              style={{
                display: "flex",
                background: "var(--panel)",
                borderRadius: 10,
                padding: 3,
              }}
            >
              {STUDENT_STATUSES.map((s) => (
                <button
                  key={s.key || "all"}
                  type="button"
                  onClick={() => {
                    setStatus(s.key)
                    setPage(1)
                  }}
                  style={{
                    fontSize: 12,
                    fontWeight: status === s.key ? 600 : 400,
                    color: status === s.key ? "var(--txt)" : "var(--txt3)",
                    background:
                      status === s.key ? "var(--card)" : "transparent",
                    boxShadow: status === s.key ? "var(--shadow-sm)" : "none",
                    padding: "6px 11px",
                    borderRadius: 8,
                    border: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {kind === "students" && (
            <div style={{ marginLeft: "auto", position: "relative" }}>
              <button
                type="button"
                onClick={() => setProgOpen((open) => !open)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  border: `1px solid ${
                    programme ? "var(--accent)" : "var(--line-strong)"
                  }`,
                  color: programme ? "var(--accent)" : "var(--txt2)",
                  background: "var(--card)",
                  fontSize: 12,
                  fontWeight: 500,
                  padding: "8px 12px",
                  borderRadius: 10,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                {programme || "All programmes"}
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {progOpen && (
                <div
                  role="menu"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 6px)",
                    right: 0,
                    zIndex: 50,
                    width: 230,
                    background: "var(--surface-solid)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 12,
                    boxShadow: "0 16px 44px rgba(8,12,18,.25)",
                    padding: 5,
                    maxHeight: 280,
                    overflow: "auto",
                  }}
                >
                  {programmeOptions(pageRows).map((o) => (
                    <button
                      key={o.key || "all"}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProgramme(o.key)
                        setProgOpen(false)
                        setPage(1)
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        width: "100%",
                        padding: "8px 11px",
                        borderRadius: 8,
                        fontSize: 12.5,
                        fontWeight: programme === o.key ? 600 : 400,
                        color:
                          programme === o.key ? "var(--accent)" : "var(--txt)",
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        textAlign: "left",
                        fontFamily: "inherit",
                      }}
                    >
                      <svg
                        style={{ opacity: programme === o.key ? 1 : 0 }}
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M4 12l5 5L20 6" />
                      </svg>
                      {o.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ overflowX: "auto" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: GEOMETRY[kind].grid,
              columnGap: GEOMETRY[kind].columnGap,
              padding: "14px 22px 8px",
              fontSize: 10.5,
              letterSpacing: ".09em",
              color: "var(--txt4)",
              minWidth: GEOMETRY[kind].minWidth,
              boxSizing: "border-box",
            }}
          >
            {kind === "students" ? (
              <>
                <div>MATRIC NO</div>
                <div>NAME</div>
                <div>PROGRAMME</div>
                <div>LEVEL</div>
                <div>CGPA</div>
                <div>LAST ACTIVE</div>
                <div>STATUS</div>
              </>
            ) : (
              <>
                <div>STAFF ID</div>
                <div>NAME</div>
                <div>DEPARTMENT</div>
                <div>TEACHING</div>
                <div>STUDENT LOAD</div>
                <div>MEDIA</div>
                <div>DAYS SEEN · MONTH</div>
                <div>LAST ACTIVE</div>
              </>
            )}
          </div>

          {data?.error && (
            <Empty tone="neg">
              This institution&apos;s database could not be read: {data.error}
            </Empty>
          )}

          {isPending && <Empty>Loading…</Empty>}

          {!isPending && !data?.error && rows.length === 0 && (
            <Empty>
              No {kind === "students" ? "students" : "lecturers"} match these
              filters.
            </Empty>
          )}

          {rows.map((p) => (
            <Row key={p.id} person={p} kind={kind} />
          ))}
        </div>

        <DrawerTableFooter
          {...footer}
          prev={() => setPage((data?.meta?.currentPage ?? page) - 1)}
          next={() => setPage((data?.meta?.currentPage ?? page) + 1)}
          size={perPage}
          sizes={PAGE_SIZES}
          setSize={(n) => {
            setPerPage(n)
            // Back to the first page: page 4 at eight a page is somewhere else
            // entirely at thirty-two.
            setPage(1)
          }}
        />
      </div>
    </>
  )
}

function Row({
  person: p,
  kind,
}: {
  person: DirectoryPerson
  kind: "students" | "lecturers"
}) {
  /*
   * THE DRAWN ROW HOVER, which neither table had.
   * `style-hover="background:var(--row-hover)"` is on both rows in the
   * canvas — students MI:2848, lecturers MI:2893 — and `--row-hover` is a
   * defined token in both themes.
   *
   * It is NOT on the media row (MI:3729 draws that row with no `style-hover`
   * at all), so the audit's "all three tables" reads across the People pane's
   * two and the Tickets pane's one. Media is left flat because that is how it
   * is drawn.
   *
   * TWO SOURCES, NOT ONE — `litRow`'s rule, and why a bare `onMouseEnter` is
   * forbidden across this module by `focus-ring.test.ts`: the wash is painted
   * out of React state, so it is not in the cascade at all, and a row whose
   * hover is a lone boolean has to answer FOCUS itself or a keyboard sits on
   * it while it stays flat. Same two helpers that closed the identical
   * deviation on the Audit pane (`7bec051`) and on Billing's invoice row.
   */
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)

  const lastActive = lastActiveCell(p.lastActive)

  return (
    <div
      {...litRowHandlers(String(p.id), setHovered, setFocused)}
      style={{
        display: "grid",
        gridTemplateColumns: GEOMETRY[kind].grid,
        columnGap: GEOMETRY[kind].columnGap,
        alignItems: "center",
        padding: GEOMETRY[kind].rowPadding,
        fontSize: 13,
        borderTop: "1px solid var(--line2)",
        minWidth: GEOMETRY[kind].minWidth,
        boxSizing: "border-box",
        background:
          litRow(hovered, focused) === String(p.id)
            ? "var(--row-hover)"
            : "transparent",
      }}
    >
      <div
        className="qhub-mono"
        style={{ fontSize: 11.5, color: "var(--txt3)" }}
      >
        {p.identifier ?? "—"}
      </div>

      <div
        style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}
      >
        <div
          style={{
            width: GEOMETRY[kind].avatar,
            height: GEOMETRY[kind].avatar,
            borderRadius: 999,
            background: "var(--accent-soft)",
            color: "var(--accent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: GEOMETRY[kind].avatarFont,
            fontWeight: 600,
            flex: `0 0 ${GEOMETRY[kind].avatar}px`,
          }}
        >
          {initials(p.name)}
        </div>
        <div
          style={{
            fontWeight: 500,
            color: "var(--txt)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {p.name}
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
        {p.affiliation ?? "—"}
        {/* Faculty sits under the department, muted — a department name alone
            is ambiguous across a university of any size. */}
        {kind === "lecturers" && p.faculty !== null && (
          <div
            style={{
              fontSize: 11,
              color: "var(--txt4)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              // MI:2901 draws it offset from the department above it.
              marginTop: 2,
            }}
          >
            {p.faculty}
          </div>
        )}
      </div>

      {kind === "lecturers" && (
        <>
          <div style={{ minWidth: 0 }}>
            {p.teachingCount === null || p.teachingCount === 0 ? (
              <span style={{ color: "var(--txt4)" }}>—</span>
            ) : (
              <>
                <div style={{ fontSize: 12.5, color: "var(--txt2)" }}>
                  {p.teachingCount} course{p.teachingCount === 1 ? "" : "s"}
                </div>
                <div
                  className="qhub-mono"
                  style={{
                    // MI:2905 draws this line at 10.5px, not 11px.
                    fontSize: 10.5,
                    color: "var(--txt4)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {(p.teachingCodes ?? []).slice(0, 3).join(" · ")}
                  {(p.teachingCodes?.length ?? 0) > 3
                    ? ` +${(p.teachingCodes?.length ?? 0) - 3}`
                    : ""}
                </div>
              </>
            )}
          </div>

          <StudentLoad load={p.studentLoad} />

          <div
            className="qhub-mono"
            style={{
              // MI:2913 draws 12.5px.
              fontSize: 12.5,
              color:
                p.mediaCount !== null && p.mediaCount > 0
                  ? "var(--txt2)"
                  : "var(--txt4)",
            }}
          >
            {p.mediaCount === null || p.mediaCount === 0 ? "—" : p.mediaCount}
          </div>

          {/* Grey, always. A measured count, not a score — colouring it would
              turn a fact about sign-ins into a verdict on a person. */}
          <div
            className="qhub-mono"
            style={{ fontSize: 12, color: "var(--txt3)" }}
          >
            {daysSeenCell(p.daysSeenThisMonth)}
          </div>
        </>
      )}

      {kind === "students" && (
        <>
          <div
            className="qhub-mono"
            style={{ fontSize: 11.5, color: "var(--txt3)" }}
          >
            {p.level ?? "—"}
          </div>
          <div
            className="qhub-mono"
            style={{ fontSize: 11.5, color: "var(--txt2)" }}
          >
            {p.cgpa === null ? "—" : p.cgpa.toFixed(2)}
          </div>
        </>
      )}

      {kind === "lecturers" ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            /*
             * 12.5px (MI:2915). The STUDENTS row's own LAST ACTIVE cell is
             * drawn at 12px (MI:2857) and keeps it in the branch below — the
             * two tables are drawn differently here, as they are in every
             * other measurement, so this is not a house size to unify.
             */
            fontSize: 12.5,
            color: "var(--txt3)",
          }}
        >
          <div
            style={{
              width: 6,
              height: 6,
              borderRadius: 999,
              background: lastActive.dot,
              flex: "0 0 6px",
            }}
          />
          {lastActive.text}
        </div>
      ) : (
        <div style={{ fontSize: 12, color: "var(--txt3)" }}>
          {lastActive.text}
        </div>
      )}

      {kind === "students" && (
        <div>
          {p.status && (
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 500,
                padding: "4px 9px",
                borderRadius: 7,
                ...statusTone(p.status),
              }}
            >
              {p.status}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)

  if (parts.length === 0) return "—"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()

  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function statusTone(status: string) {
  const s = status.toUpperCase()

  if (s === "ACTIVE" || s === "ENROLLED") {
    return { color: "var(--accent)", background: "var(--accent-soft)" }
  }
  if (s === "GRADUATED") {
    return { color: "var(--txt3)", background: "var(--panel)" }
  }

  return { color: "var(--warn)", background: "var(--warn-bg)" }
}

function Empty({
  children,
  tone,
}: {
  children: React.ReactNode
  tone?: "neg"
}) {
  return (
    <div
      style={{
        padding: "26px 22px",
        borderTop: "1px solid var(--line2)",
        fontSize: 13,
        color: tone === "neg" ? "var(--neg)" : "var(--txt3)",
      }}
    >
      {children}
    </div>
  )
}

/**
 * How many students are in front of this lecturer.
 *
 * The count is never coloured (MI:7414): the bar carries the reading, amber
 * past the drawn threshold, and a red number against a named member of staff
 * would read as a judgement on them rather than a measurement of their week.
 */
function StudentLoad({ load }: { load: number | null }) {
  if (load === null) {
    return <span style={{ color: "var(--txt4)" }}>—</span>
  }

  const { pct, heavy } = loadBar(load)

  return (
    <div style={{ minWidth: 0 }}>
      {/*
        MI:2908 draws this figure as `font-size:12.5px; color:var(--txt2)` with
        NO font-family — so it is NOT a mono, where every other figure in this
        row is. That reads as the canvas being deliberate rather than
        inconsistent: the three mono cells beside it (staff ID, teaching codes,
        days seen) are identifiers and counts read against each other down the
        column, and this one is a measurement with a bar under it doing the
        comparing.
      */}
      <div style={{ fontSize: 12.5, color: "var(--txt2)" }}>
        {load.toLocaleString()}
      </div>
      <div
        style={{
          height: 4,
          borderRadius: 999,
          background: "var(--panel)",
          // MI:2909's own `margin-top:5px`, which sets the bar off the figure.
          marginTop: 5,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${pct}%`,
            background: heavy ? "var(--warn)" : "var(--accent)",
            borderRadius: 999,
          }}
        />
      </div>
    </div>
  )
}
