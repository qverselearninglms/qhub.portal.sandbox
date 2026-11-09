"use client"

import { serverWords } from "@/lib/api-error"
import {
  EXTRA_YEAR_CHIPS,
  SECTION_5B_HEADING,
  SECTION_5B_SUB,
  extraYearAmountLabel,
  extraYearAmountShown,
  extraYearNote,
} from "./feeContractSection5b"
import {
  ON_THE_BILL_LABEL,
  PART_MIN_LABEL,
  PART_MIN_NOTE,
  REFUNDS_LABEL,
  REFUND_CHIPS,
  REFUND_DAYS_SUFFIX,
  REFUND_WITHIN,
  SECTION_7_HEADING,
  onTheBillValue,
  partMinChips,
  partMinSelected,
  refundDaysShown,
  toggleRows,
} from "./feeContractSection7"
import {
  CADENCE_CHIPS,
  CATEGORY_CHIPS,
  GATE_CHIPS,
  PRICING_MODE_CHIPS,
  TRIGGER_CHIPS,
  type Chip,
  chipFor,
  landsChips,
  ownerChips,
} from "@/modules/institutions/drawer/feeContractChips"
import { RuleLadder } from "@/modules/institutions/drawer/RuleLadder"
import { useEditContractFee } from "@/modules/institutions/hooks/use-fee-contract"
import type {
  FeeDraftWrite,
  WireContractFee,
} from "@/modules/institutions/services/feeContract"

/**
 * THE PER-FEE EDITOR — the canvas's §1 to §6.
 *
 * §1 Whose money, §2 Where it lands, §3 When it's raised, §4 What it unlocks,
 * §5 How much, §6 Due date. Lifted from Fee Contract Setup.dc.html:144-252.
 *
 * NOT HERE, each for a stated reason:
 *  - §0 Applies to. Changing a fee's scope is how two rows of one family stop
 *    being distinguishable, and the canvas's scope selects are built from the
 *    admission-list catalogue rather than from the contract read. The pane
 *    SHOWS a row's scope (the fee list draws it); changing it needs that
 *    catalogue on the wire first.
 *  - §5's rule ladder. Pricing rules have full CRUD on the TENANT host and no
 *    platform route at all, so the console can set a fee to "Varies by
 *    student" and cannot yet author the ladder that varies it. The mode chip
 *    ships because without it the ladder could never apply to anything.
 *  - §7 Reductions, refunds & instalments. Waivers and codes are quote-time
 *    inputs the contract deliberately does not freeze; refunds and
 *    instalments are terms and are next.
 *
 * EVERY CHIP WRITES IMMEDIATELY. There is no local draft to lose and no Save
 * on a row: "Save draft" in the header stamps a review time, it does not
 * flush pending edits. That is the shape the API has — per-fee writes
 * carrying only what changed — and it is the shape that keeps an untouched
 * row's stored value untouched, rather than sending back whatever the editor
 * rendered.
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

const HINT: React.CSSProperties = {
  fontSize: 11.5,
  color: "var(--txt4)",
  marginTop: 8,
  lineHeight: 1.5,
}

/**
 * Whether a commission is even applicable.
 *
 * MIRRORS THE API'S COHERENCE RULE exactly — a commission only applies to a
 * school-owned fee that Qverse collects, and the API refuses anything else
 * with FEE_COMMISSION_NOT_COLLECTED_BY_QVERSE. Offering the field outside
 * that pair would put a number in front of an operator that the server throws
 * out, so the control is hidden rather than left to fail.
 *
 * Derived rather than read off the wire because the wire does not carry it;
 * if the two ever disagree the server still refuses, so this is fail-safe.
 */
export function commissionApplies(
  fee: Pick<WireContractFee, "revenueOwner" | "landsWith">
): boolean {
  return fee.revenueOwner === "SCHOOL" && fee.landsWith === "QVERSE"
}

