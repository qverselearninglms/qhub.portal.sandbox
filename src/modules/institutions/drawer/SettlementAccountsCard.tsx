"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import { dayYearWat } from "@/lib/datetime"
import { useConfirm } from "@/modules/platform-shared/ConfirmProvider"
import apiClient from "@/lib/clients/apiClient"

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
  removable: boolean
}

type Settlement = {
  migrated: boolean
  accounts: Account[]
  terms: { remitAccountId: number | null } | null
}

const NUBAN_DIGITS = 10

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
    onError: (error) =>
      toast.error(envelopeMessage(error, "That account could not be added.")),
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
    onError: (error) =>
      toast.error(
        envelopeMessage(error, "That account could not be verified.")
      ),
  })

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
      <Label>SETTLEMENT ACCOUNTS</Label>

      <div
        style={{
          fontSize: 12,
          color: "var(--txt4)",
          paddingTop: 8,
          lineHeight: 1.6,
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
        <div style={{ fontSize: 13, color: "var(--txt4)", paddingTop: 10 }}>
          No accounts yet. A statement cannot be issued until one is added,
          verified and chosen as the destination.
        </div>
      ) : null}

      {(data.accounts ?? []).map((account) => {
        const isDestination = account.id === remitAccountId

        return (
          <div
            key={account.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, color: "var(--txt)" }}>
                {account.label}
                {isDestination ? (
                  <span
                    style={{
                      color: "var(--accent)",
                      paddingLeft: 8,
                      fontSize: 12,
                    }}
                  >
                    · remittance destination
                  </span>
                ) : null}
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
              <span
                style={{
                  fontFamily: "var(--mono, ui-monospace), monospace",
                  fontSize: 10,
                  letterSpacing: ".12em",
                  color: "var(--accent)",
                  border: "1px solid var(--accent-brd, var(--line-strong))",
                  padding: "3px 7px",
                }}
              >
                REMIT-TO
              </span>
            ) : null}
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
            placeholder={`Account number (${NUBAN_DIGITS} digits)`}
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
            placeholder="Label, e.g. Main fees account"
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
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          style={{ ...ghost, marginTop: 12 }}
        >
          + Add account
        </button>
      )}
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

function Section({ children }: { children: React.ReactNode }) {
  return (
    <section
      style={{
        border: "1px solid var(--line-strong)",
        background: "var(--card)",
        padding: "16px 18px",
      }}
    >
      {children}
    </section>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontFamily: "var(--mono, ui-monospace), monospace",
        fontSize: 11,
        letterSpacing: ".14em",
        color: "var(--txt4)",
      }}
    >
      {children}
    </div>
  )
}
