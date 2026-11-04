"use client"

import { useState } from "react"

import { PLATFORM_MFA_CODE_NAME } from "@/lib/auth/platformSetPassword"
import { useComputeGate } from "@/modules/platform-infrastructure/hooks/use-infrastructure"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"

/**
 * Whether an institution has a volume behind this card for these operations
 * to act on. It does not, which is what the header says out loud.
 *
 * The API carries the compute gate and nothing else: the only compute routes
 * registered are POST and DELETE
 * /platform/tenants/{tenant}/infrastructure/compute/writes. There is no
 * resize, no detach and no destroy endpoint, and no per-school volume has
 * been provisioned for one to be pointed at — bundle 19 closed the provider
 * question (compute stays DigitalOcean) and left the account itself open.
 *
 * So the three operations render as what they are: named, explained and
 * inert. A control that reports an action and does nothing is worse than one
 * that plainly cannot act yet — no dead controls, and no arming step for an
 * act that has nothing to run.
 *
 * Flip this when the volume operations exist. The gate above it is real and
 * unaffected: opening compute writes still costs a second factor.
 */
const VOLUMES_PROVISIONED = false

const OPS = [
  {
    label: "Resize volume",
    danger: false,
    note: "grow only — never shrinks; applied live",
  },
  {
    label: "Detach / re-attach",
    danger: false,
    note: "brief IO pause; the tenant is warned first",
  },
  {
    label: "Destroy volume",
    danger: true,
    note: "irreversible — typed confirmation names the institution",
  },
] as const

/**
 * Whole minutes left on an open compute window, as the lock control counts
 * them.
 *
 * Rounded up, so a window with forty seconds on it still reads "1 min left"
 * while it is genuinely open rather than "0 min left". Null when the server
 * did not say when it expires — the label then carries the em-dash the
 * console uses for anything unmeasured, never a guessed number.
 */
export function minutesLeft(
  iso: string | null,
  now: Date = new Date()
): number | null {
  if (iso === null) return null

  const expires = Date.parse(iso)

  if (Number.isNaN(expires)) return null

  return Math.max(0, Math.ceil((expires - now.getTime()) / 60_000))
}

/**
 * What the lock control says in each of its two states.
 *
 * Locked, it names its own price and its own length, so nobody presses it to
 * find out what it costs. Open, it counts down and says how to close it
 * again — the window is the dangerous state, not the closed one.
 */
export function lockLabel(
  compute: Infrastructure["compute"] | undefined,
  now: Date = new Date()
): string {
  if (compute?.enabled !== true) {
    return "Locked · verify a 6-digit code to open · 10 min"
  }

  const left = minutesLeft(compute.expiresAt ?? null, now)

  return `Compute writes open · ${left === null ? "—" : left} min left · close`
}

/**
 * Compute and storage, behind a second factor, lifted from the draft.
 *
 * A gate parallel to the tab's own — never merged with it. Opening storage
 * writes changes an institution's rows; opening compute can destroy its
 * estate, so it costs a code even inside an already-open write window.
 *
 * Compute stays DigitalOcean, and no screen here names an account. The
 * operations themselves wait on a provisioned volume: see
 * VOLUMES_PROVISIONED above for why they are inert rather than absent.
 */
