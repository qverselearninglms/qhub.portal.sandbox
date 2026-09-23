"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useSession } from "next-auth/react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import { dayYearWat } from "@/lib/datetime"
import apiClient from "@/lib/clients/apiClient"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"
import { ErasureCertificate } from "@/modules/institutions/drawer/ErasureCertificate"

export type Offboarding = {
  id: number
  reference: string
  tenantId: number | null
  institution: string
  slug: string
  status: "REQUESTED" | "APPROVED" | "EXPORTED" | "ERASED" | "CANCELLED"
  reason: string
  requestedBy: string | null
  requestedAt: string | null
  approvedBy: string | null
  approvedAt: string | null
  eraseAfter: string | null
  exportedAt: string | null
  erasedAt: string | null
  erasable: boolean
  certificate: Record<string, unknown> | null
}

/** The notice period the API counts from approval (30 days, bundle 12). */
const OFFBOARD_NOTICE_DAYS = 30

/** How far along the draft's four-step run a status sits; 0 is off the run. */
const STAGE: Record<Offboarding["status"], number> = {
  REQUESTED: 1,
  APPROVED: 2,
  EXPORTED: 3,
  ERASED: 4,
  CANCELLED: 0,
}

/**
 * The day erasure becomes possible, in Lagos with its year.
 *
 * Approval is what sets the date, and the confirm that asks for approval has
 * to name it before it exists — so until the API carries it, this is the same
 * 30 days the API counts (TenantLifecycleService::OFFBOARD_NOTICE_DAYS).
 */
export function offboardingEraseDate(
  o: Offboarding,
  now: number = Date.now()
): string {
  const at = o.eraseAfter ?? new Date(now + OFFBOARD_NOTICE_DAYS * 86_400_000)

  return dayYearWat(at) || "—"
}

/** One card of the four-step run, with the draft's tones for its state. */
export type OffboardingStep = {
  /** "✓" once the step is behind you, else its number. */
  n: string
  label: string
  sub: string
  color: string
  brd: string
  bg: string
  dotBg: string
  dotColor: string
}

/**
 * The four steps as drawn: the labels and their sub-lines are the draft's own
 * sentences, saying what each step *is* rather than reporting a timestamp,
 * and the current step is ringed (the erasure step in the negative tone).
 */
export function offboardingSteps(o: Offboarding): OffboardingStep[] {
  const stage = STAGE[o.status] ?? 0

  return (
    [
      ["Requested", `${o.requestedBy ?? "—"} asked · asks only, no clock`],
      [
        "Second-owner approval",
        "A different owner signs · starts the 30-day clock",
      ],
      [
        "Export delivered",
        "Their full data, handed over · erasure refused before this",
      ],
      ["Erasure", "Permanent · writes the certificate"],
    ] as const
  ).map(([label, sub], i) => {
    const done = stage > i + 1 || (i === 3 && stage === 4)
    const cur = stage === i + 1
    const last = i === 3

    return {
      n: done ? "✓" : String(i + 1),
      label,
      sub,
      color: done || cur ? "var(--txt)" : "var(--txt4)",
      brd: cur ? (last ? "var(--neg)" : "var(--accent)") : "var(--line2)",
      bg: cur ? (last ? "var(--neg-bg)" : "var(--accent-soft)") : "transparent",
      dotBg: done
        ? "var(--accent)"
        : cur
          ? last
            ? "var(--neg)"
            : "var(--accent)"
          : "var(--panel)",
      dotColor: done || cur ? "#fff" : "var(--txt4)",
    }
  })
}

/**
 * Whether the signed-in operator is the one who asked for this offboarding.
 *
 * The API presents the requester as their username and the platform session
 * carries the operator's, so the two compare directly — no extra field, and
 * the same person the API refuses at
 * TenantLifecycleService::approveOffboarding. An operator we cannot name is
 * not treated as the requester: the screen then offers the control and the
 * API refuses it, rather than telling somebody they asked for something they
 * did not.
 */
export function operatorIsRequester(
  o: Offboarding,
  operator: string | null | undefined
): boolean {
  const me = (operator ?? "").trim()

  return me !== "" && me === (o.requestedBy ?? "").trim()
}

/**
 * The second owner's approval confirm, as drawn.
 *
 * The label here is a verbatim lift, not an improvisation: bundle 45's canvas
 * still draws `label: "Approve · start the 30-day clock"` inside obApproveAs
 * ("Marketing Intelligence.dc.html":6528), byte-identical to bundle 43, so
 * nothing displaces it and it is kept character for character.
 *
 * Bundle 67 ruling 34 (README:1528) — `Non-requester owner approve label:
 * "Approve as second owner"` — is not about this string. It answers D-40
 * ("the owner's approve control uses the drawn 'Approve' label"), the only
 * decision in the set about an approve label; D-40 exists because the canvas
 * draws that CONTROL as the demo-only "Review as M. Dlamini (owner)"
 * (MI:2360), which cannot ship. The ruled string therefore lands on the
 * control — the button under `!isRequester` below — and D-40's improvised
 * bare "Approve" is what the ruling overturns.
 *
 * The title and the body are not ruled here and stay as they were.
 */
