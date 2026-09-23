"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import { usePlans } from "@/modules/billing/hooks/use-billing"
import { formatMinor } from "@/modules/billing/lib/money"
import type { BillingPlan, Subscription } from "@/modules/billing/types"
import { useEscape } from "@/modules/learn/useEscape"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"

/**
 * Whether this particular change will actually be prorated.
 *
 * The dialog is allowed to promise proration only where the server performs
 * it (BillingService::proratePlanChange), and it answers that question from
 * states the API already sends — never by doing the sum itself. A console
 * that computed its own figure would be a second implementation of the money,
 * free to disagree with the invoice.
 *
 * Four cases prorate nothing, and all four are readable off the wire without
 * touching an amount or a date:
 *
 *  - a TRIAL, because no price has been agreed for the days already served;
 *  - a SESSION plan on either side, which has no period to take a fraction of
 *    and is billed by hand;
 *  - a change that also changes the billing interval, where the period being
 *    lived and the period about to be invoiced are different lengths — a
 *    recorded server-side decision, not an oversight;
 *  - two plans at the same base price, where the server stops before it
 *    measures anything and the school is told only that the change takes
 *    effect. This one is settled by comparing two prices for equality, which
 *    is not a sum: nothing is subtracted, scaled or rounded here, so the
 *    console still holds no second opinion about the money. It is reachable
 *    whenever two plans differ only in what they include per student — and
 *    the per-student rate is exactly what the server never prorates.
 *
 * The one remaining server case, a change made on the first day of the
 * period, raises no adjustment because the correct adjustment is zero, which
 * is what the sentence promises anyway. Answering it here would mean counting
 * days, and a console that counted its own days could disagree with the
 * invoice.
 *
 * `current` is the plan in force, or null when the API did not send it (a
 * plan withdrawn from the catalogue). Null means the comparison cannot be
 * made, not that it failed, so the sentence stands.
 */
export function proratesOnChange(
  subscription: Subscription,
  plan: BillingPlan,
  current: BillingPlan | null
): boolean {
  if (subscription.inTrial) return false

  if (subscription.interval === "SESSION" || plan.interval === "SESSION") {
    return false
  }

  if (subscription.interval !== plan.interval) return false

  return current === null || current.basePriceMinor !== plan.basePriceMinor
}

/**
 * The drawn footer note in its two states (canvas MI:7538).
 *
 * `picked` is null until an operator chooses a plan that is not the one in
 * force — the same condition the draft puts on the sentence.
 *
 * Where nothing will be prorated the clause that says it will is dropped and
 * the drawn sentence stands on its own. That is the same reduction the
 * institution's own notification makes for the same case, so the console and
 * the school are told the same thing about the same change.
 */
export function planChangeNote(
  subscription: Subscription,
  picked: BillingPlan | null,
  current: BillingPlan | null
): string {
  if (picked === null) {
    return `Pick a different plan — ${subscription.plan ?? "none"} is current.`
  }

  if (!proratesOnChange(subscription, picked, current)) {
    return "Takes effect immediately."
  }

  // Cross-currency is refused, so the subscription's currency and the picked
  // plan's are the same string; the fallback is which of the two is present,
  // not a guess at a third value.
  const currency = subscription.currency ?? picked.currency

  return `Takes effect immediately; the difference is prorated on the next invoice in ${currency}.`
}

/**
 * The beat before the money moves (canvas MI:7541-7547, product rule #3).
 *
 * Says what happens, when, in which currency, and who hears about it. The
 * middle sentence is withheld exactly where `proratesOnChange` says no
 * adjustment is coming — a promise of a prorated difference that the next
 * invoice would not carry is worse than no sentence at all.
 */
export function planChangeConfirm(
  subscription: Subscription,
  plan: BillingPlan,
  current: BillingPlan | null
): ConfirmRequest {
  return {
    title: `Change ${subscription.institution ?? "this subscription"} to ${plan.name}?`,
    body: proratesOnChange(subscription, plan, current)
      ? "The change takes effect immediately. The price difference is prorated on the next invoice, in the subscription's own currency. The institution's admin and bursary are notified."
      : "The change takes effect immediately. The institution's admin and bursary are notified.",
    label: "Change plan",
    danger: false,
  }
}

/**
 * The one place a plan change is allowed to start.
 *
 * Returns the plan to move to, or null if it must not happen. Keeping the
 * beat in a function rather than inside the button is what stops the control
 * from being wired straight back to its mutation — which is how it shipped
 * before: one click on "Change plan" and an institution's bill moved.
 *
 * The answer is a plan id rather than a boolean so the confirmed plan and the
 * mutated plan are the same value, read once.
 */
export async function requestPlanChange(
  subscription: Subscription,
  picked: BillingPlan | null,
  current: BillingPlan | null,
  confirm: (request: ConfirmRequest) => Promise<boolean>
): Promise<number | null> {
  if (picked === null) return null

  const ok = await confirm(planChangeConfirm(subscription, picked, current))

  return ok ? picked.id : null
}

/**
 * The drawn subtitle (canvas MI:1604 `Current: {{ cpCurrent }}`, built at
 * MI:7527 from the row's plan, currency and interval).
 *
 * The draft's fixture writes the interval in title case; the wire sends the
 * enum, and every other place this console prints an interval lowers it —
 * the subscriptions row this dialog opens from (SubscriptionsTable.tsx:140)
 * and the plan rows in this dialog's own list. The shipped string on the same
 * surface wins over the fixture's casing.
 */
