"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { dayYearWat } from "@/lib/datetime"
import { useConfirm } from "@/modules/platform-shared/ConfirmProvider"
import apiClient from "@/lib/clients/apiClient"
import { CATEGORY_COPY } from "@/modules/institutions/drawer/SettlementRoutesCard"

/**
 * A school's bank accounts, and which one its money is remitted to.
 *
 * ===================================================================
 * WITHOUT THIS, NO SCHOOL CAN EVER BE PAID
 * ===================================================================
 * Issuing a remittance statement is refused outright without a VERIFIED
 * account that `remit_account_id` points at — `TenantStatementService:974`
 * throws `RemittanceStatementRefused::noRemitAccount`. Until now neither the
 * account nor the pointer could be set from any screen: adding one, verifying
 * it and pointing at it were three separate curl calls, so the first month's
 * statement for a pilot school could not be issued by its operator.
 *
 * ===================================================================
 * VERIFICATION IS A DELIBERATE SECOND STEP
 * ===================================================================
 * Adding an account does not make it payable; somebody confirms the number
 * belongs to the school first. The card keeps those apart rather than folding
 * them into one "add and use" button, because the whole point of the flag is
 * that a typo'd NUBAN cannot silently become the destination for a term's
 * fees.
 *
 * ===================================================================
 * THE GATEWAY FEE BEARER IS NOT HERE
 * ===================================================================
 * `PUT /settlement/terms` takes `gatewayFeeBearer` beside `remitAccountId`,
 * and the runbook asks for it — but the console canvas does not draw a
 * control for it, so one is not invented here. Raised with Design; until then
 * it stays curl-only and reads back on an issued statement.
 */

type Account = {
  id: number
  bankName: string
  accountNumberMasked: string
  accountName: string | null
  label: string
  verified: boolean
  verifiedAt: string | null
  verifiedByName: string | null
  /** Whether the SERVER will accept a delete — not `routedCategories` again. */
  removable: boolean
  /** The fee types routed here, in register order. `[]` is "Not used". */
  routedCategories?: string[]
}

type Settlement = {
  migrated: boolean
  accounts: Account[]
  terms: { remitAccountId: number | null } | null
}

const NUBAN_DIGITS = 10

/**
 * `a.used` at `gateway.js:180` — what this account is collecting, or the
 * canvas's own fallback.
 *
 * The labels come from the routes card's table, which is the surface that owns
 * this vocabulary; the ORDER is the server's (`inRegisterOrder()`), and nothing
 * here sorts it.
 */
function receives(categories: string[] | undefined): string {
  const named = (categories ?? []).map(
    (category) => CATEGORY_COPY[category]?.label ?? category
  )

  return named.length === 0 ? "Not used" : named.join(", ")
}

