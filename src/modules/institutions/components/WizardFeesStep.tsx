"use client"

import {
  CONTRACT_AMOUNT_SECTION,
  CONTRACT_FAMILIES,
  CONTRACT_OWNER_SECTION,
  type ContractFeeKey,
  type ContractFeeTerm,
  type ContractFeeTerms,
  raisedWhenLabel,
} from "@/modules/institutions/components/wizardContract"
import { ownerChips } from "@/modules/institutions/drawer/feeContractChips"

/**
 * THE WIZARD'S STEP 4 — Fees & contract (B140 §1 and §4).
 *
 * ===================================================================
 * WHAT IS DRAWN HERE AND WHAT IS COMPOSED
 * ===================================================================
 * The canvas draws this step as an `<iframe>` of the whole Fee Contract Setup
 * screen; `wizardContract.ts` records why that cannot run before the school's
 * database exists. So every PIECE below is lifted from that screen as the
 * drawer already lifted it — the knob is `Fee Contract Setup.dc.html`'s
 * `knob(on, toggle)` as FeesContractTab draws it (34×18, accent when on, the
 * dot at 18px or 2px), the owner chips are `ownerChips`, the headings are the
 * builder's own §1 and §5, the amount field is FeeEditor's `Money`, and the
 * switched-off line is the builder's sentence. The ARRANGEMENT is the
 * builder's arrangement with the sections §4 leaves out of the wizard
 * removed.
 *
 * WHAT IS OWED A DRAWING (design gap): a treatment for this step as a form
 * rather than an embed. Until then nothing here is a new visual decision —
 * every token, word and shape is one already drawn for the same three fees.
 *
 * ===================================================================
 * UNCONTROLLED AMOUNT, COMMITTED ON BLUR
 * ===================================================================
 * FeeEditor's `Money` does the same thing and for a reason worth repeating: a
 * controlled money input re-parses on every keystroke, so the "." in "25.5"
 * vanishes as it is typed (`Number("25.") === 25`). `defaultValue` with a
 * `key` that changes when the stored figure does, committing `onBlur`, is the
 * drawn control's own behaviour.
 */

const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "18px 20px",
}

const SECTION: React.CSSProperties = {
  fontSize: 11,
  fontFamily: "'Geist Mono', monospace",
  letterSpacing: ".08em",
  color: "var(--accent)",
}

/**
 * `FeeEditor.tsx:419-463`, copied rather than imported.
 *
 * NOT A SECOND VISUAL DECISION: every value below is that component's, to the
 * 72px field and the `'Geist Mono'` stack. Copied because it is a module-
 * private helper of a 521-line editor and exporting it to reach it here would
 * widen that file's surface for one caller — the same reason this step already
 * carries its own `CARD` and `SECTION` rather than importing the drawer's.
 *
 * Uncontrolled and committed on blur, which is this step's amount field's own
 * behaviour and for the reason the header gives: a controlled number input
 * re-parses every keystroke.
 */
function Percent({
  label,
  suffix,
  value,
  onCommit,
}: {
  label: string
  suffix: string
  value: number
  onCommit: (value: number) => void
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        marginTop: 12,
        fontSize: 13,
        flexWrap: "wrap",
      }}
    >
      <span style={{ color: "var(--txt3)" }}>{label}</span>
      <input
        type="number"
        defaultValue={value}
        key={value}
        aria-label={label}
        onBlur={(event) => {
          const next = Number(event.currentTarget.value)
          if (Number.isFinite(next) && next !== value) onCommit(next)
        }}
        style={{
          width: 72,
          background: "var(--panel)",
          border: "1px solid var(--line-strong)",
          borderRadius: 9,
          padding: "7px 9px",
          fontFamily: "'Geist Mono', monospace",
          fontSize: 12.5,
          color: "var(--txt)",
        }}
      />
      <span style={{ color: "var(--txt3)" }}>{suffix}</span>
    </div>
  )
}

