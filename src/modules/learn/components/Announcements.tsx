"use client"

import { useEscape } from "@/modules/learn/useEscape"

import { useState } from "react"

import { excerpt } from "@/modules/learn/excerpt"

/**
 * Announcements reaching this student, lifted from the bundle 25 canvas.
 *
 * Three sources sit in one list — the registry, the platform, and a lecturer —
 * and the kind chip says which, because "planned maintenance" from Qverse and
 * "registration closes Friday" from the registry need different reactions.
 */

export type Announcement = {
  kind: "GENERAL" | "MAINTENANCE" | "COURSE"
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
}

const TONE: Record<Announcement["kind"], [string, string]> = {
  GENERAL: ["var(--accent)", "var(--accent-soft)"],
  MAINTENANCE: ["var(--warn)", "var(--warn-bg)"],
  COURSE: ["var(--series2)", "var(--warn-bg)"],
}

export function Announcements({ items }: { items: Announcement[] }) {
  const [open, setOpen] = useState<number | null>(null)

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
        {items.map((a, i) => {
          const [tone, background] = TONE[a.kind]
          const { text, expandable } = excerpt(a.body)

          // A row with nothing further to show is not a control. Same row,
          // same rule the rest of the product follows: an affordance that
          // opens onto what the reader is already looking at is worse than
          // no affordance, so the element stops being a button and stops
          // claiming a pointer.
          const Row = expandable ? "button" : "div"

          return (
            <Row
              key={i}
              {...(expandable
                ? { type: "button" as const, onClick: () => setOpen(i) }
                : {})}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 13,
                padding: "14px 0",
                borderBottom: "1px solid var(--line)",
                width: "100%",
                border: "none",
                borderBottomWidth: 1,
                borderBottomStyle: "solid",
                borderBottomColor: "var(--line)",
                background: "transparent",
                textAlign: "left",
                fontFamily: "inherit",
                cursor: expandable ? "pointer" : "default",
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
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>{a.title}</div>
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
          )
        })}
      </div>

      {open !== null && (
        <Modal item={items[open]!} onClose={() => setOpen(null)} />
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
