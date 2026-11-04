"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { serverWords } from "@/lib/api-error"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import apiClient from "@/lib/clients/apiClient"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  STREAMING_PANE_PURPOSE,
  STREAMING_PANE_TITLE,
} from "@/modules/institutions/drawer/pane-signposts"

/**
 * STREAMING SETTINGS — how a school's broadcast lectures reach its students.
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
 * The server refuses YouTube as a default without that permission
 * (BROADCAST_YOUTUBE_NOT_ALLOWED) and refuses to withdraw it while YouTube is
 * still the default. Neither rule is re-derived here — the picker simply shows
 * the server's sentence, which is the same principle the fee list follows of
 * `inContract`.
 */

type WireBroadcast = {
  defaultPlatform: string
  platforms: string[]
  lecturerMayChoose: boolean
  youtubeAllowed: boolean
  youtubeAllowedBy: string | null
  youtubeAllowedAt: string | null
}

const PLATFORMS: Record<string, { name: string; sub: string }> = {
  bunny: {
    name: "Qverse delivery",
    sub: "Lectures stream from Qverse's own video delivery and play inside the app.",
  },
  youtube: {
    name: "YouTube on Qverse's channels",
    sub: "Unlisted live events on a channel Qverse owns, played inside the app.",
  },
}

const CARD = {
  border: "1px solid var(--line-strong)",
  background: "var(--card)",
  padding: "16px 18px",
}

