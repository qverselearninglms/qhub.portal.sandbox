"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"

/**
 * The short name, on the drawer's Overview tab — MI canvas, IDENTITY section.
 *
 * ===================================================================
 * WHY THIS MATTERS MORE THAN A NAME FIELD USUALLY WOULD
 * ===================================================================
 * `tenants.short_name` prints on every statement reference, receipt and
 * report: `RS-KASU-202610`. It had no console control at all, so a freshly
 * onboarded school kept the DERIVED initials — KSU for Kaduna State
 * University, not KASU — and an operator had no way to correct it. The
 * provisioning wizard does not carry the field either, so this is the only
 * place it can be set.
 *
 * Each issued statement pins its own copy (`remittance_statements.short_name`),
 * so correcting it here never rewrites history — but it does decide every
 * reference issued afterwards, which is why the card says so in as many words.
 *
 * ===================================================================
 * THE DRAWN LOCK CHIP IS NOT BUILT, AND NOT FAKED
 * ===================================================================
 * The canvas draws "🔒 Locked — {n} statements use it". Nothing backs it:
 * `TenantShortNameService::confirm()` checks emptiness, shape and cross-tenant
 * uniqueness and NOTHING ELSE — there is no statement count in the response
 * and no refusal after the first statement is issued. The rule exists in prose
 * only (TenantShortName.php:63, and the 2026_09_25 migration calls the gate
 * "eventual").
 *
 * So the chip is omitted rather than drawn from a number this screen would
 * have to invent, and the helper line states the intent as a caution. Raised
 * with Design and with the API; a lock the screen asserts and the server does
 * not enforce is worse than no lock, because it is the screen people trust.
 */

type ShortName = {
  shortName: string | null
  derived: string
  confirmed: boolean
  confirmedAt: string | null
}

const MAX = 20

export function ShortNameCard({ tenantId }: { tenantId: number }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ["institutions", tenantId, "short-name"],
    queryFn: () =>
      apiClient.get<ShortName>(`/platform/tenants/${tenantId}/short-name`, {
        access_token: true,
      }),
  })

  const confirm = useMutation({
    mutationFn: (shortName: string) =>
      apiClient.post<ShortName, { shortName: string }>(
        `/platform/tenants/${tenantId}/short-name`,
        { shortName },
        { access_token: true }
      ),
    onSuccess: (saved) => {
      setDraft(null)
      queryClient.setQueryData(["institutions", tenantId, "short-name"], saved)
      queryClient.invalidateQueries({ queryKey: ["institutions", tenantId] })
      toast.success(
        `Short name confirmed — references read RS-${saved.shortName}-YYYYMM.`
      )
    },
    // The server composes this one: its refusals name the other school that
    // holds the name, which this screen cannot see.
    onError: (error) =>
      toast.error(envelopeMessage(error, "That short name was refused.")),
  })

  if (isLoading || !data) {
    return null
  }

  /*
   * THE SUGGESTION IS THE DERIVED VALUE, and it is shown as a suggestion
   * rather than silently saved — that is the whole difference between KASU and
   * KSU. An operator who does nothing leaves the school on the derived
   * initials, so the card has to make the unconfirmed state visible.
   */
  const stored = data.shortName ?? ""
  const value = draft ?? stored ?? ""
  const showing = value || data.derived
  const dirty = draft !== null && draft.trim() !== stored
  const valid = /^[A-Z0-9]{2,20}$/.test(value.trim())

  return (
    <section
      style={{
        border: "1px solid var(--line-strong)",
        background: "var(--card)",
        padding: "16px 18px",
      }}
    >
      <div
        style={{
          fontFamily: "var(--mono, ui-monospace), monospace",
          fontSize: 11,
          letterSpacing: ".14em",
          color: "var(--txt4)",
        }}
      >
        IDENTITY
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          paddingTop: 10,
        }}
      >
        <label
          htmlFor={`short-name-${tenantId}`}
          style={{ fontSize: 13, color: "var(--txt3)" }}
        >
          Short name
        </label>

        {data.confirmed ? (
          <span style={{ fontSize: 12, color: "var(--accent)" }}>
            ✓ Confirmed
          </span>
        ) : (
          <span style={{ fontSize: 12, color: "var(--txt4)" }}>Suggested</span>
        )}
      </div>

      <div
        style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 8 }}
      >
        <input
          id={`short-name-${tenantId}`}
          value={showing}
          maxLength={MAX}
          onChange={(event) => setDraft(event.target.value.toUpperCase())}
          style={{
            flex: "0 0 160px",
            border: `1px solid ${dirty && !valid ? "var(--neg)" : "var(--line-strong)"}`,
            background: "var(--panel)",
            color: "var(--txt)",
            padding: "8px 10px",
            fontFamily: "var(--mono, ui-monospace), monospace",
            fontSize: 14,
            letterSpacing: ".08em",
          }}
        />

        <button
          type="button"
          disabled={!dirty || !valid || confirm.isPending}
          onClick={() => confirm.mutate(value.trim())}
          style={{
            border: "none",
            padding: "9px 16px",
            fontSize: 13,
            fontWeight: 600,
            cursor: dirty && valid ? "pointer" : "default",
            background: dirty && valid ? "var(--accent)" : "var(--panel)",
            color: dirty && valid ? "#fff" : "var(--txt4)",
          }}
        >
          {data.confirmed ? "Save" : "Confirm"}
        </button>
      </div>

      {dirty && !valid ? (
        <div style={{ fontSize: 12, color: "var(--neg)", paddingTop: 8 }}>
          Two to twenty capital letters or numbers.
        </div>
      ) : null}

      <div
        style={{
          fontSize: 12,
          color: "var(--txt4)",
          lineHeight: 1.6,
          paddingTop: 10,
        }}
      >
        Used on statement references, receipts and reports, e.g.{" "}
        <span style={{ fontFamily: "var(--mono, ui-monospace), monospace" }}>
          RS-{showing || "—"}-202610
        </span>
        . Set it before the first statement is issued: each statement keeps the
        name it was issued under, so changing it later leaves a school with two
        reference prefixes in its history.
      </div>
    </section>
  )
}
