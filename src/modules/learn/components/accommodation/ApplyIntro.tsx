"use client"

import {
  HALLS_OPEN_SUB,
  HALLS_OPEN_TITLE,
  HOW_IT_WORKS,
  START_LABEL,
  type ApplyIntroModel,
} from "@/modules/learn/data/accommodationIntro"
import { AccCard } from "@/modules/learn/components/accommodation/controls"

/**
 * "Before applying" — the two-card grid at `Student App.dc.html`:1250-1268.
 *
 * Pure: the model in, the drawn cards out, and the one control's handler is the
 * caller's. The canvas's `acIntro.start` closes over the student's draft state
 * (`set({ form: true, step: 0, … })`, accommodation.js:683), which belongs to
 * the form, not to this card.
 *
 * NO CLASSES TO PORT. The canvas styles this whole region with inline `style`
 * attributes and names no class on any of its eleven elements, so there is
 * nothing in the page's own `<style>` block that this markup depends on. Every
 * custom property it does read — `--card`, `--shadow-card`, `--txt2`, `--txt3`,
 * `--txt4`, `--line`, `--accent`, `--neg`, `--panel` — is defined in
 * `learn-tokens.css` in both themes.
 */
export function ApplyIntro({
  model,
  onStart,
}: {
  model: ApplyIntroModel
  /** Opens the five-step form. Refused here while `startOk` is false. */
  onStart: () => void
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1fr)",
        gap: 16,
        alignItems: "start",
      }}
    >
      <AccCard>
        {/*
          Title and sub are dropped rather than half-drawn: `applyIntro` returns
          null for each when a part of it is not served, and the slice report
          carries what the drawn card should say instead.
        */}
        {model.title === null ? null : (
          <div style={{ fontSize: 17, fontWeight: 600 }}>{model.title}</div>
        )}

        {model.sub === null ? null : (
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            {model.sub}
          </div>
        )}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginTop: 16,
          }}
        >
          {/*
            Two rows, not the canvas's three. The gender row has drawn copy for
            "F" only and the outstanding-fees row has no served fact at all, so
            `introChecks` omits each where it cannot tell the truth; both are in
            the slice report.
          */}
          {model.checks.map((check) => (
            <div
              key={check.text}
              style={{ display: "flex", gap: 10, fontSize: 13 }}
            >
              <span
                style={{ color: check.tone, fontWeight: 700, width: 14 }}
                aria-hidden
              >
                {check.mark}
              </span>
              <span>{check.text}</span>
            </div>
          ))}
        </div>

        <div style={{ fontSize: 12, fontWeight: 600, marginTop: 18 }}>
          {HOW_IT_WORKS}
        </div>

        {model.steps.map((step) => (
          <div
            key={step}
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              padding: "6px 0",
              borderBottom: "1px solid var(--line)",
              lineHeight: 1.5,
            }}
          >
            {step}
          </div>
        ))}

        <div style={{ display: "flex", marginTop: 18 }}>
          {/*
            A real <button> with the UA chrome reset, which is this repo's
            settled translation of the canvas's `<div onClick>` (controls.tsx) —
            a keyboard cannot reach a div. Its geometry is this control's own
            11px/20px and not `PrimaryButton`'s 10px/18px, and `disabled`
            carries the canvas's `start: () => eligible && …`, whose handler
            returns early for an ineligible student.
          */}
          <button
            type="button"
            disabled={!model.startOk}
            onClick={onStart}
            style={{
              border: 0,
              font: "inherit",
              textAlign: "left",
              background: model.startBg,
              color: model.startColor,
              fontSize: 13,
              fontWeight: 500,
              padding: "11px 20px",
              borderRadius: 11,
              cursor: model.startOk ? "pointer" : "default",
            }}
          >
            {START_LABEL}
          </button>
        </div>
      </AccCard>

      <AccCard>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{HALLS_OPEN_TITLE}</div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
          {HALLS_OPEN_SUB}
        </div>

        {/*
          The list is the API's as served: `GET /me/halls` already excludes the
          other gender and the halls closed to allocation (controller:292-296),
          which is the whole of the canvas's `myH` filter (js:662). No client
          filter runs here, and an empty catalogue draws no rows.
        */}
        {model.halls.map((hall) => (
          <div
            key={hall.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "11px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>{hall.name}</div>
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 1,
                }}
              >
                {hall.meta}
              </div>
            </div>
            {/*
              A hall whose room type this cycle has not priced carries a null
              fee, and the canvas pipes a number straight through `naira()` — so
              there is no drawn copy for an unpriced hall. The row stands,
              because the name and the room type are true and the bed is really
              choosable (catalogue test:390-394); the figure is omitted and
              reported, never drawn as ₦0.
            */}
            <div
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 12.5,
              }}
            >
              {hall.fee}
            </div>
          </div>
        ))}
      </AccCard>
    </div>
  )
}
