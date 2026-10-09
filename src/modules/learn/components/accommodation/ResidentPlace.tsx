"use client"

import {
  conditionItems,
  conditionSubmitLabel,
  type ResidentHeader,
  type RoommateRow,
} from "@/modules/learn/data/accommodation"
import {
  AccCard,
  PrimaryButton,
  StatusPill,
} from "@/modules/learn/components/accommodation/controls"

/**
 * The resident's own place, and the room condition they were asked to confirm —
 * the left column of the drawn resident surface (SA:1410-1430).
 */

/**
 * Card one: the pill, the hall, the room, and who else is in it.
 *
 * EVERY LINE IS DROPPED RATHER THAN HALF-DRAWN. `residentHeader` returns null
 * for a line whose parts the API did not all send, because "Room A104 · Bed "
 * is a worse thing to show a resident than one fewer line.
 */
export function ResidentCard({
  header,
  roommates,
}: {
  header: ResidentHeader
  roommates: RoommateRow[]
}) {
  return (
    <AccCard>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <StatusPill
          text={header.pill}
          color="var(--accent)"
          bg="var(--good-bg)"
        />
        {header.since === null ? null : (
          <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            {header.since}
          </span>
        )}
      </div>

      {header.hall === null ? null : (
        <div
          style={{
            fontSize: 22,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            marginTop: 12,
          }}
        >
          {header.hall}
        </div>
      )}

      {header.place === null ? null : (
        <div style={{ fontSize: 14, marginTop: 4 }}>
          {header.key === null || header.key === ""
            ? header.place
            : `${header.place} · key ${header.key}`}
        </div>
      )}

      {header.meta === null ? null : (
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
          {header.meta}
        </div>
      )}

      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 16 }}>
        Roommates
      </div>

      {roommates.map((mate) => (
        <div
          key={mate.bedLabel}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 0",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <span
            style={{
              fontFamily: "'Geist Mono', monospace",
              fontSize: 11,
              color: "var(--txt4)",
              width: 44,
            }}
          >
            {mate.bedLabel}
          </span>
          {/*
            A hall-register occupant has no name in this API at all, so none is
            drawn. The bed letter is true and the row stands; what the drawn row
            should say in that case is an open question in the slice report, and
            an invented placeholder would answer it silently.
          */}
          {mate.name === null ? null : (
            <div style={{ fontSize: 12.5 }}>
              {mate.name}{" "}
              <span style={{ color: "var(--txt4)", fontSize: 11 }}>
                {mate.sub}
              </span>
            </div>
          )}
        </div>
      ))}
    </AccCard>
  )
}

/**
 * Card two: the condition form, drawn only while the condition is pending.
 *
 * THE 48 HOURS ARE A PROMISE AND NOT A DEADLINE — the API says so in as many
 * words and serves the window without enforcing it, so this card is drawn for
 * as long as the state is pending and never withdrawn on the clock. A resident
 * whose exemption window had quietly closed would be billed at check-out for
 * damage they reported on arrival.
 */
export function RoomConditionCard({
  itemsOffered,
  marked,
  saving,
  onToggle,
  onSubmit,
}: {
  /** The hall office's own list — the names the exemption matches on. */
  itemsOffered: string[]
  marked: Record<string, boolean>
  saving: boolean
  onToggle: (item: string) => void
  onSubmit: () => void
}) {
  const items = conditionItems(itemsOffered, marked)

  return (
    <AccCard border="1px solid var(--warn)">
      <div style={{ fontSize: 15, fontWeight: 600 }}>
        Confirm your room&apos;s condition
      </div>
      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
        Within 48 hours of check-in. Anything you mark here is on record — you
        won&apos;t be charged for it when you leave.
      </div>

      {items.map((item) => (
        <div
          key={item.label}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "9px 0",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <div style={{ fontSize: 13, flex: 1 }}>{item.label}</div>
          <button
            type="button"
            aria-pressed={item.state === "Has a problem"}
            onClick={() => onToggle(item.label)}
            style={{
              border: 0,
              font: "inherit",
              fontSize: 11.5,
              fontWeight: 500,
              color: item.color,
              background: item.bg,
              padding: "5px 11px",
              borderRadius: 8,
              cursor: "pointer",
            }}
          >
            {item.state}
          </button>
        </div>
      ))}

      <div style={{ display: "flex", marginTop: 14 }}>
        <PrimaryButton
          label={conditionSubmitLabel(marked)}
          enabled={!saving}
          onClick={onSubmit}
        />
      </div>
    </AccCard>
  )
}

/**
 * Card three: the line the condition leaves behind, once it is on record
 * (SA:1429).
 *
 * Its own card at 14px/22px padding, which is the canvas's second `padding`
 * declaration overriding the first on that block.
 */
export function ConditionRecordedCard({ line }: { line: string }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "14px 22px",
        fontSize: 12.5,
        color: "var(--txt2)",
      }}
    >
      {line}
    </div>
  )
}
