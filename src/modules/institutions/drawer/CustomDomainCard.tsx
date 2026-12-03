"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { dayYearWat } from "@/lib/datetime"
import { instantHost } from "@/lib/tenant/instantHost"
import { institutionKeys } from "@/modules/institutions/hooks/query-keys"
import { DOMAIN_INVALID } from "@/modules/institutions/wizardAdmin"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"
import {
  MissingPermissionBanner,
  missingPermission,
} from "@/modules/platform-shared/MissingPermissionBanner"

type Domain = NonNullable<Infrastructure["customDomain"]>

/**
 * The rule editor's four sub-states, in the ruling's own words
 * (README:1539-1543, bundle 67 ruling 38).
 *
 * Held as data rather than written into four bits of markup because three of
 * the four are the same sentence seen from different places — the unset words
 * are the field's placeholder AND the card's warn caption, and the invalid
 * words are raised in a toast the row does not render — and because the suite
 * pins them by code point, which it cannot do against a string it has to go
 * and find in a render.
 *
 * `permission` is the ruling's own name for the grant this editor needs, not
 * the one a refusal's payload carries: the sentence is the ruling's, and a
 * banner that rewords itself per payload is no longer the drawn state.
 */
export const RULE_COPY = {
  /** README:1539-1540 — straight apostrophe, as written. */
  invalid: "that doesn't look like a domain",
  /** README:1540 — em dash. */
  unset: "no rule — any address accepted",
  /** README:1541-1542. */
  permission: "institutions.manage",
  /** README:1543. */
  noCustomDomain: "custom domain not started",
} as const

/**
 * A school's own hostname, lifted from the draft.
 *
 * Every other card on this tab describes something we operate. This one
 * describes something we are *waiting for*: a university's IT department
 * creates the DNS record, and we can neither do it nor hurry it.
 *
 * Which is why the card's main content is an instruction to hand somebody
 * rather than a button to press — the copyable CNAME is the actual unit of
 * work, because a staff member emails it to a registry.
 */
