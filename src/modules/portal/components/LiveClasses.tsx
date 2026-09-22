"use client"

import {
  enterRoom,
  HostRefusalPanel,
  showHostRefusal,
} from "@/modules/portal/components/HostRefusalPanel"

import { NO_REGISTER, UNMEASURED } from "@/modules/portal/data/live"

import type { LiveClass } from "@/modules/portal/seed"

/**
 * A lecturer's live classes, lifted from the bundle 25 canvas.
 *
 * Both notes on this screen are about where attendance comes from: the room's
 * own register, present after ten minutes in the room. The footer used to say
 * it fed the gradebook's attendance component and was never edited by hand.
 * No such component exists, so Design struck the claim (bundle 56); the
 * footer now says a lecturer may correct attendance and that it is logged.
 */

const GRID = "90px minmax(0,1.8fr) 150px 70px 110px 170px"

const STATUS: Record<LiveClass["status"], [string, string]> = {
  SCHEDULED: ["var(--accent)", "var(--accent-soft)"],
  LIVE: ["var(--neg)", "var(--neg-bg)"],
  ENDED: ["var(--txt3)", "var(--panel)"],
}

/**
 * Why the enter path answers rather than throwing.
 *
 * The room either opens or it does not, and when it does not the lecturer is
 * owed the server's own reason next to the row they clicked — the status
 * picks which drawn panel says it.
 */
export type HostEnterRefusal = { status: number | null; message: string }

