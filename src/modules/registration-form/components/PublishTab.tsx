"use client"

import { toast } from "sonner"

import { errorCode } from "@/lib/api-error"

import { previewColour } from "@/modules/registration-form/components/branding-tab"
import {
  GO_LIVE_HEADING,
  GO_LIVE_MARKS,
  goLiveStrip,
} from "@/modules/registration-form/components/go-live-strip"
import { restoreRefusalSaid } from "@/modules/registration-form/components/locked-fields"
import {
  REFUSAL_FALLBACK,
  refusalSentence,
} from "@/modules/registration-form/components/refusal-copy"
import {
  BEFORE_PUBLISHING,
  BUTTON_CODE_HEADING,
  CODE_COPIED,
  COPY_CODE_LABEL,
  COPY_LABEL,
  COPY_REFUSED,
  LINK_COPIED,
  LIVE_LINK_PENDING,
  LIVE_BADGE,
  NOTHING_TO_FIX,
  NOT_PUBLISHED_YET,
  VERSIONS_HEADING,
  VERSIONS_NOTE,
  cardIsClean,
  checklistLines,
  embedSnippet,
  linkHeading,
  publishButton,
  publishedToast,
  versionLine,
} from "@/modules/registration-form/components/publish-tab"
import {
  registrationDisplayUrl,
  registrationIssueCount,
} from "@/modules/registration-form/components/registration-form-shell"
import { useRegistrationFormHost } from "@/modules/registration-form/host"
import {
  usePublishVersion,
  useRestoreLockedField,
} from "@/modules/registration-form/hooks/use-registration-form"
import type {
  RegistrationChecklist,
  RegistrationDraft,
  RegistrationVersionsRead,
} from "@/modules/registration-form/types"

const CARD = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "16px 18px",
} as const

const HEADING = { fontSize: 14, fontWeight: 600 } as const

const SUB = {
  fontSize: 12,
  color: "var(--txt3)",
  marginBottom: 6,
} as const

/**
 * THE PUBLISH & SHARE TAB — S9A.9.
 *
 * COPY TO DRAFT IS NOT HERE. The canvas draws it on every version row and
 * there is no verb for it anywhere — `RegistrationFormVersionController`
 * refuses to half-build one and names three refusals that are undrawn. It
 * also needs two rulings the canvas cannot settle: whether the copy writes
 * `slug` back (which would move the institution's public address, and the
 * column is unique) and what its Undo does, which is the same mechanism class
 * already deferred for the field delete. Omitted whole rather than offered
 * and refused.
 *
 * "OPEN THE LIVE FORM" IS A SENTENCE, NOT A LINK, until S9B.1 — B111 §6 took
 * that decision ("a dead link is worse than none") and worded the line that
 * stands in its place. The Preview tab's own "Open in a new tab" stays
 * omitted outright under the same ruling: there the frame on the page already
 * shows what the link would.
 */