export function FeeEditor({
  tenantId,
  fee,
  short,
}: {
  tenantId: number
  fee: WireContractFee
  short: string
}) {
  const edit = useEditContractFee(tenantId)

  const write = (body: FeeDraftWrite) =>
    edit.mutate({ feeTypeId: fee.feeTypeId, body })

  const refusal = serverWords(edit.error)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {refusal && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--neg)",
            background: "var(--neg-bg)",
            borderRadius: 10,
            padding: "9px 12px",
          }}
        >
          {refusal}
        </div>
      )}

      <div style={CARD}>
        <div
          style={{ fontSize: 19, fontWeight: 600, letterSpacing: "-0.01em" }}
        >
          {fee.name}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}>
          {fee.familyLabel ?? "Other fee"}
        </div>
        {!fee.isActive && (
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
      </div>

      {/* §1 · WHOSE MONEY, and §2 · WHERE IT LANDS beneath it */}
      <div style={CARD}>
        <div style={SECTION}>1 · WHOSE MONEY</div>
        <Chips
          chips={ownerChips(short)}
          selected={fee.revenueOwner}
          onPick={(value) => write({ owner: value })}
        />

        {fee.revenueOwner === "SPLIT" && (
          <Percent
            label="Qverse keeps"
            suffix={`% · ${short} gets ${100 - (fee.qverseSplitPct ?? 0)}%`}
            value={fee.qverseSplitPct ?? 0}
            onCommit={(n) => write({ splitPct: n })}
          />
        )}

        {fee.revenueOwner === "SCHOOL" && (
          <>
            <div style={{ ...SECTION, marginTop: 20 }}>2 · WHERE IT LANDS</div>
            <Chips
              chips={landsChips(short)}
              selected={fee.landsWith}
              onPick={(value) => write({ landsWith: value })}
            />
            <div style={HINT}>
              {fee.landsWith === "SCHOOL"
                ? `Students pay ${short} directly through ${short}'s gateway (console → Payments). Qverse records the payment for reporting but never holds the money.`
                : `Students pay Qverse. ${short}'s share is a balance Qverse owes ${short} until the remittance statement pays it out.`}
            </div>
          </>
        )}

        {/*
         * "Settles as" is the `category` column, not the remittance cadence —
         * FeeRemittance has one member, so the cadence is not a choice and
         * the canvas prints it as the fixed sentence below.
         *
         * Shown when the server says remittance applies, rather than on a
         * condition recomputed here: `remitApplies` IS FeeRemittance's own
         * answer, and a second copy of that rule on the client is a second
         * answer that can disagree.
         */}
        {fee.remitApplies && (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                marginTop: 12,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{ fontSize: 12.5, color: "var(--txt3)", marginRight: 4 }}
              >
                Settles as
              </span>
              <Chips
                chips={CATEGORY_CHIPS}
                selected={fee.category}
                onPick={(value) => write({ category: value })}
                small
                inline
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 12,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                Remit to {short}
              </span>
              <span style={{ fontSize: 12.5, color: "var(--txt)" }}>
                {fee.remitCadence}, on the remittance statement
              </span>
              {commissionApplies(fee) && (
                <Percent
                  label="less commission"
                  suffix="%"
                  /* Basis points on the wire; percent on screen. 1000 is 10%. */
                  value={fee.commissionBps / 100}
                  onCommit={(n) =>
                    write({ commissionBps: Math.round(n * 100) })
                  }
                />
              )}
            </div>
          </>
        )}
      </div>

      {/* §3 · WHEN IT'S RAISED, and §4 · WHAT IT UNLOCKS */}
      <div style={CARD}>
        <div style={SECTION}>3 · WHEN IT&apos;S RAISED</div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 4,
            lineHeight: 1.5,
          }}
        >
          The moment the invoice appears for the student. Pick one.
        </div>
        <Chips
          chips={TRIGGER_CHIPS}
          selected={fee.raisedWhen}
          onPick={(value) => write({ trigger: value })}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 12,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            How often
          </span>
          <Chips
            chips={CADENCE_CHIPS}
            selected={fee.cadence}
            onPick={(value) => write({ cadence: value })}
            small
            inline
          />
        </div>

        <div style={{ ...SECTION, marginTop: 20 }}>4 · WHAT IT UNLOCKS</div>
        <Chips
          chips={GATE_CHIPS}
          selected={fee.gate}
          onPick={(value) => write({ gate: value })}
        />
        <div style={HINT}>{chipFor(GATE_CHIPS, fee.gate)?.note ?? ""}</div>
      </div>

      {/* §5 · HOW MUCH, and §6 · DUE DATE */}
      <div style={CARD}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div style={SECTION}>5 · HOW MUCH</div>
          <div style={{ marginLeft: "auto" }}>
            <Chips
              chips={PRICING_MODE_CHIPS}
              selected={fee.pricingMode}
              onPick={(value) =>
                write({ pricingMode: value as "flat" | "rules" })
              }
              small
              inline
            />
          </div>
        </div>

        <Money
          label={
            fee.pricingMode === "rules" ? "Everyone else pays" : "Everyone pays"
          }
          minor={fee.amountMinor}
          onCommit={(majorUnits) => write({ amount: majorUnits })}
        />

        {/*
         * THE LADDER IS NOW AUTHORED HERE, not shown read-only. It has its
         * own read — the contract card's rule projection carries no ids,
         * because that is the frozen contract shape — so the component
         * fetches by fee rather than taking `fee.rules`.
         *
         * The flat amount is passed down because it is what a student
         * matching no rule pays, and the ladder says so when it is empty.
         */}
        {fee.pricingMode === "rules" && (
          <RuleLadder
            tenantId={tenantId}
            feeTypeId={fee.feeTypeId}
            flatAmountMinor={fee.amountMinor}
            short={short}
          />
        )}

        {/*
          §5b · EXTRA-YEAR STUDENTS — `:251-258`.

          BETWEEN 5 AND 6, which is B175 §2's ruling: "It stays where it's
          drawn, right after 5 (price), because it's a price setting."

          A HEADING INSIDE THIS CARD rather than a card of its own, and that
          is not a layout choice: the canvas draws §5, §5b and §6 as three
          separate cards, and this editor has always merged §5 and §6 into
          one. Putting 5b in its own card after the merged one would read 5,
          6, 5b — the ruling's order broken to match the canvas's boxes. A
          heading keeps the order the ruling names, exactly as §6's heading
          already sits inside this card.
        */}
        <div style={{ ...SECTION, marginTop: 20 }}>{SECTION_5B_HEADING}</div>
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {SECTION_5B_SUB}
        </div>
        <Chips
          chips={EXTRA_YEAR_CHIPS}
          selected={fee.extraYear}
          onPick={(value) => write({ extraYear: value })}
        />
        {extraYearAmountShown(fee.extraYear) && (
          <Money
            label={extraYearAmountLabel(fee.extraYear)}
            minor={fee.extraYearAmountMinor}
            /*
             * KOBO ON THE WAY IN. `Money` commits MAJOR units — it is the
             * same primitive §5 uses, where the API's `amount` rule is naira
             * — and this field's rule is minor units. Sending the major
             * figure would price an extra year at a hundredth of what was
             * typed.
             */
            onCommit={(majorUnits) =>
              write({ extraYearAmountMinor: Math.round(majorUnits * 100) })
            }
          />
        )}
        <div style={HINT}>{extraYearNote(fee.extraYear, fee.name)}</div>

        <div style={{ ...SECTION, marginTop: 20 }}>6 · DUE DATE</div>
        <Percent
          label="Due"
          suffix="days after it is raised"
          value={fee.dueDays ?? 0}
          onCommit={(n) => write({ dueDays: n })}
        />
      </div>

      {/*
        §7 · REDUCTIONS, REFUNDS & INSTALMENTS — `:259-275`.

        ONE OF THE TWO SECTIONS THIS EDITOR DID NOT HAVE, and the API was not
        the reason: `FeeContractSnapshot` had been serving six of its seven
        fields to this very pane, three of them unwritable until B167's work
        added their rules, and `partMinBps` served nowhere at all.

        THREE TOGGLES, NOT THE DRAWN FOUR. "Part payments" has no column and
        no stated representation for "off" — see `feeContractSection7`'s own
        note and the API repo's backlog. The percentage chips ship without
        that gate, because `part_min_bps` always holds a value.
      */}
      <div style={CARD}>
        <div style={SECTION}>{SECTION_7_HEADING}</div>

        {toggleRows(fee, short).map((row) => (
          <Toggle
            key={row.key}
            label={row.label}
            sub={row.sub}
            on={row.on}
            available={row.available}
            onToggle={() =>
              write(
                row.key === "waivers"
                  ? { waivers: !row.on }
                  : row.key === "codes"
                    ? { codes: !row.on }
                    : { allowInstallments: !row.on }
              )
            }
          />
        ))}

        {/*
          `:266` — the smallest first payment, at the drawn 46px indent that
          lines it up under the rows' text rather than under their knobs.
        */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            padding: "6px 0 10px 46px",
          }}
        >
          <span style={{ fontSize: 12, color: "var(--txt3)" }}>
            {PART_MIN_LABEL}
          </span>
          <Chips
            chips={partMinChips()}
            selected={partMinSelected(fee.partMinBps)}
            onPick={(value) => write({ partMinBps: Number(value) })}
            small
            inline
          />
          <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            {PART_MIN_NOTE}
          </span>
        </div>

        {/* `:267-270` — the policy, and its window where it has one. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 14,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {REFUNDS_LABEL}
          </span>
          <Chips
            chips={REFUND_CHIPS}
            selected={fee.refundPolicy}
            onPick={(value) => write({ refundPolicy: value })}
            small
            inline
          />
          {refundDaysShown(fee.refundPolicy) && (
            <>
              <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {REFUND_WITHIN}
              </span>
              <Percent
                label=""
                suffix={REFUND_DAYS_SUFFIX}
                value={fee.refundDays}
                onCommit={(n) => write({ refundDays: n })}
              />
            </>
          )}
        </div>

        {/*
          `:273-274` — a STATEMENT and not a control.
          `FeeInvoiceGrouping::ALL` has one member, so there is no second
          answer to offer, and the canvas draws the consequence rather than a
          choice.
        */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 14,
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {ON_THE_BILL_LABEL}
          </span>
          <span style={{ fontSize: 12.5, color: "var(--txt)" }}>
            {onTheBillValue(fee.invoiceGrouping)}
          </span>
        </div>
      </div>
    </div>
  )
}

