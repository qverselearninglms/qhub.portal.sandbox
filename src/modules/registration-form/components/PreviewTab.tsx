"use client"

import { useState } from "react"

import { previewColour } from "@/modules/registration-form/components/branding-tab"
import { FieldRender } from "@/modules/registration-form/components/FieldRender"
import {
  type ProgrammeFacets,
  isProgrammeField,
  programmeControl,
} from "@/modules/registration-form/components/programme-control"
import {
  type Answer,
  visibleFields,
} from "@/modules/registration-form/components/field-renderer"
import {
  BACK_LABEL,
  CONTINUE_LABEL,
  type DeviceKey,
  PREVIEW_BANNER,
  PREVIEW_NOTE,
  clampStep,
  deviceChips,
  deviceFrame,
  previewSteps,
  showsBack,
  showsContinue,
  stepAfter,
  stepBefore,
  stepNumberLine,
} from "@/modules/registration-form/components/preview-tab"
import type { RegistrationDraft } from "@/modules/registration-form/types"

/**
 * THE PREVIEW TAB — S9A.7.
 *
 * AN IN-PROCESS RENDER OF THE DRAFT, which is a mechanism substitution rather
 * than a lift; preview-tab.ts holds the reasoning and the three things the
 * canvas draws that this does not.
 *
 * THE ANSWERS ARE LOCAL AND GO NOWHERE, which is what makes the banner's
 * promise true. They exist for one reason: conditional visibility cannot be
 * shown without somewhere to type, and a preview that hid every conditional
 * field would misrepresent the form it exists to show.
 *
 * NO `mayWrite` PROP, unlike every other tab. Nothing here writes, so there
 * is no control to disable and a reader previews exactly what a registrar
 * does. A prop taken and then ignored reads as an oversight.
 */
