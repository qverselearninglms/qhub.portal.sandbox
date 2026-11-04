"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { todayWat } from "@/lib/datetime"
import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import {
  ADD_SEMESTER,
  DELETE_DRAFT,
  ENDS_FIELD,
  FIX_THE_MARKED_ITEMS,
  GIVE_A_REASON,
  NOTHING_CHANGED,
  NO_SESSIONS_TITLE,
  SEMESTERS_HEAD,
  SESSION_FIELD,
  SESSION_NAME_PLACEHOLDER,
  SEND_BACK,
  SEND_BACK_PLACEHOLDER,
  SESSION_BADGES,
  STARTS_FIELD,
  UNDATED_HEAD,
  appendedSemester,
  authorLine,
  deletedToast,
  draftOf,
  isDirty,
  rejectionBanner,
  savedToast,
  saveLabel,
  semesterNote,
  sentBackToast,
  undatedWarning,
  type DrawnDraft,
} from "@/modules/institutions/drawer/academic-calendar-drawn"
import {
  MAX_SEMESTERS,
  checkSessionDraft,
  refusedSentences,
  statusOf,
} from "@/modules/institutions/drawer/session-draft-check"
import {
  calendarKey,
  calendarPath,
  type WireSession,
} from "@/modules/institutions/drawer/academic-calendar-wire"

/**
 * THE SESSION EDITOR — `Academic Calendar.dc.html:60-84`, `ed.*`.
 *
 * ===================================================================
 * WHAT WAS HERE BEFORE, AND WHY IT WAS THE WRONG SHAPE
 * ===================================================================
 * The drawn screen is a two-column session manager: a list on the left and a
 * full editor on the right that is ALWAYS OPEN on the selected session. What
 * shipped was a date-patcher — a "Set dates" link per row that revealed two
 * date inputs and a "Save dates" button, three control labels the canvas
 * never draws, and no way at all to reach the session's name, its semesters,
 * or the approve and send-back decisions.
 *
 * So a school on `school_approve` had a console that could read a proposal and
 * not answer it, and every school had semesters nobody could rename, add or
 * remove. The five API verbs this card calls were built for it.
 *
 * ===================================================================
 * THE VALIDATION IS SHOWN AS THE OPERATOR TYPES, AND AGAIN ON SAVE
 * ===================================================================
 * `errs` is recomputed on every keystroke in the canvas and the save press
 * raises "Fix the items marked ✕ first" rather than a request, so the
 * thirteen sentences are computed client-side by `session-draft-check.ts` —
 * the same sentences, as identical strings, that `SessionDraftCheck` (PHP)
 * refuses with. The server's list is rendered in the same slot when it
 * refuses anyway, because the two CAN legitimately disagree: another operator
 * can save a session between this screen's read and its write.
 *
 * NO ERRORS BEFORE THE FIRST KEYSTROKE, which is the canvas's own rule
 * (`errs = S.dr ? C.check(...) : []`). A session selected and not yet touched
 * shows none, even when it is invalid — scolding an operator for a row they
 * have not edited tells them nothing they can act on. A NEW session is the
 * exception: `newSession` seeds `S.dr`, so its errors show from the start.
 */

const FIELD_LABEL: React.CSSProperties = {
  fontSize: 12,
  color: "var(--txt3)",
  marginBottom: 6,
}

/*
 * The drawn field, WITHOUT the canvas's `outline:none`.
 *
 * The canvas writes `outline:none` on all five of its inputs. It is not
 * carried: bundle 65 ruling #8 is "2px accent outline, 2px offset — the
 * product-wide rule", and an inline `outline` beats the sheet by cascade
 * origin, on the property it sets. Fifteen such sites across this module were
 * fifteen controls with no focus state at all, and out-specifying them was
 * never the answer — they are deleted.
 */
const FIELD: React.CSSProperties = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "9px 11px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
}

const DATE_FIELD: React.CSSProperties = { ...FIELD, padding: "8px 10px" }