export function SettlementAccountsCard({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  /** For the confirm's "against {short}'s signed bank letter". */
  schoolShortName: string
}) {
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [bank, setBank] = useState("")
  const [accountNumber, setAccountNumber] = useState("")
  const [label, setLabel] = useState("")

  const key = ["institutions", tenantId, "settlement"]

  const { data } = useQuery({
    queryKey: key,
    queryFn: () =>
      apiClient.get<Settlement>(`/platform/tenants/${tenantId}/settlement`, {
        access_token: true,
      }),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  const add = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/platform/tenants/${tenantId}/settlement/accounts`,
        { bank, accountNumber, label },
        { access_token: true }
      ),
    onSuccess: () => {
      setAdding(false)
      setBank("")
      setAccountNumber("")
      setLabel("")
      refresh()
      toast.success(
        "Account added. Verify it before it can receive remittance."
      )
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  const verify = useMutation({
    mutationFn: (accountId: number) =>
      apiClient.post(
        `/platform/tenants/${tenantId}/settlement/accounts/${accountId}/verification`,
        {},
        { access_token: true }
      ),
    onSuccess: () => {
      refresh()
      toast.success("Account verified — it can now receive remittance.")
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  /**
   * `DELETE …/settlement/accounts/{account}` — the route has shipped since
   * routing did, and nothing called it. `grep -rn "apiClient.delete"` over
   * this module found no settlement-account delete anywhere.
   */
  const remove = useMutation({
    mutationFn: (accountId: number) =>
      apiClient.delete(
        `/platform/tenants/${tenantId}/settlement/accounts/${accountId}`,
        { access_token: true }
      ),
    onSuccess: () => {
      refresh()
      toast.success("Account removed.")
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  /**
   * `a.rm` at `gateway.js:184` — the drawn confirm, verbatim, including its
   * `danger: true`.
   *
   * Its body is the reassurance that makes the press answerable: the account
   * is receiving no fee type, so no student's payment moves. That is only true
   * because the control is gated on the server's `removable`, which is also
   * what the 409 behind it checks.
   */
  async function askThenRemove(account: Account): Promise<void> {
    const ok = await confirm({
      title: `Remove ${account.label}?`,
      body: "It isn't receiving any fee type, so nothing changes for students.",
      label: "Remove account",
      danger: true,
    })

    if (ok) {
      remove.mutate(account.id)
    }
  }

  /**
   * The drawn confirm (B134 §1, B113.1's shape). Its body names the school
   * whose letter is being checked and says what verifying commits to, because
   * "are you sure?" asks nothing an operator can answer.
   */
  async function askThenVerify(account: Account): Promise<void> {
    const last4 = account.accountNumberMasked.slice(-4)

    const ok = await confirm({
      title: `Verify ${account.bankName} ••••${last4}?`,
      body: `Only verify after checking the account name and number against ${schoolShortName}'s signed bank letter. Statements will remit to it.`,
      label: "Verify account",
    })

    if (ok) {
      verify.mutate(account.id)
    }
  }

  if (!data) {
    return null
  }

  /*
   * A SCHOOL WHOSE TENANT HAS NOT MIGRATED HAS NO TABLE TO READ, which is a
   * different thing from having no accounts — saying "no accounts yet" there
   * would invite an operator to add one into a table that is not there.
   */
  if (!data.migrated) {
    return (
      <Section>
        <div style={{ fontSize: 13, color: "var(--txt4)" }}>
          This school has not been migrated for settlement accounts yet.
        </div>
      </Section>
    )
  }

  const remitAccountId = data.terms?.remitAccountId ?? null
  const valid =
    bank.trim() !== "" &&
    label.trim() !== "" &&
    new RegExp(`^\\d{${NUBAN_DIGITS}}$`).test(accountNumber.trim())

  return (
    <Section>
      {/*
        MI:3516's head row. The title was a mono, 11px, .14em-tracked, txt4
        UPPERCASE eyebrow — a different typographic idiom from the drawn
        15px/600 sentence case, and one that reads as a section marker rather
        than a card. Every head in dTabPay is drawn identically.

        AND `Add account` BELONGS HERE, pinned right by margin-left:auto as an
        accent-bordered pill. It had moved to the very bottom of the card,
        after every account row, as a ghost button reading "+ Add account" —
        both the position and the label changed, and the "+" is not drawn.
      */}
      <div style={{ display: "flex", alignItems: "center" }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
          Settlement accounts
        </div>

        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            style={{
              marginLeft: "auto",
              appearance: "none",
              font: "inherit",
              fontSize: 12,
              fontWeight: 500,
              color: "var(--accent)",
              border: "1px solid var(--accent-brd)",
              borderRadius: 9,
              padding: "6px 12px",
              background: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Add account
          </button>
        )}
      </div>

      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        The school&apos;s bank accounts. A Qverse operator checks each against
        the school&apos;s own bank letter and marks it verified before it can
        receive money. Whoever added an account can&apos;t verify it.
      </div>

      {/*
        `?? []` for the reason GatewayKeysCard now carries it: a card must not
        white-screen a whole tab because a payload arrived thinner than its type
        promised. Verified against the endpoint rather than assumed —
        TenantSettlementService::describe() returns `accounts` at the top level
        as a JSON list — so this is defence, not a fix.
      */}
      {(data.accounts ?? []).length === 0 ? (
        /*
          MI:3518, in full: three words and a full stop. A second sentence had
          been appended about statements — true and useful, which is exactly
          the kind of judgement the project rule forbids making on a surface
          whose copy is all drawn. The drawn styling came with it: 12.5px and
          `padding:12px 0 2px`, against the 13px/paddingTop:10 that shipped.
        */
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt4)",
            padding: "12px 0 2px",
          }}
        >
          No accounts yet.
        </div>
      ) : null}

      {(data.accounts ?? []).map((account) => {
        const isDestination = account.id === remitAccountId

        return (
          <div
            key={account.id}
            style={{
              padding: "11px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                {/*
                THE DRAWN LABEL ALONE. An accent `· remittance destination`
                phrase had been added beside it, so the same fact was stated
                twice on one row — once in words here and once by the REMIT-TO
                marker the canvas draws in the row's action slot. The canvas
                marks it one way only.
              */}
                <div
                  style={{ fontSize: 13, fontWeight: 500, color: "var(--txt)" }}
                >
                  {account.label}
                </div>
                <div
                  style={{
                    fontFamily: "var(--mono, ui-monospace), monospace",
                    fontSize: 12,
                    color: "var(--txt4)",
                    paddingTop: 3,
                  }}
                >
                  {account.bankName} · {account.accountNumberMasked}
                  {account.accountName ? ` · ${account.accountName}` : ""}
                </div>

                {/*
                `Receives: {{ a.used }}` (MI:3523) — the line that says what
                this account is actually COLLECTING, which is the inverse view
                of the routes card and the thing an operator checks before
                pointing another fee at it. It was dropped, and the field it
                needs has been on the wire since routing shipped:
                `SettlementRoutingService::describe()` returns
                `routedCategories` per account, in register order.

                "Not used" is the canvas's own fallback for an empty list
                (`gateway.js:180`), not a sentence authored here — and it is
                the state that matters, because an account routed nowhere is
                also the one that can be removed.
              */}
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}
                >
                  Receives: {receives(account.routedCategories)}
                </div>
              </div>

              {account.verified ? (
                <span style={{ fontSize: 12, color: "var(--accent)" }}>
                  ✓ Verified
                  {account.verifiedByName ? ` · ${account.verifiedByName}` : ""}
                  {/*
                  `dayYearWat`, NEVER toLocaleDateString — the console's own
                  guard test forbids it, and rightly: an operator in Lagos and
                  one in London must read the same verification date off the
                  same row, and the browser's zone would give them two.
                */}
                  {account.verifiedAt
                    ? ` · ${dayYearWat(account.verifiedAt)}`
                    : ""}
                </span>
              ) : (
                /*
                 * THE RULED CONTROL (B134 §1).
                 *
                 * IT CONFIRMS FIRST, because the act is irreversible in the
                 * way that matters: the next statement remits to whatever this
                 * marks payable, and the dialog is where an operator is asked
                 * whether they have actually read the letter.
                 *
                 * B134 §1 WITHDREW NAME ENQUIRY from v1 and made this the
                 * ruled control: verification IS a Qverse operator reading the
                 * school's signed bank letter. Name enquiry may return later as
                 * an automatic check BEFORE this one; it does not replace it.
                 */
                <button
                  type="button"
                  onClick={() => void askThenVerify(account)}
                  disabled={verify.isPending}
                  style={ghost}
                >
                  Verify
                </button>
              )}

              {/*
              A BADGE, NOT A BUTTON. The canvas draws `a.remitOn` as a marker
              on the row; choosing the destination is a SELECT in Settlement
              terms, on the Settlements surface. An earlier version of this
              card had a "Remit here" button, which was mine and not drawn.
            */}
              {isDestination ? (
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span
                    style={{
                      fontFamily: "var(--mono, ui-monospace), monospace",
                      fontSize: 9.5,
                      letterSpacing: ".06em",
                      color: "var(--accent)",
                      whiteSpace: "nowrap",
                    }}
                  >
                    REMIT-TO
                  </span>
                  {/*
                  THE DRAWN DISABLED REMOVE (MI:3520). Shown rather than
                  hidden, with `rmLock` beneath it, because the question an
                  operator has is "why can't I remove this one" — and the
                  answer is a different account has to be chosen as the
                  destination first. A missing control answers nothing.
                */}
                  <span
                    aria-disabled="true"
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      opacity: 0.5,
                      cursor: "not-allowed",
                    }}
                  >
                    Remove
                  </span>
                </div>
              ) : (
                /*
                `a.rmShow` (MI:3520), gated on the SERVER's `removable` and not
                on the routes.
                
                `SettlementRoutingService` says why in as many words: "the
                drawn client rule — `rmOn: !FEETYPES.some(...)` — is now
                INSUFFICIENT on its own, and the canvas enabling Remove from
                the routes alone would be exactly the failure this flag exists
                to prevent: a button offered for a write the server refuses
                with a 409." An account routed nowhere can still be the one the
                school is remitted into.
              */
                account.removable && (
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => void askThenRemove(account)}
                    style={{
                      appearance: "none",
                      font: "inherit",
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Remove
                  </button>
                )
              )}
            </div>

            {/*
              `a.rmLock` (`gateway.js:183`, drawn at MI:3521) — why THIS row's
              Remove is the disabled one. Drawn verbatim; it is the only
              sentence on the row that tells an operator what to do about it.
            */}
            {isDestination && (
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt3)",
                  marginTop: 4,
                  lineHeight: 1.5,
                }}
              >
                Statements for this school are remitted here. Choose another
                remit-to account before removing it.
              </div>
            )}
          </div>
        )
      })}

      {adding ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            paddingTop: 12,
          }}
        >
          <input
            aria-label="Bank"
            placeholder="Bank"
            value={bank}
            onChange={(event) => setBank(event.target.value)}
            style={field}
          />
          <input
            aria-label="Account number"
            /* MI:3528, verbatim. Shipped as "Account number (10 digits)",
               which inverts the drawn phrasing. */
            placeholder={`${NUBAN_DIGITS}-digit account number`}
            value={accountNumber}
            inputMode="numeric"
            maxLength={NUBAN_DIGITS}
            onChange={(event) =>
              setAccountNumber(event.target.value.replace(/\D/g, ""))
            }
            style={field}
          />
          <input
            aria-label="Label"
            /* MI:3531, verbatim — em dash and all. The substitution lost
               the "Bursary" framing the rest of this surface uses for who
               holds an account. */
            placeholder="Label, e.g. Bursary — fees"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            style={field}
          />

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              disabled={!valid || add.isPending}
              onClick={() => add.mutate()}
              style={{
                ...ghost,
                background: valid ? "var(--accent)" : "var(--panel)",
                color: valid ? "#fff" : "var(--txt4)",
                border: "none",
              }}
            >
              Add account
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              style={ghost}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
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

/**
 * The drawn card — MI:3515: a 20px radius, the card shadow, 18px 22px, and NO
 * border.
 *
 * THE RADIUS IS THIS PANE'S, NOT THE DRAWER'S. dTabPay draws 20px across its
 * nine cards; the Academic Calendar canvas draws 18px. A shared drawer-wide
 * card constant would be wrong for one of them, so each pane keeps its own —
 * and `GatewayProviderCard` and `PaymentChangesCard` already carry these
 * values, which is what made this card the odd one out on its own tab.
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
