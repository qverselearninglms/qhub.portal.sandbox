/**
 * The website builder's drawn copy and its drawn tones — `Website Builder.dc.html`
 * and its companion `website.js`, bundle 165.
 *
 * It lives apart from the component for the reason every `*-drawn` module in
 * this estate does: a string a canvas types is an artefact, and a derivation
 * over it is testable on its own. Three of the four below replace a RAW WIRE
 * VALUE that was reaching the screen.
 */

/**
 * The social rows' labels — `socF`, `Website Builder.dc.html:216`.
 *
 * `[["facebook", "Facebook"], ["instagram", "Instagram"], ["linkedin",
 * "LinkedIn"], ["x", "X"]]`. The canvas pairs each wire key with its own
 * capitalisation, and the shipped rows printed the key: an operator read
 * "linkedin" and "x".
 *
 * KEYED BY THE WIRE VALUE so a network the backend gains before Design names
 * it falls through to its own key rather than disappearing — the same rule
 * `providerName()` uses for gateways.
 */
export const SOCIAL_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  x: "X",
}

/** The drawn placeholder on every social row — `Website Builder.dc.html:102`. */
export const SOCIAL_PLACEHOLDER = "Leave empty to hide"

/**
 * The custom domain's four drawn states — `Website Builder.dc.html:218`.
 *
 * ```
 * ["NONE", "var(--txt3)", "var(--panel)"]
 * ["INVALID", "var(--neg)", "var(--neg-bg)"]
 * ["CONNECTED", "var(--accent)", "var(--accent-soft)"]
 * ["WAITING FOR DNS", "var(--warn)", "var(--warn-bg)"]
 * ```
 *
 * EVERY DRAWN LABEL HAS A SPACE WHERE THE WIRE HAS AN UNDERSCORE.
 * `TenantSiteService::DOMAIN_WAITING` is `'WAITING_FOR_DNS'`, and the card was
 * printing the constant — so an operator read `WAITING_FOR_DNS`. The other
 * three happen to match their constants, which is exactly why the one that
 * does not went unnoticed.
 */
const DOMAIN_STATES: Record<string, { label: string; tone: string }> = {
  NONE: { label: "NONE", tone: "var(--txt3)" },
  WAITING_FOR_DNS: { label: "WAITING FOR DNS", tone: "var(--warn)" },
  CONNECTED: { label: "CONNECTED", tone: "var(--accent)" },
  INVALID: { label: "INVALID", tone: "var(--neg)" },
}

/** The drawn words for a served domain status, or the status itself. */
export function domainLabel(status: string): string {
  return DOMAIN_STATES[status]?.label ?? status
}

/** The drawn tone for a served domain status. */
export function domainTone(status: string): string {
  return DOMAIN_STATES[status]?.tone ?? "var(--txt3)"
}

/**
 * The publish button's label — `pubLabel`, `Website Builder.dc.html:177`.
 *
 * `L ? "Publish v" + (L.v + 1) : "Publish"`. So it names the version the press
 * will PRODUCE, not the one that is live: with v3 live it reads "Publish v4",
 * and before the first publish it is a bare "Publish".
 *
 * An operator pressing a button that says which version it makes can tell a
 * second press from a first, which a bare "Publish" cannot.
 */
export function publishLabel(liveVersion: number | null): string {
  return liveVersion === null ? "Publish" : `Publish v${liveVersion + 1}`
}

/**
 * The publish button's ground — `pubBg`, `Website Builder.dc.html:177`.
 *
 * `changed ? "var(--accent)" : "var(--txt4)"`. Grey when the draft matches the
 * live version, which is the visual half of "Nothing to publish" being a real
 * state rather than a dialog that opens on nothing.
 */
export function publishTone(hasUnpublishedChanges: boolean): string {
  return hasUnpublishedChanges ? "var(--accent)" : "var(--txt4)"
}

/**
 * Pressed with nothing to publish — `Website Builder.dc.html:231`.
 *
 * `if (L && !changed) { this.say("Nothing to publish — the draft matches v" +
 * L.v + "."); return; }` — a toast, and the dialog does NOT open. The shipped
 * button opened the dialog unconditionally, so an operator with no changes was
 * asked to confirm a publish that would do nothing.
 */
export function nothingToPublish(liveVersion: number): string {
  return `Nothing to publish — the draft matches v${liveVersion}.`
}