export function CustomDomainCard({
  domain,
  slug,
  tenantId,
  onRetry,
  retrying,
  loading = false,
}: {
  /**
   * The hostname, the absence of one, or NOTHING KNOWN YET.
   *
   * Three values rather than two, because the no-custom-domain card
   * (README:1543) makes a claim ABOUT AN INSTITUTION — that it has not started
   * on a hostname of its own — and an infrastructure read that has not
   * answered, or that failed, has said nothing of the sort. `undefined` is
   * that third case.
   */
  domain: Domain | null | undefined
  /**
   * The institution's slug, which the instant address is derived from (D5) —
   * the card names both addresses, and the instant one is computed rather
   * than served.
   */
  slug: string
  /**
   * The institution being looked at, for the staff email-domain rule (D12) —
   * the one thing on this card that is a setting rather than a report, and
   * the only one that is written from here.
   */
  tenantId: number
  onRetry: () => void
  retrying: boolean
  /**
   * Whether the infrastructure read is still in flight — the same fact
   * DatabaseCard is already handed on this tab (InfrastructureTab.tsx:573),
   * under the same prop name.
   *
   * Optional, and only because the one call site is another slice's file this
   * wave: a required prop would red a tree this slice may not edit. A caller
   * that does not say leaves the card reading `domain` alone, which is the
   * pre-ruling behaviour, not a new claim.
   */
  loading?: boolean
}) {
  const [copied, setCopied] = useState(false)

  // Nothing known yet, or a read that failed and never will know. Neither is
  // the no-custom-domain state: drawing "custom domain not started" over an
  // institution whose hostname may be LIVE is the card asserting something no
  // read has said, and this is an operator console. A neutral absence is what
  // the tab showed before the ruled card existed, and it stays the right
  // answer for the window in which nothing is known.
  if (loading || domain === undefined) {
    return null
  }

  // A school with no custom domain now has a card of its own (README:1543) —
  // reached only once the SERVER has answered `null`, which is an answer.
  // Rendering nothing was the earlier reading of "not drawn yet", and it left
  // the one address such a school actually answers on unnamed anywhere on the
  // tab — so the state that is furthest from LIVE was the only one the tab
  // said nothing about.
  if (domain === null) {
    return <NoCustomDomainCard slug={slug} />
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard access can be refused outright. Saying so beats a button
      // that silently does nothing — the text is on screen to select by hand.
      toast.error("Could not copy — select the line and copy it manually")
    }
  }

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
        <div style={{ fontSize: 14, fontWeight: 600 }}>Custom domain</div>
        <span
          className="qhub-mono"
          style={{
            marginLeft: "auto",
            fontSize: 9.5,
            letterSpacing: ".07em",
            padding: "3px 9px",
            borderRadius: 999,
            ...stateTone(domain.state),
          }}
        >
          {label(domain.state)}
        </span>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          marginTop: 10,
          flexWrap: "wrap",
        }}
      >
        <div
          className="qhub-mono"
          style={{ fontSize: 13, color: "var(--accent)" }}
        >
          {domain.host}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          the school&apos;s own domain — we never create it and cannot
        </div>
      </div>

      {/* D5: both addresses, always (MI:2799-2803). The custom domain is the
          one being waited on; this one has been answering since the tenant
          was registered, and the two rules that decide which of them a given
          URL uses are stated here rather than left to be inferred from the
          badge. */}
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          marginTop: 6,
          flexWrap: "wrap",
        }}
      >
        <div
          className="qhub-mono"
          style={{ fontSize: 12, color: "var(--txt2)" }}
        >
          {instantHost(slug)}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          instant address — live from provisioning; webhooks stay here
          permanently; emailed links switch to the custom domain once it is LIVE
        </div>
      </div>

      {/* D12: the staff email-domain rule is a tenant setting, edited here
          (MI:2804-2817) — drawn on this card, under both addresses, because
          all three answer the same question about one institution: which
          names it answers to, and which addresses may hold an account on it. */}
      <StaffEmailDomainRow tenantId={tenantId} />

      {domain.state === "PENDING" && (
        <>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              marginTop: 10,
              lineHeight: 1.55,
            }}
          >
            Waiting on the university&apos;s IT department to create one DNS
            record. Nothing for QHub to do or retry — hand them this and watch
            for it:
          </div>

          <CnameRow
            cname={domain.cname}
            copied={copied}
            onCopy={() => void copy(domain.cname)}
          />

          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
            Forwardable version: &ldquo;Please add a CNAME record pointing{" "}
            {domain.host} to {domain.cnameTarget} — one entry in your DNS panel;
            nothing else changes.&rdquo;
          </div>

          {domain.waitingDays !== null && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginTop: 10,
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  // Amber from the first day, as drawn (MI:2826, cdWaitColor
                  // is var(--warn) unconditionally). An elapsed wait is the
                  // one number on this card nobody at QHub can shorten, so
                  // the draft colours it whatever it reads.
                  color: "var(--warn)",
                }}
              >
                Waiting {domain.waitingDays}{" "}
                {domain.waitingDays === 1 ? "day" : "days"}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                · a week of silence means somebody should telephone the registry
              </div>
            </div>
          )}
        </>
      )}

      {(domain.state === "POINTED" || domain.state === "SECURING") && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 10,
          }}
        >
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: 999,
              border: "2px solid var(--accent)",
              borderTopColor: "transparent",
              animation: "qhub-spin 1s linear infinite",
              flex: "0 0 14px",
            }}
          />
          <div
            style={{ fontSize: 12.5, color: "var(--txt2)", lineHeight: 1.55 }}
          >
            DNS resolves to us — that is the proof of ownership. Issuing the
            certificate for exactly this hostname; seconds to a minute, nothing
            required of anybody.
          </div>
        </div>
      )}

      {domain.state === "LIVE" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto",
            gap: "6px 0",
            fontSize: 12.5,
            marginTop: 10,
          }}
        >
          <div style={{ color: "var(--txt2)" }}>Reachable</div>
          <div style={{ color: "var(--accent)", fontWeight: 500 }}>
            Yes · serving students
          </div>

          <div style={{ color: "var(--txt2)" }}>Certificate</div>
          <div style={{ fontWeight: 500 }}>Valid · renews automatically</div>

          <div style={{ color: "var(--txt2)" }}>Expires</div>
          <div
            className="qhub-mono"
            style={{
              fontSize: 11.5,
              color: expiryTone(domain.daysUntilExpiry),
            }}
          >
            {expiry(domain.certExpiresAt, domain.daysUntilExpiry)}
          </div>
        </div>
      )}

      {domain.state === "FAILED" && (
        <div
          style={{
            background: "var(--warn-bg)",
            border: "1px solid var(--line-strong)",
            borderRadius: 11,
            padding: "11px 14px",
            marginTop: 10,
          }}
        >
          <div
            style={{ fontSize: 12.5, color: "var(--txt2)", lineHeight: 1.55 }}
          >
            {domain.lastError ?? "The certificate could not be issued."}
          </div>

          <CnameRow
            cname={domain.cname}
            copied={copied}
            onCopy={() => void copy(domain.cname)}
          />

          {/* Said plainly, because the obvious reading of a red card here is
              "the onboarding broke" — and somebody acting on that would
              rebuild a school that is perfectly healthy. */}
          <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
            The institution is provisioned and healthy throughout — only its
            public address is not ready. This is not a failed onboarding;
            nothing needs rebuilding.
          </div>

          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            style={{
              display: "inline-block",
              marginTop: 8,
              border: "1px solid var(--line-strong)",
              background: "transparent",
              color: "var(--txt2)",
              fontSize: 12,
              fontWeight: 500,
              padding: "6px 12px",
              borderRadius: 9,
              cursor: retrying ? "default" : "pointer",
              opacity: retrying ? 0.6 : 1,
              fontFamily: "inherit",
            }}
          >
            {retrying ? "Retrying…" : "Retry issuance"}
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * An institution that has not started on a hostname of its own (README:1543).
 *
 * The same card shell as the one above it, carrying the two facts the ruling
 * names and nothing else: the sandbox host the school runs on today, and that
 * the custom domain has not been started. No state badge — the ruling names no
 * words for one, and a pill reading anything here would be invented — and no
 * staff email-domain row: the ruling draws the sandbox host on this card, so
 * the rule row stays where it is drawn, on the card above, which also keeps a
 * tab rendering this case from reaching react-query at all.
 *
 * The host is the D5 mapping's own (`instantHost`), which is the shape ruling
 * 36's wizard helper names as well; a second copy of `{slug}.qhub…` here would
 * be a second mapping free to drift from the address the browser is answering
 * on.
 */
function NoCustomDomainCard({ slug }: { slug: string }) {
  const host = instantHost(slug)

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
        <div style={{ fontSize: 14, fontWeight: 600 }}>Custom domain</div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          marginTop: 10,
          flexWrap: "wrap",
        }}
      >
        {/* A slug that maps to no label has no sandbox address either, and
            the helper answers "" for it; an empty mono line would draw a
            hostname that does not exist. The ruled caption still holds. */}
        {host !== "" && (
          <div
            className="qhub-mono"
            style={{ fontSize: 12, color: "var(--txt2)" }}
          >
            {host}
          </div>
        )}
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          {RULE_COPY.noCustomDomain}
        </div>
      </div>
    </div>
  )
}