export function approveConfirm(
  o: Offboarding,
  eraseDate: string
): ConfirmRequest {
  return {
    title: `Approve offboarding of ${o.institution}?`,
    body: `You are the second owner. Approving starts the 30-day clock — erasure becomes possible on ${eraseDate}, and only after the export is delivered. The requester could not do this; that is the point. Reference ${o.reference}.`,
    label: "Approve · start the 30-day clock",
    danger: true,
  }
}

/** The cancel confirm, as drawn — available right up until erasure. */
export function cancelConfirm(): ConfirmRequest {
  return {
    title: "Cancel this offboarding?",
    body: "Available right up until erasure — day 29 is not too late. The request, approval and any delivered export stay in the audit history; the institution stays.",
    label: "Cancel offboarding",
  }
}

/** The last confirm before erasure, as drawn. */
export function eraseConfirm(o: Offboarding): ConfirmRequest {
  return {
    title: `Erase ${o.institution} permanently?`,
    body: "Every learner record, course, file and setting is destroyed. The export already delivered is the only copy that survives, along with the erasure certificate. This cannot be undone by anyone, including us.",
    label: "Erase — final",
    danger: true,
  }
}

/**
 * The four-step offboarding tracker, lifted from the draft.
 *
 * Requested → second-owner approval → export delivered → erasure. The
 * dominant state while waiting for approval is "waiting for somebody who
 * isn't you", because the requester cannot approve their own request and the
 * screen should say so rather than showing a button that will be refused —
 * so the requester reads the draft's sentence and is offered no approve
 * control at all.
 */