export function LiveClasses({
  classes,
  onSchedule,
  onEnter,
  onOpenRegister,
  onRaiseTicket,
}: {
  classes: LiveClass[]
  onSchedule: () => void
  /**
   * Take the host into the room on this row (B1) — by POSITION in `classes`,
   * because a row carries no session id and the caller built both from the
   * same list in the same render.
   *
   * Entering IS the host arriving (D7a): it flips the class LIVE and opens
   * the attendance window, which is why it is an accent control and not a
   * quiet link. Resolves with the refusal when the room would not open, and
   * null when the host is in it.
   */
  onEnter?: (index: number) => Promise<HostEnterRefusal | null>
  /**
   * Open the register of the class on this row (Q20) — by POSITION, for the
   * same reason `onEnter` is: a row carries no session id.
   *
   * Only ENDED rows have one. The register is the host's, and a surface that
   * cannot open it draws no link rather than a door onto a 403.
   */
  onOpenRegister?: (index: number) => void
  /**
   * The way to Support, for the refusal that is not about this class at all
   * (IP:2816): live classes with no SDK keys behind them are an operator's
   * ticket, and the panel's "Raise a ticket" is that ticket's door. A
   * surface that cannot open Support draws no such door.
   */
  onRaiseTicket?: () => void
}) {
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
          <div style={{ fontSize: 15, fontWeight: 600 }}>Live classes</div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            Classes run inside Qverse · attendance comes from the room&apos;s
            own register — present after 10 minutes in the room
          </div>
        </div>
        <button
          type="button"
          onClick={onSchedule}
          style={{
            marginLeft: "auto",
            background: "var(--accent)",
            color: "#fff",
            fontSize: 12.5,
            fontWeight: 500,
            padding: "9px 16px",
            borderRadius: 10,
            cursor: "pointer",
            border: "none",
            fontFamily: "inherit",
            whiteSpace: "nowrap",
          }}
        >
          Schedule live class
        </button>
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
        <div>COURSE</div>
        <div>TITLE</div>
        <div>WHEN</div>
        <div>LENGTH</div>
        <div>STATUS</div>
        <div>ATTENDANCE</div>
      </div>

      {classes.map((l, i) => {
        const [sTone, sBg] = STATUS[l.status]
        // Three bands rather than a single accent: 75 and up reads as fine,
        // the sixties as worth a look, below that as a problem.
        const tone =
          l.att === null
            ? "var(--txt4)"
            : l.att >= 75
              ? "var(--accent)"
              : l.att >= 60
                ? "var(--series2)"
                : "var(--neg)"

        return (
          <div
            key={`${l.title}-${i}`}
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
              className="portal-mono"
              style={{ fontSize: 11.5, fontWeight: 500 }}
            >
              {l.course}
            </div>
            <div
              style={{
                fontWeight: 500,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {l.title}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>{l.when}</div>
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>{l.dur}</div>
            <div>
              <span
                className="portal-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".07em",
                  padding: "3px 9px",
                  borderRadius: 999,
                  color: sTone,
                  background: sBg,
                }}
              >
                {l.status}
              </span>
            </div>

            <div>
              {/* A class that has not happened has no attendance — the cell
                  stays empty rather than showing a 0% nobody earned. One that
                  HAS happened always has a cell: the figure when its register
                  counted somebody, and otherwise the em dash with the reason
                  in words. A class swept with no evidence wrote no register at
                  all, and that is not a room full of absentees. */}
              {(l.att !== null || l.status === "ENDED") && (
                <>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 8,
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ fontWeight: 600, color: tone }}>
                      {l.att === null ? UNMEASURED : `${l.att}%`}
                    </span>
                    <span style={{ fontSize: 11, color: "var(--txt4)" }}>
                      {l.att === null ? NO_REGISTER : l.present}
                    </span>
                    {/* The way into the register the room took (IP:764). A
                        surface with no way to open it draws no link — an
                        admin reading this table is not the class's host, and
                        the server refuses them. It is offered on every ENDED
                        row, measured or not: a register whose every row is
                        EXCUSED has no percentage AND every one of its rows is
                        still correctable. */}
                    {onOpenRegister !== undefined && l.status === "ENDED" && (
                      <button
                        type="button"
                        onClick={() => onOpenRegister(i)}
                        style={{
                          marginLeft: "auto",
                          fontSize: 11,
                          color: "var(--accent)",
                          cursor: "pointer",
                          whiteSpace: "nowrap",
                          background: "none",
                          border: "none",
                          padding: 0,
                          fontFamily: "inherit",
                        }}
                      >
                        Open register
                      </button>
                    )}
                  </div>
                  {/* No bar without a percentage to fill it with. */}
                  {l.att !== null && (
                    <div
                      style={{
                        height: 4,
                        borderRadius: 999,
                        background: "var(--panel)",
                        marginTop: 4,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${l.att}%`,
                          background: tone,
                        }}
                      />
                    </div>
                  )}
                </>
              )}

              {/* B1, the host's way in. A class that has ended cannot be
                  entered, and there is no End beside this one: End lives only
                  inside the room until provider credentials land (Q17), so
                  the row offers nothing that would disconnect nobody. */}
              {onEnter !== undefined &&
                (l.status === "SCHEDULED" || l.status === "LIVE") && (
                  <div style={{ display: "flex", gap: 7 }}>
                    <button
                      type="button"
                      onClick={() => void enterRoom(onEnter, i)}
                      style={{
                        background: "var(--accent)",
                        color: "#fff",
                        fontSize: 11.5,
                        fontWeight: 500,
                        padding: "6px 13px",
                        borderRadius: 8,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        border: "none",
                        fontFamily: "inherit",
                      }}
                    >
                      Enter room
                    </button>
                  </div>
                )}
            </div>
          </div>
        )
      })}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
        Attendance is recorded from the room itself and can be corrected by the
        lecturer — corrections are logged.
      </div>

      {/* The co-teacher's refusal, which nothing on this table can reach:
          mine() hands a lecturer only their own classes, so a colleague's
          row is never here to click. The chip stands in for that path until
          co-teacher visibility exists (README 1227-1228) — it is the drawn
          403's only door, so it is lifted (IP:782, IP:785). The 503 and 409
          chips are not: both statuses arrive from a real Enter room click
          today, and a chip that raises a refusal nothing refused would be a
          lie about a lecturer's own class. */}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button
          type="button"
          onClick={() => showHostRefusal({ status: 403, message: "" })}
          style={{
            fontSize: 10.5,
            color: "var(--txt4)",
            background: "var(--panel)",
            padding: "4px 10px",
            borderRadius: 999,
            cursor: "pointer",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          enter · not the host
        </button>
      </div>

      {/* Q19: why a click on Enter room did not end in a room. Drawn at the
          foot of the table because that is where the click was, and it
          survives no longer than the next attempt (IP:787-798). */}
      <HostRefusalPanel onSchedule={onSchedule} onRaiseTicket={onRaiseTicket} />
    </div>
  )
}
