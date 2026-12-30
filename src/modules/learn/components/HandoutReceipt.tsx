"use client"

import { useEscape } from "@/modules/learn/useEscape"
import { useQuery } from "@tanstack/react-query"

import { formatNaira } from "@/modules/fee-management/components/shared/currency-display"
import { handoutsApi } from "@/services/handoutsApi"

/**
 * The receipt dialog, lifted from Design's B214 canvas — `rc.on`.
 *
 * ONE READ, NOT AN ASSEMBLY. Everything on it comes from
 * `GET /handouts/sales/{ref}/receipt`, including the amount and the course,
 * both of which this module already holds on the shelf row. That is the point:
 * a receipt is a document somebody forwards to a parent or quotes at support,
 * and a document assembled from three sources can disagree with itself.
 *
 * QVERSE IS THE ISSUER AND THE SCHOOL IS ABSENT — B210. Qverse is seller of
 * record, Qverse pays the lecturer, and the school is not a party to the sale.
 * `paidTo` arrives as a constant from the server for the same reason.
 *
 * === WHAT §9 DREW AND IS NOT HERE, ALL THREE NOW RESOLVED ===
 *
 * "A COPY WAS EMAILED TO {email}" IS BACK, because it is now true. This
 * carried the address without the claim for as long as no email went: §9
 * ruled an email receipt on confirmation while `QHub Emails.dc.html` had no
 * handout receipt in it, so the card was held rather than improvised, and a
 * dialog promising a copy nobody sent would have been the one sentence here a
 * student could act on and be wrong. B215 ruled the card buildable from the
 * settlement statement's rows table, it ships as `HandoutReceiptMail`, and
 * the sentence says what it was drawn saying.
 *
 * "PAID BY (METHOD)" IS DROPPED, not pending — B215 §3. Nothing in the estate
 * captures how a student paid: they choose on TransactPay's hosted page and
 * nothing is echoed back. Design removed the row from the canvas and the
 * picker from the pay sheet, and ruled the channel not worth an adapter call
 * for one receipt row. A defaulted "Card" on a receipt for a payment made by
 * USSD is worse than a row that is not there.
 *
 * "DOWNLOAD PDF" IS DROPPED — B215 §3. There is no PDF generator in the
 * estate and printing a dialog is not a receipt; the dialog plus the email is
 * the record. Removed from the canvas, so this is no longer a gap.
 */
export function HandoutReceipt({
  saleRef,
  onClose,
}: {
  saleRef: string
  onClose: () => void
}) {
  /* Q114: every dismissible overlay takes Escape. */
  useEscape(onClose)

  const receipt = useQuery({
    queryKey: ["handouts", "receipt", saleRef] as const,
    queryFn: () => handoutsApi.receipt(saleRef),
  })

  const data = receipt.data

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 62,
        background: "rgba(10,14,20,.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Receipt"
        onClick={(e) => e.stopPropagation()}
        /*
         * The panel guards the scrim's dismiss from clicks and keys raised
         * inside it. No preventDefault: a container must not swallow the
         * activation of a control within it. Escape is left out on purpose —
         * it has to reach the document listener `useEscape` installs, or this
         * overlay stops closing on it.
         */
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") e.stopPropagation()
        }}
        style={{
          width: 420,
          maxWidth: "100%",
          background: "var(--surface-solid)",
          borderRadius: 18,
          boxShadow: "var(--shadow-pop)",
          padding: "22px 24px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center" }}>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Receipt</div>

          {/*
           * THE PAID PILL IS NOT CONDITIONAL. This dialog only opens from a
           * bought row, and the server refuses a reference that is not a
           * settled sale — `handout_sales` has no unpaid rows to read. A
           * pill that could say anything else would be drawing a state that
           * cannot reach it.
           */}
          <span
            className="mono"
            style={{
              marginLeft: "auto",
              fontSize: 9.5,
              letterSpacing: ".07em",
              padding: "3px 9px",
              borderRadius: 999,
              color: "var(--good)",
              background: "var(--good-bg)",
            }}
          >
            PAID
          </span>
        </div>

        {/*
         * THE DRAWN SUB-LINE, now that it is true. B214 §9 draws "Qverse
         * Technologies · a copy was emailed to {email}", and this carried the
         * address WITHOUT the claim for as long as no email went — the emails
         * canvas had no handout receipt in it, so the card was held rather
         * than improvised, and a dialog promising a copy nobody sent would
         * have been the one lie on a document somebody disputes a payment
         * with. B215 ruled the card buildable, it ships, and the sentence can
         * say what it was drawn saying.
         */}
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
          {data === undefined
            ? "Qverse Technologies"
            : `Qverse Technologies · a copy was emailed to ${data.email}`}
        </div>

        <div style={{ marginTop: 14 }}>
          {data === undefined ? (
            <div
              role="status"
              style={{
                fontSize: 12.5,
                color: "var(--txt3)",
                padding: "14px 0",
              }}
            >
              {receipt.isError
                ? "This receipt could not be loaded. Your purchase is safe."
                : "Loading…"}
            </div>
          ) : (
            rowsOf(data).map(([label, value, mono]) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  gap: 12,
                  padding: "7px 0",
                  borderTop: "1px solid var(--line)",
                  fontSize: 12.5,
                }}
              >
                <span style={{ width: 120, color: "var(--txt3)" }}>
                  {label}
                </span>
                <span
                  className={mono ? "mono" : undefined}
                  style={{ flex: 1, textAlign: "right" }}
                >
                  {value}
                </span>
              </div>
            ))
          )}
        </div>

        <div
          style={{
            fontSize: 11.5,
            color: "var(--txt3)",
            marginTop: 10,
            lineHeight: 1.5,
          }}
        >
          Questions about this payment? Contact Qverse support and quote the
          reference.
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            justifyContent: "flex-end",
            marginTop: 16,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              border: 0,
              background: "var(--accent)",
              color: "#fff",
              borderRadius: 10,
              padding: "9px 16px",
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * The drawn rows, in the drawn order.
 *
 * THE ORDER IS §9's, not the response's: Reference, Date, Handout, Course ·
 * lecturer, Student · matric, Amount, Paid to. "Paid by" would sit between
 * matric and Amount and is absent for the reason the component's docblock
 * gives.
 *
 * REFERENCE AND AMOUNT ARE MONO, as the canvas marks them — the two values
 * somebody reads aloud to support or checks against a bank statement, where
 * digit alignment is the whole point.
 */
function rowsOf(data: {
  ref: string
  paidAt: string | null
  handout: string
  courseCode: string
  lecturer: string
  student: string
  matric: string
  amountMinor: number
  paidTo: string
}): Array<[string, string, boolean]> {
  return [
    ["Reference", data.ref, true],
    ["Date", longDate(data.paidAt), false],
    ["Handout", data.handout, false],
    ["Course", `${data.courseCode} · ${data.lecturer}`, false],
    ["Student", `${data.student} · ${data.matric}`, false],
    ["Amount", formatNaira(data.amountMinor / 100), true],
    ["Paid to", data.paidTo, false],
  ]
}

/**
 * "12 Nov 2026" — the day, the month and the YEAR.
 *
 * The shelf row's "✓ Bought 12 Nov" omits the year because it sits beside a
 * course a student is taking now. A receipt is kept, so it carries one; the
 * canvas's own receipt row reads the date with the year appended for exactly
 * that reason.
 */
function longDate(iso: string | null): string {
  if (iso === null) return "—"

  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}