/**
 * The canvas's knob (`:262`), as a real control.
 *
 * A BUTTON WITH `role="switch"`, not a pressable div. The canvas draws two
 * divs because it has no accessibility to answer to; this pane does, and a
 * term that decides whether a student can be given a discount is not one to
 * leave off the keyboard.
 *
 * `available: false` IS `disabled`, which is `:510`'s state: drawn, off and
 * inert. The sub-line under it explains why, and a row an operator could
 * still press would contradict its own explanation.
 */
function Toggle({
  label,
  sub,
  on,
  available,
  onToggle,
}: {
  label: string
  sub: string
  on: boolean
  available: boolean
  onToggle: () => void
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 0",
        borderBottomWidth: 1,
        borderBottomStyle: "solid",
        borderBottomColor: "var(--line)",
      }}
    >
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={!available}
        onClick={onToggle}
        style={{
          position: "relative",
          width: 34,
          height: 18,
          flex: "0 0 34px",
          borderRadius: 999,
          border: "none",
          padding: 0,
          background: on ? "var(--accent)" : "var(--line-strong)",
          cursor: available ? "pointer" : "default",
          opacity: available ? 1 : 0.6,
        }}
      >
        <span
          style={{
            position: "absolute",
            top: 2,
            left: on ? 18 : 2,
            width: 14,
            height: 14,
            borderRadius: 999,
            background: "#fff",
            boxShadow: "0 1px 3px rgba(8,12,18,.3)",
          }}
        />
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13 }}>{label}</div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 1 }}>
          {sub}
        </div>
      </div>
    </div>
  )
}

