"use client"

import { useEscape } from "@/modules/learn/useEscape"

import { useState } from "react"

import { excerpt } from "@/modules/learn/excerpt"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

/**
 * Announcements reaching this student, lifted from the bundle 25 canvas.
 *
 * Three sources sit in one list — the registry, the platform, and a lecturer —
 * and the kind chip says which, because "planned maintenance" from Qverse and
 * "registration closes Friday" from the registry need different reactions.
 */

export type Announcement = {
  kind: "GENERAL" | "MAINTENANCE" | "COURSE" | "INCIDENT"
  title: string
  when: string
  /**
   * "Registry · University of Lagos · to 100L" — the office it went out
   * under, the institution, and who it was addressed to. Levels are written
   * the institution's way; the canvas's "Year 1" is not a token anything
   * produces.
   */
  from: string
  /**
   * The whole announcement, as one field.
   *
   * The row shows an excerpt of it and the modal shows all of it — the split
   * happens here rather than being two columns a sender could get out of
   * step with each other.
   */
  body: string
  /**
   * The institution announcement this row is, so that opening it can be
   * reported.
   *
   * README ruling E: an announcement is read by being opened — there is no
   * "mark read" control anywhere and nothing for the reader to press.
   * Absent on a platform notice, which is not one of the institution's
   * announcements and leaves no row in anybody's notification list to clear.
   */
  readId?: number
  /**
   * The platform notice this row is, which its ✕ dismisses.
   *
   * Ruling E again: platform notices get a quiet dismiss ✕ and no confirm.
   * Absent on an institution announcement — a student does not wave away
   * what their own registry told them.
   */
  dismissId?: number
  /**
   * Whether this one pins above the feed.
   *
   * Ruling E: CRITICAL notices pin above the feed. It travels as a flag
   * rather than as the severity itself because the feed holds two shapes and
   * only one of them has a severity at all — an institution's own
   * announcement has a priority, which is a different vocabulary.
   */
  pinned?: boolean
}

const TONE: Record<Announcement["kind"], [string, string]> = {
  GENERAL: ["var(--accent)", "var(--accent-soft)"],
  MAINTENANCE: ["var(--warn)", "var(--warn-bg)"],
  COURSE: ["var(--series2)", "var(--warn-bg)"],
  // Ruling E: an incident carries the negative tone. The same pair the
  // institution portal's own notice pill already draws for it, so one
  // platform incident reads the same to a registrar and to a student.
  INCIDENT: ["var(--neg)", "var(--neg-bg)"],
}

/**
 * The feed with its pinned rows lifted to the top.
 *
 * README ruling E: CRITICAL notices pin above the feed. A stable partition
 * rather than a sort, so everything keeps the order the two listings arrived
 * in — the platform's notices ahead of the institution's own, each newest
 * first — and only the pin moves anything.
 *
 * A copy, so the caller's list is not reordered underneath it.
 */
export function pinnedFirst(items: readonly Announcement[]): Announcement[] {
  return [
    ...items.filter((a) => a.pinned === true),
    ...items.filter((a) => a.pinned !== true),
  ]
}

/**
 * The read to report when this row is opened, or null when there is none.
 *
 * Two ways there is none: a platform notice, which has no read to report at
 * all, and an announcement this visit has already opened. The second is what
 * makes the receipt fire once — reopening an announcement to re-read it is
 * not a second reading, and the endpoint is not idempotent in what it
 * reports back (`notificationsRead` counts the rows it moved), so a client
 * that posted on every open would be describing a badge that had already
 * been cleared.
 */
export function readOnOpen(
  a: Announcement,
  reported: readonly number[]
): number | null {
  if (a.readId === undefined) return null

  return reported.includes(a.readId) ? null : a.readId
}

/**
 * The skeleton's grid, on the row it stands in for: the kind chip, the title
 * and its two lines, then the date on the right.
 */
const SKELETON = "64px 1fr 56px"

