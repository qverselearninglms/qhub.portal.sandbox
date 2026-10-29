"use client"

import { serverWords } from "@/lib/api-error"
import { naira } from "@/modules/institutions/drawer/feeContractMoney"
import {
  useAddRule,
  useEditRule,
  useMoveRuleUp,
  useRemoveRule,
  useFeeRules,
} from "@/modules/institutions/hooks/use-fee-rules"
import type {
  WireRule,
  WireRuleDimension,
} from "@/modules/institutions/services/feeRules"

/**
 * THE RULE LADDER — the canvas's §5 "Varies by student".
 *
 * Lifted from Fee Contract Setup.dc.html:198-217. One row reads: index · "If"
 * · dimension · "is" · value · "→ ₦" · amount · [↑] · ✕, and the ladder is
 * followed by "+ Add rule".
 *
 * ORDER IS THE DATA. Rules are checked top to bottom and the first match sets
 * the price, so moving a row changes what a cohort is charged. That is why
 * there is a move control at all, why it is a verb rather than an editable
 * position, and why the server answers the WHOLE ladder after a move or a
 * remove — both renumber, so rules the operator never touched have moved.
 *
 * UP ONLY, and hidden on row 1. Every reordering is reachable by moving the
 * row that should be higher; the API refuses a row already first with
 * FEE_RULE_ALREADY_FIRST, so the control is hidden rather than left to fail.
 *
 * THE AMOUNT FIELD IS NAIRA AND THE WIRE IS KOBO. The canvas draws "→ ₦" and
 * a plain number (:208); the API takes `amountMinor`, an integer in kobo. The
 * ×100 happens here and nowhere else — and it is the opposite way round from
 * the fee's own amount on the same card, which goes out as naira. Sending
 * naira to `amountMinor` would price a cohort at a hundredth of the intended
 * rate, and nothing would refuse it because the figure is a valid integer.
 */

const ROW: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  background: "var(--panel)",
  borderRadius: 11,
  padding: "8px 10px",
  flexWrap: "wrap",
}

const CONTROL: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 8,
  padding: "6px 8px",
  fontSize: 12.5,
  color: "var(--txt)",
  fontFamily: "inherit",
}

const WORD: React.CSSProperties = { fontSize: 12.5, color: "var(--txt3)" }

const ICON_BUTTON: React.CSSProperties = {
  fontSize: 12,
  padding: "4px 7px",
  cursor: "pointer",
  background: "transparent",
  border: "none",
  fontFamily: "inherit",
}