const SEMESTER_FIELD: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 8,
  padding: "6px 8px",
  fontSize: 12.5,
  color: "var(--txt)",
  fontFamily: "inherit",
}

const SEMESTER_DATE: React.CSSProperties = {
  ...SEMESTER_FIELD,
  padding: "5px 7px",
}

/** A date input's value: the control cannot hold null. */
const dateValue = (day: string | null) => day ?? ""

/** And what it hands back: "" is not a date, it is the absence of one. */
const dayOrNull = (value: string) => (value === "" ? null : value)

export function SessionEditorCard({
  tenantId,
  schoolShortName,
  owner,
  mayEdit,
  live,
  siblings,
  blank,
  onDone,
}: {
  tenantId: number
  schoolShortName: string
  owner: string
  mayEdit: boolean
  /** The stored session being edited, or null when there is none. */
  live: WireSession | null
  /** Every OTHER session, for the duplicate-name and overlap checks. */
  siblings: WireSession[]
  /**
   * The draft a NEW session opens on — `newSession` (:124-126) — or null when
   * `live` is being edited, or when the school has no sessions at all.
   */
  blank: DrawnDraft | null
  /** Which session to select once a write lands, or null for none. */
  onDone: (id: number | null) => void
}) {
  const client = useQueryClient()

  /*
   * The local draft, null until the operator touches something — which is
   * what switches the error list on. A new session starts non-null because
   * `blank` IS a draft somebody has to correct.
   */
  const [typed, setTyped] = useState<DrawnDraft | null>(blank)
  const [why, setWhy] = useState("")
  const [refused, setRefused] = useState<string[]>([])

  const stored = live === null ? null : draftOf(live)
  const opening = stored ?? blank

  const refresh = () => {
    void client.invalidateQueries({ queryKey: calendarKey(tenantId) })
    // The write is also a trail row, and the History card beside this one is
    // reading the trail.
    void client.invalidateQueries({
      queryKey: ["institutions", tenantId, "config-history"],
    })
  }

  const save = useMutation({
    mutationFn: (body: { approve: boolean; draft: DrawnDraft | null }) => {
      const path = calendarPath(tenantId)

      if (body.approve) {
        return apiClient.post(
          `${path}/sessions/${live!.id}/approval`,
          body.draft ?? {},
          { access_token: true }
        )
      }

      return live === null
        ? apiClient.post(`${path}/sessions`, body.draft, {
            access_token: true,
          })
        : apiClient.put(`${path}/sessions/${live.id}/draft`, body.draft, {
            access_token: true,
          })
    },
    onSuccess: () => {
      setRefused([])
      setTyped(null)
      refresh()
      onDone(live?.id ?? null)
    },
    onError: (error) => {
      const sentences = refusedSentences(error)

      setRefused(sentences)

      if (sentences.length === 0) toast.error(writeFailure(error))
    },
  })

  const discard = useMutation({
    mutationFn: () =>
      apiClient.delete(`${calendarPath(tenantId)}/sessions/${live!.id}`, {
        access_token: true,
      }),
    onSuccess: () => {
      toast.success(deletedToast(live!.name))
      refresh()
      onDone(null)
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  const sendBack = useMutation({
    mutationFn: () =>
      apiClient.post(
        `${calendarPath(tenantId)}/sessions/${live!.id}/rejection`,
        { reason: why.trim() },
        { access_token: true }
      ),
    onSuccess: () => {
      toast.success(sentBackToast(live!.name, schoolShortName))
      setWhy("")
      setTyped(null)
      refresh()
      onDone(live!.id)
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  /*
   * NO SESSIONS AT ALL — `out.ed = { title: "No sessions yet", ... }` and the
   * canvas RETURNS (:139), so there are no fields, no semesters and no
   * footer. The string is the editor card's 17px heading, where the shipped
   * tab had put it as a 12.5px caption inside the Sessions card with a full
   * stop added.
   */
  if (opening === null) {
    return (
      <div style={CARD}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>{NO_SESSIONS_TITLE}</div>
      </div>
    )
  }

  const draft = typed ?? opening
  const today = todayWat()
  const status = live === null ? "DRAFT" : statusOf(live, today)
  const badge = SESSION_BADGES[status] ?? SESSION_BADGES.DRAFT!

  const started = status === "ACTIVE" || status === "CLOSED"
  const closed = status === "CLOSED"
  const pending = live !== null && live.state === "PENDING"

  /*
   * `canEditThis` (:144) — `editable && !closed && !(pending && portal)`. The
   * portal clause does not apply here: this IS the console, and a PENDING
   * session is exactly what the console is for.
   */
  const canEditThis = mayEdit && !closed

  /* `consoleApproves` (:149): on this surface, a PENDING session. */
  const approving = pending && mayEdit

  /*
   * WHETHER THIS PRESS LEAVES THE SESSION WAITING, which decides the save
   * label, and which the API and the canvas answer differently.
   *
   * The canvas's console write goes live at once whatever the owner setting
   * says (`approval` is `owner === "school_approve" && where === "portal"`,
   * so false here). This API's does not: `SessionDates::agreeIfReady()` reads
   * `schoolWritesGoLiveAtOnce()` — `$owner !== SCHOOL_APPROVE` — for BOTH
   * hosts, so a console save on a `school_approve` school lands PENDING.
   *
   * The label has to describe what the press does, so it is derived from the
   * API's rule rather than the canvas's: "Schedule 2027/2028" over a press
   * that produces a row badged AWAITING QVERSE is a false promise, and
   * "Send to Qverse for approval" is a DRAWN label that happens to be exactly
   * true. No new copy either way — the divergence itself is Design's to rule
   * on, and is filed as such.
   *
   * It cannot arise on an APPROVED row: `agreeIfReady()` returns early for
   * anything that already drives billing, so editing a live session saves in
   * place on every owner setting.
   */
  const awaitingApproval =
    owner === "school_approve" &&
    !approving &&
    (live === null || live.state === "DRAFT" || live.state === "REJECTED")

  const errors =
    typed === null
      ? []
      : checkSessionDraft(
          draft,
          siblings.map((other) => ({
            id: other.id,
            name: other.name,
            state: other.state,
            startDate: other.startDate,
            endDate: other.endDate,
          })),
          live === null
            ? null
            : {
                id: live.id,
                name: live.name,
                state: live.state,
                startDate: live.startDate,
                endDate: live.endDate,
              }
        )

  const dirty = typed !== null && isDirty(draft, stored)

  const edit = (patch: Partial<DrawnDraft>) => setTyped({ ...draft, ...patch })

  const editSemester = (
    at: number,
    patch: Partial<DrawnDraft["semesters"][number]>
  ) =>
    edit({
      semesters: draft.semesters.map((period, i) =>
        i === at ? { ...period, ...patch } : period
      ),
    })

  const onSave = () => {
    if (errors.length > 0) {
      toast.error(FIX_THE_MARKED_ITEMS)

      return
    }

    if (live !== null && !dirty && !approving) {
      toast.message(NOTHING_CHANGED)

      return
    }

    toast.success(
      savedToast({
        approving,
        awaitingApproval,
        existing: live !== null,
        name: draft.name.trim(),
        startDate: draft.startDate,
      })
    )

    save.mutate({
      approve: approving,
      // An approval with nothing changed sends no body: the verb reads the
      // presence of `name` to decide whether it is approving corrections.
      draft: approving && !dirty ? null : draft,
    })
  }

  const onSendBack = () => {
    if (why.trim() === "") {
      toast.error(GIVE_A_REASON)

      return
    }

    sendBack.mutate()
  }

  const undated =
    live !== null &&
    live.isActive &&
    (live.startDate === null || live.endDate === null)

  const by = live === null ? "" : authorLine(live)

  const rejection =
    live !== null && live.state === "REJECTED"
      ? rejectionBanner(live.rejectionReason)
      : null

  const shown = errors.length > 0 ? errors : refused

  return (
    <div style={CARD}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 17, fontWeight: 600 }}>
          {live === null ? "New session" : draft.name}
        </div>

        <span
          style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: 9.5,
            letterSpacing: ".07em",
            padding: "3px 9px",
            borderRadius: 999,
            color: badge.color,
            background: badge.background,
          }}
        >
          {badge.label}
        </span>

        {by !== "" && (
          <span
            style={{
              marginLeft: "auto",
              fontSize: 11.5,
              color: "var(--txt4)",
            }}
          >
            {by}
          </span>
        )}
      </div>

      {undated && (
        <div
          style={{
            background: "var(--warn-bg)",
            borderRadius: 10,
            padding: "10px 12px",
            fontSize: 12.5,
            lineHeight: 1.5,
            marginTop: 10,
          }}
        >
          <span style={{ fontWeight: 600 }}>{UNDATED_HEAD}</span>{" "}
          {undatedWarning(schoolShortName)}
        </div>
      )}

      {rejection !== null && (
        <div
          style={{
            background: "var(--neg-bg)",
            color: "var(--neg)",
            borderRadius: 10,
            padding: "9px 12px",
            marginTop: 12,
            fontSize: 12.5,
          }}
        >
          {rejection}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 12,
          marginTop: 16,
        }}
      >
        <div>
          <div style={FIELD_LABEL}>{SESSION_FIELD}</div>
          <input
            value={draft.name}
            aria-label={SESSION_FIELD}
            placeholder={SESSION_NAME_PLACEHOLDER}
            disabled={!canEditThis || started}
            onChange={(event) => edit({ name: event.target.value })}
            style={{ ...FIELD, fontFamily: "'Geist Mono', monospace" }}
          />
        </div>

        <div>
          <div style={FIELD_LABEL}>{STARTS_FIELD}</div>
          <input
            type="date"
            value={dateValue(draft.startDate)}
            aria-label={STARTS_FIELD}
            disabled={!canEditThis || started}
            onChange={(event) =>
              edit({ startDate: dayOrNull(event.target.value) })
            }
            style={DATE_FIELD}
          />
        </div>

        <div>
          <div style={FIELD_LABEL}>{ENDS_FIELD}</div>
          <input
            type="date"
            value={dateValue(draft.endDate)}
            aria-label={ENDS_FIELD}
            disabled={!canEditThis}
            onChange={(event) =>
              edit({ endDate: dayOrNull(event.target.value) })
            }
            style={DATE_FIELD}
          />
        </div>
      </div>

      <div style={{ fontSize: 13, fontWeight: 600, marginTop: 18 }}>
        {SEMESTERS_HEAD}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          marginTop: 8,
        }}
      >
        {draft.semesters.map((period, at) => {
          /*
           * `m.rmOn` (:155) — removable unless it is the last one left, or a
           * period of a started session that has already begun. Removing a
           * period that has run would unpick the instalment its per-semester
           * fees were raised against.
           */
          const removable =
            canEditThis &&
            draft.semesters.length > 1 &&
            !(started && period.startDate !== null && period.startDate <= today)

          return (
            <div
              key={period.id ?? `new-${at}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "var(--panel)",
                borderRadius: 11,
                padding: "8px 10px",
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 11,
                  color: "var(--txt4)",
                  width: 14,
                }}
              >
                {at + 1}
              </span>

              <input
                value={period.name}
                aria-label={`Semester ${at + 1} name`}
                disabled={!canEditThis}
                onChange={(event) =>
                  editSemester(at, { name: event.target.value })
                }
                style={{ ...SEMESTER_FIELD, flex: 1, minWidth: 130 }}
              />

              <input
                type="date"
                value={dateValue(period.startDate)}
                aria-label={`Semester ${at + 1} start date`}
                disabled={!canEditThis}
                onChange={(event) =>
                  editSemester(at, {
                    startDate: dayOrNull(event.target.value),
                  })
                }
                style={SEMESTER_DATE}
              />

              <span style={{ fontSize: 12, color: "var(--txt4)" }}>to</span>

              <input
                type="date"
                value={dateValue(period.endDate)}
                aria-label={`Semester ${at + 1} end date`}
                disabled={!canEditThis}
                onChange={(event) =>
                  editSemester(at, { endDate: dayOrNull(event.target.value) })
                }
                style={SEMESTER_DATE}
              />

              {removable && (
                <button
                  type="button"
                  aria-label={`Remove semester ${at + 1}`}
                  onClick={() =>
                    edit({
                      semesters: draft.semesters.filter((_, i) => i !== at),
                    })
                  }
                  style={{
                    appearance: "none",
                    font: "inherit",
                    fontSize: 12,
                    color: "var(--txt4)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "2px 6px",
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          )
        })}
      </div>

      {canEditThis && draft.semesters.length < MAX_SEMESTERS && (
        <button
          type="button"
          onClick={() =>
            edit({ semesters: [...draft.semesters, appendedSemester(draft)] })
          }
          style={{
            appearance: "none",
            font: "inherit",
            display: "inline-block",
            fontSize: 12,
            fontWeight: 500,
            color: "var(--accent)",
            background: "none",
            border: "none",
            padding: 0,
            marginTop: 8,
            cursor: "pointer",
          }}
        >
          {ADD_SEMESTER}
        </button>
      )}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
        {semesterNote(draft.semesters.length, started)}
      </div>

      {shown.length > 0 && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 3,
            marginTop: 12,
          }}
        >
          {shown.map((line) => (
            <div key={line} style={{ fontSize: 12, color: "var(--neg)" }}>
              ✕ {line}
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: 8,
          marginTop: 16,
          paddingTop: 14,
          borderTop: "1px solid var(--line)",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {/*
          `delOn` (:159) — a DRAFT or a session that was sent back, and
          nothing else. `SessionState::isDiscardable()` is the same rule on
          the API, which refuses rather than hides: reaching it with an
          APPROVED row means a stale screen, and deleting a session whose fees
          have been raised would orphan every invoice that names it.
        */}
        {canEditThis &&
          live !== null &&
          (live.state === "DRAFT" || live.state === "REJECTED") && (
            <button
              type="button"
              disabled={discard.isPending}
              onClick={() => discard.mutate()}
              style={{
                appearance: "none",
                font: "inherit",
                fontSize: 12.5,
                color: "var(--neg)",
                background: "none",
                border: "none",
                padding: "9px 6px",
                cursor: "pointer",
              }}
            >
              {DELETE_DRAFT}
            </button>
          )}

        {approving && (
          <>
            <input
              value={why}
              aria-label={SEND_BACK_PLACEHOLDER}
              placeholder={SEND_BACK_PLACEHOLDER}
              onChange={(event) => setWhy(event.target.value)}
              style={{
                ...FIELD,
                width: "auto",
                flex: 1,
                minWidth: 160,
                padding: "8px 10px",
                fontSize: 12.5,
              }}
            />
            <button
              type="button"
              disabled={sendBack.isPending}
              onClick={onSendBack}
              style={{
                appearance: "none",
                font: "inherit",
                fontSize: 12.5,
                color: "var(--txt2)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "9px 13px",
                background: "none",
                cursor: "pointer",
              }}
            >
              {SEND_BACK}
            </button>
          </>
        )}

        {(canEditThis || approving) && (
          <button
            type="button"
            disabled={save.isPending}
            onClick={onSave}
            style={{
              appearance: "none",
              font: "inherit",
              marginLeft: "auto",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 16px",
              borderRadius: 10,
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {saveLabel({
              approving,
              needsApproval: awaitingApproval,
              live:
                live === null ? null : { state: live.state, name: live.name },
              dirty,
              name: draft.name.trim(),
            })}
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * The drawn card: an 18px radius and the card shadow, and NO border.
 *
 * The shipped tab's shared constant was `1px solid var(--line-strong)` with no
 * radius and no shadow — three of the four properties inverted on every card
 * in the pane. The canvas draws `background:var(--card);
 * border-radius:18px; box-shadow:var(--shadow-card)` on all of them
 * (:34, :46, :52, :60, :86).
 */
const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "18px 20px",
}
