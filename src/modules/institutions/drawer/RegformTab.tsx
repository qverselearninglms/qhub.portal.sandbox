"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"

import {
  GRANT_LABELS,
  READ_FAILED,
  READ_FAILED_BUTTON,
  READ_LOADING,
  grantRefusal,
} from "@/modules/platform-fee-collection/drawn"
import {
  REGFORM_PANE_OPEN_FULL_SCREEN,
  REGFORM_PANE_PURPOSE,
  REGFORM_PANE_TITLE,
  regformRouteFor,
} from "@/modules/platform-regform/signpost"
import {
  registrationFormStatus,
  registrationIssueCount,
} from "@/modules/registration-form/components/registration-form-shell"
import { consoleHost } from "@/modules/registration-form/host"
import {
  createRegistrationFormService,
  registrationFormKeys,
} from "@/modules/registration-form/services/registration-form.service"

/**
 * THE DRAWER'S REGISTRATION-FORM PANE — B141 §1.3, as B143 §1–§3 settled it.
 *
 * ===================================================================
 * A SIGNPOST, NOT THE BUILDER
 * ===================================================================
 * The canvas draws an `<iframe>` of the builder here (`MI:3420`). B143 §1
 * withdraws it on record: the builder is the full-screen route, because — §1's
 * corrected reason — it needs the full width, being seven panes deep with its
 * own inspector and preview. So this pane carries the facts its purpose line
 * opens with and a link, which is the shape `FeeCollectionTab` and
 * `WebsiteTab` already have.
 *
 * ===================================================================
 * FOUR ELEMENTS, IN §3's ORDER
 * ===================================================================
 * purpose line · status (+ date) · checklist count · Open full screen ↗.
 *
 * THE STATUS AND THE COUNT ARE COMPOSED BY THE BUILDER'S OWN FUNCTIONS, not
 * by this file. §2 is explicit — "The builder header and the drawer signpost
 * both call it, and nobody composes their own" — and the reason is the one
 * `CollectionIdentity` records: the copy in the pane an operator glances at is
 * the one that goes stale.
 *
 * ===================================================================
 * TWO READS, DELIBERATELY
 * ===================================================================
 * The count has exactly one source, the draft read's `checklist.blocks`; the
 * status and its date have another, the versions read. Both shipped panes read
 * ONE light endpoint, so this is a departure — accepted because both reads are
 * shared with the full screen through the same keys, which is why those panes
 * use the full screen's own hook: following the link re-fetches nothing.
 *
 * NOT THE MODULE'S HOOKS, though. `useRegistrationFormDraft` reads the host
 * from context, and this pane sits in the institution drawer where no provider
 * is — it would ask the registry's path on the console host and 404. So the
 * queries are declared here against the console host for THIS school, with the
 * module's own key factories, so the cache entries are the ones the
 * full-screen route will find.
 */
export function RegformTab({ tenantId }: { tenantId: number }) {
  const host = consoleHost(tenantId)
  const enabled = Number.isFinite(tenantId) && tenantId > 0

  const draft = useQuery({
    queryKey: registrationFormKeys.draft(host),
    queryFn: () => createRegistrationFormService(host).draft(),
    enabled,
  })

  const versions = useQuery({
    queryKey: registrationFormKeys.versions(host),
    queryFn: () => createRegistrationFormService(host).versions(),
    enabled,
  })

  /*
   * ONE READ STATE FOR TWO QUERIES, and the DRAFT decides it. The count is
   * what this pane exists to show and the status is the garnish, so a pane
   * that drew a status beside "Loading…" would be reporting half a form.
   *
   * THE REFUSAL IS RESOLVED BEFORE THE FAILURE, which is `readState`'s own
   * order and matters here: a 403 for want of `regforms.read` is not something
   * "Try again" can fix, and B143 §4 added the label that lets it be named.
   */
  const refusal =
    draft.isError || versions.isError
      ? grantRefusal(grantFrom(draft.error) ?? grantFrom(versions.error) ?? "")
      : null

  const failed = (draft.isError || versions.isError) && refusal === null

  const status =
    versions.data === undefined
      ? null
      : registrationFormStatus({
          liveVersion: versions.data.liveVersion,
          rows: versions.data.rows,
        })

  const issues =
    draft.data === undefined
      ? null
      : registrationIssueCount(draft.data.checklist.blocks.length)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {REGFORM_PANE_TITLE}
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)" }}>
          {REGFORM_PANE_PURPOSE}
        </div>
        <Link
          href={regformRouteFor(tenantId)}
          style={{
            marginLeft: "auto",
            fontSize: 12,
            whiteSpace: "nowrap",
            color: "var(--accent)",
          }}
        >
          {REGFORM_PANE_OPEN_FULL_SCREEN}
        </Link>
      </div>

      <div
        style={{
          background: "var(--card)",
          border: "1px solid var(--line)",
          borderRadius: 10,
          boxShadow: "var(--shadow-card)",
          padding: "12px 14px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          minHeight: 58,
        }}
      >
        {refusal !== null ? (
          <span style={{ fontSize: 13, color: "var(--txt3)" }}>{refusal}</span>
        ) : failed ? (
          <>
            <span style={{ fontSize: 13, color: "var(--txt3)" }}>
              {READ_FAILED}
            </span>
            <button
              type="button"
              onClick={() => {
                void draft.refetch()
                void versions.refetch()
              }}
              style={{
                fontSize: 12,
                color: "var(--accent)",
                background: "transparent",
                border: 0,
                cursor: "pointer",
                padding: 0,
              }}
            >
              {READ_FAILED_BUTTON}
            </button>
          </>
        ) : status === null ? (
          <span style={{ fontSize: 13, color: "var(--txt3)" }}>
            {READ_LOADING}
          </span>
        ) : (
          <>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.04em",
                padding: "3px 8px",
                borderRadius: 999,
                color: status.chip.color,
                background: status.chip.background,
              }}
            >
              {status.chip.text}
            </span>

            {/* §2 — omitted on a draft, because there is no date to give. */}
            {status.publishedLine !== null && (
              <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {status.publishedLine}
              </span>
            )}

            {/* §2 — omitted when there is nothing to fix, rather than "0". */}
            {issues !== null && (
              <span style={{ fontSize: 12.5, color: "var(--warn)" }}>
                {issues}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/**
 * The grant a refusal names, when it names one.
 *
 * `EnsurePlatformPermission` answers `error.permission` beside its code, and
 * `GRANT_LABELS` is the table that turns it into words. Anything unmapped
 * returns "" so `grantRefusal` answers null and the caller falls to the
 * generic failure — which is what B143 §4's three new labels exist to stop
 * happening on this surface.
 */
function grantFrom(error: unknown): string | null {
  const permission = (
    error as { data?: { error?: { permission?: unknown } } } | null
  )?.data?.error?.permission

  return typeof permission === "string" && permission in GRANT_LABELS
    ? permission
    : null
}
