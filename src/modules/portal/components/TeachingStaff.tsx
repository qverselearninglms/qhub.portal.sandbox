"use client"

import { useState } from "react"

import { useDelayed } from "@/modules/portal/useDelayed"

import { FACULTY, initialsOf } from "@/modules/portal/seed"
import {
  invitationControlLabel,
  INVITE_AGAIN,
  lastCell,
  RESEND,
  REVOKE,
  statusTone,
  type InvitationControl,
  type StaffRow,
} from "@/modules/portal/data/lecturers"

/**
 * The institution's teaching staff, lifted from the bundle 25 canvas and —
 * for the invitation state on each row — from IP39:616-628.
 *
 * Two sentences on this screen do real work. The subtitle says a lecturer sees
 * only their own courses and students, so an admin knows what inviting one
 * actually grants. The footer says removing a lecturer keeps their courses and
 * media — without it, an admin cleaning up leavers has to guess whether they
 * are about to take a course offline mid-semester.
 *
 * THE LAST ACTIVE CELL IS ONE SLOT WITH THREE CONTENTS, not a new column. An
 * ACTIVE row shows the date; INVITED and EXPIRED show Resend + Revoke;
 * REVOKED shows "Invite again". Which one is `lastCell`'s answer, and the
 * pill's two colours are `statusTone`'s — both live beside the mapper because
 * this file is not covered by the unit suite (no JSX in vitest), and the
 * branch table is the part worth pinning.
 *
 * IN FLIGHT AND FAILED ARE ROW STATES — bundle 67 ruling 42 (README:1562-
 * 1563), on BOTH surfaces. In flight is a LABEL SWAP: the pressed control
 * says what it is doing ("Resending…") and is disabled, with no spinner and
 * no dimming. A failure is an inline neg line under the row, in the words the
 * refusal came with.
 *
 * That corrects D-28, which read bundle 60's "toast-free inline states, drawn
 * with the rows" against an IP39 that draws only the successes and so drew
 * neither state: a control in flight was `disabled` and nothing else, and a
 * press that did not land changed nothing and said nothing.
 *
 * `busy` is the row whose request is out AND which control sent it, because
 * only the pressed control swaps its label; every control on that row is
 * still inert until the answer lands.
 *
 * WHO MAY WRITE. Every invitation call is gated on lecturers.manage
 * (LecturerInvitationController::store, ::resend, ::revoke), and that
 * controller's own comment left the refusal line to the portal to compose.
 * Bundle 67 ruling 42 (README:1560-1561) closes the gap and rules the shape:
 * the disabled button carries the permission banner rule. Q10 (README:1032-
 * 1033) drew the same state in words — "control visible, disabled, 'Missing
 * permission: lecturers.manage'" — and the banner rule (README:268) makes it
 * PERSISTENT while the permission is missing, never a toast.
 *
 * So `canInvite` is required rather than defaulted: a caller that forgets it
 * fails to compile instead of silently offering four controls the API
 * refuses. The table itself still reads — the permission gates the writes,
 * not the list — which is why the banner sits under the header beside the
 * control it explains rather than in place of the rows.
 *
 * The two disabled reasons are kept apart. In flight is `disabled` and a
 * swapped label (above), and it clears itself when the answer lands. Not
 * permitted is the portal's shipped refusal tone for a control that cannot
 * act (MarkingQueue.tsx:283-291, :315-325) — toned-off fill, txt4, default
 * cursor — because it is not a state that clears on its own.
 */

const GRID = "minmax(0,1.5fr) minmax(0,1.2fr) minmax(0,1.2fr) 110px 100px 120px"

/**
 * The permission all three invitation calls require.
 *
 * Held here as Results.tsx:53 holds its own, and named in the banner, because
 * the banner's whole job is to give the reader the string they must ask for.
 */
const LECTURERS_MANAGE = "lecturers.manage"

/** The drawn control chrome, shared by all three (IP39:621-626). */
const CONTROL = {
  fontSize: 11,
  borderRadius: 7,
  padding: "4px 10px",
  cursor: "pointer",
  background: "none",
  fontFamily: "inherit",
} as const

