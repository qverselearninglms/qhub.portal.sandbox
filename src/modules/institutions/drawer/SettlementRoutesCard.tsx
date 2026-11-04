"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import {
  hasSplit,
  SPLIT_FEE_ACCOUNT_NOTE,
  splitNote,
} from "@/modules/platform-gateway/drawn"
import { useTenantGatewayConfig } from "@/modules/platform-gateway/hooks/use-platform-gateway"

/**
 * WHERE EACH FEE SETTLES — the per-category routing table.
 *
 * ===================================================================
 * WITHOUT THIS, NO SCHOOL COLLECTING THROUGH QVERSE CAN GO LIVE
 * ===================================================================
 * `GatewayReadiness::CLAUSE_SETTLEMENT_ROUTING` blocks go-live and is met
 * only when the catch-all category is routed and every routed category totals
 * 100% (`SettlementRoutingService::routingState`). The endpoint for it —
 * `PUT /platform/tenants/{id}/settlement/routes/{category}` — has existed
 * since slice 5 and had NO caller anywhere in this app, measured rather than
 * assumed: a grep for `settlement/routes` across `src/` returned nothing but
 * prose. So `money_can_be_collected` was unreachable from the console for
 * every school on the Qverse-collects side of the OR, and the only way to
 * route a school's fees was curl.
 *
 * ===================================================================
 * A DRAFT AND A SAVE, AND THAT IS FORCED BY THE SERVER'S OWN CONTRACT
 * ===================================================================
 * The canvas writes `routes[category]` on every keystroke, which it can
 * because localStorage accepts an off-balance table. The server does not:
 * `SetSettlementRoutesRequest`'s own docblock says the shares rule "is a
 * property of the whole set … every intermediate state of moving ten points
 * from one account to another is off balance", and
 * `SettlementRoutingService` refuses such a write with "nothing was changed".
 *
 * Saving per keystroke would therefore refuse an operator moving 10% from one
 * account to another — the commonest edit there is — on the way through. So
 * the pct inputs edit a LOCAL draft and one Save submits the category whole.
 * This is a consequence of the wire contract, not a visual decision: nothing
 * about the drawn rows, their copy or their order moves.
 *
 * ===================================================================
 * THE CATEGORY LABELS AND SUBS ARE THE CANVAS'S OWN
 * ===================================================================
 * `gateway.js:44`'s `FEETYPES`, which carries the production `fee_category`
 * enum member, the label and the sub-line for each. Transcribed rather than
 * derived from the enum: "TUITION — session, module and course fees" and
 * "OTHER — catch-all; any unrouted category settles here" are drawn copy and
 * no rule in this app could reconstruct them.
 *
 * ORDER COMES FROM THE SERVER. `routeTable()` returns the register's order and
 * nothing here sorts it — the same discipline `GatewayReadiness` states about
 * its own register, "a surface draws the checklist in this order and nothing
 * may sort it".
 */

/**
 * `gateway.js:44` FEETYPES: the enum member, its label, its sub-line.
 *
 * EXPORTED because the accounts card draws the same vocabulary from the other
 * side — its `Receives:` line names the fee types routed TO an account, which
 * is the inverse of this card's rows. A second table would be a second answer
 * to "what is this category called".
 */
export const CATEGORY_COPY: Record<string, { label: string; sub: string }> = {
  APPLICATION: { label: "Application", sub: "APPLICATION" },
  ACCEPTANCE: { label: "Acceptance", sub: "ACCEPTANCE" },
  TUITION: {
    label: "Tuition",
    sub: "TUITION — session, module and course fees",
  },
  HOSTEL: { label: "Hostel", sub: "HOSTEL — incl. hostel damages" },
  CLEARANCE: { label: "Clearance", sub: "CLEARANCE" },
  OTHER: {
    label: "Other",
    sub: "OTHER — catch-all; any unrouted category settles here",
  },
}

/** `SettlementSplit::TOTAL_PCT`, which the server refuses anything else against. */
const TOTAL_PCT = 100

type Account = {
  id: number
  label: string
  bankName: string
  accountNumberMasked: string
}

type Route = {
  accountId: number
  label: string
  bankName: string
  accountNumberMasked: string
  pct: number
}

type CategoryRow = {
  category: string
  total: number
  balanced: boolean
  routes: Route[]
}

type Settlement = {
  migrated: boolean
  accounts: Account[]
  routes: CategoryRow[]
}

/** One account on one category, as the draft holds it before a save. */
type Draft = { accountId: number; pct: number }