export function ComputeCard({
  tenantId,
  institution,
  compute,
  mfaEnrolled,
  onGoToSettings,
}: {
  tenantId: number
  institution: string
  compute: Infrastructure["compute"] | undefined
  /** Without one the section is unavailable — no exceptions, owners included. */
  mfaEnrolled: boolean
  onGoToSettings: () => void
}) {
  const gate = useComputeGate(tenantId)

  const [challenging, setChallenging] = useState(false)
  const [code, setCode] = useState("")
  const [destroying, setDestroying] = useState(false)
  const [typed, setTyped] = useState("")

  const open = compute?.enabled === true

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          Compute &amp; storage
        </div>
        <span style={{ fontSize: 10, color: "var(--txt3)" }}>
          compute stays DigitalOcean · never names an account{" "}
          <span style={{ color: "var(--txt3)" }}>
            ⚠ volumes not provisioned yet
          </span>
        </span>

        <button
          type="button"
          onClick={() => {
            if (open) {
              gate.mutate(null)

              return
            }

            setChallenging((c) => !c)
          }}
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 8,
            /*
             * AN OPEN COMPUTE GATE IS DRAWN RED — canvas:7942-7943,
             * `cgBrd`/`cgColor` are `var(--neg)` when `cgOn`.
             *
             * It shipped accent, which made the MORE dangerous of the two
             * gates on this tab read calmer than the less dangerous one: the
             * sibling writes toggle beside it already uses this alarm
             * treatment (`ifWritesBrd`, canvas:7919), and compute operations
             * are the ones that can destroy an institution's estate — the
             * canvas says so in the card's own words.
             */
            border: `1px solid ${open ? "var(--neg)" : "var(--line-strong)"}`,
            color: open ? "var(--neg)" : "var(--txt2)",
            background: "transparent",
            fontSize: 12,
            fontWeight: 500,
            padding: "8px 14px",
            borderRadius: 10,
            cursor: "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
          }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <rect x="5" y="10" width="14" height="10" rx="2" />
            <path d="M8 10V7a4 4 0 018 0v3" />
          </svg>
          {lockLabel(compute)}
        </button>
      </div>

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 4 }}>
        A second gate, not the same one: opening compute writes requires a
        6-digit code even inside an open write window. One challenge per
        10-minute window; only Destroy re-challenges.
      </div>

      {challenging && !open && !mfaEnrolled && (
        <div
          style={{
            marginTop: 12,
            border: "1px solid var(--warn)",
            background: "var(--warn-bg)",
            borderRadius: 12,
            padding: "13px 16px",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            This section needs an authenticator, and this account doesn&apos;t
            have one
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              lineHeight: 1.55,
              marginTop: 5,
            }}
          >
            Compute operations can destroy an institution&apos;s estate, so they
            are gated on a second factor — no exceptions, including for owners.
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button
              type="button"
              onClick={onGoToSettings}
              style={{
                background: "var(--accent)",
                color: "#fff",
                border: "none",
                fontSize: 12,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 9,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Enrol in Settings →
            </button>
            <button
              type="button"
              onClick={() => setChallenging(false)}
              style={{
                border: "1px solid var(--line-strong)",
                color: "var(--txt2)",
                background: "transparent",
                fontSize: 12,
                fontWeight: 500,
                padding: "8px 14px",
                borderRadius: 9,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Not now
            </button>
          </div>
        </div>
      )}

      {challenging && !open && mfaEnrolled && (
        <div
          style={{
            marginTop: 12,
            border: "1px solid var(--accent-brd)",
            background: "var(--accent-soft)",
            borderRadius: 12,
            padding: "13px 16px",
          }}
        >
          <div style={{ fontSize: 12.5, color: "var(--txt2)" }}>
            Enter the 6-digit code from your authenticator. The window lasts 10
            minutes and the challenge is logged with every operation it
            authorises.
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 10,
              alignItems: "center",
            }}
          >
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="••••••"
              // B144 §G6's accessible name, from the const the other three
              // console MFA boxes read. The same words were spelled out here,
              // so the name was right and the single source was not.
              aria-label={PLATFORM_MFA_CODE_NAME}
              className="qhub-mono"
              style={{
                width: 120,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "9px 13px",
                fontSize: 14,
                letterSpacing: ".2em",
                color: "var(--txt)",
                // No inline `outline`: the ruled ring — "2px accent outline,
                // 2px offset" (bundle 65 ruling #8, README:1418-1419) — is a
                // stylesheet rule in platform-tokens.css, and an inline outline
                // beats it outright.
              }}
            />
            <button
              type="button"
              disabled={code.trim().length < 6 || gate.isPending}
              onClick={() =>
                gate.mutate(code.trim(), {
                  onSuccess: () => {
                    setCode("")
                    setChallenging(false)
                  },
                })
              }
              style={{
                background:
                  code.trim().length >= 6 ? "var(--accent)" : "var(--panel)",
                color: code.trim().length >= 6 ? "#fff" : "var(--txt4)",
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                cursor: code.trim().length >= 6 ? "pointer" : "default",
                fontFamily: "inherit",
              }}
            >
              Open compute writes · 10 min
            </button>
            <button
              type="button"
              onClick={() => setChallenging(false)}
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                background: "none",
                border: "none",
                padding: "9px 4px",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 14,
          marginTop: 14,
        }}
      >
        <div>
          <div
            style={{
              fontSize: 10,
              letterSpacing: ".08em",
              color: "var(--txt4)",
              marginBottom: 8,
            }}
          >
            RESOURCES
          </div>

          {resources(institution).map((r) => (
            <div
              key={r.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 0",
                borderBottom: "1px solid var(--line2)",
                fontSize: 12.5,
              }}
            >
              <div
                className="qhub-mono"
                style={{ fontSize: 11, color: "var(--txt2)" }}
              >
                {r.name}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                {r.what}
              </div>
              <span
                style={{
                  marginLeft: "auto",
                  fontSize: 10,
                  color: "var(--txt3)",
                }}
              >
                ⚠ verify
              </span>
            </div>
          ))}
        </div>

        <div>
          <div
            style={{
              fontSize: 10,
              letterSpacing: ".08em",
              color: "var(--txt4)",
              marginBottom: 8,
            }}
          >
            OPERATIONS · ALL + NET-NEW
          </div>

          {OPS.map((op) => {
            // Live only once there is a volume to act on. Until then the row
            // keeps its drawn name and note and refuses the press outright —
            // no pointer, no challenge, no arming.
            const live = VOLUMES_PROVISIONED && open

            return (
              <button
                key={op.label}
                type="button"
                disabled={!VOLUMES_PROVISIONED}
                onClick={
                  VOLUMES_PROVISIONED
                    ? () => {
                        if (!open) {
                          setChallenging(true)

                          return
                        }

                        if (op.danger) setDestroying(true)
                      }
                    : undefined
                }
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  border: `1px solid ${
                    live
                      ? op.danger
                        ? "var(--neg)"
                        : "var(--line-strong)"
                      : "var(--line2)"
                  }`,
                  borderRadius: 10,
                  padding: "8px 12px",
                  marginBottom: 7,
                  cursor: VOLUMES_PROVISIONED ? "pointer" : "default",
                  background: "transparent",
                  fontFamily: "inherit",
                }}
              >
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 500,
                    color: live
                      ? op.danger
                        ? "var(--neg)"
                        : "var(--txt)"
                      : "var(--txt4)",
                  }}
                >
                  {op.label}
                </div>
                <div
                  style={{ fontSize: 10.5, color: "var(--txt4)", marginTop: 1 }}
                >
                  {op.note}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/*
        The drawn arming step. Only the Destroy row opens it, and that row is
        inert while VOLUMES_PROVISIONED is false — so nothing reaches this
        panel today. It is kept, with its copy, because it is the pattern the
        destroy operation comes back with: typed institution name to arm, the
        audit line written before the act, refused without a fresh backup. Its
        submit button stays without a handler until that endpoint exists.
      */}
      {destroying && (
        <div
          style={{
            marginTop: 12,
            border: "1px solid var(--neg)",
            background: "var(--neg-bg)",
            borderRadius: 12,
            padding: "14px 16px",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--neg)" }}>
            Destroy volume — irreversible
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              lineHeight: 1.55,
              marginTop: 5,
            }}
          >
            The audit line is written <b>before</b> the act. Type the
            institution&apos;s name —{" "}
            <span className="qhub-mono" style={{ fontSize: 11 }}>
              {institution}
            </span>{" "}
            — to arm the button. A fresh backup is required within the last 24h
            or this is refused.
          </div>
          <div
            style={{
              display: "flex",
              gap: 8,
              marginTop: 10,
              alignItems: "center",
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Type the institution's full name"
              aria-label="Type the institution's name to confirm"
              style={{
                flex: 1,
                minWidth: 0,
                background: "var(--card)",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "9px 13px",
                fontSize: 13,
                color: "var(--txt)",
                // No inline `outline`: the ruled ring — "2px accent outline,
                // 2px offset" (bundle 65 ruling #8, README:1418-1419) — is a
                // stylesheet rule in platform-tokens.css, and an inline outline
                // beats it outright.
                fontFamily: "inherit",
              }}
            />
            <button
              type="button"
              disabled={typed.trim() !== institution}
              style={{
                background:
                  typed.trim() === institution ? "var(--neg)" : "var(--panel)",
                color: typed.trim() === institution ? "#fff" : "var(--txt4)",
                border: "none",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                cursor: typed.trim() === institution ? "pointer" : "default",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              Destroy volume
            </button>
            <button
              type="button"
              onClick={() => {
                setDestroying(false)
                setTyped("")
              }}
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                background: "none",
                border: "none",
                padding: "9px 4px",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** The draft's two rows, named from the institution as it does. */
function resources(institution: string): Array<{ name: string; what: string }> {
  const slug = institution
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 18)

  return [
    /*
     * NO SIZE ON THIS ROW, AND THAT IS NOT A TRIM — the drawn middle segment
     * is "200 GB" (`cgVols`, canvas:7945: "Block volume · 200 GB ·
     * attached").
     *
     * Nothing provisions a volume. The canvas says so itself twice over: the
     * row carries `mark: "⚠ verify"` and the card's own head reads "⚠
     * volumes not provisioned yet", which this card renders. A card that
     * states "volumes not provisioned yet" at the top and "200 GB" two rows
     * down is making a claim about a volume that does not exist, and the
     * figure an operator would act on is the one nobody can read.
     *
     * The second row is lifted whole (`Object storage · per-school prefix or
     * bucket`, :7946), which is what makes the omission specific rather than
     * a general shortening — and why it is written down here: the fidelity
     * audit found the drop defensible and undisclosed, and the undisclosed
     * half is the part that was fixable.
     */
    { name: `vol-${slug}`, what: "Block volume · attached" },
    {
      name: `bucket/${slug}`,
      what: "Object storage · per-school prefix or bucket",
    },
  ]
}
