"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { errorMessage } from "@/lib/api-error"
import {
  MONTHS_SHORT,
  addDays,
  fmtDayYear,
  isoDay,
  todayWat,
  weekdayOf,
} from "@/lib/datetime"
import { toMinor } from "@/modules/billing/lib/money"
import {
  billingKeys,
  billingService,
} from "@/modules/billing/services/billing.service"
import type { Subscription } from "@/modules/billing/types"
import { useEstateOverview } from "@/modules/platform-observability/hooks/use-observability"

// --- Copy, lifted from the draft ---------------------------------------------

/** The header button and the modal's title (MI:1350, MI:4116). */
export const RAISE_INVOICE = "Raise invoice"

/** What the modal is for (MI:4117). */
export const RAISE_INVOICE_BLURB =
  "For one-off charges outside the monthly auto-run — add-ons, overages, professional services."

/** The three field labels, in order (MI:4118, MI:4128, MI:4135). */
export const INSTITUTION_LABEL = "INSTITUTION"
export const DESCRIPTION_LABEL = "WHAT FOR"
export const DUE_DATE_LABEL = "DUE DATE"

/** The description field's example (MI:4130). */
export const DESCRIPTION_PLACEHOLDER =
  "e.g. Sep 2026 · proctoring add-on, 4,000 exam sessions"

/** Beside the calendar, why the date matters (MI:4160). */
export const DUE_DATE_NOTE =
  "Unpaid invoices past their due date turn OVERDUE automatically and appear in the sidebar badge."

/** The due field before a day is picked (MI:7601). */
export const PICK_DUE_DATE = "Pick a due date"

/** The footer note before an institution is picked (MI:7602). */
export const PICK_INSTITUTION = "Pick the institution to invoice"

/** The two footer buttons (MI:4166-4167). */
export const CANCEL = "Cancel"
export const ISSUE_INVOICE = "Issue invoice"

/**
 * Monday first, as the console's other calendar draws it (MI:7379, and the
 * shipped DOWS in platform-shared/DateRangeModal).
 */
export const DOWS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const

/** Six weeks, so the grid never changes height between months. */
const CELLS = 42

/**
 * What the server bills in when a tenant has no subscription to read a
 * currency off — BillingService::currencyFor()'s own fallback.
 */
export const DEFAULT_CURRENCY = "NGN"

// --- The draft ----------------------------------------------------------------

export interface InvoiceDraft {
  tenantId: number | null
  description: string
  /** Whole units as typed, digits and separators only — never minor units. */
  amount: string
  dueOn: string
}

export const EMPTY_DRAFT: InvoiceDraft = {
  tenantId: null,
  description: "",
  amount: "",
  dueOn: "",
}

/**
 * What the amount field accepts: digits and the thousands commas somebody
 * types while reading a figure aloud (MI:7595). Nothing else — a stray letter
 * or a minus in a money field is a number nobody meant.
 */
export function amountInput(raw: string): string {
  return raw.replace(/[^0-9,]/g, "")
}

/**
 * The typed figure in minor units.
 *
 * The exponent comes from the currency rather than a hardcoded 100, so a
 * one-off raised in a zero-decimal currency is not multiplied into a hundred
 * times the charge. Anything unreadable is zero, which the ready check then
 * refuses — the API refuses it too.
 */
export function draftAmountMinor(amount: string, currency: string): number {
  const digits = amount.replace(/[^0-9]/g, "")

  if (digits === "") return 0

  return toMinor(digits, currency)
}

/**
 * Whether the draft can be issued (MI:5210).
 *
 * An institution, a description worth reading, a positive amount and a due
 * date. The currency has to have arrived too: the operator reads the figure
 * beside a currency code, and committing before that code is known would bill
 * an amount against a currency nobody was shown.
 */
export function raiseReady(
  draft: InvoiceDraft,
  currency: string | null
): boolean {
  return (
    draft.tenantId !== null &&
    draft.description.trim().length > 2 &&
    currency !== null &&
    draftAmountMinor(draft.amount, currency) > 0 &&
    draft.dueOn !== ""
  )
}

/**
 * The body of POST /platform/billing/invoices/manual.
 *
 * Minor units on the wire, and the currency the dialog printed — never the
 * major-unit string the operator typed. Null when the draft is not ready, so
 * there is one gate rather than a button check and a separate hope.
 */
