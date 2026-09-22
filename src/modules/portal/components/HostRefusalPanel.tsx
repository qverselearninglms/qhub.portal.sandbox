"use client"

import { useSyncExternalStore } from "react"

import type { HostEnterRefusal } from "@/modules/portal/components/LiveClasses"

/**
 * The enter path's refusals, drawn once (IP:787-798, copy at IP:2816-2818).
 *
 * A host who clicks Enter room and does not land in a room is owed the
 * reason beside the row they clicked, and each of the three reasons has a
 * different thing to do about it: keys nobody has yet (raise a ticket), a
 * class that is already over (schedule another), a colleague's class
 * (schedule your own). The panel is one drawing with the reason and its
 * action swapped in, which is also why the room shell reuses it for a join
 * that fails inside it (README 1224-1225).
 *
 * One of the canvas's three demo chips is lifted beside it: the 403, which
 * README 1227-1228 keeps as the co-teacher path's stand-in until co-teacher
 * visibility exists — mine() hands a lecturer only their own classes, so no
 * click on the real table can reach it. The 503 and 409 chips are not: both
 * arrive from a real Enter room click today, and a chip that raises a
 * refusal nothing refused would be a lie about a lecturer's own class — the
 * same reason the room withholds the canvas's "simulate drop".
 */

/** Where a refusal's one action goes. */
export type HostRefusalCta = { label: string; to: "support" | "schedule" }

export type HostRefusalCopy = {
  title: string
  /** The drawn second line; absent on a refusal the canvas never drew. */
  body: string | null
  cta: HostRefusalCta | null
}

const NOT_SET_UP: HostRefusalCopy = {
  title: "Live classes are not set up for this institution yet.",
  body: "The room needs SDK keys your Qverse operator holds — raise a ticket and teaching continues the moment they land. Nothing is wrong with your account or this class.",
  cta: { label: "Raise a ticket", to: "support" },
}

const ENDED: HostRefusalCopy = {
  title: "That class has ended.",
  body: "The register is already finalised from everyone's time in the room. Schedule a new class if you need another session — this one can't reopen.",
  cta: { label: "Schedule a class", to: "schedule" },
}

const NOT_THE_HOST: HostRefusalCopy = {
  title: "Only the lecturer holding this class can host it.",
  body: "You're on the course's teaching team, but this class was scheduled by a colleague — they alone get the host seat. Ask them to enter, or schedule your own session.",
  cta: { label: "Schedule my own", to: "schedule" },
}

/**
 * What the hook says when it cannot name the reason (useHostRoom.ts:396) —
 * the same sentence, because it is the same fact.
 */
const COULD_NOT_OPEN = "The room could not be opened."

/**
 * Which drawn panel a refusal earns.
 *
 * Three statuses are drawn and the drawing wins for them: the server's 503
 * and 409 sentences are the drawn titles word for word, and the 403 is the
 * one the backend is being moved to (README 1227-1228) — a lecturer refused
 * the host seat should not read "You are not enrolled on that course."
 *
 * Anything else — a 500, a network failure, an expired session — is not a
 * state anybody drew, so the panel carries the server's own words and no
 * action: inventing one would send a lecturer somewhere for a reason nobody
 * established. Saying nothing at all is the one thing it must not do; the
 * room did not open.
 */
export function hostRefusalCopy(refusal: HostEnterRefusal): HostRefusalCopy {
  switch (refusal.status) {
    case 503:
      return NOT_SET_UP
    case 409:
      return ENDED
    case 403:
      return NOT_THE_HOST
    default:
      return {
        title: refusal.message.trim() === "" ? COULD_NOT_OPEN : refusal.message,
        body: null,
        cta: null,
      }
  }
}

/**
 * The CTA's click, or nothing when there is nowhere for it to go.
 *
 * Dismissing first is the drawn order (IP:2821 closes the panel on the way
 * out): the lecturer is leaving this table for Support or for the schedule
 * modal, and a refusal still sitting there when they come back is about a
 * click they have already answered.
 *
 * A surface with no way to reach Support gets no "Raise a ticket" — a
 * control that cannot do what it says is worse than no control (Q17).
 */
