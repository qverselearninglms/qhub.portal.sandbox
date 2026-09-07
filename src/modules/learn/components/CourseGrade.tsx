"use client"

import type { CourseGradeCard } from "@/modules/learn/data/courseGrade"

/**
 * A course's own Grades tab, lifted from the bundle 29 canvas (Q126).
 *
 * Three cards, and nothing that claims a breakdown the schemes do not record.
 * The footnote is the whole point of the change: a paper sat in QHub carries
 * its own mark on its own row, and whether that mark folds into CA is the
 * institution's decision — not something this screen may assert on their
 * behalf by drawing a "Quizzes 25%" component nobody configured.
 */

export function CourseGrade({ cards }: { cards: CourseGradeCard[] }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "20px 22px",
      }}
    >
      <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 14 }}>
        Continuous assessment plus exam, bounded by your programme&apos;s
        grading scheme — released by the registry once per semester
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 14,
        }}
      >
        {cards.map((card) => (
          <div
            key={card.label}
            style={{
              border: "1px solid var(--line)",
              borderRadius: 14,
              padding: "14px 16px",
            }}
          >
            <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
              {card.label}
            </div>
            <div
              style={{
                fontSize: 22,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                color: card.tone === "measured" ? "var(--txt)" : "var(--txt4)",
                marginTop: 6,
              }}
            >
              {card.value}
            </div>
            {card.sub !== "" && (
              <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 3 }}>
                {card.sub}
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 14 }}>
        Quiz and exam papers you sit in Qverse carry their own marks on their
        own rows in Quizzes &amp; exams — how they fold into CA is your
        institution&apos;s decision.
      </div>
    </div>
  )
}
