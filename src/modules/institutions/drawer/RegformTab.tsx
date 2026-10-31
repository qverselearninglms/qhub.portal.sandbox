"use client"

import Link from "next/link"
import { useQuery } from "@tanstack/react-query"

import {
  READ_FAILED_BUTTON,
  READ_LOADING,
  readState,
} from "@/modules/platform-fee-collection/drawn"
import { missingPermission } from "@/modules/platform-shared/MissingPermissionBanner"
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
   *
   * THROUGH `readState` NOW, AND NOT COMPOSED HERE. This pane cited that
   * function while reimplementing it, and the reimplementation shipped an
   * unreachable branch: it read
   * `grantRefusal(grantFrom(…) ?? grantFrom(…) ?? "")` and then branched on
   * `refusal === null`, but `grantRefusal` answers `GRANT_UNLABELLED` for an
   * unmapped grant and NEVER null. So the test could not be true, the
   * READ_FAILED arm could not render, and every 500, timeout or dropped
   * connection drew a permissions sentence with no retry — on the one pane
   * where the retry is the only recovery. `grantRefusalOrNull` is the half
   * that answers null, and `readState` is what already pairs the two.
   */
  const errored = draft.isError || versions.isError

  /*
   * THE ERROR THAT NAMES A GRANT DECIDES IT, when either does. A refusal is
   * not retryable, so letting the draft's own 500 win would hide a 403 the
   * versions read is reporting and offer a retry that cannot help. With no
   * grant named, the draft's error stands — the count is what this pane
   * exists to show.
   */
  const cause = !errored
    ? null
    : missingPermission(draft.error) !== null
      ? draft.error
      : missingPermission(versions.error) !== null
        ? versions.error
        : draft.isError
          ? draft.error
          : versions.error

  const read = errored ? readState(cause, true) : null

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
        {read !== null ? (
          <>
            <span style={{ fontSize: 13, color: "var(--txt3)" }}>
              {read.text}
            </span>
            {read.retry && (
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
            )}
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

/*
 * `grantFrom` IS GONE, and its docblock went with it: it asserted that
 * "anything unmapped returns \"\" so `grantRefusal` answers null", which is
 * the false premise the unreachable branch rested on. `missingPermission` is
 * the estate's extractor and it is stricter — it requires
 * `error.code === "MISSING_PERMISSION"` as well as the permission, so an
 * unrelated failure that happens to carry a `permission` field is no longer
 * read as a refusal. `readState` owns the lookup now.
 */
