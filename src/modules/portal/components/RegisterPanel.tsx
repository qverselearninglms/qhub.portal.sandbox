"use client"

import { useState, type ReactNode } from "react"
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query"

import { errorMessage } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import { Modal } from "@/modules/portal/components/Modal"
import {
  canSaveCorrection,
  correctedNotice,
  correctionChips,
  correctionsNote,
  correctorLine,
  inTheRoom,
  NO_REGISTER,
  REGISTER_SUBTITLE,
  registerTitle,
  verdictTone,
  type Correction,
  type WireRegisterRow,
} from "@/modules/portal/data/live"

/**
 * The register of one finished class, and the lecturer's way of overruling it
 * (Q20, IP:802-840).
 *
 * The table's footer has promised since bundle 56 that attendance "can be
 * corrected by the lecturer — corrections are logged". Nothing behind it was
 * true: there was no register to read and no correction to make. This is the
 * screen that makes the sentence true.
 *
 * Two rules are the whole of it. The machine's figure never leaves: IN THE
 * ROOM is what the room measured and stays beside whatever a human decided
 * afterwards, and the corrector's name is drawn on the row they changed. And
 * a correction REQUIRES a one-line reason (bundle 60): the chip stages the
 * change, the reason applies it, and the reason is what makes the correction
 * reviewable later. Save is muted until there is one, exactly as the canvas
 * mutes it.
 *
 * Nothing here is a claim the API has not made. A correction is applied to the
 * drawn row only from the row the server answers with — a save that is refused
 * leaves the chip where it was and says why, because the register is evidence
 * and a screen that shows a correction the server did not take would be
 * evidence of something that did not happen.
 */

/**
 * The two register calls.
 *
 * They belong beside the other live calls in `services/liveApi`, which is
 * another slice's file in this wave — so they live here, in the one component
 * that makes them, until close-out moves them.
 */
export const registerApi = {
  /** Host only. The server refuses a colleague on the teaching team. */
  read: (id: string) =>
    apiClient
      .get<{
        data: WireRegisterRow[]
      }>(`/live/sessions/${id}/register`, { access_token: true })
      .then((r) => r.data ?? []),

  /**
   * One row, corrected, with the reason that justifies it.
   *
   * A PUT: the verdict is replaced whole, and sending it twice leaves the same
   * row. It answers with the row as the register now reads it, which is the
   * only thing this screen will draw as a correction.
   */
  correct: (
    id: string,
    studentId: number,
    body: { status: Correction; reason: string }
  ) =>
    apiClient
      .put<{
        data: WireRegisterRow
      }>(`/live/sessions/${id}/register/${studentId}`, body, {
        access_token: true,
      })
      .then((r) => r.data),
}

/** The standard treatments this surface takes, in the portal's own words. */
const LOADING = "Loading…"
const FAILED = "The register could not be loaded."
const TRY_AGAIN = "Try again"
const DONE = "Done"
const SAVE = "Save"
const REASON_PLACEHOLDER = "Reason — required, goes to the log"

/**
 * A save the server did not take, when it gave no words of its own.
 *
 * The same sentence the room's End control uses for the same shape of failure
 * (HostRoom's END_FAILED, README 1229-1230) — nothing changed, so the one
 * useful thing to say is that nothing changed. Copied rather than imported:
 * the room shell is another slice's file in this wave.
 */
const SAVE_FAILED = "Nothing changed — try again."

/** What a class that took no register says, instead of a roster of absentees. */
const EMPTY = NO_REGISTER

/**
 * Where this session's register lives in the query cache.
 *
 * One spelling, used by the read and by the write a saved correction makes —
 * a second spelling would be a cache that quietly never updates.
 */
export const registerKey = (sessionId: string) =>
  ["live", "sessions", sessionId, "register"] as const

/**
 * What a saved correction does — the cache first, then the screen.
 *
 * The cache write is the load-bearing line. The client holds every query for
 * two minutes before it counts as stale (Providers.tsx), and react-query
 * refetches on mount only when it IS stale, so a lecturer who corrects a row,
 * presses Done and opens the register again inside those two minutes mounts a
 * fresh observer over the SAME cached rows and refetches nothing. Without this
 * line the corrected row comes back with the machine's old verdict and no
 * "Corrected by" under it, while the table it was opened from — refetched on
 * close — shows the new count beside it. The evidence surface would be
 * contradicting itself about the same student.
 *
 * The updater bails out (returns undefined, which react-query treats as "leave
 * it alone") when there is nothing cached, rather than writing an empty array:
 * on this surface an empty register is not "nothing known", it is the drawn
 * claim that no register was taken.
 *
 * Written as a factory rather than inline so the whole of it can be walked by
 * a test — this suite has no renderer to press Save with.
 */