export function Announcements({
  items,
  loading = false,
  failed = false,
  onRetry,
  onOpen,
  onDismiss,
}: {
  items: Announcement[]
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
  /**
   * Report that the reader opened one of the institution's announcements,
   * by its `readId`. Called once per announcement per visit — see
   * `readOnOpen`.
   */
  onOpen?: (readId: number) => void
  /** Dismiss a platform notice, by its `dismissId`. No confirm (ruling E). */
  onDismiss?: (dismissId: number) => void
}) {
  const [open, setOpen] = useState<number | null>(null)
  // The announcements this visit has already reported. Component state and
  // not a ref: it is read while deciding what an open does, which is exactly
  // what state is for, and a visit is the right span — the receipt is a
  // server-side fact after the first post, so a reload has nothing to repeat.
  const [reported, setReported] = useState<number[]>([])

  // Ruling E, and the only thing that reorders this feed.
  const rows = pinnedFirst(items)

  function openRow(a: Announcement, at: number) {
    const readId = readOnOpen(a, reported)

    if (readId !== null) {
      setReported((ids) => [...ids, readId])
      onOpen?.(readId)
    }

    setOpen(at)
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
        {/* Q100: the feed's rows are the body. A failed fetch showing an
            empty card tells a student nothing has been announced to them,
            which is exactly the kind of thing announcements are for. */}
        {loading && <TableSkeleton columns={SKELETON} />}
        {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

        {!loading &&
          !failed &&
          rows.map((a, i) => {
            const [tone, background] = TONE[a.kind]
            const { text, expandable } = excerpt(a.body)

            // A row with nothing further to show is not a control. Same row,
            // same rule the rest of the product follows: an affordance that
            // opens onto what the reader is already looking at is worse than
            // no affordance, so the element stops being a button and stops
            // claiming a pointer.
            //
            // An announcement that can be reported as read is not an
            // exception to that rule but an instance of it: opening one does
            // something other than re-show its body — it posts the receipt
            // that clears the badge (ruling E) — so the affordance no longer
            // opens onto nothing. The canvas draws every announcement row as
            // a control (SA:1083) and marks it seen on open, which is the
            // same rule from the other side. A platform notice records
            // nothing by being opened, so for those the original gate stands.
            const openable = expandable || a.readId !== undefined
            const Row = openable ? "button" : "div"

            // A platform notice carries its own ✕, and a button inside a
            // button is not something a browser will render. The two controls
            // are siblings in a wrapper that holds the row's rule, so each
            // stays a real button with its own name.
            const dismissId = a.dismissId

            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <Row
                  {...(openable
                    ? { type: "button" as const, onClick: () => openRow(a, i) }
                    : {})}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 13,
                    padding: "14px 0",
                    flex: 1,
                    minWidth: 0,
                    border: "none",
                    background: "transparent",
                    textAlign: "left",
                    fontFamily: "inherit",
                    cursor: openable ? "pointer" : "default",
                  }}
                >
                  <span
                    className="learn-mono"
                    style={{
                      fontSize: 9.5,
                      letterSpacing: ".07em",
                      padding: "4px 9px",
                      borderRadius: 999,
                      color: tone,
                      background,
                      flex: "0 0 auto",
                      marginTop: 2,
                    }}
                  >
                    {a.kind}
                  </span>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                      {a.title}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: "var(--txt4)",
                        marginTop: 2,
                      }}
                    >
                      {a.from}
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "var(--txt2)",
                        lineHeight: 1.55,
                        marginTop: 6,
                      }}
                    >
                      {text}
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      flex: "0 0 auto",
                    }}
                  >
                    {a.when}
                  </div>
                </Row>

                {dismissId !== undefined && onDismiss !== undefined && (
                  <button
                    type="button"
                    aria-label="Dismiss"
                    onClick={() => onDismiss(dismissId)}
                    style={{
                      // The row's own top padding, so the ✕ sits on the title's
                      // line rather than on a line of its own.
                      marginTop: 14,
                      fontSize: 13,
                      color: "var(--txt3)",
                      cursor: "pointer",
                      padding: "4px 8px",
                      background: "transparent",
                      border: "none",
                      fontFamily: "inherit",
                      flex: "0 0 auto",
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            )
          })}
      </div>

      {open !== null && (
        <Modal item={rows[open]!} onClose={() => setOpen(null)} />
      )}
    </>
  )
}

function Modal({ item, onClose }: { item: Announcement; onClose: () => void }) {
  useEscape(onClose)

  const [tone, background] = TONE[item.kind]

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
        aria-label={item.title}
        style={{
          position: "relative",
          width: 560,
          maxWidth: "calc(94vw / var(--zoom, 1))",
          maxHeight: "calc(86vh / var(--zoom, 1))",
          overflow: "auto",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 24,
          color: "var(--txt)",
        }}
      >
        <span
          className="learn-mono"
          style={{
            fontSize: 9.5,
            letterSpacing: ".07em",
            padding: "4px 9px",
            borderRadius: 999,
            color: tone,
            background,
          }}
        >
          {item.kind}
        </span>

        <div style={{ fontSize: 17, fontWeight: 600, marginTop: 12 }}>
          {item.title}
        </div>
        {/* The date leads, the way the institution's own record does. Q82
            settled that the two surfaces agree and that the pinned date-first
            rule is the one that wins. */}
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 4 }}>
          {[item.when, item.from].filter((part) => part !== "").join(" · ")}
        </div>

        <div
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            lineHeight: 1.65,
            marginTop: 14,
            whiteSpace: "pre-line",
          }}
        >
          {item.body}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginTop: 20,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "var(--accent)",
              color: "#fff",
              border: "none",
              fontSize: 13,
              fontWeight: 500,
              fontFamily: "inherit",
              padding: "10px 22px",
              borderRadius: 11,
              cursor: "pointer",
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