export function RuleLadder({
  tenantId,
  feeTypeId,
  flatAmountMinor,
  short,
}: {
  tenantId: number
  feeTypeId: number
  /** The fee's own rate — what a student matching no rule pays. */
  flatAmountMinor: number
  /** The school's short name, which B127 §8's note names twice. */
  short: string
}) {
  const { data, isLoading, error } = useFeeRules(tenantId, feeTypeId)
  const add = useAddRule(tenantId, feeTypeId)
  const edit = useEditRule(tenantId, feeTypeId)
  const remove = useRemoveRule(tenantId, feeTypeId)
  const moveUp = useMoveRuleUp(tenantId, feeTypeId)

  const refusal =
    serverWords(add.error) ??
    serverWords(edit.error) ??
    serverWords(remove.error) ??
    serverWords(moveUp.error)

  if (isLoading) {
    return <Note>Loading this fee&apos;s rules…</Note>
  }

  if (error || !data) {
    return <Note>{serverWords(error) ?? "That ladder could not be read."}</Note>
  }

  /*
   * B127 §8 DRAWS THIS, and it replaces the placeholder copy that shipped
   * before the treatment existed.
   *
   * `noCatOn` is the canvas's own condition (:471 / :217): the note appears
   * when faculty, level AND programme type are all empty. State of origin is
   * never in it — its buckets are derived per student, so it always has
   * values, which is why "no dimension can carry a rule" is not a state that
   * exists and the copy I wrote for it is gone.
   */
  const valuesFor = (dimension: string) =>
    data.dimensions.find((d) => d.dimension === dimension)?.allowed ?? []

  const noCatalogue =
    valuesFor("faculty").length === 0 &&
    valuesFor("level").length === 0 &&
    valuesFor("ptype").length === 0

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 12, color: "var(--txt3)", lineHeight: 1.5 }}>
        Checked top to bottom — the first rule that matches a student sets their
        amount.
      </div>

      {refusal && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--neg)",
            background: "var(--neg-bg)",
            borderRadius: 10,
            padding: "9px 12px",
            marginTop: 10,
          }}
        >
          {refusal}
        </div>
      )}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          marginTop: 10,
        }}
      >
        {data.rules.map((rule) => (
          <Row
            key={rule.id}
            rule={rule}
            dimensions={data.dimensions}
            canMoveUp={rule.position > 1}
            onDimension={(dimension) =>
              edit.mutate({ ruleId: rule.id, body: { dimension } })
            }
            onValue={(value) =>
              edit.mutate({ ruleId: rule.id, body: { value } })
            }
            onAmount={(majorUnits) =>
              edit.mutate({
                ruleId: rule.id,
                // NAIRA in the field, KOBO on the wire. The one conversion.
                body: { amountMinor: Math.round(majorUnits * 100) },
              })
            }
            onMoveUp={() => moveUp.mutate(rule.id)}
            onRemove={() => remove.mutate(rule.id)}
          />
        ))}
      </div>

      {data.rules.length === 0 && (
        <Note>No rules yet, so everyone pays {naira(flatAmountMinor)}.</Note>
      )}

      {/*
       * B127 §8, verbatim, and ABOVE "+ Add rule" as drawn (:217).
       */}
      {noCatalogue && (
        <div
          style={{
            fontSize: 12,
            color: "var(--txt2)",
            background: "var(--panel)",
            borderRadius: 10,
            padding: "9px 12px",
            marginTop: 8,
            lineHeight: 1.5,
          }}
        >
          Only <b style={{ fontWeight: 600 }}>State of origin</b> can carry a
          rule yet — {short} has no faculties, levels or programme types
          recorded. Add them in Programmes &rarr; Faculties &amp; departments,
          then come back to price by them.
        </div>
      )}

      {/*
       * A SINGLE LINK, and the DIMENSION IS CHOSEN FOR THE OPERATOR —
       * B127 §8's `addRule`: level when the school has levels, else state.
       *
       * This replaces a select-and-add I had reasoned my way into on the
       * grounds that the create body carries only a dimension so the choice
       * must be the operator's. Design has decided it is not: the row's own
       * dimension select is where it changes, and the add control should not
       * make the operator answer a question before they have a row.
       */}
      <button
        type="button"
        onClick={() =>
          add.mutate(valuesFor("level").length > 0 ? "level" : "state")
        }
        style={{
          fontSize: 12,
          fontWeight: 500,
          color: "var(--accent)",
          marginTop: 8,
          cursor: "pointer",
          display: "inline-block",
          background: "transparent",
          border: "none",
          padding: 0,
          fontFamily: "inherit",
        }}
      >
        + Add rule
      </button>
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11.5,
        color: "var(--txt4)",
        marginTop: 8,
        lineHeight: 1.5,
      }}
    >
      {children}
    </div>
  )
}