/** What the console reads and writes about the rule: one field of the tenant. */
type StaffEmailDomainRule = { staffEmailDomain: string | null }

/**
 * Where the rule is cached.
 *
 * Under the console's own `platform` prefix, so the drawer's blanket
 * invalidation after any tenant action re-asks for it too — a rule corrected
 * from somewhere else is not left on screen as the rule in force.
 */
export function staffEmailDomainKey(tenantId: number) {
  return ["platform", "tenants", tenantId, "staff-email-domain"] as const
}

/**
 * The API's own words for a rule that is not a domain
 * (`TenantController::DOMAIN_INVALID`).
 *
 * Matched rather than echoed: the ruling gives this state its own sentence on
 * the console (README:1539-1540) while the API keeps answering in its words to
 * its own tests and its other callers, so the two are joined here — at the
 * card, which is the only place the ruled sentence is owed.
 */
const API_NOT_A_DOMAIN = DOMAIN_INVALID

/**
 * How a refused save is shown.
 *
 * Two treatments, because the two refusals ask different things of the
 * operator. A rule that is not a domain is answered in the RULING's words
 * ("that doesn't look like a domain", README:1539-1540) through the toast this
 * card already raises when something it tried did not happen — the field is
 * still open and still holds what was typed, so correcting it costs a
 * keystroke. Until bundle 67 the API's sentence was echoed straight through
 * (D-26); the ruling replaces the words, not the treatment.
 *
 * Any OTHER refusal still speaks for itself. The one the API can raise here is
 * an operator-configuration error — a well-formed domain too long for the
 * column — which is not a drawn state and says what to do about itself.
 *
 * A missing permission is not correctable at the keyboard: the answer is to go
 * and have a box ticked on a role, which takes longer than a toast stays on
 * screen. That one gets the console's standard banner, over a read-only
 * editor (README:1541-1542).
 */
