"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import {
  readState,
  writeFailure,
} from "@/modules/platform-fee-collection/drawn"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  CALENDAR_PANE_PURPOSE,
  CALENDAR_PANE_TITLE,
} from "@/modules/institutions/drawer/pane-signposts"
import { CalendarHistoryCard } from "@/modules/institutions/drawer/CalendarHistoryCard"
import { SessionEditorCard } from "@/modules/institutions/drawer/SessionEditorCard"
import {
  CALENDAR_INTRO,
  CALENDAR_OWNERS,
  NEW_SESSION,
  OWNER_HEAD,
  SESSIONS_HEAD,
  SESSION_BADGES,
  newSessionDraft,
  ownerSubtitle,
  readOnlyLine,
  sessionDates,
  type DrawnDraft,
} from "@/modules/institutions/drawer/academic-calendar-drawn"
import {
  calendarKey,
  calendarPath,
  type WireCalendar,
  type WireSession,
} from "@/modules/institutions/drawer/academic-calendar-wire"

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
 *
 * ===================================================================
 * THE LAYOUT IS THE CANVAS'S, WHICH IT WAS NOT
 * ===================================================================
 * `:43` is a wrapping flex row: a `flex:1 1 300px` column holding Sessions and
 * History, and a `flex:999 1 480px` column holding the editor. The first
 * version of this tab was a single stack of two cards — the owner picker and a
 * session list with inline date forms — so three of the drawn cards had
 * nowhere to go even once they existed.
 */

const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "14px",
}

const OWNER_CARD: React.CSSProperties = { ...CARD, padding: "16px 18px" }

export { sessionDates }

