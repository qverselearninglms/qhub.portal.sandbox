"use client"

import { useState } from "react"

import "@/modules/portal/components/portal-tokens.css"
import { useTenant } from "@/lib/tenant/tenant-context"
import type { TenantIncident } from "@/lib/tenant/types"

/**
 * The platform incident strip, drawn across the top of the portal shell
 * (B67-16, IP:206-213).
 *
 * The console has been able to log an incident for a while, and /tenant/public
 * has been serving the open ones this institution is caught in for just as
 * long — nothing in the portal read them, so the promise the console makes
 * ("the institutions are told") was not kept anywhere a member could see. The
 * ruling puts it in the shell: a top strip, warn ground, dismissible per
 * incident.
 *
 * It is NOT the announcements notice list. A published announcement of type
 * INCIDENT is a different record from an open platform incident, so this
 * renders beside PlatformNoticeBanner rather than instead of it, and both can
 * be live at once.
 *
 * The canvas draws the strip above the sidebar+content row — outside the
 * padded flex row entirely — so both shells mount it there, not inside the
 * page: the drawn institution portal (PortalShell, which is the root IP:204
 * splits) and the dashboard shell the rest of the signed-in app still renders
 * in (DashboardLayoutTemplate). An incident is the platform's, so it is shown
 * wherever a member is sitting.
 */

/**
 * The ruled sentence, after the bolded title (README:1492-1494, IP:209).
 *
 * Character for character from the drawing, including the em dash and the
 * middle dot. Exported so the test can pin it without re-typing it.
 */
export const INCIDENT_SENTENCE_TAIL =
  " — QHub is investigating · updates in Announcements"

/**
 * Where a viewer's dismissals live.
 *
 * Per viewer and per browser on purpose: no dismiss endpoint is drawn or
 * ruled, and the canvas's own dismiss is client state (IP:3259). The same
 * naming as the shell's other browser-held state (qhub-portal-theme,
 * qhub-portal-sidebar).
 */
export const INCIDENT_DISMISS_KEY = "qhub-portal-incident-dismissed"

/**
 * localStorage, or null when there is none to be had.
 *
 * A private window, blocked site data or a server render all end up here, and
 * none of them is a reason to withhold the strip — an incident a viewer cannot
 * dismiss is still an incident they should be told about.
 */
function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** References this viewer has already dismissed; [] when storage says nothing. */
export function readDismissed(): string[] {
  try {
    const raw = storage()?.getItem(INCIDENT_DISMISS_KEY)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed.filter((entry): entry is string => typeof entry === "string")
  } catch {
    // Unreadable or throwing storage means "nothing dismissed", never a crash
    // in the shell every signed-in page renders inside.
    return []
  }
}

/**
 * Records one dismissal and hands back the new set.
 *
 * Keyed on the incident's reference, so dismissing the media-playback strip
 * says nothing about the next incident — the ruling's "dismissible per
 * incident". Returns the set even when the write fails, so the strip the
 * viewer just closed closes.
 */
export function rememberDismissed(
  reference: string,
  current: readonly string[]
): string[] {
  const next = current.includes(reference)
    ? [...current]
    : [...current, reference]

  try {
    storage()?.setItem(INCIDENT_DISMISS_KEY, JSON.stringify(next))
  } catch {
    // Nothing to do: the dismissal still holds for this page, it just will not
    // survive a reload.
  }

  return next
}

/** The incidents still owed a strip. */
export function visibleIncidents(
  incidents: TenantIncident[] | undefined,
  dismissed: readonly string[]
): TenantIncident[] {
  return (incidents ?? []).filter(
    (incident) => !dismissed.includes(incident.reference)
  )
}

/**
 * The dismiss control's name. ✕ alone names nothing to a screen reader, and
 * with a strip per incident "Dismiss" alone would name them all the same — so
 * it borrows the shell's own shipped wording (PlatformNoticeBanner).
 */
export function dismissLabel(title: string): string {
  return `Dismiss "${title}"`
}

export function TenantIncidentBanner() {
  const incidents = useTenant()?.incidents
  // Read once, on the first client render. The shell renders nothing until it
  // has hydrated, so there is no server pass here to disagree with — and a
  // dismissed strip never flashes back before an effect can clear it.
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed())

  const visible = visibleIncidents(incidents, dismissed)

  if (visible.length === 0) {
    // No strip, and no empty band where one would have been.
    return null
  }

  return (
    <>
      {visible.map((incident) => (
        // `qhub-portal` scopes the canvas's tokens to the strip, the way the
        // portal's sign-in surfaces scope them (SetPasswordCard): the sheet
        // defines them under that class so several apps can share this tree.
        <div
          key={incident.reference}
          className="qhub-portal"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            background: "var(--warn-bg)",
            borderBottom: "1px solid var(--line)",
            padding: "9px 24px",
            // `qhub-portal` is scoped here for the tokens, but the sheet also
            // sets the console's own family on that class (portal-tokens.css
            // :95-99). The canvas strip declares no family of its own — it
            // inherits its shell's (IP:204/207) — so this hands the family
            // back to whichever shell the strip is mounted in: Outfit in the
            // dashboard, the portal root's own in PortalShell.
            fontFamily: "inherit",
            // Shell mechanics, not drawing: the strip is a child of the
            // column, and must not be squeezed by the row beneath it.
            flexShrink: 0,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "999px",
              background: "var(--warn)",
              flex: "0 0 7px",
            }}
          />

          <div style={{ fontSize: "12.5px", color: "var(--txt2)" }}>
            <b style={{ fontWeight: 600 }}>{incident.title}</b>
            {INCIDENT_SENTENCE_TAIL}
          </div>

          <button
            type="button"
            aria-label={dismissLabel(incident.title)}
            onClick={() =>
              setDismissed((current) =>
                rememberDismissed(incident.reference, current)
              )
            }
            style={{
              marginLeft: "auto",
              fontSize: "12px",
              color: "var(--txt4)",
              cursor: "pointer",
              padding: "2px 6px",
              // The canvas draws a bare glyph; a real button brings chrome
              // with it, which is reset back to the drawing.
              background: "none",
              border: 0,
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>
      ))}
    </>
  )
}