export function domainRefusal(
  error: unknown
): { permission: string } | { words: string } {
  const permission = missingPermission(error)

  if (permission !== null) return { permission }

  /*
   * B144 §A1 CHOOSES THE BASE SENTENCE NOW, and the ruled mapping still sits
   * on top of it. The old base was "Nothing was changed." — one of §A1's 48
   * deleted per-verb strings — so an unworded failure here said nothing about
   * what to do; it now says §A1's sentence, and a dropped connection says
   * §A1's connection sentence instead of the server's absent words.
   *
   * THE MAPPING IS NOT OPTIONAL. README:1539-1540 gives this state the
   * ruling's words, and the API keeps answering in its own ("must contain a
   * dot") to its other callers. Joining them here is the whole reason this
   * function exists.
   */
  const said = writeFailure(error)

  return { words: said === API_NOT_A_DOMAIN ? RULE_COPY.invalid : said }
}

/**
 * The staff email-domain rule (D12; MI:2805-2817, README 899-901).
 *
 * A tenant SETTING rather than a constant compiled into anything: the portal
 * compares every staff invitation against this column, so correcting it here
 * changes which addresses may hold a staff account at that school from the
 * next invitation onwards — and changes nothing about the accounts that
 * already exist. Both halves of that are what the caption says, and what the
 * bell repeats to the colleagues who could correct it back.
 *
 * Its own component, mounted below the card's early return rather than in the
 * card body, so a tab rendering the no-custom-domain card (README:1543) never
 * reaches react-query at all.
 */