export function PublishTab({
  draft,
  checklist,
  versions,
  mayWrite,
  admissionList,
}: {
  draft: RegistrationDraft | undefined
  checklist: RegistrationChecklist | undefined
  versions: RegistrationVersionsRead | undefined
  mayWrite: boolean
  /**
   * B144 §E1's admission-list row, from the screen that already holds the
   * read: the count the tab bar's badge uses, and whether this operator may
   * make it at all.
   *
   * OPTIONAL, because the registry host does not draw the strip — §E1 is the
   * console's, and the canvas gates it on `glStripOn`.
   */
  admissionList?: { students: number | null; mayRead: boolean }
}) {
  const publish = usePublishVersion()

  /*
   * B143 §6 — WHAT A CONSOLE OPERATOR SEES LESS OF.
   *
   * Two removals, both of them about handing a school HTML for its own
   * website:
   *
   *  - the EMBED SNIPPET and its copy button. "Handing a school HTML for its
   *    own website is the registry's job. The console's website is published
   *    from Website (B137), whose Apply now button already links to the form."
   *  - the note under the address line. §6 names it by the canvas's two
   *    strings — "Shows v{N}" / "Shows 'not open yet' until you publish" —
   *    with the reason "The address line already says it."
   *
   * THE SECOND ONE NEEDS CARE, because what ships in that slot is not what §6
   * quotes. B111 §6 already replaced the canvas's anchor and its note with one
   * plain statement, `LIVE_LINK_PENDING`, "because a dead link is worse than
   * none". §6 is removing the SLOT — the gloss under the address — and that
   * slot's shipped occupant is `LIVE_LINK_PENDING`. Its reason carries over
   * unchanged: the address line plus the Versions card's own "not published
   * yet" already tell a console operator the link is not live.
   *
   * KEPT, EXPLICITLY: the public address and its copy-link button — "An
   * operator sends the link during onboarding (test registration, B141 §2.3)"
   * — the Versions list read-only, and the Publish button with its checklist,
   * "the console's job before go-live".
   */
  const host = useRegistrationFormHost()
  const isConsole = host.kind === "console"

  const short = draft?.short ?? ""
  const publicUrl = versions?.publicUrl ?? ""
  const restore = useRestoreLockedField()
  const lines = checklistLines(checklist, draft)
  const clean = cardIsClean(checklist)
  const button = publishButton(checklist, versions?.liveVersion ?? 0)
  const rows = versions?.rows ?? []

  /*
   * COMPOSED ONLY WHERE IT IS DRAWN. On the console the snippet is not
   * rendered, so building it would be a string assembled from a school's brand
   * colour and session for nobody to read — and `embedSnippet` would stay a
   * live dependency of a surface that no longer shows its output.
   */
  const snippet = isConsole
    ? ""
    : embedSnippet(
        publicUrl,
        previewColour(draft?.brand),
        draft?.settings?.session ?? ""
      )

  /**
   * Copy, and say so — or say it could not.
   *
   * THE REFUSAL SENTENCE IS THE REPO'S OWN, from the custom-domain card:
   * clipboard access can be declined outright, and a button that silently
   * does nothing is worse than one that tells you to select the line. The
   * canvas's own handler swallows the error.
   */
  const copy = async (text: string, said: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(said)
    } catch {
      toast.error(COPY_REFUSED)
    }
  }

  /*
   * B144 §E1 — THE GO-LIVE STRIP, AND ONLY ON THE CONSOLE.
   *
   * "one card at the top of the tab, headed 'Go-live'. Two rows, each
   * '{label} · {mark} · {detail}' with ✓, ✕ or — (none-ink)." The canvas gates
   * it on `glStripOn` and labels it "console-only go-live strip"; the registry
   * host has no reason for a readiness summary of the school it IS.
   *
   * `live` IS FALSE AND CANNOT YET BE ANYTHING ELSE. §E1's "Once live: the
   * card body is replaced by 'Live · managed by {short}'s registry'" needs
   * `tenants.live_at` from B141 §2, which exists nowhere in either repo —
   * `TenantRegistrationFormService.php:653` says so at the write path that
   * would be gated on it: "the switch that makes a real gate possible, and it
   * is not built yet." Deriving it from the publish state is the mistake that
   * same docblock exists to prevent.
   */
  const strip = goLiveStrip({
    live: false,
    shortName: short,
    liveVersion: versions?.liveVersion ?? 0,
    issueCount: registrationIssueCount(checklist?.blocks?.length ?? 0),
    mayReadList: admissionList?.mayRead ?? false,
    students: admissionList?.students ?? null,
  })

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {isConsole && (
        <div style={CARD}>
          <div
            style={{
              fontSize: 10.5,
              letterSpacing: ".09em",
              color: "var(--txt4)",
              fontWeight: 600,
            }}
          >
            {GO_LIVE_HEADING}
          </div>

          {strip.managed === null ? (
            strip.rows.map((row) => (
              <div
                key={row.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 0",
                  borderBottom: "1px solid var(--line)",
                  fontSize: 13,
                }}
              >
                <span style={{ fontWeight: 500, minWidth: 140 }}>
                  {row.label}
                </span>
                <span
                  style={{
                    width: 14,
                    fontWeight: 700,
                    color: GO_LIVE_MARKS[row.state].tone,
                  }}
                >
                  {GO_LIVE_MARKS[row.state].mark}
                </span>
                <span style={{ color: GO_LIVE_MARKS[row.state].detailTone }}>
                  {row.detail}
                </span>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 13, color: "var(--txt2)", marginTop: 8 }}>
              {strip.managed}
            </div>
          )}
        </div>
      )}

      <div style={CARD}>
        <div style={HEADING}>{linkHeading(short)}</div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 12,
            flexWrap: "wrap",
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 11,
            padding: "10px 12px",
          }}
        >
          <div
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: "var(--font-geist-mono), monospace",
              fontSize: 12.5,
              overflowWrap: "anywhere",
            }}
          >
            {registrationDisplayUrl(publicUrl)}
          </div>
          <button
            type="button"
            onClick={() => void copy(publicUrl, LINK_COPIED)}
            style={{
              fontSize: 12.5,
              fontWeight: 500,
              color: "var(--accent)",
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {COPY_LABEL}
          </button>
        </div>

        {/*
          UNTIL A VERSION IS PUBLISHED, and not after (B113 §7, canvas `:286`
          gating on `liveOff: !st.pubs.length`). It shipped ungated, so a form
          with a live version printed "The live link works once the form is
          published." directly under its own working address — a false
          statement about a published form.

          `rows.length`, NOT `liveVersion`: it is the canvas's own operand, it
          matches the Versions card's gate in this same component, and the
          existing published-state fixture leaves `liveVersion` at 0 while
          passing a live row — so a `liveVersion` gate would have gone on
          being unexercised by the one test that builds this state.

          NOTHING TAKES ITS PLACE once published. The anchor returns only at
          S9B.1, because "a dead link is worse than none" (B111 §6).
        */}
        {rows.length === 0 && !isConsole ? (
          <div
            style={{
              fontSize: 12,
              color: "var(--txt3)",
              marginTop: 8,
              lineHeight: 1.6,
            }}
          >
            {LIVE_LINK_PENDING}
          </div>
        ) : null}

        {isConsole ? null : (
          <>
            <div style={{ ...SUB, marginTop: 16 }}>{BUTTON_CODE_HEADING}</div>
            <div
              style={{
                fontFamily: "var(--font-geist-mono), monospace",
                fontSize: 11.5,
                color: "var(--txt2)",
                background: "var(--panel)",
                border: "1px solid var(--line-strong)",
                borderRadius: 11,
                padding: "10px 12px",
                overflowWrap: "anywhere",
                lineHeight: 1.6,
              }}
            >
              {snippet}
            </div>
            <button
              type="button"
              onClick={() => void copy(snippet, CODE_COPIED)}
              style={{
                marginTop: 8,
                fontSize: 12.5,
                fontWeight: 500,
                color: "var(--accent)",
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {COPY_CODE_LABEL}
            </button>
          </>
        )}
      </div>

      <div style={CARD}>
        <div style={HEADING}>{VERSIONS_HEADING}</div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 6,
            lineHeight: 1.6,
          }}
        >
          {VERSIONS_NOTE}
        </div>

        {rows.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "var(--txt4)", marginTop: 12 }}>
            {NOT_PUBLISHED_YET}
          </div>
        ) : (
          <div style={{ marginTop: 10 }}>
            {rows.map((row) => {
              const line = versionLine(row)

              return (
                <div
                  /*
                    KEYED BY THE VERSION, which no test can see: React keys
                    are not rendered, and nothing here reorders the list. A
                    mutation to key={0} survives for that reason — it is a
                    correctness habit against a future reorder, not behaviour
                    under test today.
                  */
                  key={row.version}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "10px 0",
                    borderBottom: "1px solid var(--line)",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-geist-mono), monospace",
                      fontSize: 12,
                      color: "var(--txt2)",
                    }}
                  >
                    {line.label}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5 }}>{line.line}</div>
                    <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                      {line.when}
                    </div>
                  </div>
                  {line.live ? (
                    <span
                      style={{
                        fontFamily: "var(--font-geist-mono), monospace",
                        fontSize: 9,
                        letterSpacing: ".06em",
                        padding: "2px 7px",
                        borderRadius: 999,
                        color: "var(--accent)",
                        background: "var(--accent-soft)",
                      }}
                    >
                      {LIVE_BADGE}
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div style={CARD}>
        <div style={HEADING}>{BEFORE_PUBLISHING}</div>

        {clean ? (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--accent)",
              padding: "10px 0 2px",
            }}
          >
            {NOTHING_TO_FIX}
          </div>
        ) : null}

        {lines.map((line, index) => (
          <div
            key={`${line.code}-${index}`}
            style={{
              display: "flex",
              gap: 9,
              padding: "8px 0",
              borderBottom: "1px solid var(--line)",
              fontSize: 12,
              lineHeight: 1.5,
            }}
          >
            {/*
              THE MARK IS ITS OWN NODE, found in tests by this fixed width —
              swapping it with the sentence leaves the page's text identical,
              so only reading the glyph's own element can catch it.
            */}
            <span style={{ width: 12, flex: "0 0 12px", color: line.tone }}>
              {line.mark}
            </span>
            <span style={{ color: "var(--txt2)" }}>{line.text}</span>

            {/*
              B110 §3's INLINE ACTION, on the one line that carries one. It is
              a builder write like any other, so the answer splices the draft
              AND the checklist and this line disappears — which is the only
              feedback the action has, there being no toast for it in any
              bundle.
            */}
            {line.action === null ? null : (
              <button
                type="button"
                disabled={!mayWrite || restore.isPending}
                onClick={() => {
                  if (line.action !== null) {
                    const key = line.action.lockedField

                    restore.mutate(key, {
                      /*
                       * BOTH REFUSALS ARE WORDED (B110 §3, B113.2 §2), and a
                       * code with no sentence falls to the module's generic
                       * line rather than a silent failure — the action's only
                       * success feedback is the line disappearing, so a
                       * refusal that said nothing would read as a no-op.
                       */
                      onError: (error: unknown) =>
                        toast.error(
                          restoreRefusalSaid(errorCode(error), key) ??
                            REFUSAL_FALLBACK
                        ),
                    })
                  }
                }}
                style={{
                  marginLeft: "auto",
                  fontSize: 12,
                  fontWeight: 500,
                  color: "var(--accent)",
                  background: "none",
                  border: "none",
                  padding: 0,
                  whiteSpace: "nowrap",
                  cursor: mayWrite ? "pointer" : "default",
                  fontFamily: "inherit",
                }}
              >
                {line.action.label}
              </button>
            )}
          </div>
        ))}

        <button
          type="button"
          disabled={!mayWrite || !button.enabled || publish.isPending}
          onClick={() =>
            publish.mutate(undefined, {
              onSuccess: (row) =>
                toast.success(publishedToast(row.version, publicUrl)),
              /*
                B219 §28 — THE REFUSAL IS READ, not swallowed. This passed
                the error straight to the generic line and never looked at
                the code, so every publish refusal — including the one the
                server attaches a checklist to — read "That change didn't
                save. Try again." against a form the reader had just been
                told what was wrong with.
              */
              onError: (error: unknown) =>
                toast.error(refusalSentence(error, draft)),
            })
          }
          style={{
            width: "100%",
            marginTop: 14,
            padding: "13px 16px",
            borderRadius: 12,
            border: "none",
            fontSize: 13.5,
            fontWeight: 600,
            fontFamily: "inherit",
            color: button.enabled ? "#fff" : "var(--txt4)",
            background: button.enabled ? "var(--accent)" : "var(--panel)",
            cursor: button.enabled && mayWrite ? "pointer" : "default",
          }}
        >
          {button.label}
        </button>
      </div>
    </div>
  )
}