export function SettlementRoutesCard({ tenantId }: { tenantId: number }) {
  const queryClient = useQueryClient()

  /*
   * KEYED THE SAME AS THE ACCOUNTS CARD so adding, removing or verifying an
   * account refreshes this table too — the two cards read one payload and a
   * second key would let them disagree about which accounts exist.
   */
  const key = ["institutions", tenantId, "settlement"]

  // The provider names itself in the split warning; same query the pane's
  // other cards already hold, so no extra request.
  const { data: gateway } = useTenantGatewayConfig(tenantId)

  const { data } = useQuery({
    queryKey: key,
    queryFn: () =>
      apiClient.get<Settlement>(`/platform/tenants/${tenantId}/settlement`, {
        access_token: true,
      }),
  })

  /**
   * The categories an operator has edited since the last read, by category.
   *
   * ABSENT MEANS UNTOUCHED, not empty: an empty array is a valid submission
   * meaning "not routed", which is how a category is taken back to settling
   * with OTHER, so the two cannot share a representation.
   */
  const [drafts, setDrafts] = useState<Record<string, Draft[]>>({})

  const save = useMutation({
    mutationFn: ({ category, routes }: { category: string; routes: Draft[] }) =>
      apiClient.put(
        `/platform/tenants/${tenantId}/settlement/routes/${category}`,
        { routes: routes.map((r) => ({ accountId: r.accountId, pct: r.pct })) },
        { access_token: true }
      ),
    onSuccess: (_result, variables) => {
      setDrafts((held) => {
        const next = { ...held }
        delete next[variables.category]
        return next
      })
      void queryClient.invalidateQueries({ queryKey: key })
      toast.success("Routing saved.")
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  if (!data) {
    return null
  }

  if (!data.migrated) {
    return (
      <Section>
        <div style={{ fontSize: 13, color: "var(--txt4)" }}>
          This school has not been migrated for settlement routing yet.
        </div>
      </Section>
    )
  }

  const accounts = data.accounts ?? []

  return (
    <Section>
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
        Where each fee settles
      </div>
      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          paddingTop: 2,
          lineHeight: 1.5,
        }}
      >
        By fee category. Split across accounts by percentage (must total 100%).
        A category with no account settles with Other.
      </div>

      {/*
        MI:3534 — drawn, and it was missing. Shown only when a split exists.
      */}
      {hasSplit(data.routes ?? []) && (
        <>
          <div
            style={{
              background: "var(--warn-bg)",
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 12,
              lineHeight: 1.55,
              marginTop: 10,
            }}
          >
            {splitNote(gateway?.provider)}
          </div>

          <div
            style={{
              fontSize: 11,
              color: "var(--txt4)",
              marginTop: 6,
              lineHeight: 1.5,
            }}
          >
            {SPLIT_FEE_ACCOUNT_NOTE}
          </div>
        </>
      )}

      {/*
        NO EMPTY STATE. MI:3537-3540 draws this card as head → sub-line →
        split banner → bearer chips → `pgRoutes`, with no empty branch
        anywhere: the routes are the six fee categories, which exist whether
        or not an account does, so the list is never empty.

        What stood here was "No accounts yet. Add one above before routing a
        fee category." — a sentence that appears in NO b163 canvas. Its first
        half borrows the Settlement accounts card's own drawn empty state and
        its second half was written here, and "above" is a spatial instruction
        that depends on a layout: on this pane the accounts card IS above, but
        the drawn pane is a two-column grid and nothing guarantees it at a
        narrow width.
      */}
      {(data.routes ?? []).map((row) => {
        const copy = CATEGORY_COPY[row.category] ?? {
          label: row.category,
          sub: row.category,
        }

        const draft = drafts[row.category]
        const held: Draft[] =
          draft ??
          row.routes.map((route) => ({
            accountId: route.accountId,
            pct: route.pct,
          }))

        const total = held.reduce((sum, route) => sum + route.pct, 0)

        /*
         * EMPTY IS NOT OFF BALANCE — `routeTable()`'s own `balanced` makes the
         * same distinction, and the register depends on it: an unrouted
         * category settles with OTHER and is legal, while one routed to 90%
         * is a configuration whose next split the server refuses.
         */
        const balanced = held.length === 0 || total === TOTAL_PCT
        const edited = draft !== undefined

        function setDraft(next: Draft[]): void {
          setDrafts((all) => ({ ...all, [row.category]: next }))
        }

        const unrouted = accounts.filter(
          (account) => !held.some((route) => route.accountId === account.id)
        )

        return (
          <div
            key={row.category}
            style={{ padding: "11px 0", borderBottom: "1px solid var(--line)" }}
          >
            <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
              <div
                style={{ fontSize: 13, fontWeight: 500, color: "var(--txt)" }}
              >
                {copy.label}
              </div>
              <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                {copy.sub}
              </div>
              <div
                style={{
                  marginLeft: "auto",
                  fontSize: 11,
                  color: balanced ? "var(--txt4)" : "var(--neg)",
                }}
              >
                {held.length === 0 ? "Not routed" : `Total ${total}%`}
              </div>
            </div>

            {held.map((route, index) => {
              const named =
                row.routes.find((r) => r.accountId === route.accountId) ??
                accounts.find((a) => a.id === route.accountId)

              const shown =
                named === undefined
                  ? `Account ${route.accountId}`
                  : `${named.label} · ${named.bankName} ${named.accountNumberMasked}`

              return (
                <div
                  key={route.accountId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginTop: 6,
                    fontSize: 12,
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      color: "var(--txt2)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {shown}
                  </span>
                  <input
                    aria-label={`${copy.label} share for ${shown}`}
                    value={String(route.pct)}
                    inputMode="numeric"
                    onChange={(event) => {
                      /*
                       * DIGITS ONLY AND WHOLE PERCENT, which is the canvas's
                       * own input rule and the wire's: `routes.*.pct` is
                       * `integer`, deliberately unlike the processing fee's
                       * decimal, so 1.5 is not a share.
                       */
                      const typed = Number(
                        event.target.value.replace(/\D/g, "")
                      )
                      const next = held.map((r, i) =>
                        i === index
                          ? { ...r, pct: Math.min(TOTAL_PCT, typed || 0) }
                          : r
                      )
                      setDraft(next)
                    }}
                    style={{ ...field, width: 52, padding: "5px 7px" }}
                  />
                  <span style={{ color: "var(--txt4)" }}>%</span>
                  <button
                    type="button"
                    aria-label={`Remove ${shown} from ${copy.label}`}
                    onClick={() =>
                      setDraft(held.filter((_r, i) => i !== index))
                    }
                    style={remove}
                  >
                    ✕
                  </button>
                </div>
              )
            })}

            {unrouted.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  marginTop: 7,
                }}
              >
                {unrouted.map((account) => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() =>
                      /*
                       * THE FIRST ACCOUNT ON AN EMPTY CATEGORY GETS 100 AND
                       * EVERY LATER ONE 0 — the canvas's rule, and the reason
                       * the wire allows a 0% row at all: it is the normal
                       * state of an account just put on a category and not
                       * yet apportioned.
                       */
                      setDraft([
                        ...held,
                        {
                          accountId: account.id,
                          pct: held.length === 0 ? TOTAL_PCT : 0,
                        },
                      ])
                    }
                    style={chip}
                  >
                    + {account.label}
                  </button>
                ))}
              </div>
            ) : null}

            {edited ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginTop: 9,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setDrafts((all) => {
                      const next = { ...all }
                      delete next[row.category]
                      return next
                    })
                  }}
                  style={ghost}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!balanced || save.isPending}
                  onClick={() =>
                    save.mutate({ category: row.category, routes: held })
                  }
                  style={{
                    ...ghost,
                    marginLeft: "auto",
                    color: balanced ? "var(--accent)" : "var(--txt4)",
                    cursor: balanced ? "pointer" : "not-allowed",
                  }}
                >
                  Save {copy.label.toLowerCase()}
                </button>
              </div>
            ) : null}
          </div>
        )
      })}
    </Section>
  )
}

