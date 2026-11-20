"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import apiClient from "@/lib/clients/apiClient"
import { gatewayFeeTerms } from "@/modules/platform-gateway/drawn"

/**
 * SETTLEMENT TERMS — `Settlements.dc.html`, the left column of the settlements
 * screen: who bears the gateway fee, where the money goes, and who is emailed
 * about it.
 *
 * ===================================================================
 * THE BURSARY CONTACTS HALF IS A GO-LIVE BLOCKER
 * ===================================================================
 * `TenantStatementService::assertSomebodyToEmail()` refuses to issue a school's
 * statement with no contact, so a school with an empty list cannot be billed or
 * settled at all. The endpoints shipped this morning (B133 §2) and there has
 * been no screen reaching them since — the readiness audit found this was the
 * one step with neither a surface nor a route, and the route half is now done.
 *
 * ===================================================================
 * B133 §2 GUESSED THE PATH AND PRODUCTION HAS ANOTHER
 * ===================================================================
 * The ruling marks `GET/PUT /platform/tenants/{t}/settlement-terms` as
 * `+ net-new`. It is NOT net-new and it is not at that path: the terms are
 * already served inside `GET …/settlement` as `terms` and written by
 * `PUT …/settlement/terms` (routes/api/platform.php:601). Verified by calling
 * `TenantSettlementService::describe()` against a real tenant, which answers
 * `terms: {gatewayFeeBearer, gatewayFeeBearers, remitAccountId}` — so the whole
 * card could be lifted rather than two thirds of it.
 *
 * TYPED FROM THAT CALL AND NOT FROM THE CANVAS, which is the lesson of the
 * Payments tab crashing this morning on `data.descriptors` — a key the endpoint
 * never had. Every field below was read off a live response.
 *
 * ===================================================================
 * ONE CARD, TWO GRANTS
 * ===================================================================
 * The terms write is `infrastructure.manage`; the bursary contacts are
 * `settlements.issue` (B133 §2 is explicit — deciding who RECEIVES a statement
 * is part of issuing one). So an operator can hold one half and not the other,
 * and the card does not hide either: a refusal surfaces as the API's own
 * sentence through `writeFailure`, the same way its siblings handle it. The
 * canvas draws a "View only — your role can't make changes here" state for the
 * whole screen, which belongs to the screen rather than to this card.
 */

type Account = {
  id: number
  bankName: string
  accountNumberMasked: string
  accountName: string | null
  label: string
  verified: boolean
}

type Contact = {
  id: number
  name: string
  email: string
  addedAt: string | null
}

type Settlement = {
  migrated: boolean
  accounts: Account[]
  terms: {
    gatewayFeeBearer: string
    gatewayFeeBearers: string[]
    remitAccountId: number | null
  } | null
}

/**
 * Where "What students see" sends an operator.
 *
 * B187 ask 1 rules that the card's link "switches the drawer to the
 * Settlements tab and scrolls to `SettlementTermsCard`". The scroll needs a
 * handle, and an id on this card's own root is the smallest one — the
 * alternative is a ref threaded up through `SettlementsTab`, which is 3,789
 * lines and holds no such wiring today.
 *
 * Exported so the drawer scrolls to a constant rather than to a string typed
 * twice; a silent typo would leave the tab switching and nothing moving.
 */
export const SETTLEMENT_TERMS_ANCHOR = "settlement-terms"

/** `/^[^@\s]+@[^@\s]+\.[^@\s]+$/` — the canvas's own test, kept byte-exact. */
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/*
 * NO INLINE `outline: "none"`, THOUGH THE CANVAS SETS IT ON ALL THREE INPUTS.
 *
 * Bundle 65 ruling #8 is product-wide and postdates this canvas: "Focus: 2px
 * accent outline, 2px offset — buttons are real buttons to a keyboard." An
 * inline outline beats the stylesheet by CASCADE ORIGIN rather than
 * specificity, so out-specifying it was never available; the module deleted
 * fifteen such sites across thirteen files and `focus-ring.test.ts` keeps them
 * deleted. A newer ruling outranks the card it contradicts.
 */
const QVERSE = "qverse"

