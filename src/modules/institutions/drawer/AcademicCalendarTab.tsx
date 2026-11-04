"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { serverWords } from "@/lib/api-error"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  CALENDAR_PANE_PURPOSE,
  CALENDAR_PANE_TITLE,
} from "@/modules/institutions/drawer/pane-signposts"
import { fmtDayYear } from "@/lib/datetime"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import apiClient from "@/lib/clients/apiClient"

/**
 * THE ACADEMIC CALENDAR — `Academic Calendar.dc.html`, B134 §4 and B135 §1-2.
 *
 * ===================================================================
 * WHY THIS TAB EXISTS AT ALL, WHICH IS A GAP THE BACKEND CREATED
 * ===================================================================
 * Provisioning used to write a session dated 1 September to 31 July — "a
 * billing date nobody chose", and worse than that, because
 * `SessionStartFeeSweeper` bills whichever session is `is_active` and never
 * compares `start_date` to anything. B134 §4 replaced it with a DRAFT session
 * carrying NO dates, gated so nothing bills until somebody agrees them.
 *
 * That left every newly provisioned school holding a session only a TENANT
 * user could finish, through `PATCH /api/v1/academic/sessions/{id}` — and a
 * school being onboarded is precisely the school whose registrar has not
 * logged in yet. The console could read the calendar and not complete it.
 *
 * ===================================================================
 * STATE AND STATUS ARE DIFFERENT COLUMNS AND DIFFERENT SENTENCES
 * ===================================================================
 * B135 §1 settles it: four STORED states — DRAFT, PENDING, REJECTED, APPROVED
 * — and three DERIVED from an APPROVED row's dates — SCHEDULED, ACTIVE,
 * CLOSED. "No column is ever called LIVE." The API sends both; this draws the
 * derived one as the badge, which is what `calendar.js:116`'s six-badge map
 * does.
 */

type WireSemester = {
  id: number
  academicSessionId: number
  name: string
  startDate: string | null
  endDate: string | null
  isActive: boolean
}

type WireSession = {
  id: number
  name: string
  startDate: string | null
  endDate: string | null
  isActive: boolean
  state: string
  status: string
  rejectionReason: string | null
  drivesBilling: boolean
  /*
   * ALREADY ON THE WIRE, AND UNTIL NOW UNREAD. The read has carried
   * `with('semesters')` since the PUT beside it shipped, and the controller
   * says why in as many words: "the console cannot address a semester it has
   * not been told the id of … until this line the only way to learn that id
   * was a database client — a route nobody could call."
   *
   * This is that caller. `?? []` on every use, as every card in this drawer
   * does: a payload thinner than its type promised must not take the tab down.
   */
  semesters?: WireSemester[]
}

type WireCalendar = {
  owner: string
  ownerSetBy: string | null
  ownerSetAt: string | null
  sessions: WireSession[]
}

/**
 * The three drawn owners, `C.OWNERS` at calendar.js:7 — key, name and the
 * sentence under it, verbatim.
 */
const OWNERS: Array<[string, string, string]> = [
  [
    "qverse",
    "Qverse staff",
    "Only Qverse sets session dates, in the console. The school sees them read-only.",
  ],
  [
    "school",
    "The school's registry",
    "The registry sets session dates in the portal. Qverse sees them and can step in.",
  ],
  [
    "school_approve",
    "The school, with Qverse approval",
    "The registry proposes dates in the portal; a session only goes live once Qverse approves it.",
  ],
]

/**
 * `STT` at calendar.js:116 — the six badges, three of them derived.
 *
 * PENDING and REJECTED read as sentences rather than as their stored names:
 * "AWAITING QVERSE" and "SENT BACK" are what an operator needs to see, and the
 * column's own word would make them guess.
 */
const BADGES: Record<
  string,
  { label: string; color: string; background: string }
