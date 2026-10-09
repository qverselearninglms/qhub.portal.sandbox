"use client"

import {
  REPAIRS_EMPTY,
  type RepairRow,
  type RequestRow,
} from "@/modules/learn/data/accommodation"
import {
  AccCard,
  OutlineButton,
  StatusPill,
} from "@/modules/learn/components/accommodation/controls"

/**
 * The right column of the drawn resident surface (SA:1431-1445): the repairs
 * this resident has reported, and the two requests they can make of the hall
 * office.
 */

/**
 * "Repairs", with the office's answer and the resident's two replies to it.
 *
 * "It's fixed" and "Still broken — reopen" are drawn only on a RESOLVED row,
 * and the condition for them is the server's own `canConfirm` / `canReopen`
 * rather than a status compared here: the API derives them precisely so no
 * drawn button is offered for a state that would refuse it.
 */
export function RepairsCard({
  rows,
  onReport,
  onConfirm,
  onReopen,
}: {
  rows: RepairRow[]
  onReport: () => void
  onConfirm: (id: number) => void
  onReopen: (id: number) => void
}) {
  return (
    <AccCard>
      <div style={{ display: "flex", alignItems: "center" }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Repairs</div>
        <div style={{ marginLeft: "auto" }}>
          <OutlineButton label="Report a repair" onClick={onReport} />
        </div>
      </div>

      {rows.length === 0 ? (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt4)",
            padding: "12px 0 2px",
          }}
        >
          {REPAIRS_EMPTY}
        </div>
      ) : null}

      {rows.map((row) => (
        <div
          key={row.id}
          style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11,
                color: "var(--txt3)",
              }}
            >
              {row.reference}
            </span>
            <span style={{ fontSize: 12, color: "var(--txt3)" }}>
              {row.category}
            </span>
            {row.badge === null ? null : (
              <span style={{ marginLeft: "auto" }}>
                <StatusPill
                  text={row.badge.text}
                  color={row.badge.color}
                  bg={row.badge.bg}
                />
              </span>
            )}
          </div>

          <div style={{ fontSize: 13, marginTop: 5, lineHeight: 1.45 }}>
            {row.description}
          </div>

          <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 3 }}>
            {row.when === null ? row.staff : `${row.when} · ${row.staff}`}
          </div>

          {row.fix === null ? null : (
            <div style={{ fontSize: 12, color: "var(--txt2)", marginTop: 4 }}>
              {row.fix}
            </div>
          )}

          {row.canConfirm || row.canReopen ? (
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              {row.canConfirm ? (
                <button
                  type="button"
                  onClick={() => onConfirm(row.id)}
                  style={{
                    border: 0,
                    font: "inherit",
                    fontSize: 12,
                    fontWeight: 500,
                    color: "#fff",
                    background: "var(--accent)",
                    borderRadius: 9,
                    padding: "7px 13px",
                    cursor: "pointer",
                  }}
                >
                  It&apos;s fixed
                </button>
              ) : null}

              {row.canReopen ? (
                <button
                  type="button"
                  onClick={() => onReopen(row.id)}
                  style={{
                    border: 0,
                    font: "inherit",
                    fontSize: 12,
                    color: "var(--txt2)",
                    background: "transparent",
                    borderStyle: "solid",
                    borderWidth: 1,
                    borderColor: "var(--line-strong)",
                    borderRadius: 9,
                    padding: "7px 13px",
                    cursor: "pointer",
                  }}
                >
                  Still broken — reopen
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
    </AccCard>
  )
}

/**
 * "Requests" — ask to move, or ask to leave early.
 *
 * ONE AT A TIME, and the gate is the server's `meta.hasPendingRequest`. Both
 * buttons dim to `var(--txt4)` and go inert while one is waiting, which is
 * exactly what the canvas does (`acReqBtnC`, and `acChange`/`acCheckout` both
 * return early) — a disabled button plus the line that says why, rather than a
 * button that answers 409.
 */
export function ResidentRequestsCard({
  rows,
  blockLine,
  blocked,
  onRoomChange,
  onCheckOut,
}: {
  rows: RequestRow[]
  /** "You have a request waiting — one at a time.", or "". */
  blockLine: string
  blocked: boolean
  onRoomChange: () => void
  onCheckOut: () => void
}) {
  const button = {
    border: 0,
    font: "inherit",
    fontSize: 12.5,
    color: blocked ? "var(--txt4)" : "var(--txt)",
    background: "transparent",
    borderStyle: "solid" as const,
    borderWidth: 1,
    borderColor: "var(--line-strong)",
    borderRadius: 10,
    padding: "9px 14px",
    cursor: blocked ? "default" : "pointer",
  }

  return (
    <AccCard>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Requests</div>

      <div
        style={{
          display: "flex",
          gap: 8,
          marginTop: 12,
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          disabled={blocked}
          onClick={onRoomChange}
          style={button}
        >
          Ask for a room change
        </button>
        <button
          type="button"
          disabled={blocked}
          onClick={onCheckOut}
          style={button}
        >
          Check out early
        </button>
      </div>

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
        {blockLine}
      </div>

      {rows.map((row) => (
        <div
          key={row.id}
          style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}
        >
          <div style={{ display: "flex", gap: 8, fontSize: 12.5 }}>
            <span style={{ fontWeight: 500 }}>{row.kind}</span>
            <span
              style={{
                marginLeft: "auto",
                fontFamily: "'Geist Mono', monospace",
                fontSize: 10,
                color: row.color,
              }}
            >
              {row.status}
            </span>
          </div>
          <div style={{ fontSize: 12, color: "var(--txt2)", marginTop: 3 }}>
            {row.text}
          </div>
          <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}>
            {row.note}
          </div>
        </div>
      ))}
    </AccCard>
  )
}