export function StaffEmailDomainRow({
  tenantId,
  initialEditing = false,
  initialRefused = null,
}: {
  tenantId: number
  /**
   * Two render seams, each defaulted to the state the row opens in. The card
   * mounts the row with neither, so nothing an operator sees depends on them.
   *
   * They exist because this file's suite renders to a string and has no DOM
   * to click: without them the editor, the in-flight Save and the refusal
   * banner are unreachable from any assertion — and the write surface of a
   * security slice that no test renders is one that can be deleted or
   * reworded with the suite green.
   *
   * `initialRefused` carries the permission a refusal NAMED, which is what
   * marks the row refused — and therefore read-only. It is not what the
   * banner reads: that sentence is the ruling's (README:1541-1542).
   */
  initialEditing?: boolean
  initialRefused?: string | null
}) {
  const queryClient = useQueryClient()

  const { data, isError, error } = useQuery({
    queryKey: staffEmailDomainKey(tenantId),
    queryFn: () =>
      apiClient.get<StaffEmailDomainRule>(`/platform/tenants/${tenantId}`, {
        access_token: true,
      }),
    enabled: Number.isFinite(tenantId) && tenantId > 0,
  })

  const rule = data?.staffEmailDomain ?? null

  const [editing, setEditing] = useState(initialEditing)
  // Seeded the way the Edit control seeds it below, so the seam opens the
  // editor an operator actually gets rather than a blank one.
  const [typed, setTyped] = useState(initialEditing ? (rule ?? "") : "")
  const [refused, setRefused] = useState<string | null>(initialRefused)
  const [dismissed, setDismissed] = useState(false)

  /*
   * A read that was REFUSED is a refusal, not an answer — and on this setting
   * the difference is the whole point.
   *
   * "—" means the server answered and no rule is set, which is not a neutral
   * state: with no rule the domain check is off entirely, so staff
   * invitations are open to every address on the internet. Drawing a failed
   * or refused read as "—" tells an operator that about an institution that
   * may have a strict rule in force.
   *
   * A refused read therefore reaches the same banner a refused SAVE reaches,
   * for the same reason: the remedy is a box ticked on a role.
   */
  const readRefusal = isError ? missingPermission(error) : null

  /*
   * The refusal is a FACT about this account; the banner is chrome over it
   * (README:1541-1542).
   *
   * An account that cannot hold the grant gets the editor read-only — not
   * hidden, which is what D-26 shipped: a row with no way in and no reason
   * given is a dead end, while a read-only row over the ruled banner names
   * the box to have ticked. Dismissing the banner therefore puts the sentence
   * away and leaves the editor read-only, because pressing ✕ is not a grant.
   */
  const refusal = refused ?? readRefusal
  const readOnly = refusal !== null
  const banner = dismissed ? null : refusal

  /*
   * The unset state, and only when the SERVER said so (README:1540).
   *
   * A read that has not answered, failed, or was refused knows nothing about
   * the rule — and this caption is a claim that the domain check is off
   * entirely, which is the last thing to say about an institution that may
   * have a strict rule in force.
   */
  const unset = !isError && data !== undefined && data.staffEmailDomain === null

  const save = useMutation({
    /*
     * The keystrokes, unnormalised.
     *
     * The API lowercases and trims before it validates, and stores what it
     * validated — so " UNILAG.EDU.NG " is checked as the value an invitation
     * will actually be compared against. Tidying it here as well would put a
     * second implementation of that rule on the wrong side of the wire, free
     * to drift from the one that decides.
     */
    mutationFn: (domain: string) =>
      apiClient.patch<StaffEmailDomainRule, { domain: string }>(
        `/platform/tenants/${tenantId}/staff-email-domain`,
        { domain },
        { access_token: true }
      ),

    /*
     * The row re-reads from the SERVER'S answer, never from what was typed:
     * the stored rule is the normalised one, and a row showing the keystrokes
     * would quietly disagree with the rule invitations are held to.
     *
     * And nothing else happens. The saver is not notified of their own action
     * (Q23) — the MI:6892 sentence is raised server-side, after the write
     * commits, to the colleagues holding the grant, and only when the rule
     * actually changed. A toast here would tell the one person who already
     * knows, a second time, including for a save that changed nothing.
     */
    onSuccess: (answer: StaffEmailDomainRule) => {
      queryClient.setQueryData(staffEmailDomainKey(tenantId), answer)

      /*
       * The same document, under the other key.
       *
       * `institutionsService.get` reads this very URL into
       * ["institutions","detail",id], and the drawer cannot open without it,
       * so a save that refreshed only this row's copy would leave a second,
       * pre-save copy of staffEmailDomain in the cache. It shares no root
       * with ["platform"], so the drawer's blanket invalidation never
       * reaches it.
       */
      void queryClient.invalidateQueries({
        queryKey: institutionKeys.detail(tenantId),
      })

      setEditing(false)
      setRefused(null)
      setDismissed(false)
    },

    onError: (error: unknown) => {
      const shown = domainRefusal(error)

      if ("permission" in shown) {
        setRefused(shown.permission)
        setDismissed(false)

        return
      }

      toast.error(shown.words)
    },
  })

  return (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          background: "var(--panel)",
          borderRadius: 10,
          padding: "9px 12px",
          marginTop: 10,
        }}
      >
        <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
          Staff email domain rule
        </div>

        {editing && !readOnly ? (
          <>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={RULE_COPY.unset}
              aria-label="Staff email domain rule"
              className="qhub-mono"
              style={{
                flex: 1,
                background: "var(--surface-solid)",
                border: "1px solid var(--line-strong)",
                borderRadius: 8,
                padding: "6px 10px",
                fontSize: 11.5,
                color: "var(--txt)",
                // No inline `outline`: the ruled ring — "2px accent outline,
                // 2px offset" (bundle 65 ruling #8, README:1418-1419) — is a
                // stylesheet rule in platform-tokens.css, and an inline outline
                // beats it outright.
              }}
            />
            <button
              type="button"
              onClick={() => save.mutate(typed)}
              disabled={save.isPending}
              style={{
                fontSize: 11,
                fontWeight: 500,
                color: "#fff",
                background: "var(--accent)",
                border: "none",
                borderRadius: 7,
                padding: "5px 11px",
                cursor: save.isPending ? "default" : "pointer",
                opacity: save.isPending ? 0.6 : 1,
                fontFamily: "inherit",
              }}
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false)
                setRefused(null)
              }}
              style={{
                fontSize: 11,
                color: "var(--txt4)",
                background: "transparent",
                border: "none",
                padding: 0,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            {/*
              Three states, and only the last of them is "—" (D-26, which the
              ruling leaves standing: README:1540 gives the unset state a
              placeholder and a caption, not a new value cell).

              A read that has not answered and a read that failed are not
              rules and may not be drawn as one; the words and tones are the
              drawer's own ("Loading…" on four surfaces of this module, the
              negative tone PeopleTab draws a database it could not read in).
            */}
            {isError ? (
              <div style={{ fontSize: 11.5, color: "var(--neg)" }}>
                Could not be read
              </div>
            ) : data === undefined ? (
              <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                Loading…
              </div>
            ) : (
              <div
                className="qhub-mono"
                style={{ fontSize: 11.5, color: "var(--txt)" }}
              >
                {data.staffEmailDomain ?? "—"}
              </div>
            )}
            {/* Read-only is the whole of the missing-permission state: the
                row keeps reading, and the one control that writes is not
                drawn for an account that cannot use it. */}
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  setTyped(rule ?? "")
                  setRefused(null)
                  setEditing(true)
                }}
                style={{
                  marginLeft: "auto",
                  fontSize: 11,
                  fontWeight: 500,
                  color: "var(--accent)",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Edit
              </button>
            )}
          </>
        )}
      </div>

      {/* What "—" means, said rather than left to be worked out
          (README:1540). Warm, in the card's own warn token — the same one the
          elapsed wait is drawn in — because no rule is not a tidy default: it
          switches the domain check off entirely, so staff invitations are
          open to every address on the internet. */}
      {unset && (
        <div style={{ fontSize: 11, color: "var(--warn)", marginTop: 6 }}>
          {RULE_COPY.unset}
        </div>
      )}

      <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 6 }}>
        Invitations to staff must be on this domain — the portal reads this
        setting; it is never hard-coded. Changing it never breaks existing
        accounts.
      </div>

      {banner !== null && (
        <div style={{ marginTop: 10 }}>
          {/*
            The RULING's permission, not the refusal's (README:1541-1542).

            The console's banner takes the id as a field so it can name
            whatever a refusal carried; here the sentence is a drawn state
            with one name in it, and a banner that read back whichever grant
            the API happened to check would be a different sentence per route
            on one card.
          */}
          <MissingPermissionBanner
            permission={RULE_COPY.permission}
            onDismiss={() => setDismissed(true)}
          />
        </div>
      )}
    </>
  )
}

