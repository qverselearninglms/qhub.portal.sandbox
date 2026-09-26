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

/**
 * Course discussions, lifted from the bundle 25 canvas.
 *
 * A thread opens to show the prompt first, then the posts. The prompt is what
 * a graded discussion is marked against, so it stays visible while you write
 * rather than being the thing you scrolled past to reach the box.
 */

/**
 * An answer to a post, one level deep (D21).
 *
 * It carries no replies of its own and no count, because there is nothing
 * below it: answering an answer attaches to the same parent.
 */
export type DiscussionReply = {
  name: string
  /** "1h ago", "12 Aug" — a reply has no replies to count. */
  when: string
  text: string
}

export type DiscussionPost = {
  /** What a reply attaches to. */
  id: string
  name: string
  initials: string
  /** "2h ago · 3 replies" */
  when: string
  text: string
  /** Your own posts are filled; everyone else's are tinted. */
  isYou?: boolean
  /** Direct replies, oldest first. The expander reads this. */
  replies: DiscussionReply[]
}

export type Discussion = {
  id: string
  title: string
  /** "CSC 201" — the thread's course, since this list spans all of them. */
  course: string
  /** "Graded · 10 pts · closes Fri · 1,842 posts" */
  meta: string
  badge: string
  tone: "accent" | "muted"
  prompt: string
  posts: DiscussionPost[]
  /** A closed thread can be read but not posted to. */
  closed?: boolean
  /**
   * "8/10" once the lecturer released the marks, and null until then — a
   * thread nobody has released is not a thread you scored nothing on.
   */
  score: string | null
  /** Only a graded thread claims that replying counts as taking part. */
  graded: boolean
}

/** "3 replies", "1 reply", and "Hide replies" once they are open (SA:576). */
export function repliesLabel(count: number, shown: boolean): string {
  if (shown) return "Hide replies"

  return `${count} ${count === 1 ? "reply" : "replies"}`
}

/**
 * The reply box's placeholder.
 *
 * The canvas draws the taking-part clause on every thread (SA:592); the
 * README is later and narrower (1218-1219) — it renders ONLY on a graded
 * thread, because only there is taking part worth anything.
 */
export function replyPlaceholder(isGraded: boolean): string {
  return isGraded
    ? "Reply — one level deep; replies count as taking part"
    : "Reply — one level deep"
}

/** The skeleton's grid: the title and meta block, then the badge's pill. */
const SKELETON = "1fr 70px"