export function AcademicCalendarTab({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  const client = useQueryClient()
  const { can } = usePlatformPermissions()
  const mayEdit = can("infrastructure.manage")

  /*
   * WHICH SESSION THE EDITOR IS ON. `"new"` is a selection and not a flag,
   * because it is one of the things the list can have selected — the canvas's
   * own `S.sel` holds the same two kinds of value.
   */
  const [picked, setPicked] = useState<number | "new" | null>(null)
  const [blank, setBlank] = useState<DrawnDraft | null>(null)

  const { data, isError, error } = useQuery({
    queryKey: calendarKey(tenantId),
    queryFn: () =>
      apiClient.get<{ data: WireCalendar }>(calendarPath(tenantId), {
        access_token: true,
      }),
  })

  const setOwner = useMutation({
    mutationFn: (owner: string) =>
      apiClient.put(
        `${calendarPath(tenantId)}/owner`,
        { owner },
        { access_token: true }
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: calendarKey(tenantId) })
      void client.invalidateQueries({
        queryKey: ["institutions", tenantId, "config-history"],
      })
    },
    onError: (cause) => toast.error(writeFailure(cause)),
  })

  /*
   * §6a's THREE READ STATES, through the estate's own helper.
   *
   * What was here instead were two authored sentences — "Reading the
   * calendar…" and "That calendar could not be read." — neither of which the
   * canvas draws, and both of which bypassed a drawn answer this estate
   * already has: `readState` carries READ_LOADING, a grant refusal naming the
   * grant to ask for, and READ_FAILED with its Try again. Checking the grant
   * first is what keeps "This didn't load. Try again." off a 403 that
   * retrying cannot fix.
   */
  if (data === undefined) {
    const state = readState(error, isError)

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 13, color: "var(--txt3)" }}>{state.text}</div>

        {state.retry && (
          <button
            type="button"
            onClick={() =>
              void client.invalidateQueries({ queryKey: calendarKey(tenantId) })
            }
            style={{
              appearance: "none",
              font: "inherit",
              alignSelf: "flex-start",
              fontSize: 12,
              color: "var(--txt2)",
              border: "1px solid var(--line-strong)",
              borderRadius: 9,
              padding: "6px 11px",
              background: "none",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        )}
      </div>
    )
  }

  // `?? []` for the reason every card in this drawer carries it: a payload
  // thinner than its type promised must not take the tab down.
  const sessions = data.data?.sessions ?? []
  const owner = data.data?.owner ?? ""
  const line = readOnlyLine(mayEdit)

  /*
   * THE DRAWN ORDER: newest first, with an undated session ABOVE every dated
   * one (`!a.start ? -1 : ...`, :129). A session whose dates nobody has agreed
   * is the one needing attention, so it sorts to the top rather than to
   * wherever a null date happens to land.
   */
  const ordered = [...sessions].sort((a, b) => {
    if (a.startDate === null) return -1
    if (b.startDate === null) return 1

    return a.startDate < b.startDate ? 1 : -1
  })

  /*
   * WHAT THE EDITOR OPENS ON when nothing has been picked — `selId` (:130):
   * the ACTIVE session, else the next SCHEDULED one, else the first row. An
   * operator arriving at this tab is almost always here about the session
   * running now or the one about to start.
   */
  const fallback =
    ordered.find((s) => s.status === "ACTIVE") ??
    ordered
      .filter((s) => s.status === "SCHEDULED")
      .sort((a, b) =>
        (a.startDate ?? "") < (b.startDate ?? "") ? -1 : 1
      )[0] ??
    ordered[0]

  const selected =
    picked === "new"
      ? "new"
      : picked !== null && ordered.some((s) => s.id === picked)
        ? picked
        : (fallback?.id ?? null)

  const live =
    selected === "new" || selected === null
      ? null
      : (ordered.find((s) => s.id === selected) ?? null)

  /* `last` (:123) — the newest agreed session, which seeds a new one. */
  const lastAgreed = ordered.find((s) => s.state === "APPROVED") ?? null

  const openNew = () => {
    setBlank(
      newSessionDraft(
        lastAgreed === null
          ? null
          : { name: lastAgreed.name, endDate: lastAgreed.endDate }
      )
    )
    setPicked("new")
  }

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

      {/*
        `intro` (:31) — the sentence that says what a date on this screen DOES.
        It is `calendar.js`'s, not the pane signpost's: the signpost says what
        the pane is for and this says what the dates drive, which is the thing
        an operator about to type one needs to have read.
      */}
      <div style={{ fontSize: 12.5, color: "var(--txt3)", lineHeight: 1.5 }}>
        {CALENDAR_INTRO}
      </div>

      {/* --- who sets the dates --------------------------------------- */}
      <section style={OWNER_CARD}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600 }}>{OWNER_HEAD}</div>
          <span style={{ fontSize: 12, color: "var(--txt3)" }}>
            {ownerSubtitle(owner)}
          </span>
        </div>

        {/*
          THE DRAWN GRID (:36), not a vertical stack: three options that fit
          side by side at 220px each and wrap when they do not.
        */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 8,
            marginTop: 12,
          }}
        >
          {CALENDAR_OWNERS.map(([value, name, blurb]) => {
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
                  cursor: mayEdit ? "pointer" : "default",
                  borderRadius: 12,
                  padding: "11px 13px",
                  border: `1px solid ${chosen ? "var(--accent-brd)" : "transparent"}`,
                  background: chosen ? "var(--accent-soft)" : "var(--panel)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {/*
                    THE DRAWN RADIO INDICATOR (:37) — a 14px ring whose 7px
                    centre is the accent when chosen and transparent when not.
                    It was dropped, leaving selection signalled only by a wash
                    and a weight bump: on a disabled picker, where the wash is
                    the only difference between three options, that is the
                    difference between reading a setting and guessing at it.
                  */}
                  <span
                    aria-hidden="true"
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 99,
                      border: "1.5px solid var(--accent-brd)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flex: "0 0 14px",
                    }}
                  >
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 99,
                        background: chosen ? "var(--accent)" : "transparent",
                      }}
                    />
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{name}</span>
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt3)",
                    marginTop: 4,
                    lineHeight: 1.45,
                  }}
                >
                  {blurb}
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* `roOn` / `roLine` (:41) — why this operator cannot change anything. */}
      {line !== null && (
        <div
          style={{
            background: "var(--panel)",
            borderRadius: 12,
            padding: "10px 14px",
            fontSize: 12.5,
            color: "var(--txt2)",
          }}
        >
          {line}
        </div>
      )}

      {/* --- the two columns (:43) ------------------------------------- */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 16,
          alignItems: "flex-start",
        }}
      >
        <div
          style={{
            flex: "1 1 300px",
            minWidth: 260,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <section style={CARD}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "2px 4px 10px",
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                {SESSIONS_HEAD}
              </div>

              {mayEdit && (
                <button
                  type="button"
                  onClick={openNew}
                  style={{
                    appearance: "none",
                    font: "inherit",
                    marginLeft: "auto",
                    fontSize: 12.5,
                    fontWeight: 500,
                    color: "var(--accent)",
                    background: "none",
                    border: "none",
                    padding: 0,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {NEW_SESSION}
                </button>
              )}
            </div>

            {/*
              NO EMPTY STATE HERE. "No sessions yet" is the EDITOR card's 17px
              heading (`ed.title`, :139) — the canvas has no empty Sessions
              list because it always has an editor to fill — and it shipped
              here as a 12.5px caption with a full stop added.
            */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {ordered.map((session) => (
                <SessionRow
                  key={session.id}
                  session={session}
                  chosen={session.id === selected}
                  onPick={() => {
                    setPicked(session.id)
                    setBlank(null)
                  }}
                />
              ))}
            </div>
          </section>

          <CalendarHistoryCard tenantId={tenantId} />
        </div>

        <div
          style={{
            flex: "999 1 480px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {/*
            KEYED ON THE SELECTION, so switching rows throws the half-typed
            draft away rather than carrying one session's dates into the next.
            A `key` is the whole mechanism — an effect resetting the state
            would run after the first render with the wrong row's values on
            screen.
          */}
          <SessionEditorCard
            key={selected === null ? "none" : String(selected)}
            tenantId={tenantId}
            schoolShortName={schoolShortName}
            owner={owner}
            mayEdit={mayEdit}
            live={live}
            siblings={ordered.filter((s) => s.id !== live?.id)}
            blank={selected === "new" ? blank : null}
            onDone={(id) => {
              setPicked(id)
              setBlank(null)
            }}
          />
        </div>
      </div>
    </div>
  )
}

/**
 * One row of the Sessions list — `:49`.
 *
 * A real button, which is the ruling's second clause ("buttons are real
 * buttons to a keyboard"): the canvas draws a `div` with an `onClick` and a
 * pointer cursor, and lifting that verbatim would put the selection of a
 * school's billing session out of a keyboard's reach.
 */
function SessionRow({
  session,
  chosen,
  onPick,
}: {
  session: WireSession
  chosen: boolean
  onPick: () => void
}) {
  const badge = SESSION_BADGES[session.status] ?? SESSION_BADGES.DRAFT!
  const undated = session.startDate === null || session.endDate === null

  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onPick}
      style={{
        appearance: "none",
        font: "inherit",
        textAlign: "left",
        display: "flex",
        alignItems: "center",
        gap: 10,
        background: chosen ? "var(--accent-soft)" : "var(--panel)",
        border: `1px solid ${chosen ? "var(--accent-brd)" : "transparent"}`,
        borderRadius: 11,
        padding: "10px 12px",
        cursor: "pointer",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>{session.name}</div>
        <div
          style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: 11,
            marginTop: 1,
            color: undated ? "var(--warn)" : "var(--txt3)",
          }}
        >
          {sessionDates(session.startDate, session.endDate)}
        </div>
      </div>

      <span
        style={{
          fontFamily: "'Geist Mono', monospace",
          fontSize: 9,
          letterSpacing: ".07em",
          padding: "2px 8px",
          borderRadius: 999,
          color: badge.color,
          background: badge.background,
          whiteSpace: "nowrap",
        }}
      >
        {/*
          `undated && x.active ? "DRAFT · CURRENT" : s2[0]` (:131) — the ONE
          badge that names `is_active`. A school has exactly one current
          session, and saying CURRENT on every row would make the word
          meaningless.
        */}
        {undated && session.isActive ? "DRAFT · CURRENT" : badge.label}
      </span>
    </button>
  )
}