export function StreamingTab({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  const queryClient = useQueryClient()
  const { can } = usePlatformPermissions()
  const mayEdit = can("infrastructure.manage")

  const [agreedBy, setAgreedBy] = useState("")

  const key = ["institutions", tenantId, "broadcast-settings"]

  const { data, isLoading, error } = useQuery({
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
      queryClient.invalidateQueries({ queryKey: key })
    },
  })

  if (isLoading) {
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)" }}>
        Reading the settings…
      </div>
    )
  }

  if (error || !data) {
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)" }}>
        {serverWords(error) ?? "Those settings could not be read."}
      </div>
    )
  }

  const settings = data.data
  const platforms = settings?.platforms ?? []
  const chosen = settings?.defaultPlatform ?? ""
  const allowed = settings?.youtubeAllowed ?? false

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/*
        MI:3410's signpost row. NO full-screen link: there is no
        `/platform/streaming` page for it to open, and "Open full screen ↗"
        implies a working route — the claim a handoff is meant to be checked
        for rather than lifted on faith.
      */}
      <DrawerPaneHeader
        title={STREAMING_PANE_TITLE}
        purpose={STREAMING_PANE_PURPOSE}
      />
      <section style={CARD}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Live streaming</div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 4,
            lineHeight: 1.6,
          }}
        >
          How broadcast lectures (classes above 800 students) reach{" "}
          {schoolShortName}&apos;s students. Seated classes under 800 are
          unaffected — they always use the video room.
        </div>
      </section>

      {/* --- which platform ------------------------------------------- */}
      <section style={CARD}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          Default broadcast platform
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 2,
            lineHeight: 1.5,
          }}
        >
          Used for every new broadcast lecture. Already-scheduled lectures keep
          the platform they were scheduled on.
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginTop: 12,
          }}
        >
          {platforms.map((platform) => {
            const meta = PLATFORMS[platform] ?? { name: platform, sub: "" }
            const on = platform === chosen

            /*
             * THE SERVER REFUSES YOUTUBE WITHOUT CONSENT, and the control is
             * disabled to match rather than to replace it: a disabled chip
             * explains itself before the click, and the refusal still stands
             * behind it for any client that does not draw this.
             */
            const blocked = platform === "youtube" && !allowed

            return (
              <button
                key={platform}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!mayEdit || blocked || save.isPending}
                onClick={() => save.mutate({ defaultPlatform: platform })}
                style={{
                  appearance: "none",
                  font: "inherit",
                  textAlign: "left",
                  cursor: blocked ? "not-allowed" : "pointer",
                  borderRadius: 12,
                  padding: "10px 12px",
                  opacity: blocked ? 0.55 : 1,
                  border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "var(--panel)",
                }}
              >
                <div style={{ fontSize: 13, fontWeight: on ? 600 : 500 }}>
                  {meta.name}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 2,
                    lineHeight: 1.5,
                  }}
                >
                  {blocked
                    ? `${schoolShortName} has not allowed YouTube yet, so it can't be the default.`
                    : meta.sub}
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
            <div style={{ fontSize: 13 }}>Lecturers may choose per lecture</div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 2,
                lineHeight: 1.5,
              }}
            >
              Adds a &ldquo;Stream on&rdquo; choice to the schedule dialog. Off:
              every broadcast uses the default.
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings?.lecturerMayChoose ?? false}
            aria-label="Lecturers may choose per lecture"
            disabled={!mayEdit || save.isPending}
            onClick={() =>
              save.mutate({
                lecturerMayChoose: !(settings?.lecturerMayChoose ?? false),
              })
            }
            style={{
              position: "relative",
              width: 34,
              height: 18,
              flex: "0 0 34px",
              borderRadius: 999,
              border: "none",
              padding: 0,
              cursor: "pointer",
              background: settings?.lecturerMayChoose
                ? "var(--accent)"
                : "var(--line-strong)",
            }}
          >
            <span
              style={{
                position: "absolute",
                top: 2,
                left: settings?.lecturerMayChoose ? 18 : 2,
                width: 14,
                height: 14,
                borderRadius: 999,
                background: "var(--card)",
                display: "block",
              }}
            />
          </button>
        </div>
      </section>

      {/* --- the consent ---------------------------------------------- */}
      <section style={CARD}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          YouTube on Qverse&apos;s channels
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 4,
            lineHeight: 1.6,
          }}
        >
          Lectures stream as unlisted live events on Qverse&apos;s own YouTube
          channels and play inside the app. {schoolShortName} doesn&apos;t need
          a Google account — but its lectures will sit on a channel Qverse owns,
          so the school must allow it first.
        </div>

        {allowed ? (
          <div
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              marginTop: 12,
              lineHeight: 1.6,
            }}
          >
            Allowed
            {settings?.youtubeAllowedBy
              ? ` · ${settings.youtubeAllowedBy}`
              : ""}
            {settings?.youtubeAllowedAt
              ? ` · ${settings.youtubeAllowedAt.slice(0, 10)}`
              : ""}
            {mayEdit && (
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => save.mutate({ youtubeAllowed: false })}
                style={{
                  appearance: "none",
                  background: "none",
                  border: "none",
                  padding: 0,
                  marginLeft: 10,
                  font: "inherit",
                  fontSize: 11.5,
                  color: "var(--neg)",
                  cursor: "pointer",
                }}
              >
                Withdraw
              </button>
            )}
          </div>
        ) : (
          <div style={{ marginTop: 12 }}>
            <div
              style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 6 }}
            >
              Allow YouTube for {schoolShortName}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginBottom: 8,
                lineHeight: 1.5,
              }}
            >
              Record who at {schoolShortName} agreed. Videos are unlisted, the
              YouTube player is shown with YouTube&apos;s branding, and students
              are told the channel is Qverse&apos;s.
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <input
                value={agreedBy}
                onChange={(event) => setAgreedBy(event.target.value)}
                placeholder="Who agreed, and their role"
                aria-label="Who agreed"
                disabled={!mayEdit}
                style={{
                  flex: 1,
                  minWidth: 180,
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
                disabled={!mayEdit || agreedBy.trim() === "" || save.isPending}
                onClick={() =>
                  save.mutate({
                    youtubeAllowed: true,
                    youtubeAllowedBy: agreedBy.trim(),
                  })
                }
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
                Allow
              </button>
            </div>
          </div>
        )}

        {save.isError && (
          <div
            style={{
              fontSize: 12,
              color: "var(--neg)",
              marginTop: 10,
              lineHeight: 1.5,
            }}
          >
            {serverWords(save.error) ?? "That setting could not be saved."}
          </div>
        )}
      </section>
    </div>
  )
}
