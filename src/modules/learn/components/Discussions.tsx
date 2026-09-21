"use client"

import { useState } from "react"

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

export type DiscussionPost = {
  name: string
  initials: string
  /** "2h ago · 3 replies" */
  when: string
  text: string
  /** Your own posts are filled; everyone else's are tinted. */
  isYou?: boolean
}

export type Discussion = {
  id: string
  title: string
  /** "Graded · 10 pts · closes Fri · 1,842 posts" */
  meta: string
  badge: string
  tone: "accent" | "muted"
  prompt: string
  posts: DiscussionPost[]
  /** A closed thread can be read but not posted to. */
  closed?: boolean
}

/** The skeleton's grid: the title and meta block, then the badge's pill. */
const SKELETON = "1fr 70px"

export function Discussions({
  threads,
  onPost,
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
  const [openId, setOpenId] = useState<string | null>(
    openThreadId ?? threads[0]?.id ?? null
  )
  const [drafts, setDrafts] = useState<Record<string, string>>({})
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

                  {all.map((p, i) => (
                    <div
                      key={i}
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
                          <div style={{ fontSize: 10.5, color: "var(--txt4)" }}>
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
                      </div>
                    </div>
                  ))}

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
                          outline: "none",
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
