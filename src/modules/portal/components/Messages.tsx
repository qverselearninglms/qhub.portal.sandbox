"use client"

import { useState } from "react"

import {
  scopedDraftKey,
  takeScopedSessionDraft,
  useSessionDraft,
} from "@/lib/session/drafts"
import { initialsOf, type MessageThread } from "@/modules/portal/seed"

/**
 * Messages from students, lifted from the bundle 25 canvas.
 *
 * The footer sets the expectation in both directions: students are told
 * replies come within two working days, and nothing here pages the lecturer.
 * An inbox that looks urgent but is not, or is urgent and does not say so, is
 * how office hours stop meaning anything.
 *
 * Opening a thread marks it read — the dot is about what needs attention, and
 * a thread you have just read does not.
 */

export function Messages({
  threads,
  onReply,
  onOpen,
  sending,
}: {
  threads: MessageThread[]
  /**
   * Reply to a student. It appended to local state and told the page a name —
   * so the reply was in this browser until it was closed, and the student
   * never received anything.
   */
  onReply: (threadId: string, body: string) => void
  /** Opening a conversation is what marks what they wrote as read. */
  onOpen: (threadId: string) => void
  /** The thread with a reply in flight. */
  sending: string | null
}) {
  /**
   * A half-typed reply is the portal's longest-lived draft — it is written
   * while reading a thread, which is one of the few ways to spend 58 minutes
   * here without a keystroke. So it survives a session ending, under the
   * canvas's own key (`msgDraft`, IP:1975) and the thread it was typed to.
   *
   * Taken once, in the initialiser rather than an effect: a kept draft belongs
   * to the first render of the surface it was kept on, and an effect would
   * paint an empty box first and then fill it. `takeScopedSessionDraft` clears
   * it as it reads, so a later remount of this card offers an empty box.
   */
  const [kept] = useState(() => takeScopedSessionDraft("portal", "msgDraft"))
  const [open, setOpen] = useState<string | null>(kept?.scope ?? null)
  const [draft, setDraft] = useState(kept?.value ?? "")

  // What the warning promises about this composer: "open drafts are kept on
  // this device". The page's session engine cannot see inside this card, so the
  // reply names itself — scoped to its thread, because restoring one student's
  // half-written reply into another student's conversation is worse than not
  // restoring it at all.
  useSessionDraft(
    "portal",
    scopedDraftKey("msgDraft", open ?? ""),
    open === null ? "" : draft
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
      <div style={{ fontSize: 15, fontWeight: 600 }}>Messages</div>
      <div style={{ fontSize: 12, color: "var(--txt3)", margin: "2px 0 14px" }}>
        Students on your courses message you from the student app — replies land
        back there instantly · conversations stay inside the platform
      </div>

      {threads.map((t) => {
        const isOpen = open === t.id
        // The server's own fact. It was `t.unread && read[t.id] !== true` —
        // a local override that made a thread look read in this tab and
        // unread everywhere else.
        const unread = t.unread
        const all = t.msgs
        const last = all[all.length - 1]

        const send = () => {
          const text = draft.trim()
          if (text === "" || sending === t.id) return

          onReply(t.id, text)
          setDraft("")
        }

        return (
          <div
            key={t.id}
            style={{
              padding: "13px 4px",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isOpen}
              onClick={() => {
                setOpen(isOpen ? null : t.id)
                setDraft("")
                if (!isOpen && t.unread) onOpen(t.id)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault()
                  setOpen(isOpen ? null : t.id)
                  setDraft("")
                  if (!isOpen && t.unread) onOpen(t.id)
                }
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10.5,
                  fontWeight: 600,
                  flex: "0 0 30px",
                }}
              >
                {initialsOf(t.student)}
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{ display: "flex", alignItems: "baseline", gap: 9 }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                    {t.student}
                  </div>
                  <div
                    className="portal-mono"
                    style={{ fontSize: 10, color: "var(--txt4)" }}
                  >
                    {t.matric}
                  </div>
                  <div
                    className="portal-mono"
                    style={{ fontSize: 10.5, color: "var(--txt3)" }}
                  >
                    {t.course}
                  </div>
                  {unread && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 999,
                        background: "var(--series2)",
                      }}
                    />
                  )}
                </div>

                {/* The preview is the newest message, so the list reads as
                    where each conversation currently stands. */}
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--txt4)",
                    marginTop: 2,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {last?.text}
                </div>
              </div>

              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  whiteSpace: "nowrap",
                }}
              >
                {t.when}
              </div>
            </div>

            {isOpen && (
              <div
                style={{
                  margin: "12px 0 0 40px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                {all.map((m, i) => {
                  const mine = m.who === "me"

                  return (
                    <div
                      key={i}
                      style={{
                        alignSelf: mine ? "flex-end" : "flex-start",
                        maxWidth: "70%",
                        background: mine
                          ? "var(--accent-soft)"
                          : "var(--panel)",
                        border: mine
                          ? "1px solid var(--accent-brd)"
                          : undefined,
                        borderRadius: mine
                          ? "12px 12px 4px 12px"
                          : "12px 12px 12px 4px",
                        padding: "9px 13px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12.5,
                          color: mine ? "var(--txt)" : "var(--txt2)",
                          lineHeight: 1.55,
                        }}
                      >
                        {m.text}
                      </div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: "var(--txt4)",
                          marginTop: 4,
                        }}
                      >
                        {mine ? "You" : t.student} · {m.when}
                      </div>
                    </div>
                  )
                })}

                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    // The row above toggles the thread shut on any click
                    // inside it, the input included.
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.key === "Enter") send()
                    }}
                    placeholder="Reply — lands in their student app"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: "var(--panel)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 10,
                      padding: "9px 13px",
                      fontSize: 12.5,
                      color: "var(--txt)",
                      fontFamily: "inherit",
                    }}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      send()
                    }}
                    style={{
                      background: "var(--accent)",
                      color: "#fff",
                      fontSize: 12.5,
                      fontWeight: 500,
                      padding: "9px 16px",
                      borderRadius: 10,
                      cursor: "pointer",
                      border: "none",
                      fontFamily: "inherit",
                    }}
                  >
                    Send
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      })}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
        Office-hours boundary: students are told replies come within 2 working
        days — nothing here pages you.
      </div>
    </div>
  )
}
