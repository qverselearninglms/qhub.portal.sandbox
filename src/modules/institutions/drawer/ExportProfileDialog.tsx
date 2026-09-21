"use client"

import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"
import { dayTimeWat } from "@/lib/datetime"

/**
 * The link POST /platform/tenants/{tenant}/export hands back.
 *
 * `prepareExportLink` (PlatformTenantActionService:797-846) returns the signed
 * URL and the instant its signature stops being accepted, alongside the table
 * counts and the archive size. Only the two the drawn ready state shows are
 * read here.
 */
export interface PreparedExport {
  url: string
  expiresAt: string
}

/** Which of the three drawn states the modal is in (MI:4605-4640). */
export type ExportPhase = "idle" | "running" | "ready"

/**
 * The export, held by the drawer rather than by the modal.
 *
 * The drawn running state tells the operator the export is safe to close, and
 * that is only true if closing the modal does not throw the work away — so the
 * mutation lives one level up, in the drawer, and the modal is handed its
 * state. Closing mid-run and reopening lands back on the run; the link that
 * comes out of it is still there.
 */
export interface ProfileExport {
  phase: ExportPhase
  link: PreparedExport | null
  start: () => void
  dismiss: () => void
}

/**
 * Which state to draw.
 *
 * A run in flight wins over a link from a previous one: re-exporting shows the
 * new run, not the old link, which is about to be replaced.
 */
export function exportPhase(
  running: boolean,
  link: PreparedExport | null
): ExportPhase {
  if (running) return "running"

  return link === null ? "idle" : "ready"
}

/**
 * "Expires in 24h — 27 Aug · 14:05 WAT" (MI:4634).
 *
 * The instant is the one the signature itself carries, read on the Lagos clock
 * like every other datetime the console shows, day first (bundle 63 ruling 8).
 * An instant that cannot be read is the em dash rather than an invented
 * timestamp — the same answer the audit table gives an unreadable one.
 */
export function expiryLine(expiresAt: string): string {
  const stamp = dayTimeWat(expiresAt)

  return `Expires in 24h — ${stamp === "" ? "—" : stamp} WAT`
}

/**
 * Prepare an export and hold onto the link it produces.
 *
 * Called by the drawer, not by the modal, so that a closed modal does not
 * abandon a run in progress. A refusal speaks in the server's own words — the
 * route is gated on `data.export` (platform.php:277-278), so an account
 * without that grant is told which permission it is missing rather than that
 * something unspecified did not work.
 */
export function useProfileExport(tenantId: number): ProfileExport {
  const prepare = useMutation({
    mutationFn: async () =>
      apiClient.post<{ data: PreparedExport }>(
        `/platform/tenants/${tenantId}/export`,
        {},
        { access_token: true }
      ),
    onError: (e) =>
      toast.error(envelopeMessage(e, "The export was not prepared.")),
  })

  const link = prepare.data?.data ?? null

  return {
    phase: exportPhase(prepare.isPending === true, link),
    link,
    start: () => prepare.mutate(),
    // Closing a finished export clears it, so the next press of "Export
    // profile" prepares a fresh one rather than re-offering a link that is
    // already part-way through its day (the draft's exClose, MI:6379). A run
    // still in flight is left alone — that is the whole point of "safe to
    // close".
    dismiss: () => {
      if (prepare.isPending !== true) prepare.reset()
    },
  }
}

/**
 * Export an institution's profile, lifted from the draft (MI:4600-4640).
 *
 * Three states in one modal: what the archive contains and what it never
 * contains, the run itself, and the prepared link with the day it stops
 * working. The link is the point of the ready state — it is handed to the
 * institution, usually during offboarding, and the recipient has no account on
 * this console, so the signature is the authorisation and it lapses in a day.
 *
 * The run is drawn with a percentage (MI:4622). The export is one synchronous
 * request that reports no progress, so this shows the same indeterminate
 * sweep the bulk import's commit shows on this very surface rather than a
 * number nobody measured (BulkImportTab:541-546).
 */