> = {
  ACTIVE: {
    label: "ACTIVE",
    color: "var(--accent)",
    background: "var(--accent-soft)",
  },
  SCHEDULED: {
    label: "SCHEDULED",
    color: "var(--txt2)",
    background: "var(--panel)",
  },
  CLOSED: { label: "CLOSED", color: "var(--txt4)", background: "var(--panel)" },
  DRAFT: { label: "DRAFT", color: "var(--txt3)", background: "var(--panel)" },
  PENDING: {
    label: "AWAITING QVERSE",
    color: "var(--warn)",
    background: "var(--warn-bg)",
  },
  REJECTED: {
    label: "SENT BACK",
    color: "var(--neg)",
    background: "var(--neg-bg)",
  },
}

const CARD = {
  border: "1px solid var(--line-strong)",
  background: "var(--card)",
  padding: "16px 18px",
}

/**
 * A session's or a period's dates line — `Academic Calendar.dc.html:131`.
 *
 * The canvas is `undated ? "Dates not set" : fd(x.start) + " – " + fd(x.end)`,
 * and both halves of that were wrong here:
 *
 * THE DATES WERE THE RAW WIRE VALUES, so the row read
 * `2025-09-15 → 2026-08-14` where the canvas draws `15 Sep 2025 – 14 Aug
 * 2026`. `fd` is `fmtDayYear` — it splits the day's own parts rather than
 * building a Date, which is what a plain calendar day needs: a session date
 * carries no time, and putting it through a zone conversion can move it
 * across midnight and name a day nobody stored.
 *
 * THE SEPARATOR WAS AN ARROW (U+2192) where the canvas draws an EN DASH with
 * a space either side (U+2013). An arrow reads as a transition; a dash reads
 * as a range, which is what a session is.
 *
 * AND "UNDATED" WAS THE WRONG TEST. The canvas is `!x.start || !x.end`, so a
 * session with a start and no end is undated and says so. This read
 * `startDate === null` alone, so that session drew `2025-09-15 → —` — half a
 * range, with an em dash standing in for the missing half. B135 §2 is explicit
 * that the absent case is words and not a dash: "Not an em dash: 'not set' is
 * an instruction, a dash looks like data."
 */
export function sessionDates(start: string | null, end: string | null): string {
  if (start === null || end === null) return "Dates not set"

  const from = fmtDayYear(start)
  const to = fmtDayYear(end)

  // `fmtDayYear` answers "" for a day it cannot read — "2026-02-30" among
  // them. Half a formatted range is worse than the words.
  if (from === "" || to === "") return "Dates not set"

  return `${from} – ${to}`
}

