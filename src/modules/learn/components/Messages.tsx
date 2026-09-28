"use client"

import { useState } from "react"

import {
  scopedDraftKey,
  takeScopedSessionDraft,
  useSessionDraft,
} from "@/lib/session/drafts"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"
import { useEscape } from "@/modules/learn/useEscape"

/**
 * Messages between a student and their lecturers, re-lifted from SA:1231-1285.
 *
 * One card, not two panes. The bundle 25 lift put a 300px conversation list
 * beside a reading pane and gave the reading pane no way to answer: a student
 * could only reply by opening "New message" and picking the lecturer they were
 * already reading out of a list. So the rows toggle open in place and the
 * conversation carries its own box — SA:1274-1277 — which is the only place a
 * reply belongs.
 *
 * The rule that only a lecturer on a registered course can be messaged is
 * enforced by the shape of the composer rather than by a validation message:
 * you pick from a list that contains nobody else. A field you can type any
 * name into, which then refuses, teaches people the system is unhelpful.
 */

export type Message = {
  who: string
  mine: boolean
  when: string
  text: string
}

export type MessageThread = {
  id: string
  name: string
  course: string
  when: string
  unread: boolean
  messages: Message[]
  /**
   * Who an inline reply goes to, in the key `onSend` speaks — the thread's own
   * counterpart and offering (`messagesApi.send(offeringId, to, body)`).
   *
   * The row already knows both, so replying needs no recipient list and no
   * matching by name: the same lecturer teaching two of your courses has two
   * threads, and each one answers into itself.
   */
  replyTo?: string
}

export type Recipient = {
  /**
   * Who to write to, ABOUT which course.
   *
   * The name alone was the key, and one lecturer teaching two of your courses
   * is two recipients with the same name — picking one picked whichever the
   * list happened to hold first.
   */
  id: string
  name: string
  sub: string
}

/**
 * The skeleton's grid, on the conversation row's own: the 30px avatar, the
 * name with its preview line, then the time on the right.
 *
 * The avatar is exact — SA:1245 declares `flex:0 0 30px`. The time track is an
 * approximation of what "Yesterday" and "26 Aug" draw, on the same footing as
 * the other cards' last columns.
 */
const SKELETON = "30px 1fr 56px"

/**
 * "FA" from "Dr. F. Adeyemi" — SA:2016 verbatim.
 *
 * The title is dropped first, because initialising it gives every lecturer in
 * the estate the same "DF" or "PC".
 */