export function manualInvoicePayload(
  draft: InvoiceDraft,
  currency: string | null
): {
  tenantId: number
  description: string
  amountMinor: number
  currency: string
  dueOn: string
} | null {
  if (!raiseReady(draft, currency) || currency === null) return null

  return {
    tenantId: draft.tenantId as number,
    description: draft.description.trim(),
    amountMinor: draftAmountMinor(draft.amount, currency),
    currency,
    dueOn: draft.dueOn,
  }
}

/**
 * The currency the invoice will actually be raised in.
 *
 * BillingService::currencyFor() reads the tenant's LATEST subscription's plan
 * currency and falls back to NGN, so the highest id wins here for the same
 * reason it wins there. Read per tenant, never off a capped fleet-wide list.
 */
export function currencyOf(subscriptions: Subscription[]): string {
  let latest: Subscription | null = null

  for (const s of subscriptions) {
    if (latest === null || s.id > latest.id) latest = s
  }

  return latest?.currency ?? DEFAULT_CURRENCY
}

/** "Due 20 Sep 2026", day first on the Lagos clock, or the empty prompt. */
export function dueLabel(iso: string): string {
  if (iso === "") return PICK_DUE_DATE

  const day = fmtDayYear(iso)

  return day === "" ? PICK_DUE_DATE : "Due " + day
}

/**
 * The footer note (MI:7602), less its second clause.
 *
 * The draft promises "the bursary and admin contacts are emailed the invoice
 * PDF". Raising a manual invoice sends nothing: BillingService::
 * raiseManualInvoice() writes the row, its line and an audit entry, and there
 * is no invoice-PDF route or renderer anywhere in the API. Printing the
 * promise would tell an operator the institution has been told, and they would
 * stop chasing it.
 */
export function raiseNote(institution: string | null): string {
  return institution === null
    ? PICK_INSTITUTION
    : "Issues against " + institution
}

/**
 * An institution card's second line (MI:7590).
 *
 * The draft reads "{country} · {learners} learners". No country or region is
 * recorded against a tenant anywhere in the platform — not on the tenant
 * record, not in the estate rollup — so it reads as the unmeasured em dash the
 * estate table already prints in its own REGION column rather than a guess.
 */
export function institutionSub(students: number): string {
  return "— · " + students.toLocaleString() + " learners"
}

/** An institution the grid offers, and what its card says. */
export interface RaiseTarget {
  tenantId: number
  name: string
  students: number
}