export function Discussions({
  threads,
  onPost,
  onReply,
  posting,
  openThreadId = null,
  loading = false,
  failed = false,
  onRetry,
}: {
  threads: Discussion[]
  /**
   * Write in a thread. The post goes to the server and comes back in the
   * refetched thread — it was appended to local state here, under a hardcoded
   * "AO", so it was your post only until you reloaded and never anybody
   * else's at all.
   */
  onPost: (threadId: string, body: string) => void
  /**
   * Answer one post, one level deep (D21).
   *
   * Left off until a caller can send a reply's parent with it: a Reply
   * control whose answer lands as a fresh top-level post is worse than no
   * Reply control, so the control is withheld while this is undefined rather
   * than putting the reply somewhere it was not written.
   *
   * The student page is the caller that owes this, and until it passes one
   * the drawn Reply control (SA:578) never reaches a reader. Wiring it is
   * owed, not optional: pass `onReply` from the `(learn)/learn` page's
   * discussion mutation, widened to carry `parentPostId`, and pick
   * `replyReceipt` over `postReceipt` when a parent is present. Do NOT put
   * the thread into `posting` for a reply — that prop drives the thread's
   * own composer ("Posting…", disabled Post), a state no canvas draws for a
   * reply; the page's existing settle-and-refetch already covers it.
   */
  onReply?: (threadId: string, parentPostId: string, body: string) => void
  /** The thread whose post is in flight, so only its button waits. */
  posting: string | null
  /**
   * The thread to open, when the reader arrived by naming one.
   *
   * The canvas's today card does exactly that — `goDisc` sets
   * `{ view: "disc", discOpen: "d1" }` — so a lane that says a thread closes
   * today has to land on THAT thread. Without it the screen opened whichever
   * thread happened to be first, which is a different thread than the one the
   * reader pressed. Null means nothing was named, and the first thread opens
   * as before.
   */
  openThreadId?: string | null
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
}) {
  /**
   * The two drafts an ended session kept on this screen, claimed on the first
   * render — a post written to a thread (`discDraft`, SA:1742) and a reply
   * written to a post inside it (`replyDraft`, SA:1743).
   *
   * Taken in the initialisers rather than an effect, so neither box is painted
   * empty and then filled, and spent as they are read: reopening the thread
   * later offers an empty box rather than the same sentence a second time.
   *
   * Both can only ever have been open on the SAME thread — a post box belongs
   * to the open thread and a reply box to a post inside it — so the post draft's
   * thread decides which thread opens, and the reply's own thread stands in when
   * only a reply was kept.
   */
  const [keptPost] = useState(() =>
    takeScopedSessionDraft("student", "discDraft")
  )
  const [keptReply] = useState(() =>
    takeScopedSessionDraft("student", "replyDraft")
  )
  const [openId, setOpenId] = useState<string | null>(
    keptPost?.scope ??
      // The reply's key is `thread|post`, so its thread is the half before the
      // bar (see `key` below).
      keptReply?.scope.split("|")[0] ??
      openThreadId ??
      threads[0]?.id ??
      null
  )
  const [drafts, setDrafts] = useState<Record<string, string>>(
    keptPost === null ? {} : { [keptPost.scope]: keptPost.value }
  )
  // Which posts have their replies open, keyed by thread|post. Replies are
  // collapsed until asked for — a thread is its top-level posts, and every
  // answer to every one of them unrolled at once is a different screen.
  const [shown, setShown] = useState<Record<string, boolean>>({})
  // One reply box at a time, and one draft behind it. The canvas holds the
  // same single `discReplyKey` + `replyDraft` pair (SA:1703-1705).
  const [replyTo, setReplyTo] = useState<string | null>(
    keptReply?.scope ?? null
  )
  const [replyDraft, setReplyDraft] = useState(keptReply?.value ?? "")

  /**
   * And the other direction: what is open here, named for the session engine
   * (bundle 46 §"Bundle 72"). The drawn keys, each scoped to what it was typed
   * against — the thread for a post, the post for a reply — because a sentence
   * restored under somebody else's question is worse than one not restored.
   */
  useSessionDraft(
    "student",
    scopedDraftKey("discDraft", openId ?? ""),
    openId === null ? "" : (drafts[openId] ?? "")
  )
  useSessionDraft(
    "student",
    scopedDraftKey("replyDraft", replyTo ?? ""),
    replyTo === null ? "" : replyDraft
  )
  // What `openThreadId` last said, so a NEW request to open a thread is
  // honoured while the reader's own toggling is not undone on every render.
  const [named, setNamed] = useState<string | null>(openThreadId)

  if (openThreadId !== named) {
    setNamed(openThreadId)
    if (openThreadId !== null) setOpenId(openThreadId)
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
      }}
    >
      {/* Q100: three skeleton rows while the threads are still arriving, and
          the sentence with the retry when they did not. Neither is the empty
          card — an empty card here says this student's courses have no
          discussions, which is a claim about their courses. */}
      {loading && <TableSkeleton columns={SKELETON} textColumn={0} />}
      {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

      {!loading &&
        !failed &&
        threads.map((d) => {
          const open = openId === d.id
          const draft = drafts[d.id] ?? ""
          const all = d.posts

          return (
            <div
              key={d.id}
              style={{
                padding: "13px 0",
                borderBottom: "1px solid var(--line)",
              }}
            >
              <button
                type="button"
                onClick={() => setOpenId(open ? null : d.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  width: "100%",
                  border: "none",
                  background: "transparent",
                  padding: 0,
                  textAlign: "left",
                  fontFamily: "inherit",
                  cursor: "pointer",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                    {/* This list spans every course the student is enrolled
                        on, so the row says which one it is (README 781-782).
                        Nothing is drawn where the thread's course is unknown
                        — an empty prefix is a gap, not a course. */}
                    {d.course === "" ? null : (
                      <span
                        className="learn-mono"
                        style={{
                          fontSize: 11.5,
                          fontWeight: 500,
                          marginRight: 8,
                        }}
                      >
                        {d.course}
                      </span>
                    )}
                    {d.title}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 2,
                    }}
                  >
                    {d.meta}
                  </div>
                </div>
                {/* The released mark, on the thread the mark was earned on
                    (SA:560-562). Null until the lecturer releases it — and a
                    thread nobody released shows nothing here rather than a
                    nought. */}
                {d.score === null ? null : (
                  <span
                    className="learn-mono"
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: ".05em",
                      padding: "4px 10px",
                      borderRadius: 999,
                      color: "var(--accent)",
                      background: "var(--accent-soft)",
                    }}
                  >
                    YOUR MARK · {d.score}
                  </span>
                )}
                <span
                  className="learn-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "4px 10px",
                    borderRadius: 999,
                    color:
                      d.tone === "accent" ? "var(--accent)" : "var(--txt4)",
                    background:
                      d.tone === "accent"
                        ? "var(--accent-soft)"
                        : "var(--panel)",
                  }}
                >
                  {d.badge}
                </span>
              </button>

              {open && (
                <div
                  style={{
                    marginTop: 12,
                    borderLeft: "2px solid var(--line-strong)",
                    paddingLeft: 16,
                  }}
                >
                  {/* The prompt stays visible while you write. A graded thread is
                        marked against it, and scrolling past it to reach the box is
                        how somebody answers a question nobody asked. */}
                  <div
                    style={{
                      background: "var(--panel)",
                      borderRadius: 11,
                      padding: "11px 14px",
                      fontSize: 12.5,
                      color: "var(--txt2)",
                      lineHeight: 1.55,
                    }}
                  >
                    <span
                      className="learn-mono"
                      style={{
                        fontSize: 9.5,
                        letterSpacing: ".07em",
                        color: "var(--txt4)",
                        marginRight: 8,
                      }}
                    >
                      PROMPT
                    </span>
                    {d.prompt}
                  </div>

                  {all.map((p) => {
                    // One expander and one reply box per post, keyed by the
                    // post inside its thread.
                    const key = `${d.id}|${p.id}`
                    const repliesOpen = shown[key] === true
                    const replying = replyTo === key
                    // A closed thread is readable and not writable, and the
                    // API refuses a reply to one (README 1216) — the control
                    // follows the refusal rather than inviting it.
                    const canReply = d.closed !== true && onReply !== undefined

                    return (
                      <div
                        key={p.id}
                        style={{
                          display: "flex",
                          gap: 11,
                          padding: "11px 0",
                          borderBottom: "1px solid var(--line2)",
                        }}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 999,
                            background:
                              p.isYou === true
                                ? "var(--accent)"
                                : "var(--accent-soft)",
                            color: p.isYou === true ? "#fff" : "var(--accent)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 10,
                            fontWeight: 600,
                            flex: "0 0 28px",
                          }}
                        >
                          {p.initials}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "baseline",
                              gap: 8,
                            }}
                          >
                            <div style={{ fontSize: 12.5, fontWeight: 500 }}>
                              {p.name}
                            </div>
                            <div
                              style={{ fontSize: 10.5, color: "var(--txt4)" }}
                            >
                              {p.when}
                            </div>
                          </div>
                          <div
                            style={{
                              fontSize: 12.5,
                              color: "var(--txt2)",
                              lineHeight: 1.55,
                              marginTop: 3,
                            }}
                          >
                            {p.text}
                          </div>

                          {/* SA:570-579. The expander is withheld where there
                              is nothing to expand — a post with no answers
                              offers "0 replies" to open, which is a control
                              that does nothing — and the row goes with it
                              rather than leaving its gap under the post. */}
                          {(p.replies.length > 0 || canReply) && (
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 12,
                                marginTop: 5,
                              }}
                            >
                              {p.replies.length === 0 ? null : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setShown({ ...shown, [key]: !repliesOpen })
                                  }
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    padding: 0,
                                    fontFamily: "inherit",
                                    fontSize: 11,
                                    color: "var(--accent)",
                                    cursor: "pointer",
                                  }}
                                >
                                  {repliesLabel(p.replies.length, repliesOpen)}
                                </button>
                              )}
                              {canReply && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyTo(replying ? null : key)
                                    setReplyDraft("")
                                  }}
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    padding: 0,
                                    fontFamily: "inherit",
                                    fontSize: 11,
                                    color: "var(--txt3)",
                                    cursor: "pointer",
                                  }}
                                >
                                  Reply
                                </button>
                              )}
                            </div>
                          )}

                          {repliesOpen && p.replies.length > 0 && (
                            <div
                              style={{
                                borderLeft: "2px solid var(--line2)",
                                paddingLeft: 12,
                                marginTop: 8,
                              }}
                            >
                              {p.replies.map((r, ri) => (
                                <div key={ri} style={{ padding: "6px 0" }}>
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "baseline",
                                      gap: 8,
                                    }}
                                  >
                                    <div
                                      style={{ fontSize: 12, fontWeight: 500 }}
                                    >
                                      {r.name}
                                    </div>
                                    <div
                                      style={{
                                        fontSize: 10,
                                        color: "var(--txt4)",
                                      }}
                                    >
                                      {r.when}
                                    </div>
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 12,
                                      color: "var(--txt2)",
                                      lineHeight: 1.5,
                                      marginTop: 2,
                                    }}
                                  >
                                    {r.text}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {replying && canReply && (
                            <div
                              style={{
                                display: "flex",
                                gap: 8,
                                marginTop: 8,
                              }}
                            >
                              <input
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                placeholder={replyPlaceholder(d.graded)}
                                style={{
                                  flex: 1,
                                  background: "var(--panel)",
                                  border: "1px solid var(--line-strong)",
                                  borderRadius: 9,
                                  padding: "7px 11px",
                                  fontSize: 12,
                                  color: "var(--txt)",
                                  fontFamily: "inherit",
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const text = replyDraft.trim()

                                  if (text === "") return

                                  onReply?.(d.id, p.id, text)
                                  setReplyDraft("")
                                  setReplyTo(null)
                                  // The reply comes back in the refetched
                                  // thread, and it comes back under a post
                                  // whose replies are open — writing one is
                                  // asking to see it.
                                  setShown({ ...shown, [key]: true })
                                }}
                                style={{
                                  background: "var(--accent)",
                                  color: "#fff",
                                  border: "none",
                                  fontSize: 11.5,
                                  fontWeight: 500,
                                  fontFamily: "inherit",
                                  padding: "7px 13px",
                                  borderRadius: 9,
                                  cursor: "pointer",
                                }}
                              >
                                Send
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}

                  {/* A closed thread is readable and not writable, so the
                        composer is withheld. The canvas states that only through
                        the CLOSED badge on the row — the explanatory line that
                        used to sit here was mine, not Design's, and is gone. */}
                  {d.closed === true ? null : (
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      <input
                        value={draft}
                        onChange={(e) =>
                          setDrafts({ ...drafts, [d.id]: e.target.value })
                        }
                        placeholder="Add to the discussion — posts carry your name"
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
                        disabled={draft.trim() === "" || posting === d.id}
                        onClick={() => {
                          onPost(d.id, draft.trim())
                          setDrafts({ ...drafts, [d.id]: "" })
                        }}
                        style={{
                          background:
                            draft.trim() === ""
                              ? "var(--panel)"
                              : "var(--accent)",
                          color: draft.trim() === "" ? "var(--txt4)" : "#fff",
                          border: "none",
                          fontSize: 12.5,
                          fontWeight: 500,
                          fontFamily: "inherit",
                          padding: "9px 16px",
                          borderRadius: 10,
                          cursor: draft.trim() === "" ? "default" : "pointer",
                        }}
                      >
                        {posting === d.id ? "Posting…" : "Post"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
    </div>
  )
}