export function onCorrectionSaved(
  qc: QueryClient,
  session: { id: string; course: string },
  on: {
    setCorrected: (
      f: (c: Record<number, WireRegisterRow>) => Record<number, WireRegisterRow>
    ) => void
    setStaged: (v: null) => void
    setReason: (v: string) => void
    setFailed: (v: null) => void
    onNotice: (notice: string) => void
  }
) {
  return (row: WireRegisterRow) => {
    qc.setQueryData<WireRegisterRow[]>(registerKey(session.id), (rows) =>
      rows === undefined
        ? undefined
        : rows.map((r) => (r.studentId === row.studentId ? row : r))
    )
    on.setCorrected((c) => ({ ...c, [row.studentId]: row }))
    on.setStaged(null)
    on.setReason("")
    on.setFailed(null)
    on.onNotice(
      correctedNotice(row.name, row.status, session.course, row.reason ?? "")
    )
  }
}

export function RegisterPanel({
  session,
  onClose,
  onNotice,
}: {
  session: { id: string; course: string; title: string }
  onClose: () => void
  /** The bell line a saved correction earns. Never called for a refused one. */
  onNotice: (notice: string) => void
}) {
  const qc = useQueryClient()

  const register = useQuery({
    queryKey: registerKey(session.id),
    queryFn: () => registerApi.read(session.id),
  })

  /**
   * The chip that has been pressed and not yet saved, and the reason being
   * typed for it. One at a time, as the canvas stages it: a second chip
   * replaces the first and clears the reason, because a reason typed for one
   * change is not a reason for another.
   */
  const [staged, setStaged] = useState<{
    studentId: number
    to: Correction
  } | null>(null)
  const [reason, setReason] = useState("")
  const [failed, setFailed] = useState<string | null>(null)

  /**
   * The rows the server has answered with since this modal opened, over the
   * ones it was loaded with — and the count the session note draws.
   */
  const [corrected, setCorrected] = useState<Record<number, WireRegisterRow>>(
    {}
  )

  const save = useMutation({
    mutationFn: (v: { studentId: number; to: Correction; reason: string }) =>
      registerApi.correct(session.id, v.studentId, {
        status: v.to,
        reason: v.reason,
      }),
    onSuccess: onCorrectionSaved(qc, session, {
      setCorrected,
      setStaged,
      setReason,
      setFailed,
      onNotice,
    }),
    // The staged chip and its reason stay put: the lecturer's next act is to
    // press Save again, not to find the row and the words again.
    onError: (e) => setFailed(errorMessage(e, SAVE_FAILED)),
  })

  const rows = (register.data ?? []).map((r) => corrected[r.studentId] ?? r)
  const title = registerTitle(session.course, session.title)

  return (
    <Modal onClose={onClose} width={620} label={title}>
      <RegisterCard
        title={title}
        rows={rows}
        loading={register.isPending}
        failed={register.isError}
        onRetry={() => void register.refetch()}
        corrections={Object.keys(corrected).length}
        staged={staged}
        reason={reason}
        saving={save.isPending}
        saveFailed={failed}
        onStage={(studentId, to) => {
          setStaged({ studentId, to })
          setReason("")
          setFailed(null)
        }}
        onReason={setReason}
        onSave={() => {
          if (staged === null || !canSaveCorrection(reason)) return

          save.mutate({ ...staged, reason })
        }}
        onDone={onClose}
      />
    </Modal>
  )
}

