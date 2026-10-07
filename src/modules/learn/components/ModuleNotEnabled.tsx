"use client"

import type { LearnModuleNotice } from "@/modules/learn/data/moduleGate"

/**
 * What the student app draws where a module the institution does not have
 * would be — lifted from `Student App.dc.html:1102-1104` (Payments) and
 * `:1221-1226` (Accommodation), which draw the same card.
 *
 * START_HERE §5 step 1: a disabled module's route answers with this state, not
 * a 404. The words are the canvas's and come in through `notice`; the card is
 * the canvas's too — `var(--card)`, the 20px radius, `var(--shadow-card)`,
 * 20px/22px padding, a 600px ceiling, a 16px/600 heading and a 13px
 * `var(--txt3)` body on 1.6.
 *
 * No control: neither card is drawn with one. A student does not raise the
 * ticket that switches a module on — the portal's own Accommodation card is
 * the one that offers that, and only an admin sees it.
 */
export function ModuleNotEnabled({ notice }: { notice: LearnModuleNotice }) {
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
    </div>
  )
}
