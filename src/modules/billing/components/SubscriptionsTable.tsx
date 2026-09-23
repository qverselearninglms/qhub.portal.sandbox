"use client"

import { useState } from "react"

import { dayYearWat } from "@/lib/datetime"
import { ChangePlanDialog } from "@/modules/billing/components/ChangePlanDialog"
import { RaisePerHeadBillDialog } from "@/modules/billing/components/RaisePerHeadBillDialog"
import { RateEditorDialog } from "@/modules/billing/components/RateEditorDialog"
import {
  useCancelSubscription,
  useSubscriptions,
} from "@/modules/billing/hooks/use-billing"
import { formatMinor } from "@/modules/billing/lib/money"
import { useConfirm } from "@/modules/platform-shared/ConfirmProvider"
import type { ConfirmRequest } from "@/modules/platform-shared/ConfirmProvider"
import type { Subscription, SubscriptionStatus } from "@/modules/billing/types"

const GRID =
  "minmax(0,1.4fr) 90px 100px 130px minmax(0,1fr) 110px minmax(0,1.5fr) 230px"

/**
 * Who is on what plan, lifted from the draft.
 *
 * MRR is shown per row in the subscription's own currency and never totalled
 * across rows — the revenue cards above do the same, for the same reason:
 * summing currencies would invent an exchange rate nobody chose.
 */
export function SubscriptionsTable() {
  const confirm = useConfirm()
  const { data: subscriptions } = useSubscriptions()
  const cancel = useCancelSubscription()

  const [changing, setChanging] = useState<Subscription | null>(null)
  const [pricing, setPricing] = useState<Subscription | null>(null)
  const [billing, setBilling] = useState<Subscription | null>(null)

  const rows = subscriptions ?? []

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          padding: "16px 24px 4px",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>Subscriptions</div>
        <div style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt3)" }}>
          A lapsed trial leaves the portal read-only — nothing is deleted
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: GRID,
            columnGap: 14,
            padding: "12px 24px 10px",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            minWidth: 1040,
            boxSizing: "border-box",
          }}
        >
          <div>INSTITUTION</div>
          <div>PLAN</div>
          <div>INTERVAL</div>
          <div>RATE / STUDENT</div>
          <div>VALUE</div>
          <div>STATUS</div>
          <div>NOTE</div>
          <div />
        </div>

        {rows.length === 0 && (
          <div
            style={{
              padding: "26px 24px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            Nobody is subscribed yet.
          </div>
        )}

        {rows.map((s) => {
          const actions = rowActions(s)

          return (
            <div
              key={s.id}
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                columnGap: 14,
                alignItems: "center",
                padding: "12px 24px",
                fontSize: 13,
                borderTop: "1px solid var(--line2)",
                minWidth: 1040,
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {s.institution ?? "—"}
              </div>

              <div style={{ color: "var(--txt2)" }}>{s.plan ?? "—"}</div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 12,
                  color: "var(--txt3)",
                }}
              >
                {s.interval === null || s.interval === undefined
                  ? "—"
                  : s.interval.toLowerCase()}

                {s.billedOnDemand && (
                  <span
                    title="Session plans are skipped by the scheduled run — a bill is raised by hand"
                    style={{
                      fontSize: 8.5,
                      fontWeight: 600,
                      letterSpacing: ".06em",
                      color: "var(--series2)",
                      background: "var(--warn-bg)",
                      padding: "2px 6px",
                      borderRadius: 5,
                      whiteSpace: "nowrap",
                    }}
                  >
                    ON DEMAND
                  </span>
                )}
              </div>

              <div>
                {hasRate(s) && s.currency !== null ? (
                  <button
                    type="button"
                    onClick={() => setPricing(s)}
                    style={{
                      display: "block",
                      textAlign: "left",
                      border: "none",
                      background: "transparent",
                      padding: 0,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    <div
                      className="qhub-mono"
                      style={{ fontSize: 12, fontWeight: 600 }}
                    >
                      {formatMinor(s.perStudentMinor ?? 0, s.currency)}
                    </div>
                    <span
                      style={{
                        fontSize: 8.5,
                        fontWeight: 600,
                        letterSpacing: ".06em",
                        ...rateTone(s.rateSource),
                        padding: "2px 6px",
                        borderRadius: 5,
                      }}
                    >
                      {s.rateSource}
                    </span>
                  </button>
                ) : (
                  <div style={{ color: "var(--txt4)" }}>—</div>
                )}
              </div>

              <div
                className="qhub-mono"
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {value(s)}
              </div>

              <div>
                <span
                  className="qhub-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".05em",
                    padding: "4px 8px",
                    borderRadius: 7,
                    ...statusTone(s.status),
                  }}
                >
                  {statusLabel(s.status)}
                </span>
              </div>

              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {subscriptionNote(s)}
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 6,
                }}
              >
                {actions.raiseBill && (
                  <Action tone="filled" onClick={() => setBilling(s)}>
                    Raise bill…
                  </Action>
                )}

                {actions.changePlan && (
                  <Action onClick={() => setChanging(s)}>Change plan</Action>
                )}

                {actions.cancel && (
                  <Action
                    tone="muted"
                    onClick={async () => {
                      const id = await requestCancel(s, confirm)

                      if (id !== null) cancel.mutate(id)
                    }}
                  >
                    Cancel
                  </Action>
                )}

                {/*
                  The draft's fourth action, Subscribe, has no button here.
                  There is nothing for it to call: see rowActions() below, and
                  the escalation that names the two ways to give it one.
                */}
              </div>
            </div>
          )
        })}
      </div>

      {changing !== null && (
        <ChangePlanDialog
          subscription={changing}
          onClose={() => setChanging(null)}
        />
      )}

      {pricing !== null && (
        <RateEditorDialog
          subscription={pricing}
          onClose={() => setPricing(null)}
        />
      )}

      {billing !== null && (
        <RaisePerHeadBillDialog
          subscription={billing}
          onClose={() => setBilling(null)}
        />
      )}
    </div>
  )
}