/** The drawing, with nothing to decide — so the tests can walk it. */
export function RegisterCard({
  title,
  rows,
  loading,
  failed,
  onRetry,
  corrections,
  staged,
  reason,
  saving,
  saveFailed,
  onStage,
  onReason,
  onSave,
  onDone,
}: {
  title: string
  rows: WireRegisterRow[]
  loading: boolean
  failed: boolean
  onRetry: () => void
  corrections: number
  staged: { studentId: number; to: Correction } | null
  reason: string
  saving: boolean
  saveFailed: string | null
  onStage: (studentId: number, to: Correction) => void
  onReason: (reason: string) => void
  onSave: () => void
  onDone: () => void
}) {
  const ready = canSaveCorrection(reason)

  return (
    <>
      <div style={{ fontSize: 17, fontWeight: 600 }}>{title}</div>
      <div
        style={{ fontSize: 12.5, color: "var(--txt3)", margin: "4px 0 14px" }}
      >
        {REGISTER_SUBTITLE}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: GRID,
          columnGap: 12,
          padding: "7px 0",
          borderBottom: "1px solid var(--line-strong)",
          fontSize: 10.5,
          letterSpacing: ".08em",
          color: "var(--txt4)",
          fontWeight: 600,
        }}
      >
        <div>STUDENT</div>
        <div>IN THE ROOM</div>
        <div>RECORDED</div>
        <div style={{ textAlign: "right" }}>CORRECT TO</div>
      </div>

      {loading && <Quiet>{LOADING}</Quiet>}

      {!loading && failed && (
        <Quiet>
          {FAILED}{" "}
          <button
            type="button"
            onClick={onRetry}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              font: "inherit",
              color: "var(--accent)",
              cursor: "pointer",
            }}
          >
            {TRY_AGAIN}
          </button>
        </Quiet>
      )}

      {/* A class that ended with nothing to record has no register, and a
          register nobody took is not a room full of absentees (wave 1's
          evidence gate). It says so in the words the student's own list
          already uses. */}
      {!loading && !failed && rows.length === 0 && <Quiet>{EMPTY}</Quiet>}

      {!loading &&
        !failed &&
        rows.map((row) => {
          const [tone, bg] = verdictTone(row.status)
          const by = correctorLine(row)
          const open = staged !== null && staged.studentId === row.studentId

          return (
            <div
              key={row.studentId}
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                columnGap: 12,
                alignItems: "center",
                padding: "10px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>{row.name}</div>
                <div
                  className="portal-mono"
                  style={{ fontSize: 10, color: "var(--txt4)" }}
                >
                  {row.matric}
                </div>
              </div>

              <div
                className="portal-mono"
                style={{ fontSize: 11.5, color: "var(--txt3)" }}
              >
                {inTheRoom(row.secondsInRoom, row.windowSeconds)}
              </div>

              <div>
                <span
                  className="portal-mono"
                  style={{
                    fontSize: 9,
                    letterSpacing: ".06em",
                    padding: "3px 8px",
                    borderRadius: 999,
                    color: tone,
                    background: bg,
                  }}
                >
                  {row.status}
                </span>
                {/* Who overruled the room, beside what the room measured. */}
                {by !== null && (
                  <div
                    style={{ fontSize: 10, color: "var(--txt4)", marginTop: 3 }}
                  >
                    {by}
                  </div>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  alignItems: "flex-end",
                }}
              >
                <div style={{ display: "flex", gap: 6 }}>
                  {correctionChips(row.status).map((to) => {
                    const on = open && staged.to === to

                    return (
                      <button
                        key={to}
                        type="button"
                        onClick={() => onStage(row.studentId, to)}
                        style={{
                          fontSize: 10.5,
                          fontWeight: 500,
                          padding: "4px 10px",
                          borderRadius: 7,
                          cursor: "pointer",
                          fontFamily: "inherit",
                          color: on ? "var(--accent)" : "var(--txt2)",
                          background: on ? "var(--accent-soft)" : "transparent",
                          border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
                        }}
                      >
                        {to}
                      </button>
                    )
                  })}
                </div>

                {open && (
                  <div
                    style={{
                      display: "flex",
                      gap: 6,
                      alignItems: "center",
                      width: 280,
                    }}
                  >
                    <input
                      value={reason}
                      onChange={(e) => onReason(e.target.value)}
                      placeholder={REASON_PLACEHOLDER}
                      style={{
                        flex: 1,
                        background: "var(--panel)",
                        border: "1px solid var(--line-strong)",
                        borderRadius: 8,
                        padding: "6px 10px",
                        fontSize: 11.5,
                        color: "var(--txt)",
                        fontFamily: "inherit",
                        outline: "none",
                      }}
                    />
                    {/* Muted and unpressable until there is a reason: the
                        server refuses one made of spaces, so a Save that could
                        send them would be a control that looked ready for a
                        request that was never going to be taken. */}
                    <button
                      type="button"
                      onClick={() => {
                        if (!ready || saving) return

                        onSave()
                      }}
                      disabled={!ready || saving}
                      style={{
                        fontSize: 10.5,
                        fontWeight: 500,
                        color: ready ? "#fff" : "var(--txt4)",
                        background: ready
                          ? "var(--accent)"
                          : "var(--line-strong)",
                        borderRadius: 7,
                        padding: "6px 11px",
                        cursor: ready && !saving ? "pointer" : "default",
                        border: "none",
                        fontFamily: "inherit",
                      }}
                    >
                      {SAVE}
                    </button>
                  </div>
                )}

                {open && saveFailed !== null && (
                  <div style={{ fontSize: 11, color: "var(--neg)" }}>
                    {saveFailed}
                  </div>
                )}
              </div>
            </div>
          )
        })}

      {corrections > 0 && (
        <div
          style={{
            fontSize: 11.5,
            color: "var(--txt3)",
            background: "var(--warn-bg)",
            borderRadius: 10,
            padding: "9px 12px",
            marginTop: 10,
          }}
        >
          {correctionsNote(corrections)}
        </div>
      )}

      <div style={{ display: "flex", marginTop: 16 }}>
        <button
          type="button"
          onClick={onDone}
          style={{
            marginLeft: "auto",
            background: "var(--accent)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 500,
            padding: "10px 18px",
            borderRadius: 10,
            cursor: "pointer",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          {DONE}
        </button>
      </div>
    </>
  )
}

const GRID = "minmax(0,1.6fr) 110px 90px auto"

/** The standard quiet line the portal's tables use for loading/empty/failed. */
function Quiet({ children }: { children: ReactNode }) {
  return (
    <div style={{ padding: "16px 0 8px", fontSize: 13, color: "var(--txt4)" }}>
      {children}
    </div>
  )
}