function Row({
  rule,
  dimensions,
  canMoveUp,
  onDimension,
  onValue,
  onAmount,
  onMoveUp,
  onRemove,
}: {
  rule: WireRule
  dimensions: WireRuleDimension[]
  canMoveUp: boolean
  onDimension: (dimension: string) => void
  onValue: (value: string) => void
  onAmount: (majorUnits: number) => void
  onMoveUp: () => void
  onRemove: () => void
}) {
  const mine = dimensions.find((d) => d.dimension === rule.dimension)

  /*
   * WHICH DIMENSIONS THE SELECT OFFERS — B127 §8 (:471):
   *
   *     Object.keys(DIMS).filter(k => k === "state" || DV(k).length || k === r.dim)
   *
   * state always, anything with values, and THE ROW'S OWN whatever its state.
   * The last clause is the load-bearing one: a rule already written on faculty
   * must not silently re-point itself at the select's first option, because
   * the operator would see a different rule from the one stored and the next
   * edit would save it.
   *
   * An offered dimension with no values is LABELLED " (none recorded)", and
   * never state — whose buckets are derived per student, so it always has
   * values.
   */
  const known = dimensions.some((d) => d.dimension === rule.dimension)
    ? dimensions
    : [
        ...dimensions,
        {
          dimension: rule.dimension,
          label: rule.dimensionLabel,
          allowed: [],
          derived: false,
        },
      ]

  const offered = known
    .filter(
      (d) =>
        d.dimension === "state" ||
        d.allowed.length > 0 ||
        d.dimension === rule.dimension
    )
    .map((d) => ({
      ...d,
      label:
        d.dimension !== "state" && d.allowed.length === 0
          ? `${d.label} (none recorded)`
          : d.label,
    }))

  /*
   * THE VALUE LIST, same ruling: a value the catalogue no longer holds — a
   * renamed faculty, say — is prepended and LABELLED "(not in catalogue)",
   * while the value actually submitted stays the raw one. The label is the
   * whole point: without it the row reads as a rule on a value the school
   * holds, and the operator has no way to know why a save was refused.
   */
  const values: Array<{ value: string; label: string }> = (
    mine?.allowed ?? []
  ).map((value) => ({ value, label: value }))

  if (rule.value !== "" && !values.some((v) => v.value === rule.value)) {
    values.unshift({
      value: rule.value,
      label: `${rule.value} (not in catalogue)`,
    })
  }

  return (
    <div style={ROW}>
      <span
        style={{
          fontFamily: "'Geist Mono', monospace",
          fontSize: 11,
          color: "var(--txt4)",
          width: 16,
        }}
      >
        {rule.position}
      </span>

      <span style={WORD}>If</span>

      <select
        value={rule.dimension}
        aria-label="Dimension"
        onChange={(e) => onDimension(e.currentTarget.value)}
        style={CONTROL}
      >
        {offered.map((d) => (
          <option key={d.dimension} value={d.dimension}>
            {d.label}
          </option>
        ))}
      </select>

      <span style={WORD}>is</span>

      <select
        value={rule.value}
        aria-label="Value"
        onChange={(e) => onValue(e.currentTarget.value)}
        style={CONTROL}
      >
        {values.map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </select>

      <span style={WORD}>&rarr; &#8358;</span>

      <input
        type="number"
        step="0.01"
        aria-label="Amount"
        /*
         * Keyed on the stored kobo so a server answer re-seeds the field, and
         * committed on blur rather than per keystroke: each commit is a PATCH,
         * so typing "15000" would otherwise write 1, 15, 150, 1500, 15000 —
         * and every one of those is a real price briefly charged.
         */
        key={rule.amountMinor}
        defaultValue={rule.amountMinor / 100}
        onBlur={(e) => {
          const next = Number(e.currentTarget.value)
          if (Number.isFinite(next) && next !== rule.amountMinor / 100) {
            onAmount(next)
          }
        }}
        style={{
          ...CONTROL,
          width: 100,
          fontFamily: "'Geist Mono', monospace",
        }}
      />

      <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
        {canMoveUp && (
          <button
            type="button"
            title="Move up"
            aria-label={`Move rule ${rule.position} up`}
            onClick={onMoveUp}
            style={{ ...ICON_BUTTON, color: "var(--txt3)" }}
          >
            &uarr;
          </button>
        )}
        <button
          type="button"
          title="Remove rule"
          aria-label={`Remove rule ${rule.position}`}
          onClick={onRemove}
          style={{ ...ICON_BUTTON, color: "var(--txt4)" }}
        >
          &#10005;
        </button>
      </div>
    </div>
  )
}