export function ExportProfileDialog({
  name,
  profileExport,
  onClose,
}: {
  name: string
  profileExport: ProfileExport
  onClose: () => void
}) {
  const { phase, link } = profileExport

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 400,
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
          background: "rgba(8,12,18,.5)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Export profile — ${name}`}
        style={{
          position: "relative",
          width: 520,
          maxHeight: "calc(88vh / var(--zoom))",
          overflow: "auto",
          background: "var(--surface-solid)",
          border: "1px solid var(--line-strong)",
          borderRadius: 18,
          boxShadow: "0 30px 80px rgba(8,12,18,.4)",
          padding: 24,
          color: "var(--txt)",
        }}
      >
        <div
          style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.015em" }}
        >
          Export profile — {name}
        </div>

        {phase === "idle" && (
          <>
            <div
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                lineHeight: 1.6,
                marginTop: 10,
              }}
            >
              The export contains the institution record, health history,
              invoices, tickets, audit events and configuration — as JSON + CSV
              in one archive.{" "}
              <b>
                Credentials, API keys and learner personal data are never
                included.
              </b>{" "}
              Large exports run server-side; you&rsquo;ll be notified when
              it&rsquo;s ready.
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                marginTop: 20,
              }}
            >
              <button
                type="button"
                onClick={onClose}
                style={{
                  border: "1px solid var(--line-strong)",
                  background: "transparent",
                  color: "var(--txt2)",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "9px 16px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={profileExport.start}
                style={{
                  background: "var(--accent)",
                  color: "#fff",
                  border: "none",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "9px 18px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Start export
              </button>
            </div>
          </>
        )}

        {phase === "running" && (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 10,
                marginTop: 14,
              }}
            >
              <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                Collecting records…
              </div>
            </div>

            <Sweep />

            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 12,
              }}
            >
              Safe to close — the export continues server-side and lands in your
              notifications.
            </div>
          </>
        )}

        {phase === "ready" && link !== null && (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                marginTop: 16,
                background: "var(--good-bg)",
                borderRadius: 12,
                padding: "14px 16px",
              }}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 12l5 5L20 6" />
              </svg>

              <div style={{ fontSize: 13, color: "var(--txt)" }}>
                Export ready —{" "}
                <a
                  href={link.url}
                  rel="noreferrer"
                  style={{ color: "var(--accent)" }}
                >
                  Download archive
                </a>{" "}
                · this export was logged.
              </div>
            </div>

            <div
              style={{
                border: "1px solid var(--line2)",
                borderRadius: 12,
                background: "var(--panel)",
                padding: "13px 16px",
                marginTop: 12,
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  letterSpacing: ".07em",
                  color: "var(--txt4)",
                }}
              >
                PREPARED LINK — FOR HANDING TO THE INSTITUTION
              </div>

              <div
                className="qhub-mono"
                style={{
                  fontSize: 11,
                  color: "var(--accent)",
                  marginTop: 8,
                  wordBreak: "break-all",
                }}
              >
                {link.url}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 9,
                }}
              >
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--warn)",
                    fontWeight: 500,
                  }}
                >
                  {expiryLine(link.expiresAt)}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                  · signed for this file only · after it lapses, generate a new
                  export; the link cannot be renewed
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginTop: 16,
              }}
            >
              <button
                type="button"
                onClick={onClose}
                style={{
                  background: "var(--accent)",
                  color: "#fff",
                  border: "none",
                  fontSize: 12.5,
                  fontWeight: 500,
                  padding: "9px 18px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Done
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * The drawn progress bar, running indeterminate.
 *
 * Same treatment as the drawn one — the accent-to-series2 gradient in the
 * panel track — and the same answer the bulk import gives to the same problem:
 * the endpoint streams no progress, and a made-up percentage is worse than no
 * percentage.
 */
function Sweep() {
  return (
    <div
      style={{
        height: 8,
        borderRadius: 999,
        background: "var(--panel)",
        marginTop: 10,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: "40%",
          background: "linear-gradient(90deg, var(--accent), var(--series2))",
          borderRadius: 999,
          animation: "qhub-export-sweep 1.1s ease-in-out infinite",
        }}
      />
      <style>{`
        @keyframes qhub-export-sweep {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(250%); }
        }
        @media (prefers-reduced-motion: reduce) {
          @keyframes qhub-export-sweep {
            0%, 100% { transform: translateX(0); }
          }
        }
      `}</style>
    </div>
  )
}
