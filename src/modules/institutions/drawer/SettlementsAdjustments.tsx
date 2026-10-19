"use client"

import { errorMessage } from "@/lib/api-error"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { dayYearWat, fmtDayYear } from "@/lib/datetime"
import {
  useDeleteDiscountCode,
  useRemoveWaiver,
  useSwitchDiscountCode,
  useTenantDiscountCodes,
  useTenantWaivers,
} from "@/modules/platform-adjustments/hooks/use-platform-adjustments"
import type { DiscountCode, Waiver } from "@/modules/platform-adjustments/types"

/**
 * The Settlements tab's third half — "Waivers, codes & late fees"
 * (Settlements.dc.html:158-204).
 *
 * THREE OF THE FOUR DRAWN CARDS, and the two composers are not here. The
 * canvas's fee selects are built from `feeOpts` — every fee a school has,
 * each labelled with whether it can be waived — and NO console endpoint
 * lists a school's fee types. The waiver and code services can resolve one
 * fee's NAME by id (TenantWaiverService:264) and nothing enumerates them.
 * Offering the control with only "All fees" in it would be offering a
 * different decision from the drawn one, since which fee a waiver covers is
 * the substance of the waiver.
 *
 * So this is the half that reads and withdraws: the lists, the toggle, the
 * removals. Granting arrives with the fee-types read.
 *
 * THE FOURTH CARD, "Adjustment log", is not here either. Its seven
 * sentences are composed INLINE BY THE CANVAS (:388-409) while the server
 * has an `AdjustmentLogSentences` that nothing emits — two sources for one
 * sentence set, neither wired — and no endpoint serves log entries at all.
 */

/** A card, in the shape all three share (:160, :166, :183). */
function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        flex: "1 1 420px",
        minWidth: 0,
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "18px 20px",
      }}
    >
      {children}
    </div>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 14, fontWeight: 600 }}>{children}</div>
}

/**
 * Which fee an adjustment covers.
 *
 * `coversEveryFee` is the server's own boolean rather than a null check, so
 * no surface has to decide what a null `feeTypeId` means. The third case is
 * a fee DELETED after the waiver was granted: the row keeps its id and the
 * join has no name to give, and the line still has to say something.
 */
export function coveredFee(adjustment: {
  coversEveryFee: boolean
  feeName: string | null
}): string {
  if (adjustment.coversEveryFee) return "All fees"

  return adjustment.feeName ?? "Fee no longer on the schedule"
}

/** "Scholarship 50% off Tuition" — the canvas's `w.what` (:388). */
export function waiverLine(waiver: Waiver): string {
  return `${waiver.kind} ${waiver.percent}% off ${coveredFee(waiver)}`
}

/**
 * "State scholarship board · A. Rivera · 11 Oct 2026", and the clause that
 * explains a waiver which changes nothing today (:388).
 *
 * EACH SEGMENT IS DROPPED RATHER THAN LEFT EMPTY. The server says why in
 * its own words at `TenantWaiverService::nameOf` — it falls back to a
 * username because "the card prints this and an empty '·  ·' reads as a bug
 * rather than as a missing profile field". A null still reaches here on a
 * row written before that column existed.
 */
export function waiverSubLine(waiver: Waiver): string {
  const parts = [waiver.reason, waiver.grantedByName]
    .map((part) => (part ?? "").trim())
    .filter((part) => part !== "")

  if (waiver.grantedAt !== null) parts.push(dayYearWat(waiver.grantedAt))

  const line = parts.join(" · ")

  return waiver.alreadyRegistered
    ? `${line} · already registered — applies to future invoices only`
    : line
}

/** "EARLYBIRD · 10% off All fees" — the canvas's `c.what` (:400). */
export function codeLine(code: DiscountCode): string {
  return `${code.value} off ${coveredFee(code)}`
}

/**
 * "14 of 50 used · expires 31 Dec 2026 · switched off" (:400).
 *
 * `maxUses` 0 IS UNLIMITED, so the cap clause is dropped rather than
 * printed as "of 0".
 *
 * THE EXPIRY IS PUT IN THE HOUSE FORM, which the canvas does not do: its
 * value came straight out of a date input, so it prints the bare `Y-m-d`.
 * Every other date on this surface — a waiver's grant date two cards up, a
 * statement's audit line — reads "31 Dec 2026", and one raw ISO among them
 * reads as a field nobody formatted. One divergence, and it is flagged.
 */
export function codeSubLine(code: DiscountCode): string {
  const used =
    code.maxUses === 0
      ? `${code.timesUsed} used`
      : `${code.timesUsed} of ${code.maxUses} used`

  const parts = [used]

  if (code.expiresOn !== null) {
    parts.push(`expires ${fmtDayYear(code.expiresOn)}`)
  }

  if (!code.isActive) parts.push("switched off")

  return parts.join(" · ")
}

const ROW: React.CSSProperties = {
  display: "flex",
  gap: 10,
  alignItems: "center",
  padding: "9px 0",
  borderBottom: "1px solid var(--line)",
  fontSize: 12.5,
}

const SUB: React.CSSProperties = {
  fontSize: 11,
  color: "var(--txt4)",
  marginTop: 1,
}

const LINK: React.CSSProperties = {
  fontSize: 12,
  color: "var(--neg)",
  cursor: "pointer",
  background: "transparent",
  border: "none",
  padding: 0,
  fontFamily: "inherit",
}

