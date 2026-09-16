"use client"

import { useState } from "react"

import { useDelayed } from "@/modules/portal/useDelayed"

import { FACULTY, initialsOf } from "@/modules/portal/seed"
import {
  INVITE_AGAIN,
  lastCell,
  RESEND,
  REVOKE,
  statusTone,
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
 * IN FLIGHT AND FAILED ARE UNDRAWN. Bundle 60 REVOKED rules them as
 * "toast-free inline states, drawn with the rows" and IP39 draws neither, so
 * a control in flight is `disabled` and nothing else: no spinner, no changed
 * label, no dimming, no invented refusal line. `busyId` is the row whose
 * request is out; every control on it is inert until the answer lands.
 */

const GRID = "minmax(0,1.5fr) minmax(0,1.2fr) minmax(0,1.2fr) 110px 100px 120px"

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
  onInvite,
  onResend,
  onRevoke,
  onInviteAgain,
  busyId = null,
  loading = false,
}: {
  lecturers: StaffRow[]
  onInvite: () => void
  /** IP39:621 — an INVITED or EXPIRED row's Resend. */
  onResend: (row: StaffRow) => void
  /** IP39:622 — the same row's Revoke. */
  onRevoke: (row: StaffRow) => void
  /** IP39:626 — a REVOKED row's "Invite again". */
  onInviteAgain: (row: StaffRow) => void
  /** The row with a request in flight; its controls are disabled. */
  busyId?: number | null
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
              outline: "none",
            }}
          />
          <button
            type="button"
            onClick={onInvite}
            style={{
              background: "var(--accent)",
              color: "#fff",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 16px",
              borderRadius: 10,
              cursor: "pointer",
              whiteSpace: "nowrap",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            Invite lecturer
          </button>
        </div>
      </div>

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
        const busy = busyId === l.id

        return (
          <div
            key={l.id}
            style={{
              display: "grid",
              gridTemplateColumns: GRID,
              columnGap: 14,
              alignItems: "center",
              padding: "12px 4px",
              fontSize: 13,
              borderBottom: "1px solid var(--line)",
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

              {cell === "invitation" && (
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onResend(l)}
                    style={{
                      ...CONTROL,
                      fontWeight: 500,
                      color: "var(--accent)",
                      border: "1px solid var(--accent-brd)",
                    }}
                  >
                    {RESEND}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRevoke(l)}
                    style={{
                      ...CONTROL,
                      color: "var(--txt3)",
                      border: "1px solid var(--line-strong)",
                    }}
                  >
                    {REVOKE}
                  </button>
                </div>
              )}

              {cell === "reinvite" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onInviteAgain(l)}
                  style={{
                    ...CONTROL,
                    display: "inline-block",
                    fontWeight: 500,
                    color: "var(--accent)",
                    border: "1px solid var(--accent-brd)",
                  }}
                >
                  {INVITE_AGAIN}
                </button>
              )}
            </div>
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
