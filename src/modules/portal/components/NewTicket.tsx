"use client"

import { useState } from "react"
import {
  BURSARY_DEFAULT_CATEGORY,
  bursaryChips,
  prefixedSubject,
  raisesWithChips,
  type BursaryCategory,
} from "@/modules/tickets/bursaryRaise"

import { Modal } from "@/modules/portal/components/Modal"

/**
 * Raising a support ticket, lifted from the bundle 25 canvas.
 *
 * Bundle 30 removed the priority chips. The requester does not set priority —
 * the platform team does when they pick the ticket up — so the composer says
 * so plainly instead of offering a control the backend would discard.
 */

export function NewTicket({
  initial = null,
  onClose,
  onRaise,
  role = null,
}: {
  /**
   * The words the composer opens with, for a ticket something else already
   * wrote — the isn't-enabled card's "Raise a support ticket" names the module
   * and says what is wanted (README B75 GATING: "the portal offers a
   * pre-filled support ticket"). Null, and the fields open empty.
   *
   * Both fields are still editable: this is a draft, not a submission. The
   * composer is remounted per opening, so a second one opens with its own.
   */
  initial?: { subject: string; body: string } | null
  onClose: () => void
  onRaise: (t: { subject: string; body: string; category?: string }) => void
  /**
   * Who is raising it — B126 §7.
   *
   * A bursary officer picks from four categories and has their subject
   * prefixed; everybody else sends no category at all, exactly as before, and
   * the API defaults it to GENERAL. Optional so every existing caller is
   * unchanged.
   */
  role?: string | null
}) {
  const [subject, setSubject] = useState(initial?.subject ?? "")
  const [body, setBody] = useState(initial?.body ?? "")
  const chips = raisesWithChips(role)
  const [category, setCategory] = useState<BursaryCategory>(
    BURSARY_DEFAULT_CATEGORY
  )

  const ready = subject.trim().length > 2 && body.trim().length > 5

  return (
    <Modal onClose={onClose} width={500} label="New support ticket">
      <div style={{ fontSize: 17, fontWeight: 600 }}>New support ticket</div>
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          margin: "4px 0 18px",
        }}
      >
        Goes straight to the Qverse platform queue — the SLA clock starts when
        the platform team sets its priority.
      </div>

      {chips && (
        <>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 7 }}>
            Category
          </div>
          {/*
            ABOVE the subject, because the category frames what the subject is
            about — and because B126 §7 prefixes the subject with it, so
            choosing after typing is choosing after the thing it labels.

            Real buttons with `aria-pressed`: the four are keyboard-reachable
            and the chosen one is announced, which a background colour alone
            cannot do.
          */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
              marginBottom: 12,
            }}
          >
            {bursaryChips().map(({ value, label }) => {
              const on = category === value

              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(value)}
                  style={{
                    font: "inherit",
                    fontSize: 12,
                    padding: "5px 10px",
                    borderRadius: 8,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    border: on
                      ? "1px solid var(--accent-brd)"
                      : "1px solid var(--line)",
                    background: on ? "var(--accent-soft)" : "transparent",
                    color: on ? "var(--txt)" : "var(--txt2)",
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </>
      )}

      <input
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        placeholder="Subject"
        style={{ ...FIELD, marginBottom: 12 }}
      />

      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt4)",
          marginBottom: 12,
        }}
      >
        Priority is set by the platform team when they pick it up — describe the
        impact below and triage follows from it.
      </div>

      {/* The placeholder asks for the three things the platform team will
          otherwise have to come back and ask for. */}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="What is happening, since when, and who it affects"
        rows={4}
        style={{ ...FIELD, resize: "vertical", marginBottom: 16 }}
      />

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            padding: "10px 6px",
            cursor: "pointer",
            border: "none",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (!ready) return
            /*
             * B126 §7's "[Category]" prefix, applied HERE rather than as the
             * officer types — the field holds their own words, and the prefix
             * is not something they have to type around or delete.
             *
             * `prefixedSubject` is idempotent and replaces a stale prefix,
             * which matters because this composer keeps its values: changing
             * the chip after typing must re-label rather than stack, and a
             * second attempt after a refused one must not double the prefix.
             */
            onRaise(
              chips
                ? {
                    subject: prefixedSubject(subject, category),
                    body: body.trim(),
                    category,
                  }
                : { subject: subject.trim(), body: body.trim() }
            )
          }}
          style={{
            marginLeft: "auto",
            background: ready ? "var(--accent)" : "var(--line-strong)",
            color: ready ? "#fff" : "var(--txt4)",
            fontSize: 13,
            fontWeight: 500,
            padding: "11px 20px",
            borderRadius: 11,
            cursor: ready ? "pointer" : "default",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          Raise ticket
        </button>
      </div>
    </Modal>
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
}
