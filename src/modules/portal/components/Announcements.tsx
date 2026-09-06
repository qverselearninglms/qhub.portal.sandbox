"use client"

import { useState } from "react"

import type { Announcement } from "@/modules/portal/seed"
import type { SendableCourse } from "@/services/announcementsApi"

/**
 * Announcements, lifted from the bundle 25 canvas.
 *
 * The list and the composer sit side by side because sending one is usually
 * prompted by reading another. Two rules are on the screen rather than in a
 * confirmation: nothing goes institution-wide unless a level is picked, and
 * delivery is in-app — no student email leaves the platform.
 */

const KIND_TONE: Record<Announcement["kind"], [string, string]> = {
  MAINTENANCE: ["var(--warn)", "var(--warn-bg)"],
  INCIDENT: ["var(--neg)", "var(--neg-bg)"],
  FEATURE: ["var(--accent)", "var(--accent-soft)"],
  GENERAL: ["var(--accent)", "var(--accent-soft)"],
}

export function Announcements({
  items,
  sub,
  composeSub,
  audiences,
  offices,
  courses,
  onSend,
  composerAvailable = false,
}: {
  items: Announcement[]
  sub: string
  composeSub: string
  /** Levels for an admin, course codes for a lecturer. */
  audiences: string[]
  /**
   * The offices this sender may send on behalf of, from the server — never a
   * list assembled here. An empty list draws no row: there is nothing to
   * choose between, and an office nobody holds must not be offerable.
   */
  offices: string[]
  /**
   * The courses a tutor may send as, from the same answer. A sender has one
   * row or the other, never both: the institution speaks as an office and a
   * tutor speaks as a course.
   */
  courses: SendableCourse[]
  onSend: (a: {
    title: string
    body: string
    audience: string[]
    /** Null is unattributed, which drops the byline's first segment. */
    sentAs: string | null
    /** A tutor's byline instead of an office. */
    sentAsCourseId: number | null
  }) => void
  /**
   * Whether this sender may publish, answered by the server.
   *
   * Design's rule (Q67): any role the composer is drawn for must be a role
   * the send accepts. Withheld rather than disabled — the same choice upload
   * takes — so a sender is never given a control that will refuse them.
   */
  composerAvailable?: boolean
}) {
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  // What the sender has chosen for themselves: a string, or null once they
  // have cleared it. `undefined` means they have not touched the row, which
  // is what lets the preselect apply when the list arrives without ever
  // overriding a choice they made first.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined)

  // Design's rule (Q68): preselect only when there is exactly one office.
  // With two there is nothing to break the tie — the roles pivot carries no
  // ordering and no primary flag, so a default would be whichever row the
  // database happened to return first, an office picked for somebody by an
  // accident of insertion order and then printed under their institution's
  // name.
  // A sender speaks as an office or as a course, so one row is drawn and one
  // value travels. Courses are labelled by code and sent by id.
  const labels = courses.length > 0 ? courses.map((c) => c.code) : offices
  const only = labels.length === 1 ? labels[0]! : null
  // Clamped to what is currently offered. A byline chosen while two were on
  // screen would otherwise survive a refetch that no longer offers it — no
  // chip active, the read-back still naming it, and a Send the server refuses
  // on exactly the path Design's rule exists to remove.
  const held =
    chosen !== undefined && chosen !== null && labels.includes(chosen)
  const byline = chosen === undefined ? only : held ? chosen : null
  const sentAs = courses.length > 0 ? null : byline
  const sentAsCourseId = courses.find((c) => c.code === byline)?.id ?? null

  // A course sender must name a course; an office sender may decline to name
  // an office. So the byline is required of one and optional for the other,
  // and Send is only enabled when the server would accept it — a control that
  // reaches a refusal is the thing this whole rule exists to remove.
  const bylineRequired = courses.length > 0

  const on = audiences.filter((a) => picked[a] === true)
  const ready =
    title.trim().length > 2 &&
    body.trim().length > 5 &&
    on.length > 0 &&
    (!bylineRequired || byline !== null)

  const send = () => {
    if (!ready) return

    onSend({
      title: title.trim(),
      body: body.trim(),
      audience: on,
      sentAs,
      sentAsCourseId,
    })
    setTitle("")
    setBody("")
    setPicked({})
    // Back to untouched, so a sender with exactly one office gets it chosen
    // for them again rather than losing it after their first send.
    setChosen(undefined)
  }

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1.5fr 1fr",
        gap: 16,
        alignItems: "start",
      }}
    >
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>
          Announcements
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 14 }}>
          {sub}
        </div>

        {/* Q56: one sentence for an empty feed, whichever source is silent.
            The feed merges Qverse's notices with the institution's own, and a
            feed with rows in it needs no apology about which source they came
            from — so there is no partial-emptiness message. */}
        {items.length === 0 && (
          <div
            style={{
              padding: "30px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            No announcements yet — what you post here goes to your students;
            notices from Qverse also appear in this feed.
          </div>
        )}

        {items.map((a, i) => {
          const [tone, background] = KIND_TONE[a.kind]

          return (
            <div
              key={`${a.title}-${i}`}
              style={{
                padding: "13px 0",
                borderBottom: "1px solid var(--line)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span
                  className="portal-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "3px 9px",
                    borderRadius: 999,
                    color: tone,
                    background,
                    flex: "0 0 auto",
                  }}
                >
                  {a.kind}
                </span>
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>{a.title}</div>
                <div
                  style={{
                    marginLeft: "auto",
                    fontSize: 11.5,
                    color: "var(--txt4)",
                  }}
                >
                  {a.when}
                </div>
              </div>
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt2)",
                  marginTop: 6,
                  lineHeight: 1.55,
                }}
              >
                {a.body}
              </div>
              {/* Who sent it, who got it, and how many read it — the three
                  things somebody checks before sending another. */}
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 5,
                }}
              >
                {a.meta}
              </div>
            </div>
          )
        })}
      </div>

      {!composerAvailable && (
        // A 40% hole is a gap; a worded card is a state. The seam says what
        // is missing and how it arrives, rather than leaving the column
        // looking like something failed to load.
        <div
          style={{
            border: "1px dashed var(--line-strong)",
            borderRadius: 20,
            padding: "20px 22px",
            fontSize: 12,
            lineHeight: 1.6,
            color: "var(--txt4)",
          }}
        >
          Posting announcements from this account is not available yet — your
          role gains the composer when the registry grants it.
        </div>
      )}

      {composerAvailable && (
        <div
          style={{
            background: "var(--card)",
            borderRadius: 20,
            boxShadow: "var(--shadow-card)",
            padding: "20px 22px",
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>
            New announcement
          </div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 14 }}>
            {composeSub}
          </div>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            style={{ ...FIELD, marginBottom: 10 }}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Message — students see this exactly as written"
            rows={4}
            style={{ ...FIELD, resize: "vertical", marginBottom: 12 }}
          />

          <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 7 }}>
            Sent as
          </div>
          {labels.length === 0 ? (
            // No silent unattributed sends: a sender the organisation chart
            // cannot place reads the consequence before their students do.
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginBottom: 10,
                lineHeight: 1.5,
              }}
            >
              No office is recorded for your account — this will be sent
              unattributed.
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                gap: 6,
                flexWrap: "wrap",
                marginBottom: 10,
              }}
            >
              {labels.map((label) => {
                const active = byline === label

                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={active}
                    // One at a time. An office announcement may go out
                    // unattributed, so picking the chosen office again clears
                    // it; a course announcement may not, so a course chip
                    // only ever swaps for another.
                    onClick={() =>
                      setChosen(active && !bylineRequired ? null : label)
                    }
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      padding: "7px 12px",
                      borderRadius: 9,
                      cursor: "pointer",
                      color: active ? "var(--accent)" : "var(--txt2)",
                      background: active ? "var(--accent-soft)" : "transparent",
                      border: `1px solid ${
                        active ? "var(--accent-brd)" : "var(--line-strong)"
                      }`,
                      fontFamily: "inherit",
                    }}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}

          <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 7 }}>
            Audience
          </div>
          <div
            style={{
              display: "flex",
              gap: 6,
              flexWrap: "wrap",
              marginBottom: 10,
            }}
          >
            {audiences.map((a) => {
              const active = picked[a] === true

              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setPicked((v) => ({ ...v, [a]: v[a] !== true }))
                  }
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    padding: "7px 12px",
                    borderRadius: 9,
                    cursor: "pointer",
                    color: active ? "var(--accent)" : "var(--txt2)",
                    background: active ? "var(--accent-soft)" : "transparent",
                    border: `1px solid ${
                      active ? "var(--accent-brd)" : "var(--line-strong)"
                    }`,
                    fontFamily: "inherit",
                  }}
                >
                  {a}
                </button>
              )
            })}
          </div>

          {/* The audience line reads back what was chosen, so the send is made
            against a sentence rather than against a row of chips. */}
          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              marginBottom: 14,
            }}
          >
            {on.length === 0
              ? "Pick at least one — nothing goes institution-wide by accident"
              : `Goes to ${on.join(", ")}${
                  byline === null ? "" : ` as ${byline}`
                } · delivery is logged`}
          </div>

          <button
            type="button"
            disabled={!ready}
            onClick={send}
            style={{
              width: "100%",
              background: ready ? "var(--accent)" : "var(--line-strong)",
              color: ready ? "#fff" : "var(--txt4)",
              textAlign: "center",
              fontSize: 13,
              fontWeight: 500,
              padding: "11px 0",
              borderRadius: 10,
              cursor: ready ? "pointer" : "default",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            Send now
          </button>
        </div>
      )}
    </div>
  )
}

const FIELD: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
  outline: "none",
}