const field = {
  border: "1px solid var(--line-strong)",
  background: "var(--panel)",
  color: "var(--txt)",
  padding: "8px 10px",
  fontSize: 13,
}

const ghost = {
  border: "1px solid var(--line-strong)",
  background: "var(--panel)",
  color: "var(--txt3)",
  padding: "7px 13px",
  fontSize: 12,
  cursor: "pointer",
}

const chip = {
  border: "1px solid var(--line-strong)",
  background: "var(--panel)",
  color: "var(--txt2)",
  padding: "6px 11px",
  fontSize: 12,
  cursor: "pointer",
  whiteSpace: "nowrap" as const,
}

const remove = {
  border: "none",
  background: "transparent",
  color: "var(--txt4)",
  cursor: "pointer",
  padding: "0 4px",
  fontSize: 12,
}

/**
 * The drawn card — MI:3536: a 20px radius, the card shadow, 18px 22px, and NO
 * border.
 *
 * THE RADIUS IS THIS PANE'S. dTabPay draws 20px across its nine cards; the
 * Academic Calendar canvas draws 18px. A shared drawer-wide card constant
 * would be wrong for one of them, so each pane keeps its own.
 */
function Section({ children }: { children: React.ReactNode }) {
  return (
    <section
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      {children}
    </section>
  )
}
