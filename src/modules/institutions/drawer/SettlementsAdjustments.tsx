"use client"

import { useState } from "react"

import { errorMessage } from "@/lib/api-error"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { dayYearWat, fmtDayYear } from "@/lib/datetime"
import {
  useDeleteDiscountCode,
  useGrantWaiver,
  useIssueDiscountCode,
  useRemoveWaiver,
  useSwitchDiscountCode,
  useTenantAdjustmentLog,
  useTenantAdmissionStudents,
  useTenantDiscountCodes,
  useTenantFeeTypes,
  useTenantWaivers,
} from "@/modules/platform-adjustments/hooks/use-platform-adjustments"
import {
  DISCOUNT_MODES,
  WAIVER_KINDS,
  WAIVER_PERCENTS,
} from "@/modules/platform-adjustments/schemas"
import type {
  AdjustmentLogEntry,
  AdmissionStudent,
  DiscountCode,
  FeeOption,
  Waiver,
} from "@/modules/platform-adjustments/types"

/**
 * The Settlements tab's third half — "Waivers, codes & late fees"
 * (Settlements.dc.html:158-204).
 *
 * ALL FOUR DRAWN CARDS, with both composers and the log.
 */

/** "KASU/2026/00001 · Ada Okafor" — the student select's option (:389). */
export function studentOption(student: {
  matricNumber: string
  firstName: string | null
  surname: string | null
}): string {
  const name = [student.firstName, student.surname]
    .map((part) => (part ?? "").trim())
    .filter((part) => part !== "")
    .join(" ")

  return name === ""
    ? student.matricNumber
    : `${student.matricNumber} · ${name}`
}

/**
 * The waiver composer's fee options (:384).
 *
 * "All fees" leads, then every fee, with the ones a waiver may not touch
 * SAID SO rather than hidden: an officer looking for Tuition and not
 * finding it learns nothing, where "· can't be waived" tells them where to
 * go and change it.
 */
export function waiverFeeOptions(
  fees: FeeOption[]
): Array<{ value: string; label: string }> {
  return [{ value: "all", label: "All fees" }].concat(
    fees.map((fee) => ({
      value: String(fee.id),
      label: fee.allowsWaivers ? fee.name : `${fee.name} · can't be waived`,
    }))
  )
}

/**
 * The code composer's fee options — and the one place these two lists part.
 *
 * A FEE THAT CANNOT TAKE A CODE IS LEFT OUT, where the waiver list keeps
 * its refused fees and labels them. The asymmetry is not a preference: the
 * waiver label is DRAWN ("· can't be waived", :384) and the code one is
 * not. `FeeDiscountCodeRefusal` says so itself — "NO DRAWN SENTENCE
 * EXISTS, and none is invented … Added to
 * qhub_handoff/DESIGN_QUERY_discount_codes.md" — so offering such a fee
 * here would offer a refusal whose only words would be ones I made up.
 *
 * `allows_codes` DEFAULTS FALSE, so this list is usually the short one.
 * "All fees" still leads and is still right: an all-fees code is granted
 * and simply skips the fees that opted out, which is the shape the same
 * refusal class settles — "refusing it would stop an officer issuing an
 * estate-wide code because one incidental fee opted out".
 */
export function codeFeeOptions(
  fees: FeeOption[]
): Array<{ value: string; label: string }> {
  return [{ value: "all", label: "All fees" }].concat(
    fees
      .filter((fee) => fee.allowsCodes)
      .map((fee) => ({ value: String(fee.id), label: fee.name }))
  )
}

/**
 * The note under an all-fees waiver, when some fees will be skipped (:394).
 *
 * "All fees skips Access fee — it doesn't allow waivers." — the canvas's
 * own sentence, including its singular and plural.
 */
export function allFeesNote(fees: FeeOption[]): string {
  const skipped = fees.filter((fee) => !fee.allowsWaivers)

  if (skipped.length === 0) return ""

  const names = skipped.map((fee) => fee.name).join(", ")
  const verb = skipped.length === 1 ? "it doesn't" : "they don't"

  return `All fees skips ${names} — ${verb} allow waivers.`
}