export function OffboardingTracker({ tenantId }: { tenantId: number }) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const { data: session } = useSession()
  const [typed, setTyped] = useState("")
  const [showingCertificate, setShowingCertificate] = useState(false)

  const { data } = useQuery({
    queryKey: ["platform", "offboardings", tenantId],
    queryFn: async () =>
      (
        await apiClient.get<{ data: Offboarding[] }>("/platform/offboardings", {
          access_token: true,
        })
      ).data.find((o) => o.tenantId === tenantId) ?? null,
  })

  const act = useMutation({
    mutationFn: async (input: {
      path: string
      body?: Record<string, unknown>
    }) =>
      apiClient.post(
        `/platform/offboardings/${data?.id}/${input.path}`,
        input.body ?? {},
        { access_token: true }
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["platform"] })
    },
    onError: (e) => toast.error(envelopeMessage(e, "That step could not run.")),
  })

  if (!data || data.status === "CANCELLED") return null

  const steps = offboardingSteps(data)

  // The draft's erasure date carries its year — "Sep 25, 2026" (MI39:6290),
  // day first here (bundle 63) — and so does every date on this tracker.
  const eraseDate = offboardingEraseDate(data)

  // Nobody is asked to approve their own request, so the requester is never
  // shown the control the API would refuse.
  const isRequester = operatorIsRequester(data, session?.user?.username)

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
        border: "1px solid var(--neg)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--txt)" }}>
          Offboarding in progress
        </div>
        <div
          className="qhub-mono"
          style={{ fontSize: 11, color: "var(--txt3)" }}
        >
          {data.reference}
        </div>

        {data.status !== "ERASED" && (
          <button
            type="button"
            onClick={async () => {
              const ok = await confirm(cancelConfirm())

              if (ok) act.mutate({ path: "cancel" })
            }}
            style={{
              marginLeft: "auto",
              border: "1px solid var(--line-strong)",
              borderRadius: 9,
              background: "transparent",
              color: "var(--txt2)",
              fontSize: 11.5,
              fontWeight: 500,
              padding: "6px 12px",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Cancel offboarding
          </button>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 10,
          marginTop: 14,
        }}
      >
        {steps.map((s) => (
          <div
            key={s.label}
            style={{
              border: `1px solid ${s.brd}`,
              background: s.bg,
              borderRadius: 12,
              padding: "11px 14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div
                style={{
                  width: 18,
                  height: 18,
                  flex: "0 0 18px",
                  borderRadius: 999,
                  background: s.dotBg,
                  color: s.dotColor,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {s.n}
              </div>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: s.color,
                }}
              >
                {s.label}
              </div>
            </div>
            <div
              style={{
                fontSize: 11,
                color: "var(--txt4)",
                marginTop: 6,
                lineHeight: 1.45,
              }}
            >
              {s.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Waiting on somebody else is the dominant state, and it says so. */}
      {data.status === "REQUESTED" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginTop: 14,
            background: "var(--warn-bg)",
            borderRadius: 11,
            padding: "11px 15px",
            fontSize: 12.5,
            color: "var(--txt2)",
          }}
        >
          {isRequester ? (
            <div>
              Waiting for <b>a second owner</b> — you requested this, so you
              cannot approve it. No clock is running yet; nothing happens until
              someone else signs.
            </div>
          ) : (
            <div>
              Waiting for <b>a second owner</b> — whoever requested this cannot
              approve it. No clock is running yet; nothing happens until someone
              else signs.
            </div>
          )}

          {/* Offered to the other owners only. The requester gets the
              sentence above and nothing to press. The label is bundle 67
              ruling 34 (README:1528), which overturns D-40's bare "Approve";
              the canvas draws this control demo-only, as "Review as
              M. Dlamini (owner)" (MI:2360), so it could not ship as drawn. */}
          {!isRequester && (
            <button
              type="button"
              onClick={async () => {
                const ok = await confirm(approveConfirm(data, eraseDate))

                if (ok) act.mutate({ path: "approve" })
              }}
              style={{
                marginLeft: "auto",
                border: "1px solid var(--accent)",
                borderRadius: 9,
                background: "transparent",
                color: "var(--accent)",
                fontSize: 11.5,
                fontWeight: 500,
                padding: "6px 12px",
                cursor: "pointer",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              Approve as second owner
            </button>
          )}
        </div>
      )}

      {data.status === "APPROVED" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginTop: 14,
            background: "var(--accent-soft)",
            borderRadius: 11,
            padding: "11px 15px",
            fontSize: 12.5,
            color: "var(--txt2)",
          }}
        >
          <div>
            Approved · the 30-day clock runs to <b>{eraseDate}</b>. Erasure is
            refused until the export is generated and delivered to the
            institution.
          </div>
          <button
            type="button"
            onClick={() => act.mutate({ path: "export" })}
            disabled={act.isPending}
            style={{
              marginLeft: "auto",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 11.5,
              fontWeight: 500,
              padding: "7px 13px",
              borderRadius: 9,
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            Generate &amp; deliver export
          </button>
        </div>
      )}

      {data.status === "EXPORTED" && (
        <div
          style={{
            marginTop: 14,
            background: "var(--neg-bg)",
            borderRadius: 11,
            padding: "13px 15px",
          }}
        >
          <div
            style={{ fontSize: 12.5, color: "var(--txt2)", lineHeight: 1.55 }}
          >
            Export delivered{" "}
            {data.exportedAt ? dayYearWat(data.exportedAt) : ""}. Erasure
            unlocks on <b>{eraseDate}</b> — typing the offboarding reference is
            required; it is the last deliberate step. Cancelling is available
            right up to erasure, including now.
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 11,
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={`Type ${data.reference} to unlock`}
              aria-label="Type the offboarding reference to unlock erasure"
              className="qhub-mono"
              style={{
                width: 260,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 9,
                padding: "8px 12px",
                fontSize: 12.5,
                color: "var(--txt)",
                // No inline `outline`: the ruled ring — "2px accent outline,
                // 2px offset" (bundle 65 ruling #8, README:1418-1419) — is a
                // stylesheet rule in platform-tokens.css, and an inline outline
                // beats it outright.
                fontFamily: "var(--font-mono), monospace",
              }}
            />
            <button
              type="button"
              disabled={
                typed !== data.reference || !data.erasable || act.isPending
              }
              onClick={async () => {
                const ok = await confirm(eraseConfirm(data))

                if (ok)
                  act.mutate({ path: "complete", body: { confirm: typed } })
              }}
              style={{
                background:
                  typed === data.reference && data.erasable
                    ? "var(--neg)"
                    : "var(--line-strong)",
                color:
                  typed === data.reference && data.erasable
                    ? "#fff"
                    : "var(--txt4)",
                fontSize: 12,
                fontWeight: 600,
                padding: "8px 15px",
                borderRadius: 9,
                border: "none",
                cursor:
                  typed === data.reference && data.erasable
                    ? "pointer"
                    : "default",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              Erase permanently
            </button>

            {!data.erasable && (
              <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                The notice period has not finished.
              </span>
            )}
          </div>
        </div>
      )}

      {data.status === "ERASED" && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginTop: 14,
            background: "var(--panel)",
            borderRadius: 11,
            padding: "11px 15px",
            fontSize: 12.5,
            color: "var(--txt2)",
          }}
        >
          <div>
            Erased {data.erasedAt ? dayYearWat(data.erasedAt) : ""}. The
            institution is gone; the certificate survives.
          </div>

          {/* The sentence above promised something the console could not do
              until this button existed. */}
          {data.certificate !== null && (
            <button
              type="button"
              onClick={() => setShowingCertificate(true)}
              style={{
                marginLeft: "auto",
                border: "1px solid var(--accent)",
                color: "var(--accent)",
                background: "transparent",
                fontSize: 11.5,
                fontWeight: 500,
                padding: "6px 12px",
                borderRadius: 9,
                cursor: "pointer",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              View erasure certificate
            </button>
          )}
        </div>
      )}

      {showingCertificate && data?.certificate != null && (
        <ErasureCertificate
          certificate={data.certificate}
          /* The id the certificate endpoint is keyed on, and the two instants
             the certificate payload does not carry — they are columns on this
             row, which erasure leaves alone. */
          offboardingId={data.id}
          requestedAt={data.requestedAt}
          approvedAt={data.approvedAt}
          onClose={() => setShowingCertificate(false)}
        />
      )}
    </div>
  )
}
