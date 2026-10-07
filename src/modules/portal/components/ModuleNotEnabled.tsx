"use client"

import type { PortalModuleNotice } from "@/modules/portal/data/moduleGate"

/**
 * What the admin shell draws where a module the institution does not have
 * would be — lifted from `Institution Portal.dc.html:1501-1506` (Accommodation)
 * and `:1961` (Instalments), which draw the same card.
 *
 * START_HERE §5 step 1: a disabled module's route answers with this state, not
 * a 404. The words are the canvas's and come in through `notice`; the card is
 * the canvas's too — `var(--card)`, the 20px radius, `var(--shadow-card)`,
 * 20px/22px padding, a 600px ceiling, a 16px/600 heading and a 13px
 * `var(--txt3)` body on 1.6.
 *
 * The canvas's button is a div with an onClick. Here it is a real button with
 * the user-agent chrome reset, which is how every other borderless control in
 * this app is written: the drawn appearance, and a control a keyboard can
 * reach.
 */
export function ModuleNotEnabled({
  notice,
  onRaiseTicket,
}: {
  notice: PortalModuleNotice
  /** Raises the card's pre-filled ticket. Required by the one card with a button. */
  onRaiseTicket: (ticket: { subject: string; body: string }) => void
}) {
  const cta = notice.cta

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
        maxWidth: 600,
      }}
    >
      <div style={{ fontSize: 16, fontWeight: 600 }}>{notice.heading}</div>
      <div
        style={{
          fontSize: 13,
          color: "var(--txt3)",
          marginTop: 6,
          lineHeight: 1.6,
        }}
      >
        {notice.body}
      </div>

      {cta !== null && (
        <div style={{ display: "flex", marginTop: 16 }}>
          <button
            type="button"
            onClick={() => {
              onRaiseTicket(cta.ticket)
            }}
            style={{
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 500,
              padding: "10px 16px",
              borderRadius: 10,
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            {cta.label}
          </button>
        </div>
      )}
    </div>
  )
}
