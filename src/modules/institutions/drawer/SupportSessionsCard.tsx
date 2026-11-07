"use client"

import {
  supportDuration,
  supportDurationColor,
  supportWhen,
  supportWho,
  type SupportSessionRow,
} from "./support-sessions"

/**
 * Support access — the Audit tab's second card (MI:3791-3808).
 *
 * ===================================================================
 * THE CANVAS DRAWS TWO SUPPORT CARDS AND ONLY ONE OF THEM SHIPS
 * ===================================================================
 * This card was lifted from the wrong one. MI:3769-3790 draws "Support
 * sessions" — a four-column grid with WHO / REASON GIVEN / WHEN / DURATION
 * heads — and MI:3791-3808 draws "Support access", a plain row list with no
 * heads at all. They are not two renderings of one card: they read different
 * lists (`ssHist` and `supHist`).
 *
 * `ssBlockOn: false` — hardcoded, at MI:8978. The grid card is never drawn.
 * What a console operator actually sees is this one, and the previous lift
 * reproduced the withheld card faithfully, heads and all, down to citing
 * `MI:3768-3790` in its own docblock.
 *
 * ===================================================================
 * WHAT THE LIVE CARD DRAWS DIFFERENTLY
 * ===================================================================
 *   - "Support access", at 14.5px rather than the grid card's 14px.
 *   - A different promise. The withheld card says "QHub staff inside this
 *     institution's portal — always visible to the tenant"; this one says
 *     "every session QHub staff opened into this tenant — theirs to see
 *     too". Same undertaking, and the lift has no licence to pick.
 *   - NO HEAD ROW. Four unlabelled values, read by shape.
 *   - A flex row, not a grid: the reason takes the slack and ellipses, the
 *     duration is right-aligned in a fixed 120px column, and the live dot
 *     sits AFTER the duration rather than before the name.
 *   - `border-bottom` under every row, where the grid card has `border-top`.
 *     On the last row that is a rule under the card's final line, which the
 *     drawing has and the grid card does not.
 *
 * THE REASON IS QUOTED, and the quotes are the canvas's: `"{{ s.why }}"`.
 * They are what makes an operator's own words read as a quotation rather
 * than as a field this console wrote.
 */
export function SupportSessionsCard({
  sessions,
}: {
  sessions: SupportSessionRow[]
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 22px",
        marginBottom: 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--txt)" }}>
          Support access
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          every session QHub staff opened into this tenant — theirs to see too
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
        {sessions.map((s) => (
          <div
            key={s.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 0",
              borderBottom: "1px solid var(--line2)",
              fontSize: 12.5,
            }}
          >
            <div
              style={{
                fontWeight: 500,
                width: 110,
                flex: "0 0 110px",
                color: "var(--txt)",
              }}
            >
              {supportWho(s)}
            </div>

            <div
              style={{
                color: "var(--txt3)",
                minWidth: 0,
                flex: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
              title={s.reason}
            >
              &quot;{s.reason}&quot;
            </div>

            <div style={{ color: "var(--txt4)", whiteSpace: "nowrap" }}>
              {supportWhen(s)}
            </div>

            <div
              className="qhub-mono"
              style={{
                fontSize: 11,
                color: supportDurationColor(s),
                whiteSpace: "nowrap",
                width: 120,
                textAlign: "right",
              }}
            >
              {supportDuration(s)}
            </div>

            {/*
              AFTER the duration, which is where this card puts it — the
              withheld grid card puts the same dot before the name. `flex:
              0 0 7px` rather than `0 0 auto`, so the row reserves its width
              whether or not a session is live and the four values above it
              do not shift when one starts.
            */}
            {s.live && (
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  background: "var(--neg)",
                  flex: "0 0 7px",
                }}
                title="Live now"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
