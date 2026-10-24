"use client"

import { serverWords } from "@/lib/api-error"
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
import { naira } from "@/modules/institutions/drawer/feeContractMoney"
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

        {fee.pricingMode === "rules" && (
          <div style={{ marginTop: 12 }}>
            <div
              style={{ fontSize: 12, color: "var(--txt3)", lineHeight: 1.5 }}
            >
              Checked top to bottom — the first rule that matches a student sets
              their amount.
            </div>
            {fee.rules.length === 0 ? (
              <div style={{ ...HINT, color: "var(--warn)" }}>
                No rules yet, so everyone pays {naira(fee.amountMinor)}.
              </div>
            ) : (
              fee.rules.map((rule) => (
                <div
                  key={`${rule.position}-${rule.dimension}-${rule.value}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 0",
                    borderBottom: "1px solid var(--line)",
                    fontSize: 12.5,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'Geist Mono', monospace",
                      fontSize: 11,
                      color: "var(--txt4)",
                      width: 18,
                    }}
                  >
                    {rule.position}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    {rule.dimension} · {rule.value}
                  </span>
                  <span style={{ fontFamily: "'Geist Mono', monospace" }}>
                    {naira(rule.amountMinor)}
                  </span>
                </div>
              ))
            )}
            {/*
             * READ-ONLY. Pricing rules have full CRUD on the tenant host and
             * no platform route, so the console can say a fee varies by
             * student and cannot yet author what it varies by.
             */}
            <div style={HINT}>
              Rules are read-only here for now — they are edited on the
              school&apos;s own fee schedule.
            </div>
          </div>
        )}

        <div style={{ ...SECTION, marginTop: 20 }}>6 · DUE DATE</div>
        <Percent
          label="Due"
          suffix="days after it is raised"
          value={fee.dueDays ?? 0}
          onCommit={(n) => write({ dueDays: n })}
        />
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
