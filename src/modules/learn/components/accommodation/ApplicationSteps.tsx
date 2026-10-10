"use client"

import type { ApplicationStep } from "@/modules/learn/data/accommodationTracker"

/**
 * The five-dot progress rail (SA:1234-1246).
 *
 * SHARED CHROME AND NOT ONE OF THE SEVEN STATES. `acStepsOn` is `!formOn &&
 * !!a` (js:668), so the rail is drawn above whatever card the status selects —
 * including above the intro card, for a student whose application is WITHDRAWN.
 * That is the canvas's own behaviour and the only case where the rail co-exists
 * with a no-application state; the rail is therefore its own component and the
 * integration pass decides when to draw it, not any one state's card.
 *
 * ITS CARD IS NOT `AccCard`. The drawn block carries `padding` TWICE —
 * "padding:20px 22px; padding:16px 22px" — and the second declaration wins, so
 * this one card is 16px tall-side rather than the module's 20px. Lifted as the
 * cascade resolves it, which is the same reading `ConditionRecordedCard` took
 * of the same duplication.
 */
export function ApplicationSteps({ steps }: { steps: ApplicationStep[] }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "16px 22px",
      }}
    >
      <div style={{ display: "flex" }}>
        {steps.map((step) => (
          <div key={step.label} style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 999,
                  background: step.dot,
                  flex: "0 0 12px",
                }}
              />
              {step.lineOn ? (
                <span
                  style={{
                    flex: 1,
                    height: 2,
                    background: step.line,
                    margin: "0 6px",
                  }}
                />
              ) : null}
            </div>

            <div
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: step.color,
                marginTop: 8,
                paddingRight: 8,
              }}
            >
              {step.label}
            </div>

            {/*
              A step whose instant the API did not send draws no sub. The dot,
              the label and the rule are still true — the step happened, or is
              going to — so the row stands and the line under it does not.
            */}
            {step.sub === null ? null : (
              <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}>
                {step.sub}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