export function threadInitials(name: string): string {
  return name
    .replace(/^(Dr|Prof)\. /, "")
    .split(" ")
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

/**
 * The row's one line of conversation: the last thing said in it (SA:2018).
 *
 * A thread with nothing in it yet draws no preview rather than a stand-in
 * sentence — nothing was said, and the row must not claim otherwise.
 */
export function threadPreview(thread: MessageThread): string {
  return thread.messages[thread.messages.length - 1]?.text ?? ""
}

/**
 * What the inline Send hands the page, or null when there is nothing to send.
 *
 * Both halves have to be there: a body with something in it, and the thread's
 * own counterpart/offering key. A reply with no key would have to guess which
 * conversation it belonged to, and a guess lands in the wrong lecturer's
 * inbox.
 */
export function inlineReply(
  thread: MessageThread,
  draft: string
): { recipientId: string; body: string } | null {
  const body = draft.trim()

  if (body === "") return null
  if (thread.replyTo === undefined || thread.replyTo === "") return null

  return { recipientId: thread.replyTo, body }
}

export function Messages({
  threads,
  recipients,
  onSend,
  onOpen,
  sending,
  openThreadId = null,
  loading = false,
  failed = false,
  onRetry,
}: {
  threads: MessageThread[]
  recipients: Recipient[]
  /**
   * Send a message. The composer's button used to close the dialog and
   * nothing else — it looked sent and was never written down.
   */
  onSend: (recipientId: string, body: string) => void
  /** Opening a conversation is what marks what they wrote as read. */
  onOpen: (threadId: string) => void
  sending: boolean
  /**
   * The conversation to open, when the reader arrived naming one.
   *
   * SA:1576 does exactly that — `goMsgLect` sets `{ view: "msgs", msgOpen:
   * "th1" }` — so pressing "Message" on a course lands in THAT lecturer's
   * thread rather than on a list the reader has to find them in again. Null
   * means nothing was named, and the screen opens on the list.
   */
  openThreadId?: string | null
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
}) {
  /**
   * A reply an ended session kept, claimed on the first render.
   *
   * The student app has no idle timeout and no cap — the ruling's own choice —
   * so the session this outlived ended on its 30-day refresh window, whether the
   * client's own clock reached it first or the server refused to rotate, or it
   * was revoked. The banner on the way back in
   * still promises "with any open draft restored", and this is the half of that
   * promise this card owns.
   *
   * Taken in the initialiser rather than an effect: a kept draft belongs to the
   * first render of the screen it was kept on, and an effect would paint an empty
   * box and then fill it. `takeScopedSessionDraft` clears it as it reads, so a
   * later remount offers an empty box rather than the same sentence again.
   */
  const [kept] = useState(() => takeScopedSessionDraft("student", "msgDraft"))
  // SA:1303 opens nothing: the rows carry a preview each, so the list is
  // readable closed, and opening the first one would mark somebody's message
  // read because the screen was looked at. A kept reply is the exception — it
  // was written INTO a conversation, so that conversation opens with it.
  const [openId, setOpenId] = useState<string | null>(
    kept?.scope ?? openThreadId
  )
  // One draft, cleared whenever a different conversation opens (SA:2020) —
  // half a sentence to one lecturer must never turn up addressed to another.
  const [draft, setDraft] = useState(kept?.value ?? "")

  /**
   * And the other direction: what is open here, named for the engine.
   *
   * Under the canvas's own key (`msgDraft`, SA:2071) and scoped to the
   * conversation it was typed into. The canvas has one open thread and one flat
   * key; production has a list of them, and a reply restored into a different
   * lecturer's conversation is worse than one not restored at all — it is the
   * same failure the clear-on-toggle above exists to prevent.
   */
  useSessionDraft(
    "student",
    scopedDraftKey("msgDraft", openId ?? ""),
    openId === null ? "" : draft
  )
  const [composing, setComposing] = useState(false)
  // What `openThreadId` last said, so a NEW request to open a conversation is
  // honoured while the reader's own toggling is not undone on every render.
  const [named, setNamed] = useState<string | null>(openThreadId)

  if (openThreadId !== named) {
    setNamed(openThreadId)
    if (openThreadId !== null) {
      setOpenId(openThreadId)
      setDraft("")
    }
  }

  return (
    <>
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Messages</div>
            <div
              style={{ fontSize: 12, color: "var(--txt3)", margin: "2px 0 0" }}
            >
              Your lecturers reply within 2 working days · conversations stay
              inside the platform
            </div>
          </div>
          <button
            type="button"
            onClick={() => setComposing(true)}
            style={{
              marginLeft: "auto",
              background: "var(--accent)",
              color: "#fff",
              border: "none",
              fontSize: 12.5,
              fontWeight: 500,
              fontFamily: "inherit",
              padding: "9px 16px",
              borderRadius: 10,
              cursor: "pointer",
            }}
          >
            New message
          </button>
        </div>

        <div style={{ height: 14 }} />

        {/* Q100: the conversation list is the body here. Three skeleton rows
            while the inbox is arriving and the sentence with the retry when it
            did not — never a list with nothing in it, which tells a student
            their lecturers have written to them about nothing. */}
        {loading && <TableSkeleton columns={SKELETON} textColumn={1} />}
        {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

        {!loading &&
          !failed &&
          threads.map((t) => {
            const open = t.id === openId
            const reply = inlineReply(t, draft)

            return (
              <div
                key={t.id}
                style={{
                  padding: "13px 4px",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    const next = open ? null : t.id

                    setOpenId(next)
                    setDraft("")
                    if (next !== null && t.unread) onOpen(t.id)
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    width: "100%",
                    border: "none",
                    background: "transparent",
                    padding: 0,
                    textAlign: "left",
                    color: "var(--txt)",
                    fontFamily: "inherit",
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
                    {threadInitials(t.name)}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        gap: 9,
                      }}
                    >
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                        {t.name}
                      </div>
                      <div
                        className="learn-mono"
                        style={{ fontSize: 10.5, color: "var(--txt3)" }}
                      >
                        {t.course}
                      </div>
                      {/* SA:2017 — the dot goes out as the conversation
                          opens, which is the same moment it is marked read. */}
                      {t.unread && !open && (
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
                      {threadPreview(t)}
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
                </button>

                {open && (
                  <div
                    style={{
                      margin: "12px 0 0 40px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    {t.messages.map((m, i) =>
                      m.mine ? (
                        <div
                          key={i}
                          style={{
                            alignSelf: "flex-end",
                            maxWidth: "70%",
                            background: "var(--accent-soft)",
                            border: "1px solid var(--accent-brd)",
                            borderRadius: "12px 12px 4px 12px",
                            padding: "9px 13px",
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12.5,
                              color: "var(--txt)",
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
                            You · {m.when}
                          </div>
                        </div>
                      ) : (
                        <div
                          key={i}
                          style={{
                            alignSelf: "flex-start",
                            maxWidth: "70%",
                            background: "var(--panel)",
                            borderRadius: "12px 12px 12px 4px",
                            padding: "9px 13px",
                          }}
                        >
                          <div
                            style={{
                              fontSize: 12.5,
                              color: "var(--txt2)",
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
                            {m.who} · {m.when}
                          </div>
                        </div>
                      )
                    )}

                    <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                      <input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`Write to ${t.name}…`}
                        style={{
                          flex: 1,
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
                        disabled={reply === null}
                        onClick={() => {
                          if (reply === null) return

                          onSend(reply.recipientId, reply.body)
                          setDraft("")
                        }}
                        style={{
                          background:
                            reply === null ? "var(--panel)" : "var(--accent)",
                          color: reply === null ? "var(--txt4)" : "#fff",
                          border: "none",
                          fontSize: 12.5,
                          fontWeight: 500,
                          fontFamily: "inherit",
                          padding: "9px 16px",
                          borderRadius: 10,
                          cursor: reply === null ? "default" : "pointer",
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
      </div>

      {composing && (
        <Composer
          recipients={recipients}
          sending={sending}
          onClose={() => setComposing(false)}
          onSend={onSend}
        />
      )}
    </>
  )
}

function Composer({
  recipients,
  onClose,
  onSend,
  sending,
}: {
  recipients: Recipient[]
  onClose: () => void
  onSend: (recipientId: string, body: string) => void
  sending: boolean
}) {
  useEscape(onClose)

  const [to, setTo] = useState<string | null>(null)
  const [text, setText] = useState("")

  const ready = to !== null && text.trim().length > 5

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
        }}
      />
      <div
        role="dialog"
        aria-label="New message"
        style={{
          position: "relative",
          width: 560,
          maxWidth: "calc(94vw / var(--zoom, 1))",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 24,
          color: "var(--txt)",
        }}
      >
        <div style={{ fontSize: 17, fontWeight: 600 }}>New message</div>
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            margin: "4px 0 16px",
          }}
        >
          Only lecturers on your registered courses can be messaged — they reply
          within 2 working days.
        </div>

        <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 7 }}>
          To
        </div>
        {/* Chips, not a free-text field. The rule above is then a description
            of what you can see rather than a refusal you discover on send. */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
            marginBottom: 14,
          }}
        >
          {recipients.map((r) => {
            const on = to === r.id

            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setTo(r.id)}
                style={{
                  border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "transparent",
                  borderRadius: 11,
                  padding: "10px 13px",
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: on ? "var(--accent)" : "var(--txt)",
                  }}
                >
                  {r.name}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: "var(--txt4)",
                    marginTop: 2,
                  }}
                >
                  {r.sub}
                </div>
              </button>
            )
          })}
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Your message — be specific: course, week, and what you need"
          rows={4}
          style={{
            width: "100%",
            boxSizing: "border-box",
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "10px 13px",
            fontSize: 13,
            color: "var(--txt)",
            fontFamily: "inherit",
            resize: "vertical",
            marginBottom: 14,
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              background: "transparent",
              border: "none",
              fontFamily: "inherit",
              padding: "10px 6px",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!ready || sending}
            onClick={() => {
              if (!ready || sending) return
              onSend(to!, text.trim())
              onClose()
            }}
            style={{
              marginLeft: "auto",
              background: ready ? "var(--accent)" : "var(--line-strong)",
              color: ready ? "#fff" : "var(--txt4)",
              border: "none",
              fontSize: 13,
              fontWeight: 500,
              fontFamily: "inherit",
              padding: "11px 20px",
              borderRadius: 11,
              cursor: ready ? "pointer" : "default",
            }}
          >
            {sending ? "Sending…" : "Send message"}
          </button>
        </div>
      </div>
    </div>
  )
}
