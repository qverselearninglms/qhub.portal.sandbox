"use client"

import { useState } from "react"
import { toast } from "sonner"

import { REFUSAL_FALLBACK } from "@/modules/registration-form/components/refusal-copy"
import {
  ADMISSION_CHECK,
  AFTER_SUBMITTING,
  CLEAR_LABEL,
  CLOSES_LABEL,
  FEES_NOTE,
  FEES_ON_SUBMIT,
  FEES_PRICED_ON_REVIEW,
  INDIGENE_LABEL,
  LATE_LABEL,
  MATRIC_FORMAT_LABEL,
  MESSAGE_LABEL,
  OPENS_LABEL,
  SESSION_LABEL,
  SESSION_UNCHOSEN,
  WHEN_ITS_OPEN,
  WINDOW_NOTE,
  dateError,
  indigeneOptions,
  lateNote,
  matricNote,
  matricPatternToSend,
  sessionOptions,
  settingsToggles,
} from "@/modules/registration-form/components/settings-tab"
import { useUpdateSettings } from "@/modules/registration-form/hooks/use-registration-form"
import type { RegistrationDraft } from "@/modules/registration-form/types"

const CARD = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "16px 18px",
} as const

const HEADING = { fontSize: 14, fontWeight: 600 } as const

const LABEL = {
  fontSize: 12,
  color: "var(--txt3)",
  marginBottom: 6,
} as const

const BOX = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "8px 11px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
} as const

const NOTE = {
  fontSize: 11.5,
  color: "var(--txt4)",
  marginTop: 8,
  lineHeight: 1.5,
} as const

/**
 * THE SETTINGS TAB — S9A.6.
 *
 * TEXT COMMITS ON BLUR, SWITCHES AND DATES ON CHANGE, which is this module's
 * settled split: a value chosen from a closed control is complete the moment
 * it is chosen, and a PATCH per keystroke would write every half-typed
 * session string.
 *
 * REFUSALS ARE TOASTS HERE, not inline. The canvas gives these controls
 * inline notes for the states it predicts (the late window's three, the
 * closing-date error) but no refusal slot, and B110's inline placement rule
 * covers the field inspector. A toast is what the step strip and the step
 * editor already do with a refused write.
 *
 * WHAT IS MISSING AND WHY IS IN settings-tab.ts: the fee quote, the sample
 * student and the semesters input.
 */