export function PreviewTab({
  draft,
}: {
  draft: RegistrationDraft | undefined
}) {
  const [device, setDevice] = useState<DeviceKey>("phone")
  const [stepIndex, setStepIndex] = useState(0)
  const [answers, setAnswers] = useState<Map<number, Answer>>(new Map())

  const steps = previewSteps(draft?.steps ?? [])
  const index = clampStep(stepIndex, steps.length)
  const step = steps[index]
  const frame = deviceFrame(device)
  const brand = previewColour(draft?.brand)
  const all = steps.flatMap((each) => each.fields)

  const facets: ProgrammeFacets = draft?.programmeFacets ?? {}

  /*
   * THE PROGRAMME ANSWER IS CLEARED WHEN IT LEAVES THE LIST, exactly as the
   * student's form does it (`:231`) — the preview exists to catch a form that
   * renders wrongly, so a rule it did not share would hide the drift it is
   * meant to show.
   */
  const answer = (id: number, value: Answer) =>
    setAnswers((held) => {
      const next = new Map(held).set(id, value)
      const programme = all.find(isProgrammeField)

      if (programme !== undefined && programme.id !== id) {
        const after = programmeControl({
          field: programme,
          fields: all,
          answers: next,
          facets,
          short: draft?.short ?? "",
          slug: draft?.slug ?? "",
        })

        if (after.stale) {
          next.set(programme.id, "")
        }
      }

      return next
    })

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 14,
        }}
      >
        {deviceChips(device).map((chip) => (
          <button
            key={chip.key}
            type="button"
            aria-pressed={chip.on}
            onClick={() => setDevice(chip.key)}
            style={{
              fontSize: 12.5,
              fontWeight: chip.on ? 600 : 500,
              color: chip.on ? "var(--txt)" : "var(--txt2)",
              background: chip.on ? "var(--accent-soft)" : "var(--panel)",
              border: `1px solid ${chip.on ? "var(--accent-brd)" : "var(--line-strong)"}`,
              padding: "7px 12px",
              borderRadius: 9,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {chip.label}
          </button>
        ))}
        <span style={{ fontSize: 11.5, color: "var(--txt4)", lineHeight: 1.5 }}>
          {PREVIEW_NOTE}
        </span>
      </div>

      <div
        style={{
          width: frame.width,
          maxWidth: "100%",
          margin: device === "phone" ? "0 auto" : undefined,
          borderRadius: frame.radius,
          overflow: "hidden",
          border: "1px solid var(--line-strong)",
          background: "#F7F8FA",
        }}
      >
        <div
          style={{
            background: "#151C26",
            color: "#fff",
            fontSize: 12,
            padding: "8px 16px",
            textAlign: "center",
          }}
        >
          {PREVIEW_BANNER}
        </div>

        <div style={{ padding: "18px 16px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 14,
            }}
          >
            {(draft?.brand?.logoUrl ?? null) === null ? (
              <div
                data-logo="none"
                style={{
                  width: 36,
                  height: 36,
                  flex: "0 0 36px",
                  borderRadius: 10,
                  background: "#fff",
                  border: "1px solid var(--line-strong)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontWeight: 700,
                  color: brand,
                }}
              >
                {draft?.short ?? ""}
              </div>
            ) : (
              <div
                data-logo="set"
                style={{
                  width: 36,
                  height: 36,
                  flex: "0 0 36px",
                  borderRadius: 10,
                  background: `#fff center/contain no-repeat url("${draft?.brand.logoUrl}")`,
                  border: "1px solid var(--line-strong)",
                }}
              />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                {draft?.school ?? ""}
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, color: brand }}>
                {draft?.brand?.title ?? ""}
              </div>
            </div>
          </div>

          {(draft?.brand?.welcome ?? "") === "" || index > 0 ? null : (
            /* The welcome text is the first step's only, as its own label
               says: "Welcome text (first step only)". */
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                lineHeight: 1.6,
                marginBottom: 14,
              }}
            >
              {draft?.brand.welcome}
            </div>
          )}

          {step === undefined ? null : (
            <>
              <div
                style={{
                  display: "flex",
                  gap: 4,
                  marginBottom: 12,
                }}
              >
                {steps.map((each, at) => (
                  <div
                    key={each.id}
                    title={each.title}
                    style={{
                      flex: 1,
                      height: 4,
                      borderRadius: 999,
                      background: at <= index ? brand : "var(--line-strong)",
                    }}
                  />
                ))}
              </div>

              <div
                style={{
                  fontSize: 10.5,
                  letterSpacing: ".07em",
                  color: "var(--txt4)",
                  fontFamily: "var(--font-geist-mono), monospace",
                }}
              >
                {stepNumberLine(index, steps.length)}
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, marginTop: 2 }}>
                {step.title}
              </div>
              {(step.description ?? "") === "" ? null : (
                <div
                  style={{
                    fontSize: 12.5,
                    color: "var(--txt2)",
                    marginTop: 6,
                    lineHeight: 1.6,
                  }}
                >
                  {step.description}
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                  marginTop: 16,
                }}
              >
                {visibleFields(all, step.fields, answers).map((field) => {
                  /* The programme question, rewritten before it is drawn. */
                  const drawn = isProgrammeField(field)
                    ? programmeControl({
                        field,
                        fields: all,
                        answers,
                        facets,
                        short: draft?.short ?? "",
                        slug: draft?.slug ?? "",
                      })
                    : null

                  return (
                    <FieldRender
                      key={field.id}
                      field={drawn?.field ?? field}
                      answer={
                        drawn?.stale === true ? "" : answers.get(field.id)
                      }
                      brand={brand}
                      onAnswer={(value) => answer(field.id, value)}
                      optionLabels={drawn?.labels}
                    />
                  )
                })}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 20,
                }}
              >
                {showsBack(index) ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex(stepBefore(index))}
                    style={{
                      fontSize: 13.5,
                      color: "var(--txt2)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 11,
                      padding: "11px 16px",
                      background: "#fff",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {BACK_LABEL}
                  </button>
                ) : null}

                {/*
                  NO CONTINUE ON THE LAST STORED STEP, because the step it
                  would move to is Review & submit and that is not built. The
                  canvas always draws it; this is the visible edge of the
                  accepted gap.
                */}
                {showsContinue(index, steps.length) ? (
                  <button
                    type="button"
                    onClick={() => setStepIndex(stepAfter(index, steps.length))}
                    style={{
                      marginLeft: "auto",
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: "#fff",
                      background: brand,
                      border: "none",
                      borderRadius: 11,
                      padding: "12px 18px",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    {CONTINUE_LABEL}
                  </button>
                ) : null}
              </div>
            </>
          )}

          <div
            style={{
              fontSize: 11,
              color: "var(--txt4)",
              marginTop: 18,
              textAlign: "center",
            }}
          >
            {draft?.footer?.notice ?? ""}
          </div>
        </div>
      </div>
    </div>
  )
}
