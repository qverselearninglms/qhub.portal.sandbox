"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import apiClient from "@/lib/clients/apiClient"
import {
  readState,
  writeFailure,
} from "@/modules/platform-fee-collection/drawn"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  STREAMING_PANE_PURPOSE,
  STREAMING_PANE_TITLE,
} from "@/modules/institutions/drawer/pane-signposts"
import {
  BROADCAST_PLATFORMS,
  COMPARISON_COLUMNS,
  COMPARISON_TITLE,
  CONSENT_CARD_TITLE,
  CONSENT_CHANNEL,
  PER_LECTURE_SUB,
  PER_LECTURE_TITLE,
  PLATFORM_CARD_SUB,
  PLATFORM_CARD_TITLE,
  STREAMING_CARD,
  STUDENT_COMPARISON,
  WITHDRAW,
  YOUTUBE_FIXED_RULES,
  allowButton,
  allowCaption,
  consentCardSub,
  consentMeta,
  consentPill,
  paneSub,
  platformReadiness,
  platformState,
  platformTone,
} from "@/modules/institutions/drawer/streaming-drawn"

/**
 * STREAMING SETTINGS — how a school's broadcast lectures reach its students.
 * `qhub_handoff/b163/Streaming Settings.dc.html`, which the drawer mounts
 * (`MI:3413` iframes `dStreamSrc`, `MI:7767`).
 *
 * ===================================================================
 * BROADCASTS ONLY, WHICH IS NARROWER THAN "STREAMING"
 * ===================================================================
 * The canvas bounds it: this governs "broadcast lectures (classes above 800
 * students)", and "seated classes under 800 are unaffected — they always use
 * the video room". Nothing here touches the Zoom path.
 *
 * ===================================================================
 * THE CONSENT CARD IS THE ONE THAT MATTERS
 * ===================================================================
 * YouTube means Qverse's own channels — the 2026-10-24 ruling, which killed
 * the per-school channel connect the canvas once drew. So the school is not
 * connecting an account; it is ALLOWING its teaching onto somebody else's
 * channel, and the card records who agreed.
 *
 * ===================================================================
 * WHAT THE FIRST LIFT OF THIS PANE DROPPED, AND WHY IT IS BACK
 * ===================================================================
 * Both platform names and both sub-lines had been re-authored, the readiness
 * line and the radio dot were gone from the picker, the ALLOWED / NOT ALLOWED
 * YET pill was gone from the card head, the drawn primary button had become a
 * grey caption, the whole right-hand comparison card was missing, and the
 * card treatment inverted the drawn one on three of four properties. All of
 * that is a lift from one file — see `streaming-drawn.ts` for why the backlog
 * said otherwise and why that was wrong.
 *
 * TWO DRAWN ELEMENTS ARE STILL WITHHELD, both for the same kind of reason and
 * both recorded rather than silent:
 *
 *   THE THREE YOUTUBE TOGGLES (DVR, keep-on-YouTube, copy-to-Qverse) have no
 *     column, no request key and no verb. `YOUTUBE_TOGGLE_RULES_UNBUILT`
 *     names what each needs. The three FIXED rows beside them ship.
 *
 *   THE "YouTube is the default but not allowed" WARNING BANNER (`:28`,
 *     `:101`) describes a state the API refuses — the controller's one refusal
 *     is `needsConsent($platform) && ! $allowed` → 422
 *     BROADCAST_YOUTUBE_NOT_ALLOWED, asked of the settled state and pinned by
 *     two tests — so the predicate cannot fire. Its second clause,
 *     "Broadcasts use the Qverse player until it does", also promises a
 *     delivery-time fallback nobody performs: `default_platform` has no
 *     readers at all outside its own model, controller, migration and test,
 *     and `BroadcastEdge`'s only implementer is a test fake.
 *
 *     That conflicts with a USER RULING. `RULINGS_B121.md:18` pins the
 *     sentence verbatim, and the file outranks B86 R7 and B120 §1 — and the
 *     sentence presupposes YouTube CAN stand as the default unallowed, with a
 *     fallback and no blocking. So the open question is not a design one: it
 *     is whether the shipped 422 should exist. Raised in
 *     `DESIGN_NOTE_streaming_banner_contradicts_the_shipped_refusal.md`;
 *     building the banner today would put a warning on screen for a state
 *     nothing can reach, about a fallback nothing performs.
 */

type WireBroadcast = {
  defaultPlatform: string
  platforms: string[]
  lecturerMayChoose: boolean
  youtubeAllowed: boolean
  youtubeAllowedBy: string | null
  youtubeAllowedAt: string | null
}