export function SettlementTermsCard({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  /** `{short}` in the drawn notes — never the school's full name. */
  schoolShortName: string
}) {
  const queryClient = useQueryClient()

  /*
   * THE CARD'S TWO HALVES NEED DIFFERENT GRANTS, so they are gated
   * separately rather than the whole card being hidden or every refusal
   * arriving as a 403 toast after the click. `infrastructure.manage` writes
   * the terms; `settlements.issue` writes the contacts, because B133 §2 is
   * explicit that deciding who RECEIVES a statement is part of issuing one.
   *
   * The LISTS stay visible either way: an operator who may not edit the
   * contacts still needs to see whether a statement can be issued at all.
   */
  const { can } = usePlatformPermissions()
  const mayEditTerms = can("infrastructure.manage")
  const mayEditContacts = can("settlements.issue")

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [error, setError] = useState("")

  const settlementKey = ["institutions", tenantId, "settlement"]
  const contactsKey = ["institutions", tenantId, "bursary-contacts"]

  const { data } = useQuery({
    queryKey: settlementKey,
    queryFn: () =>
      apiClient.get<Settlement>(`/platform/tenants/${tenantId}/settlement`, {
        access_token: true,
      }),
  })

  /*
   * THE CONTACTS COME ENVELOPED AND THE SETTLEMENT DOES NOT.
   *
   * `/settlement` answers describe()'s array bare; the bursary routes answer
   * `{ data: [...] }`. That asymmetry is precisely the shape that white-screened
   * the Payments tab this morning, so it is unwrapped HERE, once, at the edge —
   * and `?? []` behind it, because a card must not take a tab down over a
   * payload thinner than its type promised.
   */
  const { data: contactsEnvelope } = useQuery({
    queryKey: contactsKey,
    queryFn: () =>
      apiClient.get<{ data: Contact[] }>(
        `/platform/tenants/${tenantId}/bursary-contacts`,
        { access_token: true }
      ),
  })

  const contacts = contactsEnvelope?.data ?? []

  const setTerms = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiClient.put(`/platform/tenants/${tenantId}/settlement/terms`, body, {
        access_token: true,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: settlementKey })
    },
    onError: (e) => toast.error(writeFailure(e)),
  })

  const addContact = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/platform/tenants/${tenantId}/bursary-contacts`,
        { name: name.trim(), email: email.trim() },
        { access_token: true }
      ),
    onSuccess: () => {
      setName("")
      setEmail("")
      setError("")
      queryClient.invalidateQueries({ queryKey: contactsKey })
      toast.success("Bursary contact added")
    },
    onError: (e) => toast.error(writeFailure(e)),
  })

  const removeContact = useMutation({
    mutationFn: (id: number) =>
      apiClient.delete(`/platform/tenants/${tenantId}/bursary-contacts/${id}`, {
        access_token: true,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: contactsKey })
      toast.success("Contact removed")
    },
    onError: (e) => toast.error(writeFailure(e)),
  })

  if (!data) {
    return null
  }

  const accounts = data.accounts ?? []
  const verified = accounts.filter((a) => a.verified)
  const bearer = data.terms?.gatewayFeeBearer ?? ""
  const bearers = data.terms?.gatewayFeeBearers ?? []
  const remitAccountId = data.terms?.remitAccountId ?? null

  /*
   * THE FOUR DRAWN NOTE BRANCHES, in the canvas's order. The tone is warn while
   * nothing can receive money and muted once something can — `!ver.length ||
   * !cur ? warn : muted` — because the sentence is an instruction in the first
   * case and a description in the second.
   */
  const unverified = accounts.length - verified.length
  const noteIsWarning = verified.length === 0 || remitAccountId === null

  const note =
    accounts.length === 0
      ? `No settlement account for ${schoolShortName}. Add one in Payments → Settlement accounts — statements can't be issued without one.`
      : verified.length === 0
        ? `${schoolShortName}'s settlement account isn't verified yet. Statements can be issued once it is (Payments → Settlement accounts).`
        : unverified > 0
          ? `${unverified} unverified account${unverified > 1 ? "s aren't" : " isn't"} listed until verified in Payments.`
          : "Choose where this money goes. Only verified accounts are listed."

  const add = () => {
    // The canvas's order: the name first, then the address. Checked here and
    // not only by the server so the message is the drawn one rather than a
    // validation envelope.
    if (name.trim() === "") {
      setError("Give the contact's name.")

      return
    }

    if (!EMAIL.test(email.trim())) {
      setError("That email address doesn't look right.")

      return
    }

    setError("")
    addContact.mutate()
  }

  return (
    <section
      id={SETTLEMENT_TERMS_ANCHOR}
      style={{
        border: "1px solid var(--line-strong)",
        background: "var(--card)",
        padding: "16px 18px",
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--txt)" }}>
        Settlement terms
      </div>

      {/* --- who bears the gateway fee ------------------------------------ */}
      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          margin: "12px 0 6px",
          lineHeight: 1.5,
        }}
      >
        {/*
          THE RATE AND CAP COME FROM THE ONE EXPORTED PAIR, per B184 ask 9
          ("Export one pair from `platform-gateway/drawn.ts`, have
          `SettlementTermsCard` adopt it, and don't add a third literal").
          The rendered string is unchanged and its test still pins it
          byte-exact; what changed is that a rate change now lands in one
          place instead of two surfaces that each read as authoritative.
        */}
        Gateway fee ({gatewayFeeTerms()}) borne by
      </div>

      <div style={{ display: "flex", gap: 6 }}>
        {bearers.map((option) => {
          const chosen = option === bearer

          return (
            <button
              key={option}
              type="button"
              disabled={!mayEditTerms || setTerms.isPending}
              onClick={() => setTerms.mutate({ gatewayFeeBearer: option })}
              style={{
                // The UA's own button chrome is reset: these are drawn as
                // chips, and a browser's default border would be the only
                // thing on the card nobody designed.
                appearance: "none",
                font: "inherit",
                fontSize: 12,
                cursor: "pointer",
                padding: "6px 12px",
                borderRadius: 999,
                border: `1px solid ${chosen ? "var(--accent-brd)" : "var(--line-strong)"}`,
                background: chosen ? "var(--accent-soft)" : "var(--panel)",
                color: chosen ? "var(--accent)" : "var(--txt2)",
              }}
            >
              {option === QVERSE ? "Qverse" : schoolShortName}
            </button>
          )
        })}
      </div>

      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt4)",
          marginTop: 7,
          lineHeight: 1.5,
        }}
      >
        Qverse commission is set per fee in Fees &amp; contract (the fee&apos;s
        money step, &ldquo;less commission&rdquo;), and applied line by line.
      </div>

      {/* --- where the money goes ----------------------------------------- */}
      <div style={{ fontSize: 12, color: "var(--txt3)", margin: "12px 0 6px" }}>
        Remit to
      </div>

      <select
        value={remitAccountId === null ? "" : String(remitAccountId)}
        disabled={!mayEditTerms || verified.length === 0 || setTerms.isPending}
        onChange={(event) =>
          setTerms.mutate({
            remitAccountId:
              event.target.value === "" ? null : Number(event.target.value),
          })
        }
        style={{
          width: "100%",
          background: "var(--panel)",
          border: "1px solid var(--line-strong)",
          borderRadius: 10,
          padding: "8px 10px",
          fontSize: 12.5,
          color: "var(--txt)",
        }}
      >
        <option value="">Choose a verified account…</option>
        {verified.map((account) => (
          <option key={account.id} value={String(account.id)}>
            {`${account.bankName} ${account.accountNumberMasked} · ${account.accountName ?? account.label}`}
          </option>
        ))}
      </select>

      <div
        style={{
          fontSize: 11.5,
          color: noteIsWarning ? "var(--warn)" : "var(--txt4)",
          marginTop: 7,
          lineHeight: 1.5,
        }}
      >
        {note}
      </div>

      {/* --- who is emailed about it -------------------------------------- */}
      <div style={{ fontSize: 12, color: "var(--txt3)", margin: "14px 0 4px" }}>
        Bursary contacts · emailed on issue and on remit
      </div>

      {contacts.map((contact) => (
        <div
          key={contact.id}
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            padding: "6px 0",
            borderBottom: "1px solid var(--line)",
            fontSize: 12.5,
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>{contact.name}</div>
            <div
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11,
                color: "var(--txt4)",
              }}
            >
              {contact.email}
            </div>
          </div>
          <button
            type="button"
            disabled={!mayEditContacts || removeContact.isPending}
            onClick={() => removeContact.mutate(contact.id)}
            style={{
              appearance: "none",
              background: "none",
              border: "none",
              padding: 0,
              font: "inherit",
              fontSize: 11.5,
              color: "var(--neg)",
              cursor: "pointer",
            }}
          >
            Remove
          </button>
        </div>
      ))}

      {contacts.length === 0 ? (
        <div
          style={{
            fontSize: 11.5,
            color: "var(--warn)",
            padding: "4px 0",
            lineHeight: 1.5,
          }}
        >
          No bursary contact. Statements can&apos;t be issued until there&apos;s
          someone to email them to.
        </div>
      ) : null}

      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Name"
          aria-label="Contact name"
          style={{
            flex: 1,
            minWidth: 0,
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 9,
            padding: "7px 9px",
            fontSize: 12,
            color: "var(--txt)",
          }}
        />
        <input
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="bursary@school.edu.ng"
          aria-label="Contact email"
          style={{
            flex: 1.3,
            minWidth: 0,
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 9,
            padding: "7px 9px",
            fontSize: 12,
            color: "var(--txt)",
          }}
        />
        <button
          type="button"
          disabled={!mayEditContacts || addContact.isPending}
          onClick={add}
          style={{
            appearance: "none",
            font: "inherit",
            fontSize: 12,
            color: "var(--accent)",
            border: "1px solid var(--accent-brd)",
            borderRadius: 9,
            padding: "7px 10px",
            background: "none",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          Add
        </button>
      </div>

      {error !== "" ? (
        <div style={{ fontSize: 11.5, color: "var(--neg)", marginTop: 6 }}>
          {error}
        </div>
      ) : null}

      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt4)",
          marginTop: 8,
          lineHeight: 1.5,
        }}
      >
        Changing terms affects draft statements only. Issued statements keep the
        terms they were issued with.
      </div>
    </section>
  )
}