/** The line somebody emails to a university. */
function CnameRow({
  cname,
  copied,
  onCopy,
}: {
  cname: string
  copied: boolean
  onCopy: () => void
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        background: "var(--panel)",
        border: "1px solid var(--line2)",
        borderRadius: 11,
        padding: "11px 14px",
        marginTop: 10,
      }}
    >
      <div
        className="qhub-mono"
        style={{ fontSize: 12, color: "var(--txt)", wordBreak: "break-all" }}
      >
        {cname}
      </div>
      <button
        type="button"
        onClick={onCopy}
        style={{
          marginLeft: "auto",
          border: "1px solid var(--line-strong)",
          background: "transparent",
          color: copied ? "var(--accent)" : "var(--txt2)",
          fontSize: 11.5,
          fontWeight: 500,
          padding: "6px 12px",
          borderRadius: 9,
          cursor: "pointer",
          whiteSpace: "nowrap",
          fontFamily: "inherit",
        }}
      >
        {copied ? "Copied" : "Copy CNAME"}
      </button>
    </div>
  )
}

function label(state: Domain["state"]): string {
  switch (state) {
    case "PENDING":
      return "WAITING ON THEIR IT"
    case "POINTED":
    case "SECURING":
      return "POINTED · SECURING"
    case "LIVE":
      return "LIVE"
    default:
      return "ISSUANCE FAILED"
  }
}

/**
 * The badge's tone, one per drawn state (MI:2899-2900, cdTone / cdBg).
 *
 * Pointed-and-securing is drawn in the accent, not amber: nobody is being
 * waited on any more, and an amber badge would keep an operator chasing a
 * university that has already done its part. Only the pending state — the
 * one with somebody outside the company still to act — is warm.
 */
function stateTone(state: Domain["state"]): {
  color: string
  background: string
} {
  switch (state) {
    case "PENDING":
      return { color: "var(--warn)", background: "var(--warn-bg)" }
    case "FAILED":
      return { color: "var(--neg)", background: "var(--neg-bg)" }
    default:
      return { color: "var(--accent)", background: "var(--accent-soft)" }
  }
}

/**
 * The expiry date, and how long that is.
 *
 * Both, because a date alone needs mental arithmetic and a countdown alone
 * hides which morning somebody should care about.
 */
function expiry(iso: string | null, days: number | null): string {
  if (iso === null) return "—"

  const date = dayYearWat(iso)

  return days === null ? date : `${date} · ${days} days`
}

function expiryTone(days: number | null): string {
  if (days === null) return "var(--txt2)"
  // Renewal runs at 30 days out, so anything under 14 means renewal has been
  // failing for a fortnight and nobody has noticed.
  if (days <= 14) return "var(--neg)"
  if (days <= 30) return "var(--series2)"

  return "var(--txt2)"
}
