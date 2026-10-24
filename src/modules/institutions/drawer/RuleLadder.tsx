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
}: {
  tenantId: number
  feeTypeId: number
  /** The fee's own rate — what a student matching no rule pays. */
  flatAmountMinor: number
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
   * A dimension with an EMPTY `allowed` cannot carry a rule — this school has
   * nothing to key one on, so no rule on it would match anybody. A freshly
   * provisioned school has no levels, no programmes and no faculties, so
   * three of the four dimensions are in this state until its academic
   * structure is set up.
   *
   * The canvas has no drawn treatment for it; what ships is the honest
   * minimum — the dimension is not offered for a NEW rule, and the reason is
   * said once beneath the ladder rather than per row.
   */
  const usable = data.dimensions.filter((d) => d.allowed.length > 0)
  const unusable = data.dimensions.filter((d) => d.allowed.length === 0)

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

      {usable.length > 0 ? (
        <AddRule
          dimensions={usable}
          onAdd={(dimension) => add.mutate(dimension)}
        />
      ) : (
        <Note>
          A rule needs something to key on, and this school has no faculties,
          levels or programmes recorded yet. Set its academic profile up first.
        </Note>
      )}

      {unusable.length > 0 && usable.length > 0 && (
        <Note>
          {unusable.map((d) => d.label).join(", ")} can&apos;t be used yet —
          this school has none recorded.
        </Note>
      )}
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
   * The row's OWN dimension is always offered, even when this school has no
   * catalogue for it. A rule already written on faculty must not silently
   * re-point itself at whatever the select's first option happens to be — the
   * operator would see a different rule from the one stored, and the next
   * edit would save it.
   */
  const offered = dimensions.some((d) => d.dimension === rule.dimension)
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

  /*
   * Likewise the row's own VALUE. A value the catalogue no longer holds — a
   * renamed faculty, say — stays selectable so the row keeps reading as what
   * it is. The API would refuse a write of it with the allowed list, which is
   * the honest place for that refusal.
   */
  const values =
    mine && mine.allowed.includes(rule.value)
      ? mine.allowed
      : [rule.value, ...(mine?.allowed ?? [])]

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
        {values.map((value) => (
          <option key={value} value={value}>
            {value}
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

/**
 * "+ Add rule".
 *
 * The canvas draws a bare link because its own `addRule` seeds a dimension
 * itself. Production cannot: the body carries ONLY a dimension, and which one
 * is the operator's choice — a link that picked one for them would add a rule
 * on whichever dimension happened to be first, which on most schools is the
 * one with no catalogue.
 *
 * So the control is a select-and-add. It offers only dimensions this school
 * can key a rule on, because adding one it cannot is refused by the API with
 * FEE_RULE_DIMENSION_HAS_NO_CATALOGUE.
 */
function AddRule({
  dimensions,
  onAdd,
}: {
  dimensions: WireRuleDimension[]
  onAdd: (dimension: string) => void
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        marginTop: 8,
        flexWrap: "wrap",
      }}
    >
      <span style={{ fontSize: 12, fontWeight: 500, color: "var(--accent)" }}>
        + Add rule
      </span>
      <span style={WORD}>on</span>
      {dimensions.map((d) => (
        <button
          key={d.dimension}
          type="button"
          onClick={() => onAdd(d.dimension)}
          style={{
            ...CONTROL,
            fontSize: 12,
            cursor: "pointer",
            color: "var(--accent)",
            background: "var(--accent-soft)",
            borderColor: "var(--accent-brd)",
          }}
        >
          {d.label}
        </button>
      ))}
    </div>
  )
}