export function StreamingTab({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  const client = useQueryClient()
  const { can } = usePlatformPermissions()
  const mayEdit = can("infrastructure.manage")

  const [agreedBy, setAgreedBy] = useState("")

  const key = ["institutions", tenantId, "broadcast-settings"]

  const { data, isError, error } = useQuery({
    queryKey: key,
    queryFn: () =>
      apiClient.get<{ data: WireBroadcast }>(
        `/platform/tenants/${tenantId}/broadcast-settings`,
        { access_token: true }
      ),
  })

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiClient.put(`/platform/tenants/${tenantId}/broadcast-settings`, body, {
        access_token: true,
      }),
    onSuccess: () => {
      setAgreedBy("")
      void client.invalidateQueries({ queryKey: key })
    },
    // The refusal's own words first — the server says "This school has not
    // allowed YouTube, so its broadcasts cannot default to it", which is
    // better than anything this surface could say about it.
    onError: (cause) => toast.error(writeFailure(cause)),
  })

  /*
   * §6a's THREE READ STATES, through the estate's own helper. Two authored
   * sentences stood here — "Reading the settings…" and "Those settings could
   * not be read." — neither drawn, and both bypassing a drawn answer that
   * already exists: `readState` checks the GRANT first, which is what keeps
   * "This didn't load. Try again." off a 403 retrying cannot fix.
   */
  if (data === undefined) {
    const state = readState(error, isError)

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 13, color: "var(--txt3)" }}>{state.text}</div>

        {state.retry && (
          <button
            type="button"
            onClick={() => void client.invalidateQueries({ queryKey: key })}
            style={{
              appearance: "none",
              font: "inherit",
              alignSelf: "flex-start",
              fontSize: 12,
              color: "var(--txt2)",
              border: "1px solid var(--line-strong)",
              borderRadius: 9,
              padding: "6px 11px",
              background: "none",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        )}
      </div>
    )
  }

  const settings = data.data
  const chosen = settings?.defaultPlatform ?? ""
  const allowed = settings?.youtubeAllowed ?? false
  const perLecture = settings?.lecturerMayChoose ?? false
  const pill = consentPill(allowed)

  /*
   * THE DRAWN ORDER, not the wire's. `BROADCAST_PLATFORMS` is `P` at `:95`,
   * and the picker draws it in that order; `platforms` on the wire is
   * `BroadcastPlatforms::ALL`, which happens to agree today. Intersected so a
   * platform the API stops serving disappears and one it adds is not silently
   * drawn with no copy.
   */
  const served = settings?.platforms ?? []
  const options = BROADCAST_PLATFORMS.filter((p) => served.includes(p.key))

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/*
        MI:3412's signpost row. NO full-screen link: there is no
        `/platform/streaming` page for it to open, and "Open full screen ↗"
        implies a working route — the claim a handoff is meant to be checked
        for rather than lifted on faith.
      */}
      <DrawerPaneHeader
        title={STREAMING_PANE_TITLE}
        purpose={STREAMING_PANE_PURPOSE}
      />

      {/*
        `:26` — the purpose line, with no "Live streaming" head above it. That
        head is drawn at `:25` inside `<sc-if value="{{ full }}">`, and `full`
        is `!embed`: it is the element the embedded view hides, and the drawer
        mounts the embedded view.
      */}
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          maxWidth: 860,
          lineHeight: 1.5,
        }}
      >
        {paneSub(schoolShortName)}
      </div>

      {/* --- the drawn two-column layout (:30) ------------------------ */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 16,
          alignItems: "flex-start",
        }}
      >
        <div
          style={{
            flex: "999 1 520px",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {/* --- which platform --------------------------------------- */}
          <section style={STREAMING_CARD}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              {PLATFORM_CARD_TITLE}
            </div>
            <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
              {PLATFORM_CARD_SUB}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: 10,
                marginTop: 12,
              }}
            >
              {options.map((platform) => {
                const on = platform.key === chosen
                const readiness = platformReadiness(platform.key, allowed)

                /*
                 * THE SERVER REFUSES YOUTUBE WITHOUT CONSENT, and the control
                 * is disabled to match rather than to replace it: a disabled
                 * option explains itself before the click, and the refusal
                 * still stands behind it for any client that does not draw
                 * this.
                 *
                 * WHAT EXPLAINS IT IS NOW THE DRAWN READINESS LINE, not an
                 * authored sentence in place of the sub-line. The first lift
                 * swapped the platform's own description for
                 * "{short} has not allowed YouTube yet, so it can't be the
                 * default." — which told the operator the consequence and
                 * hid the facts the choice is made on.
                 */
                const blocked = platform.key === "youtube" && !allowed

                return (
                  <button
                    key={platform.key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={!mayEdit || blocked || save.isPending}
                    onClick={() =>
                      save.mutate({ defaultPlatform: platform.key })
                    }
                    style={{
                      appearance: "none",
                      font: "inherit",
                      textAlign: "left",
                      cursor: blocked ? "not-allowed" : "pointer",
                      borderRadius: 14,
                      padding: 14,
                      border: `1.5px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                      background: on ? "var(--accent-soft)" : "var(--panel)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      {/*
                        THE DRAWN RADIO INDICATOR (:35) — a 16px ring whose
                        8px centre is the accent when chosen and transparent
                        when not. It was dropped, leaving selection signalled
                        by a wash and a weight bump; on a picker where one
                        option is disabled, the wash is doing two jobs at
                        once.
                      */}
                      <span
                        aria-hidden="true"
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 99,
                          border: "1.5px solid var(--accent-brd)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flex: "0 0 16px",
                        }}
                      >
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 99,
                            background: on ? "var(--accent)" : "transparent",
                          }}
                        />
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>
                        {platform.name}
                      </span>
                    </div>

                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--txt3)",
                        marginTop: 6,
                        lineHeight: 1.5,
                      }}
                    >
                      {platform.sub}
                    </div>

                    <div
                      style={{
                        fontFamily: "'Geist Mono', monospace",
                        fontSize: 10.5,
                        color: platformTone(readiness),
                        marginTop: 8,
                      }}
                    >
                      {platformState(readiness, on)}
                    </div>
                  </button>
                )
              })}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 14,
                paddingTop: 12,
                borderTop: "1px solid var(--line)",
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>
                  {PER_LECTURE_TITLE}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt3)",
                    marginTop: 2,
                    lineHeight: 1.45,
                  }}
                >
                  {PER_LECTURE_SUB}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={perLecture}
                aria-label={PER_LECTURE_TITLE}
                disabled={!mayEdit || save.isPending}
                onClick={() => save.mutate({ lecturerMayChoose: !perLecture })}
                style={{
                  position: "relative",
                  width: 34,
                  height: 18,
                  flex: "0 0 34px",
                  borderRadius: 999,
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  background: perLecture
                    ? "var(--accent)"
                    : "var(--line-strong)",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: 2,
                    left: perLecture ? 18 : 2,
                    width: 14,
                    height: 14,
                    borderRadius: 999,
                    background: "#fff",
                    boxShadow: "0 1px 3px rgba(8,12,18,.3)",
                    display: "block",
                  }}
                />
              </button>
            </div>
          </section>

          {/* --- the consent ------------------------------------------ */}
          <section style={STREAMING_CARD}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                {CONSENT_CARD_TITLE}
              </div>
              {/*
                `:49`'s state pill, which was dropped — leaving consent status
                inferrable only from which body variant rendered. B121 §2
                names these two words as the card's STATES, so the pill is a
                ruling as much as a drawing.
              */}
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 9.5,
                  letterSpacing: ".07em",
                  padding: "3px 9px",
                  borderRadius: 999,
                  color: pill.color,
                  background: pill.background,
                }}
              >
                {pill.label}
              </span>
            </div>

            <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
              {consentCardSub(schoolShortName)}
            </div>

            {allowed ? (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    background: "var(--panel)",
                    borderRadius: 12,
                    padding: "11px 13px",
                    marginTop: 12,
                  }}
                >
                  <div
                    aria-hidden="true"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 99,
                      background: "var(--accent-soft)",
                      color: "var(--accent)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 13,
                      fontWeight: 600,
                      flex: "0 0 34px",
                    }}
                  >
                    Q
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {CONSENT_CHANNEL}
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                      {consentMeta(
                        settings?.youtubeAllowedAt ?? null,
                        settings?.youtubeAllowedBy ?? null
                      )}
                    </div>
                  </div>
                  {mayEdit && (
                    <button
                      type="button"
                      disabled={save.isPending}
                      onClick={() => save.mutate({ youtubeAllowed: false })}
                      style={{
                        appearance: "none",
                        font: "inherit",
                        fontSize: 12.5,
                        color: "var(--neg)",
                        background: "none",
                        border: "none",
                        padding: 0,
                        cursor: "pointer",
                      }}
                    >
                      {WITHDRAW}
                    </button>
                  )}
                </div>

                {/*
                  THREE OF THE DRAWN SIX RULE ROWS (`:107-109`). The other
                  three are live toggles with no column behind them — see the
                  file header and `YOUTUBE_TOGGLE_RULES_UNBUILT`.
                */}
                {YOUTUBE_FIXED_RULES.map((rule) => (
                  <div
                    key={rule.title}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 0",
                      borderBottom: "1px solid var(--line)",
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 500 }}>
                        {rule.title}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          color: "var(--txt3)",
                          marginTop: 1,
                          lineHeight: 1.45,
                        }}
                      >
                        {rule.sub}
                      </div>
                    </div>
                    <span
                      style={{
                        fontFamily: "'Geist Mono', monospace",
                        fontSize: 10,
                        color: "var(--txt3)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {rule.value}
                    </span>
                  </div>
                ))}
              </>
            ) : (
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  marginTop: 12,
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                {/*
                  THE NAME FIELD IS THE ONE UNDRAWN CONTROL ON THIS CARD, and
                  it is undrawn because the PROTOTYPE fakes what it collects:
                  `:104`'s `connect` hardcodes `by: "A. Rivera"`, the same mock
                  operator the canvas uses for its History rows at `:90`.
                  Eleven bundles back to b122 draw the button and the caption
                  with no input.

                  It cannot be dropped. B121 §2 requires the store
                  (`allowed_at`, `allowed_by`), the drawn caption's first
                  sentence IS the instruction for it ("Record who at {short}
                  agreed"), the drawn ALLOWED state composes "Allowed {date}
                  by {who}", and the API's own note says why it must be a name
                  and not this operator's id: "a person at the SCHOOL, who may
                  hold no account here … A platform id would record who typed
                  it, not who agreed."

                  So the field stays, no copy is invented for it, and the
                  drawn primary button beside it is restored to the
                  accent-filled 13px control the canvas draws — it had been
                  demoted to a 12px grey caption with a ghost button reading
                  "Allow", which is a word nobody drew.
                */}
                <input
                  value={agreedBy}
                  onChange={(event) => setAgreedBy(event.target.value)}
                  aria-label="Who at the school agreed"
                  disabled={!mayEdit}
                  style={{
                    flex: "1 1 180px",
                    minWidth: 180,
                    background: "var(--panel)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 10,
                    padding: "9px 11px",
                    fontSize: 13,
                    color: "var(--txt)",
                    fontFamily: "inherit",
                  }}
                />

                <button
                  type="button"
                  disabled={
                    !mayEdit || agreedBy.trim() === "" || save.isPending
                  }
                  onClick={() =>
                    save.mutate({
                      youtubeAllowed: true,
                      youtubeAllowedBy: agreedBy.trim(),
                    })
                  }
                  style={{
                    appearance: "none",
                    font: "inherit",
                    background: "var(--accent)",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 500,
                    padding: "9px 15px",
                    borderRadius: 10,
                    border: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {allowButton(schoolShortName)}
                </button>

                <span
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    flex: "1 1 200px",
                    minWidth: 200,
                    lineHeight: 1.45,
                  }}
                >
                  {allowCaption(schoolShortName)}
                </span>
              </div>
            )}
          </section>
        </div>

        {/*
          WHAT CHANGES FOR STUDENTS (`:74-77`) — the entire right-hand column
          of the drawn screen, and it did not ship at all. Eight labelled
          comparisons, every one a static drawn fact, so nothing was ever in
          the way of it. It is the card that lets an operator justify the
          platform choice to a school.
        */}
        <section
          style={{
            ...STREAMING_CARD,
            flex: "1 1 360px",
            minWidth: 0,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600 }}>
            {COMPARISON_TITLE}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)",
              columnGap: 10,
              padding: "12px 0 7px",
              borderBottom: "1px solid var(--line-strong)",
              fontSize: 10,
              letterSpacing: ".09em",
              color: "var(--txt4)",
              fontWeight: 600,
            }}
          >
            <div />
            {COMPARISON_COLUMNS.map((column) => (
              <div key={column}>{column}</div>
            ))}
          </div>

          {STUDENT_COMPARISON.map((row) => (
            <div
              key={row.key}
              style={{
                display: "grid",
                gridTemplateColumns:
                  "minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)",
                columnGap: 10,
                padding: "9px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 12,
                lineHeight: 1.45,
              }}
            >
              <div style={{ fontWeight: 600 }}>{row.key}</div>
              <div style={{ color: "var(--txt2)" }}>{row.qverse}</div>
              <div style={{ color: row.tone }}>{row.youtube}</div>
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}