export function AcademicCalendarTab({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  const queryClient = useQueryClient()
  const { can } = usePlatformPermissions()
  const mayEdit = can("infrastructure.manage")

  const [editing, setEditing] = useState<number | null>(null)
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")

  /*
   * THE PERIOD EDITOR HAS ITS OWN THREE, NOT THE SESSION'S.
   *
   * Session and semester ids are both integers from different tables, so one
   * `editing` would open a semester row whose id happened to match the
   * session's — and sharing the two date fields would carry whatever was
   * typed for a session into the period form beneath it.
   */
  const [editingPeriod, setEditingPeriod] = useState<number | null>(null)
  const [periodStart, setPeriodStart] = useState("")
  const [periodEnd, setPeriodEnd] = useState("")

  const key = ["institutions", tenantId, "academic-calendar"]

  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: () =>
      apiClient.get<{ data: WireCalendar }>(
        `/platform/tenants/${tenantId}/academic-calendar`,
        { access_token: true }
      ),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  const setOwner = useMutation({
    mutationFn: (owner: string) =>
      apiClient.put(
        `/platform/tenants/${tenantId}/academic-calendar/owner`,
        { owner },
        { access_token: true }
      ),
    onSuccess: refresh,
  })

  const setDates = useMutation({
    mutationFn: ({ id }: { id: number }) =>
      apiClient.put(
        `/platform/tenants/${tenantId}/academic-calendar/sessions/${id}`,
        { startDate: start, endDate: end },
        { access_token: true }
      ),
    onSuccess: () => {
      setEditing(null)
      setStart("")
      setEnd("")
      refresh()
    },
  })

  /*
   * `PUT .../academic-calendar/semesters/{semester}` — B134 §4's route, which
   * has shipped since `32533fa1` with nothing calling it.
   *
   * WHY THIS COMPLETES A GO-LIVE CLAUSE. `session_and_semesters` counts only
   * semesters with a non-null start AND end, and
   * `InstituteProfileSeeder::seedAcademicCalendar` inserts the period ROWS
   * dateless. So a freshly provisioned school had periods that nothing in the
   * console could date, and the clause could not be ticked from here at all.
   *
   * NAME IS NOT SENT. The route accepts `sometimes` on all three, and the
   * canvas's per-period editor draws a name field — but renaming a period is
   * not what a blocked clause needs, and a field that wrote `semesters.name`
   * would be the console's first write to a value the school's own timetable
   * prints. Dates only, and the omission is deliberate.
   */
  const setPeriodDates = useMutation({
    mutationFn: ({ id }: { id: number }) =>
      apiClient.put(
        `/platform/tenants/${tenantId}/academic-calendar/semesters/${id}`,
        { startDate: periodStart, endDate: periodEnd },
        { access_token: true }
      ),
    onSuccess: () => {
      setEditingPeriod(null)
      setPeriodStart("")
      setPeriodEnd("")
      refresh()
    },
  })

  if (isLoading) {
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)" }}>
        Reading the calendar…
      </div>
    )
  }

  if (error || !data) {
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)" }}>
        {serverWords(error) ?? "That calendar could not be read."}
      </div>
    )
  }

  // `?? []` for the reason every card in this drawer carries it: a payload
  // thinner than its type promised must not take the tab down.
  const sessions = data.data?.sessions ?? []
  const owner = data.data?.owner ?? ""
  const ownerName = OWNERS.find(([key]) => key === owner)?.[1] ?? owner

  /*
   * THE GO-LIVE RULE, B135 §2: "Session and semesters set" stays unchecked
   * while any ACTIVE session has a null date. Computed from the rows rather
   * than asked of the server, because it is a statement about what is on this
   * screen.
   */
  const unsetCurrent = sessions.find((s) => s.isActive && s.startDate === null)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/*
        MI:3444's signpost row. No full-screen link: there is no
        `/platform/academic-calendar` page for it to open.
      */}
      <DrawerPaneHeader
        title={CALENDAR_PANE_TITLE}
        purpose={CALENDAR_PANE_PURPOSE}
      />

      {unsetCurrent !== undefined && (
        <div
          style={{
            ...CARD,
            borderColor: "var(--warn)",
            background: "var(--warn-bg)",
            fontSize: 12.5,
            lineHeight: 1.6,
            color: "var(--txt)",
          }}
        >
          <strong>Set this session&apos;s dates before go-live.</strong> This is{" "}
          {schoolShortName}&apos;s current session, but its dates haven&apos;t
          been agreed. Fees can&apos;t be billed to it until they&apos;re set
          and approved.
        </div>
      )}

      {/* --- who sets the dates --------------------------------------- */}
      <section style={CARD}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          Who sets session dates
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
          Chosen by Qverse per school. Currently: {ownerName}.
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginTop: 12,
          }}
        >
          {OWNERS.map(([value, name, blurb]) => {
            const chosen = value === owner

            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={chosen}
                disabled={!mayEdit || setOwner.isPending}
                onClick={() => setOwner.mutate(value)}
                style={{
                  appearance: "none",
                  font: "inherit",
                  textAlign: "left",
                  cursor: "pointer",
                  borderRadius: 12,
                  padding: "10px 12px",
                  border: `1px solid ${chosen ? "var(--accent-brd)" : "var(--line-strong)"}`,
                  background: chosen ? "var(--accent-soft)" : "var(--panel)",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: chosen ? 600 : 500 }}>
                  {name}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 2,
                    lineHeight: 1.5,
                  }}
                >
                  {blurb}
                </div>
              </button>
            )
          })}
        </div>

        {setOwner.isError && (
          <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 8 }}>
            {serverWords(setOwner.error) ?? "That setting could not be saved."}
          </div>
        )}
      </section>

      {/* --- the sessions --------------------------------------------- */}
      <section style={CARD}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Sessions</div>

        {sessions.length === 0 && (
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 10 }}>
            No sessions yet.
          </div>
        )}

        {sessions.map((session) => {
          const badge = BADGES[session.status] ?? BADGES.DRAFT!
          const open = editing === session.id

          return (
            <div
              key={session.id}
              style={{
                padding: "12px 0",
                borderBottom: "1px solid var(--line)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                  {session.name}
                </div>

                <span
                  style={{
                    fontFamily: "'Geist Mono', monospace",
                    fontSize: 9,
                    letterSpacing: ".06em",
                    padding: "2px 7px",
                    borderRadius: 999,
                    color: badge.color,
                    background: badge.background,
                  }}
                >
                  {/*
                    B135 §2: `DRAFT · CURRENT` is the ONE badge that names
                    `is_active`. Every other row stays as drawn — a school has
                    exactly one current session and saying so on all of them
                    would make the word meaningless.
                  */}
                  {session.isActive && session.status === "DRAFT"
                    ? "DRAFT · CURRENT"
                    : badge.label}
                </span>
              </div>

              {/*
                "Dates not set", in --warn and the same mono face as a dated
                row — B135 §2, and not an em dash: "not set is an instruction,
                a dash looks like data".
              */}
              <div
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 11,
                  marginTop: 3,
                  color:
                    session.startDate === null || session.endDate === null
                      ? "var(--warn)"
                      : "var(--txt4)",
                }}
              >
                {sessionDates(session.startDate, session.endDate)}
              </div>

              {session.rejectionReason !== null && (
                <div
                  style={{ fontSize: 11.5, color: "var(--neg)", marginTop: 4 }}
                >
                  Sent back by Qverse: {session.rejectionReason}
                </div>
              )}

              {mayEdit && !open && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(session.id)
                    /*
                     * EMPTY, WITH NO PREFILL — B135 §2, "so the operator must
                     * type real dates". Seeding the inputs from a session that
                     * has none would put today's date under the cursor and
                     * invite exactly the click-past this whole change exists
                     * to stop.
                     */
                    setStart(session.startDate ?? "")
                    setEnd(session.endDate ?? "")
                  }}
                  style={{
                    appearance: "none",
                    font: "inherit",
                    fontSize: 11.5,
                    color: "var(--accent)",
                    background: "none",
                    border: "none",
                    padding: 0,
                    marginTop: 6,
                    cursor: "pointer",
                  }}
                >
                  {session.startDate === null ? "Set dates" : "Change dates"}
                </button>
              )}

              {open && (
                <div
                  style={{
                    display: "flex",
                    gap: 6,
                    marginTop: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <input
                    type="date"
                    value={start}
                    aria-label="Start date"
                    onChange={(event) => setStart(event.target.value)}
                    style={{
                      background: "var(--panel)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 9,
                      padding: "7px 9px",
                      fontSize: 12,
                      color: "var(--txt)",
                    }}
                  />
                  <input
                    type="date"
                    value={end}
                    aria-label="End date"
                    onChange={(event) => setEnd(event.target.value)}
                    style={{
                      background: "var(--panel)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 9,
                      padding: "7px 9px",
                      fontSize: 12,
                      color: "var(--txt)",
                    }}
                  />
                  <button
                    type="button"
                    disabled={setDates.isPending}
                    onClick={() => setDates.mutate({ id: session.id })}
                    style={{
                      appearance: "none",
                      font: "inherit",
                      fontSize: 12,
                      color: "var(--accent)",
                      border: "1px solid var(--accent-brd)",
                      borderRadius: 9,
                      padding: "7px 10px",
                      background: "none",
                      cursor: "pointer",
                    }}
                  >
                    Save dates
                  </button>
                </div>
              )}

              {/*
                THE SESSION'S PERIODS, indented under it.
                `session_and_semesters` counts only periods with both dates,
                so this is the half of that clause the console could not
                reach.
              */}
              {(session.semesters ?? []).length > 0 && (
                <div
                  style={{
                    marginTop: 10,
                    marginLeft: 12,
                    paddingLeft: 10,
                    borderLeft: "1px solid var(--line)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  {(session.semesters ?? []).map((period) => {
                    const openPeriod = editingPeriod === period.id

                    return (
                      <div key={period.id}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            gap: 8,
                            flexWrap: "wrap",
                          }}
                        >
                          <div style={{ fontSize: 12.5 }}>{period.name}</div>

                          {/*
                            THE SAME "Dates not set" AS THE SESSION ABOVE, in
                            --warn and the same mono face — B135 §2, and not an
                            em dash: "not set is an instruction, a dash looks
                            like data".
                          */}
                          <div
                            style={{
                              fontFamily: "'Geist Mono', monospace",
                              fontSize: 10.5,
                              color:
                                period.startDate === null ||
                                period.endDate === null
                                  ? "var(--warn)"
                                  : "var(--txt4)",
                            }}
                          >
                            {sessionDates(period.startDate, period.endDate)}
                          </div>

                          {mayEdit && !openPeriod && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPeriod(period.id)
                                setPeriodStart(period.startDate ?? "")
                                setPeriodEnd(period.endDate ?? "")
                              }}
                              style={{
                                appearance: "none",
                                font: "inherit",
                                fontSize: 11,
                                color: "var(--accent)",
                                background: "none",
                                border: "none",
                                padding: 0,
                                marginLeft: "auto",
                                cursor: "pointer",
                              }}
                            >
                              {period.startDate === null
                                ? "Set dates"
                                : "Change dates"}
                            </button>
                          )}
                        </div>

                        {openPeriod && (
                          <div
                            style={{
                              display: "flex",
                              gap: 6,
                              marginTop: 6,
                              flexWrap: "wrap",
                            }}
                          >
                            <input
                              type="date"
                              value={periodStart}
                              aria-label={`${period.name} start date`}
                              onChange={(event) =>
                                setPeriodStart(event.target.value)
                              }
                              style={{
                                background: "var(--panel)",
                                border: "1px solid var(--line-strong)",
                                borderRadius: 9,
                                padding: "6px 8px",
                                fontSize: 11.5,
                                color: "var(--txt)",
                              }}
                            />
                            <input
                              type="date"
                              value={periodEnd}
                              aria-label={`${period.name} end date`}
                              onChange={(event) =>
                                setPeriodEnd(event.target.value)
                              }
                              style={{
                                background: "var(--panel)",
                                border: "1px solid var(--line-strong)",
                                borderRadius: 9,
                                padding: "6px 8px",
                                fontSize: 11.5,
                                color: "var(--txt)",
                              }}
                            />
                            <button
                              type="button"
                              disabled={setPeriodDates.isPending}
                              onClick={() =>
                                setPeriodDates.mutate({ id: period.id })
                              }
                              style={{
                                appearance: "none",
                                font: "inherit",
                                fontSize: 11.5,
                                color: "var(--accent)",
                                border: "1px solid var(--accent-brd)",
                                borderRadius: 9,
                                padding: "6px 9px",
                                background: "none",
                                cursor: "pointer",
                              }}
                            >
                              Save dates
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}

        {setDates.isError && (
          <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 8 }}>
            {serverWords(setDates.error) ?? "Those dates could not be saved."}
          </div>
        )}

        {/*
          ITS OWN SLOT, not the session's. The route's own range refusal names
          the period, and rendering it where the session's errors go would put
          a sentence about "Second Semester" under a session nobody touched.
        */}
        {setPeriodDates.isError && (
          <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 8 }}>
            {serverWords(setPeriodDates.error) ??
              "Those dates could not be saved."}
          </div>
        )}
      </section>
    </div>
  )
}
