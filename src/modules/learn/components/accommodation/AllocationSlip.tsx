"use client"

import {
  ROOM_CARD_SUB,
  ROOM_CARD_TITLE,
  SLIP_BRING,
  SLIP_BRING_LABEL,
  SLIP_DOWNLOAD_LABEL,
  SLIP_PILL,
  SLIP_SURRENDER_LABEL,
  type RoomGridRow,
  type SlipCard,
} from "@/modules/learn/data/accommodationSlip"
import {
  AccCard,
  StatusPill,
} from "@/modules/learn/components/accommodation/controls"
import {
  DangerTextButton,
  RefusedOutlineButton,
} from "@/modules/learn/components/accommodation/trackerControls"

/**
 * The allocation slip and the room grid beside it (SA:1387-1407) — the state a
 * student is in once the hostel fee is paid and before the hall office has a
 * key in their hand.
 *
 * TWO CARDS IN ONE COMPONENT, because the canvas draws them as one `acPaidOn`
 * block in a 1.3fr/1fr grid and neither is drawn without the other.
 */
export function AllocationSlip({
  card,
  rows,
  onGiveUpBed,
}: {
  card: SlipCard
  rows: RoomGridRow[]
  /**
   * NO `onDownload`. The download is refused — its document needs two identity
   * fields no `/me` read serves — and a refused control has nothing to hand a
   * handler to, so the integration pass is not asked for one it cannot write.
   * The prop arrives with the field, not before it.
   */
  onGiveUpBed: () => void
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)",
        gap: 16,
        alignItems: "start",
      }}
    >
      <AccCard>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <StatusPill
            text={SLIP_PILL}
            color="var(--accent)"
            bg="var(--good-bg)"
          />
          {card.ref === null ? null : (
            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11,
                color: "var(--txt4)",
              }}
            >
              {card.ref}
            </span>
          )}
        </div>

        {card.hall === null ? null : (
          <div
            style={{
              fontSize: 24,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              marginTop: 12,
            }}
          >
            {card.hall}
          </div>
        )}

        {card.place === null ? null : (
          <div style={{ fontSize: 14, marginTop: 4 }}>{card.place}</div>
        )}

        {card.meta === null ? null : (
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            {card.meta}
          </div>
        )}

        {card.checkIn === null ? null : (
          <div
            style={{
              background: "var(--accent-soft)",
              borderRadius: 12,
              padding: "12px 14px",
              marginTop: 16,
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            {card.checkIn}
          </div>
        )}

        <div style={{ fontSize: 12, fontWeight: 600, marginTop: 16 }}>
          {SLIP_BRING_LABEL}
        </div>

        {SLIP_BRING.map((line) => (
          <div
            key={line}
            style={{ fontSize: 12.5, color: "var(--txt2)", padding: "5px 0" }}
          >
            · {line}
          </div>
        ))}

        <div
          style={{
            display: "flex",
            gap: 10,
            marginTop: 16,
            flexWrap: "wrap",
          }}
        >
          {/*
            "Download allocation slip" IS DRAWN AND REFUSED. The blob it builds
            opens with an identity block — the student's NAME, matric, level and
            programme — and only two of the four are reachable: `student.matric`
            and `student.level`, off `GET /me/cycle`. The name and the programme
            are not served by any `/me` read, and that read answers the APPLICANT
            cycle while the slip is the APPLICATION's, so composing the document
            across both would date a slip to the wrong session. A slip with two
            of four identity lines is not a slip, so the control keeps its place
            and refuses the press. The signature that closes it is in the report.
          */}
          <RefusedOutlineButton label={SLIP_DOWNLOAD_LABEL} />

          {card.surrenderOn ? (
            <DangerTextButton
              label={SLIP_SURRENDER_LABEL}
              onClick={onGiveUpBed}
            />
          ) : null}
        </div>

        {card.refundLine === null ? null : (
          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
            {card.refundLine}
          </div>
        )}
      </AccCard>

      <AccCard>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{ROOM_CARD_TITLE}</div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
          {ROOM_CARD_SUB}
        </div>

        {rows.map((row) => (
          <div
            key={row.bedLabel}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 0",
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
              {row.bedLabel}
            </span>

            {/*
              Two rows carry no name, and neither is given one: an imported
              hall-register occupant, whose name the API does not hold at all,
              and a blocked bed, which the canvas draws no copy for. The bed
              letter is true in both cases, so the row stands. Both are accepted
              known gaps.
            */}
            {row.name === null ? null : (
              <div>
                <div style={{ fontSize: 13 }}>{row.name}</div>
                <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                  {row.sub}
                </div>
              </div>
            )}
          </div>
        ))}
      </AccCard>
    </div>
  )
}