/** The grid, in the order the estate lists its institutions. */
export function raiseTargets(
  institutions: Array<{ id: number; name: string; students: number }>
): RaiseTarget[] {
  return institutions
    .map((i) => ({ tenantId: i.id, name: i.name, students: i.students }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

// --- The calendar -------------------------------------------------------------

/** A month as a serial, so next and previous are one number apart. */
export function monthSerial(iso: string): number {
  return Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
}

/** One day in the picker, already told whether it can be picked. */
export interface DueCell {
  day: string
  /** The date, no leading zero, as the draft prints it. */
  n: string
  inMonth: boolean
  /**
   * Before today on the Lagos clock. The API validates `after_or_equal:today`,
   * so a past day is not a choice that gets refused later — it is not a choice.
   */
  past: boolean
  picked: boolean
}

/**
 * One month of the due-date picker (MI:4137-4157, MI:5211-5221).
 *
 * Walked as ISO days out of the first of the month, back over the leading
 * weekday gap, so no cell is ever read through a Date part in the browser's
 * own zone — the grid says the same thing in Lagos and in Vancouver.
 *
 * Today is pickable. The API's rule is `after_or_equal:today`, and an invoice
 * due today is an ordinary thing to raise.
 */
export function dueCalendar(
  serial: number,
  picked: string,
  today: string
): { label: string; dows: readonly string[]; cells: DueCell[] } {
  const year = Math.floor(serial / 12)
  const month = serial - year * 12
  const first = isoDay(year, month, 1)
  const startOff = (weekdayOf(first) + 6) % 7
  const cells: DueCell[] = []

  for (let i = 0; i < CELLS; i += 1) {
    const day = addDays(first, i - startOff)

    cells.push({
      day,
      n: String(Number(day.slice(8, 10))),
      inMonth: day.slice(0, 7) === first.slice(0, 7),
      past: day < today,
      picked: picked !== "" && day === picked,
    })
  }

  return { label: MONTHS_SHORT[month] + " " + year, dows: DOWS, cells }
}

/** Picking a past day changes nothing — it is disabled, not merely refused. */
export function pickDueDay(cell: DueCell, current: string): string {
  return cell.past ? current : cell.day
}

// --- The dialog ---------------------------------------------------------------

/**
 * Raise a one-off invoice, lifted from the draft (MI:1348-1351, MI:4112-4170,
 * MI:7584-7614; README:203-204).
 *
 * One-off charges — add-ons, overages, professional services — are what the
 * monthly auto-run does not cover, and per-head billing does not cover them
 * either: that raises a recurring seat bill against a roll. This raises a
 * single charge somebody agreed, for an amount somebody typed.
 *
 * The amount is typed in whole units and crosses the wire in minor ones, and
 * the currency printed beside it is the one the server will bill in, read off
 * the tenant's own subscription rather than assumed.
 */
export function RaiseInvoiceDialog({
  onClose,
  onRaised,
}: {
  onClose: () => void
  onRaised: () => void
}) {
  const today = useMemo(() => todayWat(), [])

  const [draft, setDraft] = useState<InvoiceDraft>(EMPTY_DRAFT)
  const [serial, setSerial] = useState(() => monthSerial(today))

  const { data: overview } = useEstateOverview()

  // Per tenant, so the currency is read off that institution's own
  // subscription rather than off a fleet-wide list the server caps at 200.
  const { data: subscriptions } = useQuery({
    queryKey: billingKeys.subscriptions({ tenantId: draft.tenantId ?? 0 }),
    queryFn: () =>
      billingService.subscriptions({ tenantId: draft.tenantId as number }),
    enabled: draft.tenantId !== null,
  })

  const queryClient = useQueryClient()

  const raise = useMutation({
    mutationFn: billingService.raiseManualInvoice,
    onSuccess: (invoice) => {
      toast.success(`${invoice.number} raised`)
      void queryClient.invalidateQueries({ queryKey: billingKeys.all })
      onRaised()
    },
    onError: (error) =>
      toast.error("Could not raise that invoice", {
        description: errorMessage(error, "Nothing was invoiced."),
      }),
  })

  const targets = useMemo(
    () => raiseTargets(overview?.institutions ?? []),
    [overview]
  )

  const picked = targets.find((t) => t.tenantId === draft.tenantId) ?? null

  // Null until the read for THIS institution has landed. The amount is read
  // beside a currency code, so there is no code to print and nothing to issue
  // until the answer is in.
  const currency =
    draft.tenantId === null || subscriptions === undefined
      ? null
      : currencyOf(subscriptions)

  const month = dueCalendar(serial, draft.dueOn, today)
  const ready = raiseReady(draft, currency)

  function issue() {
    const payload = manualInvoicePayload(draft, currency)

    if (payload === null) return

    raise.mutate(payload)
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={RAISE_INVOICE}
        style={{
          position: "relative",
          width: 620,
          maxWidth: "calc(94vw / var(--zoom))",
          maxHeight: "88vh",
          overflow: "auto",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 26,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          {RAISE_INVOICE}
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          {RAISE_INVOICE_BLURB}
        </div>

        <Label first>{INSTITUTION_LABEL}</Label>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
            maxHeight: 210,
            overflow: "auto",
          }}
        >
          {targets.map((t) => {
            const on = t.tenantId === draft.tenantId

            return (
              <button
                key={t.tenantId}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setDraft((d) => ({ ...d, tenantId: t.tenantId }))
                }
                style={{
                  border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "transparent",
                  borderRadius: 11,
                  padding: "9px 13px",
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                }}
              >
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: on ? "var(--accent)" : "var(--txt)",
                  }}
                >
                  {t.name}
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 1 }}
                >
                  {institutionSub(t.students)}
                </div>
              </button>
            )
          })}
        </div>

        <Label>{DESCRIPTION_LABEL}</Label>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            value={draft.description}
            onChange={(e) =>
              setDraft((d) => ({ ...d, description: e.target.value }))
            }
            placeholder={DESCRIPTION_PLACEHOLDER}
            aria-label={DESCRIPTION_LABEL}
            maxLength={300}
            style={{
              flex: 1,
              minWidth: 0,
              background: "var(--card)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "10px 13px",
              fontSize: 13.5,
              color: "var(--txt)",
              // No inline `outline`: the ruled ring — "2px accent outline, 2px
              // offset" (bundle 65 ruling #8, README:1418-1419) — is a
              // stylesheet rule in platform-tokens.css, and an inline outline
              // beats it outright.
              fontFamily: "inherit",
            }}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: "var(--card)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "10px 13px",
            }}
          >
            {/* The code the invoice will be raised in, read off the tenant's
                own subscription. The draft draws a "$" here, but this estate
                bills in NGN, USD and ZAR and there is no FX — a dollar sign
                over a naira invoice is a wrong number, not a decoration. */}
            <span
              className="qhub-mono"
              style={{ fontSize: 12, color: "var(--txt4)" }}
            >
              {currency ?? ""}
            </span>
            <input
              value={draft.amount}
              onChange={(e) =>
                setDraft((d) => ({ ...d, amount: amountInput(e.target.value) }))
              }
              placeholder="0"
              aria-label="Amount"
              inputMode="numeric"
              className="qhub-mono"
              style={{
                width: 88,
                background: "transparent",
                // Drawn borderless inside the bordered amount box, so the ruled
                // ring — "2px accent outline, 2px offset" (bundle 65 ruling #8,
                // README:1418-1419) — is the only focus state this field has,
                // and the inline `outline: "none"` that sat here beat it
                // outright. The border stays gone; the defeat does not.
                border: "none",
                fontSize: 13.5,
                color: "var(--txt)",
              }}
            />
          </div>
        </div>

        <Label>{DUE_DATE_LABEL}</Label>

        <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
          <div style={{ width: 250, flex: "0 0 250px" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "28px 1fr 28px",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <Step
                label="Previous month"
                onClick={() => setSerial(serial - 1)}
              >
                <path d="M14.5 6l-6 6 6 6" />
              </Step>
              <div
                style={{ textAlign: "center", fontSize: 13.5, fontWeight: 600 }}
              >
                {month.label}
              </div>
              <Step label="Next month" onClick={() => setSerial(serial + 1)}>
                <path d="M9.5 6l6 6-6 6" />
              </Step>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                marginBottom: 4,
              }}
            >
              {month.dows.map((d) => (
                <div
                  key={d}
                  style={{
                    textAlign: "center",
                    fontSize: 10.5,
                    letterSpacing: ".03em",
                    color: "var(--txt4)",
                    padding: "4px 0",
                  }}
                >
                  {d}
                </div>
              ))}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                rowGap: 2,
              }}
            >
              {month.cells.map((c) => (
                <button
                  key={c.day}
                  type="button"
                  disabled={c.past}
                  aria-pressed={c.picked}
                  onClick={() =>
                    setDraft((d) => ({ ...d, dueOn: pickDueDay(c, d.dueOn) }))
                  }
                  style={{
                    height: 32,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "none",
                    background: "transparent",
                    padding: 0,
                    cursor: c.past ? "default" : "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 999,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 12.5,
                      background: c.picked ? "var(--accent)" : "transparent",
                      color: c.picked
                        ? "#fff"
                        : c.past
                          ? "var(--line-strong)"
                          : c.inMonth
                            ? "var(--txt)"
                            : "var(--txt4)",
                      fontWeight: c.picked ? 600 : 400,
                    }}
                  >
                    {c.n}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1 }}>
            <div
              style={{
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "9px 13px",
                fontSize: 12.5,
                color: draft.dueOn === "" ? "var(--txt4)" : "var(--txt)",
              }}
            >
              {dueLabel(draft.dueOn)}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 12,
                lineHeight: 1.5,
              }}
            >
              {DUE_DATE_NOTE}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--line)",
          }}
        >
          <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            {raiseNote(picked?.name ?? null)}
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                border: "1px solid var(--line-strong)",
                background: "transparent",
                color: "var(--txt2)",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 10,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {CANCEL}
            </button>
            <button
              type="button"
              onClick={issue}
              disabled={!ready || raise.isPending}
              style={{
                border: "none",
                background: ready ? "var(--accent)" : "var(--line-strong)",
                color: ready ? "#fff" : "var(--txt4)",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 16px",
                borderRadius: 10,
                cursor: ready && !raise.isPending ? "pointer" : "default",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              {ISSUE_INVOICE}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Label({
  children,
  first,
}: {
  children: React.ReactNode
  first?: boolean
}) {
  return (
    <div
      style={{
        fontSize: 11,
        letterSpacing: ".07em",
        color: "var(--txt4)",
        marginTop: first === true ? 20 : 18,
        marginBottom: 8,
      }}
    >
      {children}
    </div>
  )
}

/** One of the calendar's month arrows (MI:4139-4145). */
function Step({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      style={{
        width: 28,
        height: 28,
        borderRadius: 9,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "none",
        background: "transparent",
        cursor: "pointer",
        color: "var(--txt3)",
      }}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {children}
      </svg>
    </button>
  )
}