export function hostRefusalCta(
  copy: HostRefusalCopy,
  act: { onSchedule: () => void; onRaiseTicket?: () => void }
): (() => void) | null {
  if (copy.cta === null) return null

  const go = copy.cta.to === "support" ? act.onRaiseTicket : act.onSchedule

  if (go === undefined) return null

  return () => {
    dismissHostRefusal()
    go()
  }
}

/**
 * The refusal on show, held outside React.
 *
 * It belongs to a click in the table and is drawn under the table, and the
 * table is a pure function of its props — the one thing it must not become
 * is a component that cannot be called, because that is how its own tests
 * read it. So the refusal lives in this module and the panel subscribes to
 * it. Only a click in a "use client" tree ever writes it, so the value a
 * server render reads is the one it starts with: nothing.
 */
let refused: HostEnterRefusal | null = null
const watchers = new Set<() => void>()

function subscribe(watcher: () => void): () => void {
  watchers.add(watcher)

  return () => {
    watchers.delete(watcher)
  }
}

function snapshot(): HostEnterRefusal | null {
  return refused
}

/** Shows the panel, or clears it when the room opened after all. */
export function showHostRefusal(refusal: HostEnterRefusal | null): void {
  refused = refusal

  for (const watcher of [...watchers]) watcher()
}

export function dismissHostRefusal(): void {
  showHostRefusal(null)
}

/**
 * Enter the room on a row, and say so when it refuses.
 *
 * The previous refusal goes the moment a new attempt answers, whichever way
 * it answers: a panel about the last click, left standing over a room the
 * host is now inside, would be the screen arguing with itself.
 */
export async function enterRoom(
  onEnter: (index: number) => Promise<HostEnterRefusal | null>,
  index: number
): Promise<void> {
  showHostRefusal(await onEnter(index))
}

/**
 * The panel itself (IP:788-797).
 *
 * `onRaiseTicket` is the way to Support — the 503's whole point is that the
 * lecturer's class is not at fault and somebody else holds the keys.
 */
export function HostRefusalPanel({
  onSchedule,
  onRaiseTicket,
}: {
  onSchedule: () => void
  onRaiseTicket?: () => void
}) {
  const refusal = useSyncExternalStore(subscribe, snapshot, snapshot)

  if (refusal === null) return null

  const copy = hostRefusalCopy(refusal)

  return (
    <HostRefusalCard
      copy={copy}
      onCta={hostRefusalCta(copy, { onSchedule, onRaiseTicket })}
      onDismiss={dismissHostRefusal}
    />
  )
}

/** The drawing, with nothing to decide — so the tests can walk it. */
export function HostRefusalCard({
  copy,
  onCta,
  onDismiss,
}: {
  copy: HostRefusalCopy
  onCta: (() => void) | null
  onDismiss: () => void
}) {
  return (
    <div
      role="alert"
      style={{
        display: "flex",
        gap: 11,
        alignItems: "flex-start",
        background: "var(--neg-bg)",
        borderRadius: 13,
        padding: "13px 16px",
        marginTop: 10,
      }}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--neg)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ marginTop: 1 }}
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
      <div>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{copy.title}</div>
        {copy.body !== null && (
          <div
            style={{
              fontSize: 12,
              color: "var(--txt3)",
              marginTop: 3,
              lineHeight: 1.55,
            }}
          >
            {copy.body}
          </div>
        )}
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          {copy.cta !== null && onCta !== null && (
            <button
              type="button"
              onClick={onCta}
              style={{
                fontSize: 11.5,
                fontWeight: 500,
                color: "var(--accent)",
                cursor: "pointer",
                background: "transparent",
                border: "none",
                padding: 0,
                fontFamily: "inherit",
              }}
            >
              {copy.cta.label}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              cursor: "pointer",
              background: "transparent",
              border: "none",
              padding: 0,
              fontFamily: "inherit",
            }}
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}