/** The code box takes letters and numbers, upper-cased (:403). */
export function sanitiseCode(typed: string): string {
  return typed.toUpperCase().replace(/[^A-Z0-9]/g, "")
}

/** The amount box takes digits and a point (:405). */
export function sanitiseAmount(typed: string): string {
  return typed.replace(/[^0-9.]/g, "")
}

/** Max uses takes digits alone (:405). */
export function sanitiseWholeNumber(typed: string): string {
  return typed.replace(/[^0-9]/g, "")
}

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

/**
 * The log's row (:209), which is NOT `ROW`.
 *
 * Two stacked lines rather than a flex row with controls in it — there is
 * nothing to press on a log entry — and `8px` of padding rather than `9px`.
 * Both differences are the canvas's.
 */
const LOG_ROW: React.CSSProperties = {
  padding: "8px 0",
  borderBottom: "1px solid var(--line)",
  fontSize: 12.5,
}

/**
 * A log entry's second line — `x.by + " · " + fmt(x.at)` (:428).
 *
 * EACH SEGMENT IS DROPPED RATHER THAN LEFT EMPTY, which the canvas does not
 * do because its fixture has neither missing. Both can be: `by` is null for
 * an act whose operator has since been deleted — the service says so and
 * declares the field nullable for it — and `at` is null for a row with no
 * `created_at`. Concatenating either verbatim prints a dangling separator
 * (" · 11 Sep 2025", or "Ada Okafor · ") that reads as a rendering fault
 * rather than as a missing name.
 */
export function logSubLine(entry: {
  by: string | null
  at: string | null
}): string {
  const by = (entry.by ?? "").trim()
  const at = entry.at === null ? "" : dayYearWat(entry.at)

  return [by, at].filter((part) => part !== "").join(" · ")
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

/** The panel both composers sit in (:170, :187). */
const PANEL: React.CSSProperties = {
  background: "var(--panel)",
  borderRadius: 12,
  padding: 12,
  marginTop: 12,
  display: "flex",
  flexDirection: "column",
  gap: 8,
}

const FIELD: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "7px 9px",
  fontSize: 12.5,
  color: "var(--txt)",
}

const PRIMARY: React.CSSProperties = {
  alignSelf: "flex-start",
  background: "var(--accent)",
  color: "#fff",
  fontSize: 12.5,
  fontWeight: 500,
  padding: "8px 14px",
  borderRadius: 9,
  cursor: "pointer",
  border: "none",
  fontFamily: "inherit",
}

const ERROR: React.CSSProperties = { fontSize: 12, color: "var(--neg)" }