export function SettingsTab({
  draft,
  mayWrite,
}: {
  draft: RegistrationDraft | undefined
  mayWrite: boolean
}) {
  const save = useUpdateSettings()
  const settings = draft?.settings

  const [pattern, setPattern] = useState(settings?.matricPattern ?? "")
  const [message, setMessage] = useState(settings?.afterSubmitMessage ?? "")

  const commit = (patch: Record<string, unknown>) =>
    save.mutate(patch, {
      onError: () =>
        /*
         * NO SENTENCE TO SHOW. The settings write answers either a framework
         * validation 422 (clearing one of the three boxes that are `string`
         * without `nullable`) or a guard refusal, and neither carries drawn
         * copy for this surface — so it falls to B144 §A5's one line.
         */
        toast.error(REFUSAL_FALLBACK),
    })

  const dates = dateError(settings)
  const late = lateNote(settings)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={CARD}>
        <div style={HEADING}>{WHEN_ITS_OPEN}</div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 10,
            marginTop: 12,
          }}
        >
          <div>
            <div style={LABEL}>{SESSION_LABEL}</div>
            <select
              value={settings?.sessionId ?? ""}
              onChange={(event) =>
                /*
                 * ON CHANGE, NOT ON BLUR. This tab's settled split is that a
                 * value chosen from a closed control is complete the moment it
                 * is chosen — the blur commit above it existed only because a
                 * PATCH per keystroke would write every half-typed session
                 * string, and there are no keystrokes any more.
                 */
                commit({ sessionId: Number(event.target.value) })
              }
              disabled={!mayWrite}
              aria-label={SESSION_LABEL}
              style={BOX}
            >
              {/*
                THE EMPTY OPTION IS DRAWN ONLY WHILE NOTHING IS CHOSEN, so a
                form that has a session cannot be set back to none by a stray
                click — the publish gate's own sentence is the way out of that
                state, not a blank row in the list.
              */}
              {settings?.sessionId == null && (
                <option value="">{SESSION_UNCHOSEN}</option>
              )}

              {sessionOptions(settings).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div style={LABEL}>{OPENS_LABEL}</div>
            <input
              type="date"
              value={settings?.opensOn ?? ""}
              onChange={(event) => commit({ opensOn: event.target.value })}
              disabled={!mayWrite}
              aria-label={OPENS_LABEL}
              style={BOX}
            />
          </div>

          <div>
            <div style={LABEL}>{CLOSES_LABEL}</div>
            <input
              type="date"
              value={settings?.closesOn ?? ""}
              onChange={(event) => commit({ closesOn: event.target.value })}
              disabled={!mayWrite}
              aria-label={CLOSES_LABEL}
              style={BOX}
            />
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            marginTop: 12,
            fontSize: 12.5,
          }}
        >
          <span style={{ color: "var(--txt3)" }}>{LATE_LABEL}</span>
          <input
            type="date"
            value={settings?.lateUntil ?? ""}
            onChange={(event) => commit({ lateUntil: event.target.value })}
            disabled={!mayWrite}
            aria-label={LATE_LABEL}
            style={{ ...BOX, width: "auto" }}
          />
          {mayWrite && (settings?.lateUntil ?? null) !== null ? (
            <button
              type="button"
              /* The null this sends IS the Clear control — `lateUntil` is the
                 one settings key that is nullable, for exactly this. */
              onClick={() => commit({ lateUntil: null })}
              style={{
                fontSize: 12,
                color: "var(--accent)",
                cursor: "pointer",
                background: "none",
                border: "none",
                padding: 0,
                fontFamily: "inherit",
              }}
            >
              {CLEAR_LABEL}
            </button>
          ) : null}
          <span
            style={{
              color: late.refusing ? "var(--neg)" : "var(--txt4)",
              fontSize: 11.5,
            }}
          >
            {late.text}
          </span>
        </div>

        {dates === null ? null : (
          <div
            role="alert"
            style={{ fontSize: 11.5, color: "var(--neg)", marginTop: 8 }}
          >
            {dates}
          </div>
        )}

        <div style={NOTE}>{WINDOW_NOTE}</div>
      </div>

      <div style={CARD}>
        <div style={HEADING}>{ADMISSION_CHECK}</div>

        <div style={{ ...LABEL, marginTop: 12 }}>{MATRIC_FORMAT_LABEL}</div>
        <input
          value={pattern}
          onChange={(event) =>
            setPattern(matricPatternToSend(event.target.value))
          }
          onBlur={() =>
            pattern !== (settings?.matricPattern ?? "") &&
            commit({ matricPattern: pattern })
          }
          disabled={!mayWrite}
          aria-label={MATRIC_FORMAT_LABEL}
          style={{ ...BOX, fontFamily: "var(--font-geist-mono), monospace" }}
        />
        <div style={NOTE}>{matricNote(settings?.matricExample ?? "")}</div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            marginTop: 14,
          }}
        >
          {settingsToggles(settings).map((toggle) => (
            <div
              key={toggle.key}
              style={{ display: "flex", alignItems: "flex-start", gap: 10 }}
            >
              <button
                type="button"
                role="switch"
                aria-checked={toggle.on}
                aria-label={toggle.label}
                disabled={!mayWrite}
                onClick={() => commit({ [toggle.key]: !toggle.on })}
                style={{
                  position: "relative",
                  width: 34,
                  height: 18,
                  flex: "0 0 34px",
                  marginTop: 2,
                  borderRadius: 999,
                  background: toggle.on
                    ? "var(--accent)"
                    : "var(--line-strong)",
                  cursor: mayWrite ? "pointer" : "default",
                  border: "none",
                  padding: 0,
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: 2,
                    left: toggle.on ? 18 : 2,
                    width: 14,
                    height: 14,
                    borderRadius: 999,
                    background: "#fff",
                    boxShadow: "0 1px 3px rgba(8,12,18,.3)",
                  }}
                />
              </button>
              <div>
                <div style={{ fontSize: 13 }}>{toggle.label}</div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 2,
                    lineHeight: 1.5,
                  }}
                >
                  {toggle.sub}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div style={CARD}>
        <div style={HEADING}>{FEES_ON_SUBMIT}</div>
        <div style={NOTE}>{FEES_NOTE}</div>

        {/*
          B222 §9: THE NAMES, AND DELIBERATELY NO AMOUNTS.

          The registrar has no applicant to price for. This card used to be
          held open for a contract line and priced rows against a sample
          student who had no production source; B222 removed both from the
          builder canvas (`:303-305`) and sent the pricing to the applicant's
          own Review, where the answers that price it exist.

          NOTHING IS DRAWN WHEN NOTHING IS NAMED — not a heading over an empty
          list, and not the sentence promising prices on Review. A school that
          raises no fee on submit is a real state, and the sentence would
          describe a step that prices nothing.

          THE KEY IS OPTIONAL, because a version published before it existed
          has no entry and `?? []` is the only reading of that which is not a
          crash.
        */}
        {(settings?.feesOnSubmit ?? []).length > 0 && (
          <>
            <div style={{ ...NOTE, marginTop: 10 }}>
              {FEES_PRICED_ON_REVIEW}
            </div>
            {(settings?.feesOnSubmit ?? []).map((name) => (
              <div
                key={name}
                style={{
                  display: "flex",
                  gap: 10,
                  padding: "8px 0",
                  borderBottom: "1px solid var(--line)",
                  fontSize: 12.5,
                }}
              >
                <span style={{ flex: 1 }}>{name}</span>
              </div>
            ))}
          </>
        )}

        <div style={{ ...LABEL, marginTop: 14 }}>{INDIGENE_LABEL}</div>
        <select
          value={settings?.indigeneState ?? ""}
          onChange={(event) => commit({ indigeneState: event.target.value })}
          disabled={!mayWrite}
          aria-label={INDIGENE_LABEL}
          style={BOX}
        >
          {indigeneOptions().map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
      </div>

      <div style={CARD}>
        <div style={HEADING}>{AFTER_SUBMITTING}</div>
        <div style={{ ...LABEL, marginTop: 12 }}>{MESSAGE_LABEL}</div>
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onBlur={() =>
            message !== (settings?.afterSubmitMessage ?? "") &&
            commit({ afterSubmitMessage: message })
          }
          disabled={!mayWrite}
          rows={3}
          aria-label={MESSAGE_LABEL}
          style={{ ...BOX, resize: "vertical" }}
        />
      </div>
    </div>
  )
}