function Chips({
  chips,
  selected,
  onPick,
  small = false,
  inline = false,
}: {
  chips: Chip[]
  selected: string | null
  onPick: (value: string) => void
  small?: boolean
  inline?: boolean
}) {
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        flexWrap: "wrap",
        marginTop: inline ? 0 : 10,
      }}
    >
      {chips.map((chip) => {
        const on = chip.value === selected

        return (
          <button
            key={chip.value}
            type="button"
            title={chip.tip}
            aria-pressed={on}
            onClick={() => onPick(chip.value)}
            style={{
              fontSize: small ? 12 : 12.5,
              fontWeight: on ? 600 : 400,
              color: on ? "var(--accent)" : "var(--txt2)",
              background: on ? "var(--accent-soft)" : "var(--panel)",
              border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
              padding: small ? "5px 10px" : "8px 12px",
              borderRadius: small ? 8 : 10,
              cursor: "pointer",
              textWrap: "balance",
              maxWidth: "100%",
              fontFamily: "inherit",
            }}
          >
            {chip.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * A whole-number field that commits on blur.
 *
 * ON BLUR AND NOT ON EVERY KEYSTROKE, because each commit is a PATCH: typing
 * "25" into an empty field would otherwise write 2 and then 25, and the first
 * of those is a real contract term briefly saved.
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
        onBlur={(e) => {
          const next = Number(e.currentTarget.value)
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

/**
 * The flat amount, in naira.
 *
 * MINOR UNITS ON THE WIRE, MAJOR UNITS IN THE FIELD — the API's `amount` rule
 * is numeric naira while every figure it serves is kobo, and that boundary is
 * crossed exactly here. The field is seeded from the stored kobo rather than
 * from a formatted string, so a value that has been displayed is never what
 * gets sent back.
 */
function Money({
  label,
  minor,
  onCommit,
}: {
  label: string
  minor: number
  onCommit: (majorUnits: number) => void
}) {
  const major = minor / 100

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
      <span style={{ color: "var(--txt3)" }}>₦</span>
      <input
        type="number"
        step="0.01"
        defaultValue={major}
        key={minor}
        onBlur={(e) => {
          const next = Number(e.currentTarget.value)
          if (Number.isFinite(next) && next !== major) onCommit(next)
        }}
        style={{
          width: 120,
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
  )
}