/** A chip, in the treatment both rows of them share (:175, :191). */
function Chip({
  label,
  on,
  onClick,
}: {
  label: string
  on: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      style={{
        fontSize: 12,
        fontWeight: on ? 600 : 400,
        color: on ? "var(--accent)" : "var(--txt2)",
        background: on ? "var(--accent-soft)" : "var(--card)",
        border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
        padding: "5px 10px",
        borderRadius: 8,
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}

/**
 * Granting a waiver (:170-179).
 *
 * EVERY REFUSAL IS THE SERVER'S. `FeeWaiverRefusal` carries all four drawn
 * sentences — no student picked, no reason, a fee that can't be waived, a
 * waiver already standing — so nothing is validated here that the server
 * would word better. In particular the REASON is sent empty rather than
 * blocked: the controller takes it as a length rule precisely so emptiness
 * comes back as its drawn sentence, and a `required` here would replace
 * that with silence.
 */
function WaiverComposer({
  tenantId,
  fees,
  students,
}: {
  tenantId: number
  fees: FeeOption[]
  students: AdmissionStudent[]
}) {
  const [matric, setMatric] = useState("")
  const [fee, setFee] = useState("all")
  const [kind, setKind] = useState<string>(WAIVER_KINDS[0])
  const [percent, setPercent] = useState<number>(100)
  const [reason, setReason] = useState("")
  const [refusal, setRefusal] = useState<string | null>(null)

  const grant = useGrantWaiver()
  const note = fee === "all" ? allFeesNote(fees) : ""

  function add() {
    setRefusal(null)

    grant.mutate(
      {
        tenantId,
        payload: {
          matricNumber: matric,
          feeTypeId: fee === "all" ? null : Number(fee),
          percent,
          kind,
          reason,
        },
      },
      {
        onSuccess: () => {
          setMatric("")
          setReason("")
        },
        onError: (error) =>
          setRefusal(errorMessage(error, RECOVERY_LINES.FAILED)),
      }
    )
  }

  return (
    <div style={PANEL}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select
          value={matric}
          onChange={(event) => setMatric(event.target.value)}
          aria-label="Student"
          style={{ ...FIELD, flex: 1, minWidth: 180 }}
        >
          <option value="">Student on the admission list…</option>
          {students.map((student) => (
            <option key={student.matricNumber} value={student.matricNumber}>
              {studentOption(student)}
            </option>
          ))}
        </select>

        <select
          value={fee}
          onChange={(event) => setFee(event.target.value)}
          aria-label="Fee"
          style={FIELD}
        >
          {waiverFeeOptions(fees).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {WAIVER_KINDS.map((option) => (
          <Chip
            key={option}
            label={option}
            on={option === kind}
            onClick={() => setKind(option)}
          />
        ))}

        <span style={{ width: 8 }} />

        {WAIVER_PERCENTS.map((option) => (
          <Chip
            key={option}
            label={`${option}%`}
            on={option === percent}
            onClick={() => setPercent(option)}
          />
        ))}
      </div>

      <input
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Reason, e.g. State scholarship board"
        aria-label="Reason"
        style={FIELD}
      />

      {note !== "" && (
        <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>{note}</div>
      )}

      {refusal !== null && <div style={ERROR}>{refusal}</div>}

      <button
        type="button"
        onClick={add}
        disabled={grant.isPending}
        style={{ ...PRIMARY, cursor: grant.isPending ? "default" : "pointer" }}
      >
        Add waiver
      </button>
    </div>
  )
}

/**
 * Issuing a discount code (:187-194).
 *
 * The four refusals are `FeeDiscountCodeRefusal`'s and come back worded —
 * too short, already taken, no discount, over a hundred per cent — so
 * nothing is pre-checked here either.
 *
 * `maxUses` IS OMITTED RATHER THAN SENT AS ZERO when the box is empty. The
 * server defaults it, and an explicit 0 and an absent key mean the same
 * thing to it — but sending one makes this surface the author of a value
 * nobody typed.
 */
function CodeComposer({
  tenantId,
  fees,
}: {
  tenantId: number
  fees: FeeOption[]
}) {
  const [code, setCode] = useState("")
  const [fee, setFee] = useState("all")
  const [mode, setMode] = useState<string>(DISCOUNT_MODES[0])
  const [value, setValue] = useState("")
  const [maxUses, setMaxUses] = useState("")
  const [expiresOn, setExpiresOn] = useState("")
  const [refusal, setRefusal] = useState<string | null>(null)

  const issue = useIssueDiscountCode()

  function create() {
    setRefusal(null)

    issue.mutate(
      {
        tenantId,
        payload: {
          code,
          feeTypeId: fee === "all" ? null : Number(fee),
          mode,
          value: Number(value),
          ...(maxUses === "" ? {} : { maxUses: Number(maxUses) }),
          ...(expiresOn === "" ? {} : { expiresOn }),
        },
      },
      {
        onSuccess: () => {
          setCode("")
          setValue("")
        },
        onError: (error) =>
          setRefusal(errorMessage(error, RECOVERY_LINES.FAILED)),
      }
    )
  }

  return (
    <div style={PANEL}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          value={code}
          onChange={(event) => setCode(sanitiseCode(event.target.value))}
          placeholder="CODE"
          aria-label="Code"
          style={{
            ...FIELD,
            width: 140,
            fontFamily: "'Geist Mono', monospace",
          }}
        />

        <select
          value={fee}
          onChange={(event) => setFee(event.target.value)}
          aria-label="Fee for the code"
          style={FIELD}
        >
          {codeFeeOptions(fees).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          display: "flex",
          gap: 6,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <Chip
          label="Percent"
          on={mode === "pct"}
          onClick={() => setMode("pct")}
        />
        <Chip
          label="Flat ₦"
          on={mode === "flat"}
          onClick={() => setMode("flat")}
        />

        <input
          value={value}
          onChange={(event) => setValue(sanitiseAmount(event.target.value))}
          placeholder="value"
          aria-label="Discount"
          style={{ ...FIELD, width: 90 }}
        />

        <span style={{ fontSize: 12, color: "var(--txt3)" }}>max uses</span>
        <input
          value={maxUses}
          onChange={(event) =>
            setMaxUses(sanitiseWholeNumber(event.target.value))
          }
          placeholder="∞"
          aria-label="Maximum uses"
          style={{ ...FIELD, width: 70 }}
        />

        <span style={{ fontSize: 12, color: "var(--txt3)" }}>expires</span>
        <input
          type="date"
          value={expiresOn}
          onChange={(event) => setExpiresOn(event.target.value)}
          aria-label="Expires on"
          style={FIELD}
        />
      </div>

      {refusal !== null && <div style={ERROR}>{refusal}</div>}

      <button
        type="button"
        onClick={create}
        disabled={issue.isPending}
        style={{ ...PRIMARY, cursor: issue.isPending ? "default" : "pointer" }}
      >
        Create code
      </button>
    </div>
  )
}

export function SettlementsAdjustments({ tenantId }: { tenantId: number }) {
  const waivers = useTenantWaivers(tenantId)
  const codes = useTenantDiscountCodes(tenantId)
  const fees = useTenantFeeTypes(tenantId)
  const students = useTenantAdmissionStudents(tenantId)
  const log = useTenantAdjustmentLog(tenantId)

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

        {/* The composer waits for the two lists it selects from rather
            than rendering empty selects somebody can submit. */}
        {!fees.isPending && !students.isPending && (
          <WaiverComposer
            tenantId={tenantId}
            fees={fees.data ?? []}
            students={students.data ?? []}
          />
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

        {!fees.isPending && (
          <CodeComposer tenantId={tenantId} fees={fees.data ?? []} />
        )}
      </Card>

      {/* :198-202 — the fourth card, and the only one here that is a pure
          read: every row on it was written by a press on one of the two
          beside it. */}
      <div
        style={{
          flex: "1 1 340px",
          minWidth: 0,
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "18px 20px",
        }}
      >
        <Heading>Adjustment log</Heading>

        {log.isPending && <div style={SUB}>Loading…</div>}
        {log.error !== null && (
          <div style={{ ...SUB, color: "var(--neg)" }}>{said(log.error)}</div>
        )}

        {/* "No changes yet." IS NOT THE LOADING STATE and is not the error
            state either (:200). A card that said a school had never
            adjusted anything while its own read was still in flight, or had
            just failed, would be stating something it does not know. */}
        {!log.isPending &&
          log.error === null &&
          (log.data ?? []).length === 0 && (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt4)",
                padding: "10px 0",
              }}
            >
              No changes yet.
            </div>
          )}

        {(log.data ?? []).map((entry: AdjustmentLogEntry) => (
          <div key={entry.id} style={LOG_ROW}>
            {/* THE SERVER'S SENTENCE, RENDERED AS IT ARRIVES.
                `AdjustmentLogSentences` is the one definition of how a
                grant is worded, and it composes from slots SNAPSHOTTED at
                the act — so a fee renamed afterwards never rewrites what
                the log says happened. Re-wording any of it here would
                undo both. */}
            <div>{entry.sentence}</div>
            <div style={SUB}>{logSubLine(entry)}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