export function currentPlanLine(subscription: Subscription): string {
  return [
    subscription.plan ?? "—",
    subscription.currency ?? "—",
    subscription.interval?.toLowerCase() ?? "—",
  ].join(" · ")
}

/**
 * Move an institution onto a different plan, lifted from the draft.
 *
 * Only plans in the subscription's own currency are offered. Money here is
 * per-currency and never converted — moving a school to another currency
 * means cancelling and re-subscribing, which is deliberate: a plan change
 * that silently invented an exchange rate would put a wrong number on a real
 * invoice.
 *
 * Every amount on this screen is one the API sent: a plan's base price and
 * its per-student rate, formatted. The prorated difference is neither shown
 * nor computed here — the server raises it as an adjustment on the next
 * invoice, and that invoice is where it is read from.
 */
export function ChangePlanDialog({
  subscription,
  onClose,
}: {
  subscription: Subscription
  onClose: () => void
}) {
  // Q114 (README:663): every dismissible overlay takes Escape. The same
  // `onClose` the scrim behind it calls, so the key leaves the way a click
  // away leaves.
  useEscape(onClose)

  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const { data: plans } = usePlans()

  const [planId, setPlanId] = useState<number | null>(null)

  const change = useMutation({
    mutationFn: async (id: number) =>
      apiClient.post<{ data: Subscription }, { planId: number }>(
        `/platform/billing/subscriptions/${subscription.id}/change-plan`,
        { planId: id },
        { access_token: true }
      ),
    onSuccess: () => {
      toast.success("Plan changed")
      void queryClient.invalidateQueries({ queryKey: ["platform-billing"] })
      onClose()
    },
    onError: (e) =>
      toast.error("Could not change that plan", {
        description: envelopeMessage(e, "The subscription is unchanged."),
      }),
  })

  const choices = (plans ?? []).filter(
    (p) => p.isActive && p.currency === subscription.currency
  )

  // The plan in force, read from the whole catalogue rather than from
  // `choices` — a school can sit on a plan that has since been withdrawn or
  // deactivated, and that plan still has the price the change is measured
  // against. Null when the catalogue no longer carries it.
  const current =
    (plans ?? []).find((p) => p.id === subscription.planId) ?? null

  // The plan actually on the table: chosen, offered, and not the one already
  // in force. One value rather than a flag beside an id, so the footer note,
  // the button state and the confirm cannot drift apart.
  const picked =
    choices.find((p) => p.id === planId && p.id !== subscription.planId) ?? null

  const ready = picked !== null

  const submit = async () => {
    const id = await requestPlanChange(subscription, picked, current, confirm)

    if (id !== null) change.mutate(id)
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
        aria-label="Change plan"
        style={{
          position: "relative",
          width: 520,
          maxWidth: "calc(94vw / var(--zoom))",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.35)",
          padding: 24,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          Change plan — {subscription.institution ?? "institution"}
        </div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          Current: {currentPlanLine(subscription)}
        </div>

        <div
          style={{
            fontSize: 11.5,
            color: "var(--series2)",
            background: "var(--warn-bg)",
            borderRadius: 9,
            padding: "8px 12px",
            marginTop: 12,
          }}
        >
          Plan changes stay in {subscription.currency ?? "the same currency"} —
          there is no FX. Moving to another currency means cancelling and
          re-subscribing, which is deliberate.
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginTop: 16,
            maxHeight: 320,
            overflowY: "auto",
          }}
        >
          {choices.length === 0 && (
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              No other active plan is priced in{" "}
              {subscription.currency ?? "this currency"}.
            </div>
          )}

          {choices.map((plan) => {
            const isCurrent = plan.id === subscription.planId
            const on = planId === plan.id

            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setPlanId(plan.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "transparent",
                  borderRadius: 12,
                  padding: "12px 15px",
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: on ? "var(--accent)" : "var(--txt)",
                    }}
                  >
                    {plan.name}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 1,
                    }}
                  >
                    {plan.includedStudents.toLocaleString()} students included ·
                    then {formatMinor(plan.perStudentMinor, plan.currency)} each
                  </div>
                </div>

                <div
                  className="qhub-mono"
                  style={{
                    marginLeft: "auto",
                    fontSize: 12,
                    color: "var(--txt2)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {formatMinor(plan.basePriceMinor, plan.currency)} /{" "}
                  {plan.interval.toLowerCase()}
                </div>

                {isCurrent && (
                  <span
                    style={{
                      fontSize: 9.5,
                      fontWeight: 600,
                      letterSpacing: ".06em",
                      color: "var(--txt3)",
                      background: "var(--panel)",
                      padding: "3px 8px",
                      borderRadius: 6,
                    }}
                  >
                    CURRENT
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 18,
            paddingTop: 14,
            borderTop: "1px solid var(--line)",
          }}
        >
          <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            {planChangeNote(subscription, picked, current)}
          </div>

          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                border: "1px solid var(--line-strong)",
                color: "var(--txt2)",
                background: "transparent",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 10,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={!ready || change.isPending}
              onClick={() => void submit()}
              style={{
                background: ready ? "var(--accent)" : "var(--line-strong)",
                color: ready ? "#fff" : "var(--txt4)",
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "8px 16px",
                borderRadius: 10,
                cursor: ready ? "pointer" : "default",
                fontFamily: "inherit",
              }}
            >
              {change.isPending ? "Changing…" : "Change plan"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
