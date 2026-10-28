import {
  THEMES as CANVAS_THEMES,
  themeById,
  type SiteTheme,
} from "@/modules/platform-websites/types"

/**
 * THE COLOUR SET A SCHOOL'S PAGE IS PAINTED WITH — the canvas's, not this
 * file's.
 *
 * ===================================================================
 * THIS PAGE IS NOT THEMED BY `platform-tokens.css`
 * ===================================================================
 * Every console surface in this repo takes its colours from the platform
 * tokens. A school's public website does not: it is painted from a PER-SCHOOL
 * palette chosen by the operator, which arrives on the wire as a single theme
 * id (`theme` on `GET /site`) and has to be turned into four hexes before
 * anything can render. That is this file's whole job.
 *
 * ===================================================================
 * WHERE THE CANVAS BUILDS IT, AND WHY THIS FILE DOES NOT RETYPE IT
 * ===================================================================
 * The canvas resolves the palette at `University Site.dc.html:196` —
 * `const C = Q.theme(D.theme)` — where `Q` is `window.QVSite` and `theme()` is
 * `qhub_handoff/b137/website.js:83`:
 *
 *     function theme(id) { return THEMES.find(t => t.id === id) || THEMES[0] }
 *
 * and `THEMES` is `website.js:5-14`: eight entries, each `{ id, name, dark,
 * deep, accent, soft }`.
 *
 * THAT REGISTRY IS ALREADY PORTED, verbatim, at
 * `src/modules/platform-websites/types/index.ts` — whose own head records that
 * it is "transcribed from qhub_handoff/b137/website.js … Nothing here is a
 * visual or editorial decision". All eight ids, all eight names and all
 * thirty-two hexes were compared against website.js:5-14 mechanically before
 * this import was written, and they are identical.
 *
 * SO IT IS IMPORTED RATHER THAN COPIED. A second transcription of the same
 * canvas lines would be a second authority on a school's brand colours, and
 * the failure it invites is the quiet kind: the console's swatch picker and
 * the public page it previews would drift a hex apart and both would look
 * fine. `themeById` has the same fallback semantics as `website.js:83` —
 * find by id, else the first entry, which is Harmattan.
 *
 * ===================================================================
 * EIGHT THEMES, AND THE SERVER CAN SEND EXACTLY THOSE EIGHT
 * ===================================================================
 * `SitePage::THEMES` is `['harmattan', 'savanna', 'crimson', 'royal',
 * 'lagoon', 'regent', 'slate', 'kola']` and `SitePage::THEME_DEFAULT` is
 * `harmattan`. The canvas carries all eight, with the same ids in the same
 * order, and Harmattan is first — so there is NO theme the API can send that
 * this file has no colours for, and no design gap to report. The spec beside
 * this file asserts that correspondence rather than leaving it to a reading.
 */

/** The four stops, as the canvas names them. Re-exported, not redefined. */
export type { SiteTheme }

/**
 * The eight, in `website.js`'s order — which is `SitePage::THEMES`' order.
 *
 * Re-exported under this module's own name so a renderer imports its palette
 * from its own module, and so the one place the console registry is reached
 * into is this file.
 */
export const SITE_THEMES: ReadonlyArray<SiteTheme> = CANVAS_THEMES

/**
 * Harmattan — `SitePage::THEME_DEFAULT`, and `website.js:83`'s `THEMES[0]`.
 *
 * B114 calls it "the reference look" and `SitePage` calls it "the reference".
 * It is the fallback for an id nothing matches, which is what the canvas does;
 * it is NOT a colour decision made here.
 */
export const DEFAULT_SITE_THEME: SiteTheme = CANVAS_THEMES[0]

/**
 * The palette for a wire `theme`, with `website.js:83`'s own fallback.
 *
 * TAKES NULL, because `GET /site` serves `$snapshot['theme'] ?? null` and a
 * snapshot written before the key existed would have none. A null id matches
 * nothing and falls back exactly as an unknown string does — the canvas's
 * `THEMES.find(...) || THEMES[0]` makes no distinction between the two, and
 * neither does this.
 */
export function siteTheme(id: string | null | undefined): SiteTheme {
  return themeById(id ?? "")
}

/**
 * THE PLACEHOLDER BAND COLOURS, which are the only palette value the canvas
 * derives rather than reads.
 *
 * `University Site.dc.html:197`:
 *
 *     const tones = [C.dark, C.soft, C.deep, C.dark];
 *
 * Four entries with `dark` repeated at both ends, indexed `i % 4` by the
 * tiles, the announcement cards and the programme cards to tint a photo slot
 * that has no photo (canvas:210, :213, :214). The repeat is the canvas's and
 * is kept: three distinct colours cycled over four positions would put `soft`
 * where the drawing puts `dark`.
 *
 * Derived here rather than at each call site so the sequence is written once.
 */
export function siteTones(theme: SiteTheme): ReadonlyArray<string> {
  return [theme.dark, theme.soft, theme.deep, theme.dark]
}