const NOTE: React.CSSProperties = {
  fontSize: 12,
  color: "var(--txt3)",
  marginTop: 3,
}

export function SettlementsAdjustments({ tenantId }: { tenantId: number }) {
  const waivers = useTenantWaivers(tenantId)
  const codes = useTenantDiscountCodes(tenantId)

  const removeWaiver = useRemoveWaiver()
  const switchCode = useSwitchDiscountCode()
  const deleteCode = useDeleteDiscountCode()

  const said = (error: unknown) => errorMessage(error, RECOVERY_LINES.FAILED)

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 16,
        alignItems: "flex-start",
      }}
    >
      {/* :160-164 — no data, no controls. Late fees are a per-fee CONTRACT
          term set in Fees & contract, which is why no late-fee endpoint
          exists and none is missing. */}
      <div
        style={{
          flex: "1 1 300px",
          minWidth: 0,
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "18px 20px",
        }}
      >
        <Heading>Late fees</Heading>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 6,
            lineHeight: 1.55,
          }}
        >
          Set per fee in Fees &amp; contract: a surcharge added once, a set
          number of days after that fee&apos;s due date. A registration fee
          falls due when the form closes. Instalments use the same rule on each
          instalment&apos;s date.
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 8,
            lineHeight: 1.55,
          }}
        >
          How long the form keeps accepting late registrations is set on the
          form: Registration forms → Settings → &quot;Accept late registrations
          until&quot;.
        </div>
      </div>

      <Card>
        <Heading>Waivers &amp; scholarships</Heading>
        <div style={NOTE}>
          Applied automatically when that matric number registers.
          Already-raised invoices aren&apos;t changed. A waiver also reduces a
          fee&apos;s late fee only when that late fee is marked &quot;can be
          waived&quot; in Fees &amp; contract.
        </div>

        {waivers.isPending && <div style={SUB}>Loading…</div>}
        {waivers.error !== null && (
          <div style={{ ...SUB, color: "var(--neg)" }}>
            {said(waivers.error)}
          </div>
        )}

        {/* No empty state, which is the drawn behaviour: the canvas puts the
            row list straight under the paragraph with no guard between them,
            so a school with no waivers simply shows the paragraph. */}
        {(waivers.data ?? []).map((waiver) => (
          <div key={waiver.id} style={ROW}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div>
                <span style={{ fontFamily: "'Geist Mono', monospace" }}>
                  {waiver.matricNumber}
                </span>
                {` · ${waiverLine(waiver)}`}
              </div>
              <div style={SUB}>{waiverSubLine(waiver)}</div>
            </div>
            <button
              type="button"
              style={LINK}
              disabled={removeWaiver.isPending}
              onClick={() =>
                removeWaiver.mutate({ tenantId, waiverId: waiver.id })
              }
            >
              Remove
            </button>
          </div>
        ))}

        {removeWaiver.error !== null && (
          <div style={{ ...SUB, color: "var(--neg)" }}>
            {said(removeWaiver.error)}
          </div>
        )}
      </Card>

      <Card>
        <Heading>Discount codes</Heading>
        <div style={NOTE}>
          Students type a code at Review &amp; submit. It applies to fees raised
          by the form. The fee&apos;s owner bears the discount.
        </div>

        {codes.isPending && <div style={SUB}>Loading…</div>}
        {codes.error !== null && (
          <div style={{ ...SUB, color: "var(--neg)" }}>{said(codes.error)}</div>
        )}

        {(codes.data ?? []).map((code) => (
          <div key={code.id} style={ROW}>
            {/* The 30×16 switch (:186). A button and not a div, because the
                drawer's clickable-elements sweep wants a real control with a
                tab stop and a keyboard handler. */}
            <button
              type="button"
              role="switch"
              aria-checked={code.isActive}
              aria-label={`${code.code} is ${code.isActive ? "on" : "off"}`}
              disabled={switchCode.isPending}
              onClick={() =>
                switchCode.mutate({
                  tenantId,
                  codeId: code.id,
                  payload: { isActive: !code.isActive },
                })
              }
              style={{
                position: "relative",
                width: 30,
                height: 16,
                flex: "0 0 30px",
                borderRadius: 999,
                background: code.isActive
                  ? "var(--accent)"
                  : "var(--line-strong)",
                cursor: "pointer",
                border: "none",
                padding: 0,
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 2,
                  left: code.isActive ? 16 : 2,
                  width: 12,
                  height: 12,
                  borderRadius: 999,
                  background: "#fff",
                }}
              />
            </button>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div>
                <span
                  style={{
                    fontFamily: "'Geist Mono', monospace",
                    fontWeight: 600,
                  }}
                >
                  {code.code}
                </span>
                {` · ${codeLine(code)}`}
              </div>
              <div style={SUB}>{codeSubLine(code)}</div>
            </div>

            {/* "Delete" is what the canvas calls it and the server decides
                what it means: a USED code is switched off and kept, because
                the record of who got a discount has to survive. The word
                stays as drawn; the outcome is the server's to report. */}
            <button
              type="button"
              style={LINK}
              disabled={deleteCode.isPending}
              onClick={() => deleteCode.mutate({ tenantId, codeId: code.id })}
            >
              Delete
            </button>
          </div>
        ))}

        {(switchCode.error !== null || deleteCode.error !== null) && (
          <div style={{ ...SUB, color: "var(--neg)" }}>
            {said(switchCode.error ?? deleteCode.error)}
          </div>
        )}
      </Card>
    </div>
  )
}