export function TeachingStaff({
  lecturers,
  canInvite,
  onInvite,
  onResend,
  onRevoke,
  onInviteAgain,
  busy = null,
  failedRow = null,
  loading = false,
}: {
  lecturers: StaffRow[]
  /**
   * Whether this account holds lecturers.manage — ruling 42. Required, not
   * defaulted: the safe value is the one the caller read off /auth/me, and a
   * default would pick one of them for a caller who never looked.
   */
  canInvite: boolean
  onInvite: () => void
  /** IP39:621 — an INVITED or EXPIRED row's Resend. */
  onResend: (row: StaffRow) => void
  /** IP39:622 — the same row's Revoke. */
  onRevoke: (row: StaffRow) => void
  /** IP39:626 — a REVOKED row's "Invite again". */
  onInviteAgain: (row: StaffRow) => void
  /**
   * The row with a request in flight and the control that sent it (ruling
   * 42). That control swaps its label; every control on the row is disabled.
   */
  busy?: { id: number; control: InvitationControl } | null
  /**
   * The row whose last press did not land, and the sentence it came back
   * with — ruling 42's inline neg line. Cleared by the next press.
   */
  failedRow?: { id: number; line: string } | null
  /** True while the list request is in flight — see useDelayed. */
  loading?: boolean
}) {
  const slowLoad = useDelayed(loading)

  const [query, setQuery] = useState("")

  const q = query.trim().toLowerCase()
  const shown = lecturers.filter(
    (l) =>
      q === "" || `${l.name} ${l.dept} ${l.email}`.toLowerCase().includes(q)
  )

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Teaching staff</div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            Accounts your institution controls · lecturers see only their own
            courses and students
          </div>
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, department…"
            style={{
              width: 230,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              fontSize: 12.5,
              color: "var(--txt)",
              fontFamily: "inherit",
            }}
          />
          {/* Ruling 42: the button STAYS and goes disabled. Hiding it would
              leave an admin nothing to ask for — the opposite of what naming
              the permission below is for. */}
          <button
            type="button"
            disabled={!canInvite}
            onClick={onInvite}
            style={{
              background: canInvite ? "var(--accent)" : "var(--line-strong)",
              color: canInvite ? "#fff" : "var(--txt4)",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 16px",
              borderRadius: 10,
              cursor: canInvite ? "pointer" : "default",
              whiteSpace: "nowrap",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            Invite lecturer
          </button>
        </div>
      </div>

      {/* The banner rule (README:268), in the portal's own shipped treatment
          for naming a permission (Results.tsx:215-218, reused again at
          FeeSchedule.tsx:221-227) rather than the console's
          MissingPermissionBanner: that one's mono class is `qhub-mono` from
          platform-tokens.css, which this page does not load, so the token
          would render in the body face here — and its second sentence and
          dismiss are the console's, not a sentence ruling 42 drew.

          Named ONCE for the card, not once per control: four disabled
          controls all want the same string, and repeating it per row would
          read as four different refusals. */}
      {!canInvite && (
        <div
          style={{
            padding: "22px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          Missing permission:{" "}
          <span className="portal-mono" style={{ fontSize: 12 }}>
            {LECTURERS_MANAGE}
          </span>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: GRID,
          columnGap: 14,
          padding: "8px 4px",
          borderBottom: "1px solid var(--line-strong)",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
          fontWeight: 600,
        }}
      >
        <div>NAME</div>
        <div>DEPARTMENT</div>
        <div>TEACHING</div>
        <div>STUDENTS</div>
        <div>STATUS</div>
        <div>LAST ACTIVE</div>
      </div>

      {slowLoad && (
        <div
          style={{
            padding: "26px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          Loading…
        </div>
      )}

      {!loading && shown.length === 0 && (
        <div
          style={{
            padding: "26px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          {q === ""
            ? "No teaching staff yet — invite a lecturer to begin."
            : "No staff match your search."}
        </div>
      )}

      {shown.map((l) => {
        const tone = statusTone(l.status)
        const cell = lastCell(l.status)
        // The control on this row with a request out, if it is this row's.
        const pending = busy?.id === l.id ? busy.control : null
        // The sentence this row's last press came back with, if it failed.
        const failed = failedRow?.id === l.id ? failedRow.line : null

        return (
          // The rule sits under the row AND its failure line, so the two read
          // as one row rather than as a row and a loose sentence.
          <div key={l.id} style={{ borderBottom: "1px solid var(--line)" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                columnGap: 14,
                alignItems: "center",
                padding: "12px 4px",
                fontSize: 13,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  minWidth: 0,
                }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 999,
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 10.5,
                    fontWeight: 600,
                    flex: "0 0 28px",
                  }}
                >
                  {initialsOf(l.name)}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 500,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {l.name}
                  </div>
                  <div
                    className="portal-mono"
                    style={{ fontSize: 10.5, color: "var(--txt4)" }}
                  >
                    {l.email}
                  </div>
                </div>
              </div>

              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    color: "var(--txt2)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {l.dept}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--txt4)",
                    marginTop: 2,
                  }}
                >
                  {l.faculty ??
                    FACULTY[l.dept] ??
                    `Faculty of ${l.dept.split(" ")[0]}`}
                </div>
              </div>

              <div
                className="portal-mono"
                style={{
                  fontSize: 11,
                  color: "var(--txt3)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {l.codes.length > 0 ? l.codes.join(" · ") : "—"}
              </div>

              <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {l.students > 0 ? l.students.toLocaleString() : "—"}
              </div>

              <div>
                <span
                  className="portal-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "3px 9px",
                    borderRadius: 999,
                    color: tone.color,
                    background: tone.background,
                  }}
                >
                  {l.status}
                </span>
              </div>

              <div>
                {cell === "last" && (
                  <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                    {l.last}
                  </div>
                )}

                {/* All three call the same two endpoints as the header's
                    control and hit the same permission, so they follow the
                    same gate. In flight swaps the pressed control's label
                    (ruling 42) and disables the whole row; only the
                    permission tones a control off. */}
                {cell === "invitation" && (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      disabled={pending !== null || !canInvite}
                      onClick={() => onResend(l)}
                      style={{
                        ...CONTROL,
                        cursor: canInvite ? "pointer" : "default",
                        fontWeight: 500,
                        color: canInvite ? "var(--accent)" : "var(--txt4)",
                        border: canInvite
                          ? "1px solid var(--accent-brd)"
                          : "1px solid var(--line-strong)",
                      }}
                    >
                      {invitationControlLabel(RESEND, pending === RESEND)}
                    </button>
                    <button
                      type="button"
                      disabled={pending !== null || !canInvite}
                      onClick={() => onRevoke(l)}
                      style={{
                        ...CONTROL,
                        cursor: canInvite ? "pointer" : "default",
                        color: canInvite ? "var(--txt3)" : "var(--txt4)",
                        border: "1px solid var(--line-strong)",
                      }}
                    >
                      {invitationControlLabel(REVOKE, pending === REVOKE)}
                    </button>
                  </div>
                )}

                {cell === "reinvite" && (
                  <button
                    type="button"
                    disabled={pending !== null || !canInvite}
                    onClick={() => onInviteAgain(l)}
                    style={{
                      ...CONTROL,
                      cursor: canInvite ? "pointer" : "default",
                      display: "inline-block",
                      fontWeight: 500,
                      color: canInvite ? "var(--accent)" : "var(--txt4)",
                      border: canInvite
                        ? "1px solid var(--accent-brd)"
                        : "1px solid var(--line-strong)",
                    }}
                  >
                    {invitationControlLabel(
                      INVITE_AGAIN,
                      pending === INVITE_AGAIN
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Ruling 42's failure: under the row and spanning it, in the
                words the refusal came with, in the chrome this portal ships
                its failed lines in (PortalForgotPassword.tsx:250-260). */}
            {failed !== null && (
              <div
                style={{
                  padding: "0 4px 12px",
                  fontSize: 12,
                  color: "var(--neg)",
                  lineHeight: 1.55,
                }}
              >
                {failed}
              </div>
            )}
          </div>
        )
      })}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
        Removing a lecturer keeps their courses and media — ownership transfers
        to the department, nothing students rely on disappears.
      </div>
    </div>
  )
}