function Action({
  children,
  onClick,
  tone,
}: {
  children: React.ReactNode
  onClick: () => void
  tone?: "muted" | "accent" | "filled"
}) {
  const filled = tone === "filled"

  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        border: filled
          ? "1px solid var(--accent)"
          : `1px solid ${tone === "accent" ? "var(--accent)" : "var(--line-strong)"}`,
        color: filled
          ? "#fff"
          : tone === "accent"
            ? "var(--accent)"
            : tone === "muted"
              ? "var(--txt4)"
              : "var(--txt2)",
        background: filled ? "var(--accent)" : "transparent",
        fontSize: 11.5,
        fontWeight: 500,
        padding: "5px 10px",
        borderRadius: 8,
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

/**
 * What the pill says, which is not always what the wire calls it.
 *
 * The draft draws four states — ACTIVE / TRIAL / LAPSED / CANCELLED — and the
 * API sends the column name for two of them: TRIALING, which is drawn TRIAL,
 * and PAST_DUE, which is drawn as the two words it is. LAPSED arrives computed
 * rather than stored (the API works it out from a trial that ran out), so it
 * needs nothing here: it is already the word the draft draws.
 */
export function statusLabel(status: SubscriptionStatus): string {
  switch (status) {
    case "TRIALING":
      return "TRIAL"
    case "PAST_DUE":
      return "PAST DUE"
    default:
      return status
  }
}

export function statusTone(status: SubscriptionStatus): {
  color: string
  background: string
} {
  switch (status) {
    case "ACTIVE":
      return { color: "var(--accent)", background: "var(--good-bg)" }
    case "TRIALING":
      return { color: "var(--warn)", background: "var(--warn-bg)" }

    // The neg tone, ruled (bundle 67 ruling 20, README:1501-1502: "PAST_DUE
    // pill: neg-bg/neg text"). This overturns the warn tone D-08 had given it:
    // PAST_DUE means an invoice has gone unpaid, and warn is the colour this
    // table already spends on a trial that is merely running out. Drawn in
    // neg it reads as what it is — money owed — and, as the ruling closes,
    // never as the healthy one.
    case "PAST_DUE":
      return { color: "var(--neg)", background: "var(--neg-bg)" }
    case "LAPSED":
      return { color: "var(--neg)", background: "var(--neg-bg)" }
    default:
      return { color: "var(--txt3)", background: "var(--panel)" }
  }
}

/**
 * Which of the drawn row actions this status is allowed.
 *
 * Change plan and Cancel on anything still running, and a session plan's
 * Raise bill… alongside. Two states are empty: CANCELLED, which the draft
 * draws with an empty action cell, and PAST_DUE, which is ruled to show its
 * state and no actions (decisions D-08). PAST_DUE having no designed action is
 * the reason it has none here; it is not an inference from the status itself.
 *
 * Two of the draft's conditions are deliberately not reproduced, both because
 * the server would refuse the control the draft draws:
 *
 *  - `subscribe` is false everywhere, including the lapsed row the draft puts
 *    it on (canvas MI:7476 `onReactivate`, README:211). The canvas's Subscribe
 *    sets the row ACTIVE; the console has no call that does. The only wiring
 *    available from here is the Change plan dialog, which posts change-plan —
 *    BillingService::changePlan writes plan_id and a proration row and touches
 *    neither `status` nor `trial_ends_on`, so a lapsed trial (stored TRIALING
 *    with an expired date, Subscription::effectiveStatus) still computes
 *    LAPSED afterwards and the institution's portal is still read-only, having
 *    been shown a success. A button that reports work nobody did is worse than
 *    no button, so the action waits for a reactivation path rather than
 *    borrowing one. The two candidates are recorded in the slice report.
 *  - `raiseBill` is false on CANCELLED, where the canvas draws it from the
 *    interval alone (MI:1429-1434, `sessOn`, outside the `activeOn` block).
 *    BillingService::raisePerHeadInvoice bills against the tenant's `billable()`
 *    subscription and CANCELLED is not one of those statuses, so the drawn
 *    button would answer 422 "has no live subscription to bill against". The
 *    final bill for a session already served has to be raised before the
 *    subscription is cancelled, or as a one-off invoice.
 */
export function rowActions(s: Subscription): {
  raiseBill: boolean
  changePlan: boolean
  cancel: boolean
  subscribe: boolean
} {
  if (s.status === "CANCELLED" || s.status === "PAST_DUE") {
    return {
      raiseBill: false,
      changePlan: false,
      cancel: false,
      subscribe: false,
    }
  }

  return {
    raiseBill: s.billedOnDemand,
    changePlan: true,
    cancel: true,
    subscribe: false,
  }
}

/**
 * The drawn cancel confirm, whole.
 *
 * Every sentence the draft carries, including the one that waited: the body
 * ends "The institution's admin is notified today." because the server now
 * sends that notice. BillingService::cancelSubscription emails the
 * institution's primary admin and writes the same text into their portal for
 * its administrators and bursary, inside the same call that cancels.
 *
 * The sentence is load-bearing, not decoration — it is the console promising
 * the operator that somebody at the institution hears about this today. If
 * the emitter is ever removed, this sentence goes with it.
 */
export function cancelConfirm(s: Subscription): ConfirmRequest {
  return {
    title:
      s.institution === null
        ? "Cancel this subscription?"
        : `Cancel ${s.institution}'s subscription?`,
    body: "The subscription runs to the end of the paid period, then the portal becomes read-only for 90 days before archival. Nothing is deleted. Unpaid invoices remain collectable. The institution's admin is notified today.",
    label: "Cancel subscription",
    danger: true,
  }
}

/**
 * Ask before cancelling, and answer with the subscription to cancel.
 *
 * Returning the id rather than calling the mutation keeps the beat between
 * the click and the money provable without a DOM: a refused confirm answers
 * null, and nothing downstream runs.
 */
export async function requestCancel(
  s: Subscription,
  confirm: (request: ConfirmRequest) => Promise<boolean>
): Promise<number | null> {
  return (await confirm(cancelConfirm(s))) ? s.id : null
}

/** The one thing about this row worth reading at a glance. */
export function subscriptionNote(s: Subscription): string {
  if (s.status === "CANCELLED") {
    return s.cancelledOn === null
      ? "Cancelled"
      : `Cancelled ${date(s.cancelledOn)}`
  }

  // Said ahead of everything below it, including a session plan's billing
  // line: what matters about a lapsed trial is that the institution's portal
  // has stopped accepting work, not how it would be invoiced if it had not.
  if (s.status === "LAPSED") {
    return s.trialEndsOn === null
      ? "trial ended with no payment method — portal read-only until subscribed"
      : `trial ended ${date(s.trialEndsOn)} with no payment method — portal read-only until subscribed`
  }

  // Said ahead of the trial and billing lines below it, and of the invoicing
  // history under those: bundle 67 ruling 20 (README:1501-1502) draws the
  // row meta "payment overdue {n} days" beside the neg pill, and a past-due
  // row that fell through to "Invoiced through 31 Aug 2026" or "Started 9 Jan
  // 2026" would answer the one question about it with the healthy-sounding
  // meta the ruling is written against.
  //
  // The figure is whatever the API counted (Subscription.overdueDays) and is
  // never worked out here. Two counts are withheld rather than printed:
  //
  //  - null, meaning the institution has no unpaid issued invoice at all, so
  //    there is no number of days to name. The row still says the payment is
  //    overdue, because the status says so.
  //  - zero, meaning an invoice came due today — owed, but not a day late.
  //    "payment overdue 0 days" would read as a contradiction of its own
  //    first two words.
  //
  // Both fall back to the ruling's string with the part nobody knows dropped,
  // never to an invented figure.
  //
  // The one day the ruling's template cannot be typed out as written is the
  // first: "{n} days" at n === 1 reads "payment overdue 1 days". The ruling
  // wrote a template with a placeholder, not a fixed line, so it is silent on
  // the agreement of the word beside the placeholder, and the next tier of
  // precedence — a shipped string on the same console — has already answered
  // it: CustomDomainCard.tsx:262 draws "Waiting {n} day/days" off exactly this
  // test. The figure and the ruling's words are untouched; only the "s" moves.
  if (s.status === "PAST_DUE") {
    return s.overdueDays === null || s.overdueDays === 0
      ? "payment overdue"
      : `payment overdue ${s.overdueDays} day${s.overdueDays === 1 ? "" : "s"}`
  }

  if (s.inTrial) {
    return s.trialEndsOn === null
      ? "In trial"
      : `Trial ends ${date(s.trialEndsOn)}`
  }

  // Said before anything about invoicing history: on a session plan there is
  // no scheduled run to be up to date with, and a row reading "invoiced
  // through" would imply one is coming.
  if (s.billedOnDemand) {
    return s.rateSource === "NEGOTIATED" && s.perStudentMinor === 0
      ? "free pilot — negotiated zero, not unset"
      : "billed on demand — no scheduled run"
  }

  if (s.invoicedThrough !== null) {
    return `Invoiced through ${date(s.invoicedThrough)}`
  }

  return s.startedOn === null ? "" : `Started ${date(s.startedOn)}`
}

function date(iso: string): string {
  return dayYearWat(iso)
}

/**
 * Whether this row is a per-head deal at all.
 *
 * A negotiated rate always shows, zero included — a free pilot is a decision
 * someone made and must never read as "not set". A plan rate of zero is the
 * opposite: an ordinary base-price plan with no per-head component, which has
 * no rate to show.
 */
function hasRate(s: Subscription): boolean {
  if (s.perStudentMinor === null) return false

  return s.rateSource === "NEGOTIATED" || s.perStudentMinor > 0
}

function rateTone(source: Subscription["rateSource"]): {
  color: string
  background: string
} {
  return source === "NEGOTIATED"
    ? { color: "var(--accent)", background: "var(--accent-soft)" }
    : { color: "var(--txt3)", background: "var(--panel)" }
}

/**
 * What this subscription is worth, in the only unit that is honest for it.
 *
 * Monthly-family plans normalise to a month. Session plans have no month count
 * to divide by, so they report the whole contract at today's roll and say so —
 * the two figures must never be read as the same kind of number.
 */
function value(s: Subscription): string {
  if (s.currency === null) return "—"

  if (s.billedOnDemand) {
    return s.contractValueMinor === null
      ? "—"
      : `${formatMinor(s.contractValueMinor, s.currency)} / session`
  }

  return s.mrrMinor === null
    ? "—"
    : `${formatMinor(s.mrrMinor, s.currency)} / month`
}