export function WizardFeesStep({
  terms,
  short,
  errors,
  onPatch,
}: {
  terms: ContractFeeTerms
  /** The school's short name, which the owner chips name. */
  short: string
  /** The schema's refusal per family, keyed the way the families are. */
  errors: Partial<Record<ContractFeeKey, string | undefined>>
  onPatch: (key: ContractFeeKey, patch: Partial<ContractFeeTerm>) => void
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {CONTRACT_FAMILIES.map((family) => {
        const term = terms[family.key]

        return (
          <div key={family.key} style={{ ...CARD, position: "relative" }}>
            <div
              style={{
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: "-0.01em",
              }}
            >
              {family.name}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}>
              {raisedWhenLabel(family.raisedWhen)}
            </div>

            {/*
              THE KNOB, as FeesContractTab draws it. A `role="switch"` and not
              a styled div, so a keyboard and a screen reader get the same
              control the mouse does.
            */}
            <button
              type="button"
              role="switch"
              aria-checked={term.isActive}
              aria-label={`${term.isActive ? "Switch off" : "Switch on"} ${family.name}`}
              onClick={() => onPatch(family.key, { isActive: !term.isActive })}
              style={{
                position: "absolute",
                top: 20,
                right: 20,
                width: 34,
                height: 18,
                flex: "0 0 34px",
                borderRadius: 999,
                border: "none",
                padding: 0,
                cursor: "pointer",
                background: term.isActive
                  ? "var(--accent)"
                  : "var(--line-strong)",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 2,
                  left: term.isActive ? 18 : 2,
                  width: 14,
                  height: 14,
                  borderRadius: 999,
                  background: "var(--card)",
                  display: "block",
                }}
              />
            </button>

            {!term.isActive && (
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--warn)",
                  background: "var(--warn-bg)",
                  borderRadius: 10,
                  padding: "9px 12px",
                  marginTop: 10,
                }}
              >
                Switched off — Qverse doesn&apos;t collect this fee for {short}.
                Settings are kept if you switch it back on.
              </div>
            )}

            <div style={{ ...SECTION, marginTop: 18 }}>
              {CONTRACT_OWNER_SECTION}
            </div>
            <div
              style={{
                display: "flex",
                gap: 6,
                marginTop: 8,
                flexWrap: "wrap",
              }}
            >
              {ownerChips(short).map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() =>
                    onPatch(family.key, {
                      revenueOwner:
                        chip.value as ContractFeeTerm["revenueOwner"],
                    })
                  }
                  style={{
                    fontSize: 12,
                    padding: "7px 12px",
                    borderRadius: 999,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    color:
                      term.revenueOwner === chip.value
                        ? "var(--accent)"
                        : "var(--txt3)",
                    background:
                      term.revenueOwner === chip.value
                        ? "var(--accent-soft)"
                        : "var(--panel)",
                    border: `1px solid ${
                      term.revenueOwner === chip.value
                        ? "var(--accent-brd)"
                        : "var(--line-strong)"
                    }`,
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/*
              QVERSE'S SHARE, when the owner is the split chip — lifted whole
              from `FeeEditor.tsx:156-161`, where it has always been drawn
              beside these same chips. Same label, same suffix sentence, same
              `Percent` shape, same `?? 0`.

              IT WAS THE MISSING HALF OF A DRAWN PAIR, and that is the whole
              defect it closes. The wizard lifted `ownerChips` — which offers
              "Split between Qverse and {short}" — without the control that
              makes the answer complete. An operator could therefore pick the
              split, continue, and watch provisioning build a database, seed
              ten steps, invite the primary admin and then roll the whole
              school back: `FeeOwnership::normalise()` refuses a share-less
              split on save, and `contract_fees_seeded` is step eleven of
              twelve.
            */}
            {term.revenueOwner === "SPLIT" && (
              <Percent
                label="Qverse keeps"
                suffix={`% · ${short} gets ${100 - (term.splitPct ?? 0)}%`}
                value={term.splitPct ?? 0}
                onCommit={(next) => onPatch(family.key, { splitPct: next })}
              />
            )}

            <div style={{ ...SECTION, marginTop: 18 }}>
              {CONTRACT_AMOUNT_SECTION}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginTop: 10,
                fontSize: 13,
                flexWrap: "wrap",
              }}
            >
              <span style={{ color: "var(--txt3)" }}>₦</span>
              <input
                type="number"
                step="0.01"
                min="0"
                key={term.amount ?? "unpriced"}
                defaultValue={term.amount ?? ""}
                aria-label={`${family.name} amount`}
                onBlur={(event) => {
                  const raw = event.currentTarget.value.trim()
                  const next = raw === "" ? null : Number(raw)

                  // An unparseable figure is left alone rather than stored as
                  // NaN: the field keeps what was typed and the schema's
                  // refusal is what speaks.
                  if (next !== null && !Number.isFinite(next)) return

                  if (next !== term.amount) {
                    onPatch(family.key, { amount: next })
                  }
                }}
                style={{
                  width: 140,
                  background: "var(--panel)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 9,
                  padding: "7px 9px",
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 12.5,
                  color: "var(--txt)",
                }}
              />
            </div>

            {errors[family.key] !== undefined && (
              <div
                style={{
                  fontSize: 12,
                  color: "var(--neg)",
                  marginTop: 8,
                }}
              >
                {errors[family.key]}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
