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
 * The four social rows the canvas draws, in its own order — `socF`, `:216`.
 *
 * A FIXED LIST, which `Object.keys(site.socials)` is not. The server drops an
 * empty link rather than storing it (`TenantSiteService.php:535`), so a
 * pane deriving its rows from the served record loses a row the moment its
 * link is cleared — and gains none for a network the school has never filled
 * in. The canvas draws all four always and lets each one be empty.
 *
 * Kept beside `SOCIAL_LABELS` rather than replacing it: the labels stay keyed
 * by the wire value, so a network the backend gains before Design names it
 * still falls through to its own key.
 */
export const SOCIAL_NETWORKS: ReadonlyArray<string> = [
  "facebook",
  "instagram",
  "linkedin",
  "x",
]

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

/* ─────────────────────── the Settings pane — :98-104 ─────────────────────── */

/**
 * The three contact rows, with the placeholders `setF` gives them — `:215`.
 *
 * ```
 * [["phone", "Phone", "0803 000 1122"],
 *  ["email", "Email", "info@school.edu.ng"],
 *  ["address", "Address", "Street, city"]]
 * ```
 *
 * THE PLACEHOLDERS ARE THE POINT. An empty contact field says nothing about
 * what belongs in it, and "Address" in particular is ambiguous on a pane
 * whose next heading is also "Address" — one is the school's street address
 * and the other is the site's web address. "Street, city" settles it where a
 * label cannot.
 */
export const CONTACT_ROWS: ReadonlyArray<
  readonly [key: string, label: string, placeholder: string]
> = [
  ["phone", "Phone", "0803 000 1122"],
  ["email", "Email", "info@school.edu.ng"],
  ["address", "Address", "Street, city"],
]

/**
 * What the Address block says — `:104`.
 *
 * ```
 * Always available at {fallback}. Apply now opens /register on the same
 * address; Student login opens the LMS.
 * ```
 *
 * IT SAYS THREE THINGS THE BARE HOST DID NOT. What shipped printed the
 * instant host on a line of its own, which answers "what is the address" and
 * none of: that it is ALWAYS available (so a custom domain is an addition,
 * not a replacement, and nothing breaks while DNS is pending); that the
 * site's *Apply now* lands on `/register` under the same host; and that
 * *Student login* goes to the LMS rather than anywhere on this site.
 *
 * The host and the path are drawn in Geist Mono inside the sentence, so the
 * component renders this in parts — and a rendered case reads the block's own
 * text back against this function, which is what keeps the parts and the
 * sentence the same thing.
 */
export function addressNote(host: string): string {
  return `Always available at ${host}. Apply now opens /register on the same address; Student login opens the LMS.`
}

/** The path `Apply now` lands on, drawn in mono inside `addressNote`. */
export const REGISTER_PATH = "/register"

/* ──────────────────── the template card — :87-88 ──────────────────────────── */

/**
 * THE TEMPLATE'S OWN WORDS, which are in the MARKUP and not in the data.
 *
 * `website.js` carries `template: "campus"` and nothing else — no name, no
 * description. The card at `:88` types both into the drawing itself, so they
 * are drawn copy rather than a registry transcribed from the canvas's data
 * model the way `THEMES` and `SECTION_TYPES` are.
 *
 * KEYED BY THE SERVED ID, with the id as its own fallback — `SOCIAL_LABELS`'s
 * rule. A template the backend gains before Design names it then reads as its
 * id rather than disappearing, and its description is ABSENT rather than
 * borrowed from Campus: a wrong list of what a page contains is worse than no
 * list, and inventing one here is exactly what this file may not do.
 */
const TEMPLATES: Record<string, { name: string; sub: string }> = {
  campus: {
    name: "Campus",
    sub: "Hero with news, photo tiles, programmes grid",
  },
}

export function templateName(id: string): string {
  return TEMPLATES[id]?.name ?? id
}

export function templateSub(id: string): string | null {
  return TEMPLATES[id]?.sub ?? null
}

/** The chip on the card — `:88`. The only template there is, said plainly. */
export const TEMPLATE_IN_USE = "IN USE"

/* ───────────────────────── a palette card — :90 ───────────────────────────── */

/**
 * The swatch strip's three bands, in the canvas's own order and weights —
 * `:90`.
 *
 * ```
 * <span style="flex:3;   background:{{ t.dark }}">
 * <span style="flex:2;   background:{{ t.soft }}">
 * <span style="flex:1.4; background:{{ t.accent }}">
 * ```
 *
 * ONE CONTINUOUS STRIP OF THREE, not four chips. What shipped drew `dark`,
 * `deep`, `accent` and `soft` as four separate 20×20 squares, each with its
 * own `rgba(0,0,0,0.12)` border — so every palette read as four equal
 * colours, where the drawing shows the PROPORTIONS a page actually uses: a
 * wide field of the dark, a narrower band of the soft, a sliver of the
 * accent.
 *
 * `deep` IS DELIBERATELY NOT IN IT. The registry carries it and the strip
 * does not; it is the hover/pressed shade, and putting it in the strip was
 * what made four bands out of three.
 */
export function themeBands(theme: {
  dark: string
  soft: string
  accent: string
}): ReadonlyArray<{ hex: string; flex: number }> {
  return [
    { hex: theme.dark, flex: 3 },
    { hex: theme.soft, flex: 2 },
    { hex: theme.accent, flex: 1.4 },
  ]
}

/**
 * `brd` (:211) — the card's edge, at a width that does not change.
 *
 * 1.5px ON EVERY CARD, which is the half that matters. What shipped went
 * `2px` when picked and `1px` when not, so choosing a palette made its card
 * 1px bigger in every direction and nudged the grid around it.
 */
export function themeCardEdge(picked: boolean): string {
  return picked ? "var(--accent)" : "var(--line-strong)"
}

/** `w` (:211) — 600 on the chosen palette, 500 on the rest. */
export function themeNameWeight(picked: boolean): number {
  return picked ? 600 : 500
}

/**
 * `mark` (:211) — a tick on the chosen palette, and the EMPTY STRING on the
 * rest.
 *
 * ABSENT ENTIRELY BEFORE THIS. Which palette was in use was readable only
 * from the card's border width, which is also what `readOnly` greys and what
 * the focus ring draws over — so on a keyboard, or for anyone who could not
 * compare two border widths across a two-column grid, the pane did not say
 * which theme the site had.
 *
 * The empty string rather than nothing, because the canvas renders the span
 * either way: a tick that appears and disappears must not move the name
 * beside it.
 */
export function themeMark(picked: boolean): string {
  return picked ? "\u2713" : ""
}

/* ───────── a photo while it uploads — RULINGS_B137.md §2(c) ─────────────── */

/**
 * THE PHOTO FIELD'S PENDING STATE, which B137 §2(c) rules on in full and the
 * canvas does not draw at all:
 *
 *   "Yes, the field gets a pending state. While uploading, the thumbnail slot
 *    shows the chosen file's local preview, dimmed to 50%, with 'Uploading…'
 *    on top. The button reads 'Uploading…' and is disabled.
 *    On success, the field swaps to the drawn Replace state.
 *    On failure, the slot clears and shows the server's refusal sentence, or
 *    'That photo didn't upload. Try again.' when the server sends none.
 *    Each upload is independent. Other fields stay editable, but Publish is
 *    disabled while any upload is pending, with the note 'Wait for photos to
 *    finish uploading.'"
 *
 * ONLY THE BUTTON'S WORD SHIPPED. The slot showed the hatch throughout, so a
 * 300 KB photo on a slow line looked like a press that had done nothing; a
 * refused upload said so in a toast that was gone a moment later; and Publish
 * stayed live, so a version could be minted without the photo being uploaded
 * into it.
 */

/** The word on the button and over the dimmed preview — §2(c). */
export const PHOTO_UPLOADING = "Uploading\u2026"

/**
 * The slot's own sentence when the server sends none — §2(c).
 *
 * Handed to `writeFailure` as its drawn fallback, so a server that DOES word
 * the refusal (an oversize photo, an SVG, a missing grant) is the one quoted
 * — which is §2(c)'s "the server's refusal sentence, or …" in that order.
 */
export const PHOTO_UPLOAD_FAILED = "That photo didn't upload. Try again."

/**
 * Why Publish is refused while a file is in flight — B137 §2(c), re-worded by
 * B167 §2.
 *
 * A VISIBLE LINE, not a `title`. The same reason the list's cap refusal is a
 * toast rather than a tooltip: a keyboard user never reads a `title`, and a
 * pointer user has to hover a dead control to find out why it is dead.
 *
 * IT SAID "photos", AND THE GATE MEANT IT. §2(c) was written about section
 * photos only; B167 §2 widened it to the logo upload as well, which is one
 * gate counted across both mutations — so the sentence had to stop naming one
 * of them. "uploads" covers both without listing either.
 */
export const PUBLISH_WAITS_FOR_UPLOADS = "Wait for uploads to finish."

/* ───────────────── the preview's own note — :121 ───────────────── */

/**
 * What the preview is, under the frame — `pvNote`,
 * `Website Builder.dc.html:233-234`, drawn at `:121`.
 *
 * ===================================================================
 * COMPOSED IN THE CANVAS AND DRAWN NOWHERE, UNTIL B167 §3
 * ===================================================================
 * Both sentences were built in the view-model and `grep pvNote` over the whole
 * canvas returned only the two definitions — there was a blank line under the
 * frame where a note would sit. A drawn sentence with no drawn position is a
 * placement decision, so it went to Design rather than under the frame on my
 * guess. B167 §3 placed it there and left both sentences unchanged.
 *
 * THE DESKTOP ONE EARNS ITS PLACE. It carries a fact nothing else on the pane
 * states — that the preview is the DRAFT, not the live site — which is the
 * misreading most likely to cost an operator a surprise.
 *
 * THE PERCENTAGE IS THE SCALE WE ACTUALLY RENDER AT. The canvas derives it
 * from its container (`Math.min(1, cw / 1280)`); this console renders the
 * desktop preview at a fixed scale, and the sentence must report THAT, or it
 * tells the operator a number the screen does not show.
 */
export function previewNote(
  device: "Desktop" | "Phone",
  scale: number
): string {
  if (device === "Phone") {
    return "Phone preview · 390 px wide. Edits show here as you type."
  }

  return (
    `Desktop preview at ${Math.round(scale * 100)}% · this is the draft. ` +
    "The live site changes only when you publish."
  )
}

/* ---------------- the preview frame's geometry - :231-234 ---------------- */

/* --------------- the template's sample text - B173 ----------------------- */

/**
 * The key B173 puts on every section that ships the template's example prose.
 *
 * It lives INSIDE `data`, which is the ruling's own shape (`data.sample:
 * true`) and matches the canvas's `s.data.sample`. One consequence worth
 * knowing: `data` is frozen whole into a publish snapshot and served to the
 * public page, so the flag rides along to a visitor. Nothing reads it there,
 * and a section carrying it cannot be published while shown, so it can only
 * reach a snapshot on a HIDDEN section.
 */
export const SAMPLE_KEY = "sample"

/** The tag's words - `Website Builder.dc.html:49`. */
export const SAMPLE_TAG = "SAMPLE"

/** Its `title`, which is the only thing that says what the tag means. */
export const SAMPLE_TAG_TITLE = "Example copy — not this school's text"

/**
 * The inspector's notice - `Website Builder.dc.html:60`, verbatim.
 *
 * THE SHORT NAME IS THE SCHOOL'S, not a generic "the school": the canvas
 * interpolates `ins.short`, and the sentence's whole job is to tell the
 * operator that the words on screen belong to a demo university and not to
 * the school they are looking at.
 */
export function sampleNotice(shortName: string): string {
  return (
    `This is sample text, not ${shortName}'s. Replace it with the school's ` +
    "own: headlines, figures, names and dates. The site can't be published " +
    "while a shown section still has sample text."
  )
}

/**
 * Whether a section still carries the template's example prose.
 *
 * A HELPER RATHER THAN THE TEST INLINE, because it is asked in three places -
 * the section list's tag, the inspector's notice, and the preview - and the
 * canvas's own test is `!!(s.data && s.data.sample)`, which is falsy-safe in a
 * way `data.sample === true` is not for a section whose data has not loaded.
 */
export function isSample(data: Record<string, unknown> | undefined): boolean {
  return data?.[SAMPLE_KEY] === true
}

/**
 * The same data with the flag gone - B173's "editing any field or list item in
 * the section clears sample".
 *
 * The server unsets it on arrival too, and that is the half that cannot be
 * raced. This one is what makes the tag and the notice disappear on the press
 * rather than a round-trip later.
 */
export function withoutSample(
  data: Record<string, unknown>
): Record<string, unknown> {
  if (!(SAMPLE_KEY in data)) return data

  const cleared = { ...data }

  delete cleared[SAMPLE_KEY]

  return cleared
}

/** The widest a desktop page lays out at before the frame has to shrink it. */
export const PREVIEW_PAGE_WIDTH = 1280

/** The phone frame's own width - `fw: 390`, and it is never scaled. */
export const PREVIEW_PHONE_WIDTH = 390

export type PreviewFrame = {
  /** `fw` - the width the page LAYS OUT at, before the transform. */
  width: number
  /** The height the frame OCCUPIES on screen, after the transform. */
  height: number
  /** `fs` - the transform's scale. */
  scale: number
  /** `fx` - how far in from the left the frame sits. */
  offsetX: number
  /** `fy` - how far down from the top. */
  offsetY: number
  /** `fr` - the frame's corner radius. */
  radius: string
  /** `pvBg` - what shows around the frame. */
  background: string
}

/**
 * The preview frame, derived exactly as `Website Builder.dc.html:231-234`
 * derives it.
 *
 * ```
 * const H = embed ? 720 : Math.max(560, window.innerHeight - 200),
 *       cw = Math.max(320, S.cw || 900);
 * if (S.dev === "phone") { fw: 390, fh: H - 32, fs: 1,
 *                          fx: Math.round((cw - 390) / 2), fy: 16,
 *                          fr: "22px", pvBg: "var(--panel)" }
 * else { const sc = Math.min(1, cw / 1280);
 *        fw: Math.max(1280, cw), fh: Math.round(H / sc), fs: sc,
 *        fx: 0, fy: 0, fr: "0", pvBg: "#fff" }
 * ```
 *
 * ===================================================================
 * THE SCALE IS MEASURED, AND SHIPPING IT FIXED WAS THE DEFECT
 * ===================================================================
 * What shipped was `PREVIEW_SCALE = { Desktop: 0.42, Phone: 0.9 }` - two
 * literals with no canvas behind them. The canvas has never had a fixed
 * scale: it observes its own container and divides. So the console drew every
 * school's site at 42% inside a column wide enough for 90%, and the note
 * under the frame reported "Desktop preview at 42%" - truthfully, which is
 * why nothing read as broken. The frame was a third of the width it had, with
 * the rest of the column empty beside it.
 *
 * `Math.min(1, ...)` is a CEILING and not a fit: a column wider than 1280
 * shows the page at its own size rather than blown up past it.
 *
 * `Math.max(1280, cw)` is the other half and it is not the same number as the
 * scale's divisor. A column WIDER than 1280 gets a page laid out to the
 * column, so the site fills it instead of leaving a margin; a narrower one
 * still lays out at 1280 and is scaled down whole. Shipping `width: 1200`
 * meant the preview was never the page a visitor sees at any width.
 *
 * ===================================================================
 * THE PHONE FRAME IS UNSCALED
 * ===================================================================
 * `fs: 1`. A phone preview at 390px needs no shrinking in a 340px-rail
 * layout, and the 0.9 that shipped made every phone preview 351px - a width
 * no device has, so the site's own media queries resolved for a screen nobody
 * owns. It is CENTRED instead, which is what `fx` does, and `H - 32` with
 * `fy: 16` is that centring in the other axis.
 *
 * `containerWidth` of 0 is the state before the first measure; the canvas's
 * `S.cw || 900` falls back to the same 900 its initial state carries, so the
 * first paint is a sensible width rather than a collapsed one.
 *
 * THE DESKTOP HEIGHT IS `H`, NOT THE CANVAS'S `fh`. `fh: Math.round(H / sc)`
 * is the height an IFRAME is given so that, once scaled, it paints H tall -
 * the canvas's only way to show another screen. Here the page is a component
 * and the transform is applied to it directly, so the box that holds it is
 * given H and the division would double-count.
 */
export function previewFrame(
  device: "Desktop" | "Phone",
  containerWidth: number,
  viewportHeight: number,
  embedded: boolean
): PreviewFrame {
  const H = embedded ? 720 : Math.max(560, viewportHeight - 200)
  const cw = Math.max(320, containerWidth || 900)

  if (device === "Phone") {
    return {
      width: PREVIEW_PHONE_WIDTH,
      height: H - 32,
      scale: 1,
      offsetX: Math.round((cw - PREVIEW_PHONE_WIDTH) / 2),
      offsetY: 16,
      radius: "22px",
      background: "var(--panel)",
    }
  }

  const scale = Math.min(1, cw / PREVIEW_PAGE_WIDTH)

  return {
    width: Math.max(PREVIEW_PAGE_WIDTH, cw),
    height: H,
    scale,
    offsetX: 0,
    offsetY: 0,
    radius: "0",
    background: "#fff",
  }
}

/* ─────────────────────────── the logo plate — :92-93 ─────────────────────── */

/**
 * The logo's own background, or nothing — `logoBg`,
 * `Website Builder.dc.html:211`.
 *
 * `D.logo ? 'url("' + D.logo + '")' : "none"`, painted on an 86×46 child
 * inside the plate at `center / contain no-repeat` — CONTAIN, so a wide crest
 * and a square one both sit whole on the plate rather than being cropped to
 * its shape.
 */
export function logoPlate(url: string | null): string {
  return url === null ? "none" : `url("${url}") center / contain no-repeat`
}

/**
 * `logoUpL: D.logo ? "Replace" : "Upload logo"` — `:211`.
 *
 * "Upload logo" AND NOT "Upload". The pane has a second upload control on it
 * — the inspector's photo field, whose own drawn verb IS the bare "Upload"
 * (`:192`) — so the short word on this one said nothing about which of the
 * two was about to happen.
 */
export function logoVerb(url: string | null): string {
  return url === null ? "Upload logo" : "Replace"
}

/* ─────────────────────── what a press says back — `say()`, :154 ───────────── */

/**
 * WHAT THE CANVAS SAYS WHEN A PRESS SUCCEEDS.
 *
 * `act(fn, msg)` (`:162`) writes the change and then says `msg`. Six presses
 * pass one and the rest pass nothing — a field edit, a section reorder and a
 * list reorder are all silent, because the change is visible where it
 * happened and a sentence about it would be noise.
 *
 * NONE OF THE SIX SAID ANYTHING. Every one of these presses wrote and
 * answered with silence, so switching a section off, applying a theme and
 * replacing the logo were all indistinguishable from a press that missed.
 *
 * THEY GO THROUGH SONNER, which is already this pane's voice:
 * `use-site-mutations.ts` carries every refusal through it, and the
 * Registration Form Builder's own B144 §A5 voice is sonner too. The canvas
 * draws a bespoke bottom-centre toast (`:138`); lifting that chrome here
 * would put a second toast treatment on a console that has one, which is a
 * question for Design about the estate rather than something to settle in
 * this pane.
 */

/**
 * A section switched off or on — `T.label + (s.on ? " hidden" : " shown")`,
 * `Website Builder.dc.html:185`.
 *
 * `s.on` IS THE STATE BEFORE THE PRESS, so a section that was on says
 * "hidden". Reading it as the state after would invert all of it, and the
 * sentence would still be a grammatical sentence about a real section —
 * which is why the argument is named `wasVisible` and not `visible`.
 */
export function visibilitySaid(label: string, wasVisible: boolean): string {
  return `${label}${wasVisible ? " hidden" : " shown"}`
}

/** A palette chosen — `t.name + " theme applied"`, `:211`. */
export function themeApplied(name: string): string {
  return `${name} theme applied`
}

/** `:212` and `:213`, which are flat strings and not a composed pair. */
export const LOGO_UPDATED = "Logo updated"
export const LOGO_REMOVED = "Logo removed"

/* ──────────────── copying a version back to the draft — :223 ──────────────── */

/**
 * THE CONFIRM THIS PRESS OPENS, in the pane's one dialog chrome.
 *
 * What shipped was an INLINE confirm inside the version's own row: a
 * `var(--warn)` sentence, "This replaces the draft.", beside a Confirm and a
 * Cancel. The canvas hands this press the same `cf` dialog the remove confirm
 * and the publish confirm use (`:125-135`), so three destructive presses on
 * one screen ask the same way. The inline sentence is drawn nowhere.
 */
export function copyToDraftTitle(version: number): string {
  return `Copy v${version} to the draft?`
}

/**
 * `"The draft is replaced with v" + v.v + ". The live site doesn't change
 * until you publish."`
 *
 * TWO SENTENCES, and the second is the one that matters: the press sounds
 * like a rollback and is not one. It replaces the DRAFT, and the public site
 * keeps serving whatever is live until someone publishes — which the inline
 * sentence it replaces never said.
 */
export function copyToDraftBody(version: number): string {
  return `The draft is replaced with v${version}. The live site doesn't change until you publish.`
}

/** `ok: "Copy to draft"` (:223) — the verb, not a bare "Confirm". */
export const COPY_TO_DRAFT_VERB = "Copy to draft"

/** `"v" + v.v + " copied to the draft"` — `:223`. */
export function copiedToDraft(version: number): string {
  return `v${version} copied to the draft`
}

/**
 * A publish that went through — `"v" + v + " is live on " + host`, `:228`.
 *
 * IT NAMES THE ADDRESS, like the dialog body that offered it. The press
 * answered with nothing at all, so the one fact an operator wants after
 * publishing — where the site now is — was only readable by going back to
 * Settings.
 */
export function publishedSaid(version: number, host: string | null): string {
  return `v${version} is live on ${host ?? "its address"}`
}

/* ───────────────────────── the publish dialog — :227 ──────────────────────── */

/**
 * The address the site goes live on — `host`, `Website Builder.dc.html:163`.
 *
 * `D.domain.custom && D.domain.status === "live" ? D.domain.custom : fb`. The
 * custom domain ONLY once it is connected; a pending one is not where the site
 * will be, so the sentence names the fallback instead and stays true.
 */
export function liveHost(
  instantHost: string | null,
  customHost: string | null,
  customStatus: string | null
): string | null {
  return customHost !== null && customStatus === "CONNECTED"
    ? customHost
    : instantHost
}

/**
 * The dialog's title — `cf.t`, `Website Builder.dc.html:227`.
 *
 * `blk.length ? "Fix " + blk.length + " thing" + (blk.length === 1 ? "" : "s")
 * + " before publishing" : "Publish v" + ((L ? L.v : 0) + 1) + "?"`
 *
 * TWO DIALOGS IN ONE, and the shipped title was neither: it read "Publish this
 * website" whether or not the thing could be published. A title that names the
 * count tells an operator what the dialog is FOR before they read a list.
 */
export function publishTitle(
  blockerCount: number,
  liveVersion: number | null
): string {
  if (blockerCount > 0) {
    return `Fix ${blockerCount} thing${blockerCount === 1 ? "" : "s"} before publishing`
  }

  return `Publish v${(liveVersion ?? 0) + 1}?`
}

/**
 * The dialog's body — `cf.b`, `Website Builder.dc.html:227`.
 *
 * `blk.length ? "The site can't go live until these are done." : "It goes live
 * on " + host + " straight away." + (ck.length ? " A few notes:" : "")`
 *
 * The clear path names the ADDRESS and says "straight away", which is the fact
 * an operator is deciding on. What shipped said "This will make the site live
 * for the first time." / "This replaces version N as the live site." — true,
 * and about the version rather than about where it lands.
 *
 * "A few notes:" is appended only when there is something under it, so the
 * colon never dangles over an empty list.
 */
export function publishBody(
  blockerCount: number,
  noteCount: number,
  host: string | null
): string {
  if (blockerCount > 0) {
    return "The site can't go live until these are done."
  }

  const where = host ?? "its address"

  return `It goes live on ${where} straight away.${noteCount > 0 ? " A few notes:" : ""}`
}

/**
 * A checklist item's marker — `cf.items`, `Website Builder.dc.html:227`.
 *
 * `m: x.lvl === "block" ? "✕" : "!"` with `c` the matching tone. ONE list with
 * a marker per row, not the two headed sections that shipped: "MUST BE FIXED
 * FIRST" and "WORTH KNOWING" are both authored, and neither is drawn.
 */
export function checklistMarker(level: string): { mark: string; tone: string } {
  return level === "block"
    ? { mark: "✕", tone: "var(--neg)" }
    : { mark: "!", tone: "var(--warn)" }
}

/**
 * Whether the dialog offers its verb at all — `cf.okOn`, `:227`.
 *
 * `okOn: !blk.length`. ABSENT, not disabled: the canvas renders the button
 * behind an `sc-if`, so a blocked dialog has Cancel and nothing else. The
 * shipped one rendered it disabled with a `title` tooltip, which a keyboard
 * user never reads and which offers a press that cannot succeed.
 */
export function publishOffered(blockerCount: number): boolean {
  return blockerCount === 0
}

/* ─────────────────────── the repeating list inside a section ───────────── */

/**
 * The count beside a list's label — `listN`, `Website Builder.dc.html:200`.
 *
 * `arr.length + " of " + LL.max`. It is the cap stated BEFORE the press, so
 * the refusal below is a confirmation rather than a surprise.
 */
export function listCount(rows: number, max: number): string {
  return `${rows} of ${max}`
}

/**
 * The add control's tone — `addC`, `:200`.
 *
 * `arr.length < LL.max ? "var(--accent)" : "var(--txt4)"`. TINTED, NOT
 * DISABLED. The control stays pressable at the cap and answers with
 * `listCapRefusal()`; what shipped disabled the button and hung the sentence
 * in a `title` tooltip, which a keyboard user never reads at all.
 */
export function addTone(rows: number, max: number): string {
  return rows < max ? "var(--accent)" : "var(--txt4)"
}

/**
 * The remove glyph's tone — `rmC`, `:202`.
 *
 * `arr.length > LL.min ? "var(--neg)" : "var(--line-strong)"`. Tinted on the
 * same rule as the add control, and pressable at the floor for the same
 * reason.
 */
export function removeTone(rows: number, min: number): string {
  return rows > min ? "var(--neg)" : "var(--line-strong)"
}

/**
 * The cap refusal — `:201`.
 *
 * `LL.label + ": up to " + LL.max + "."` — the LIST's own label, so an
 * operator at the hero reads "News rail: up to 4." rather than the section's
 * name.
 */
export function listCapRefusal(listLabel: string, max: number): string {
  return `${listLabel}: up to ${max}.`
}

/**
 * The floor refusal — `:206`.
 *
 * `T.label + " needs at least " + LL.min + "."` — and `T` is the SECTION, not
 * the list. The two refusals name different things on purpose: a cap is a
 * property of the list being added to, while a floor is a property of the
 * section that would stop rendering. "Hero & news needs at least 1."
 *
 * The shipped sentence used the list's label for both, so the floor read
 * "News rail needs at least 1." — true of nothing the server checks, because
 * `SitePublishChecklist` blocks on the SECTION.
 */
export function listFloorRefusal(sectionLabel: string, min: number): string {
  return `${sectionLabel} needs at least ${min}.`
}

/**
 * A row's collapsed title — `items[].title`, `:202`.
 *
 * `String(it[LL.fields[0][0]] || "Untitled").slice(0, 60)`. THE ROW IS NAMED
 * BY ITS OWN FIRST FIELD, which is what makes a collapsed list readable; the
 * shipped rows were numbered `1`, `2`, `3` with every field open beneath
 * them, so a seven-item menu was a wall of inputs.
 */
export function listRowTitle(first: unknown): string {
  return String(first || "Untitled").slice(0, 60)
}

/**
 * The same row, named inside the remove confirm — `cf.t`, `:206`.
 *
 * `"Remove “" + String(it[LL.fields[0][0]] || "this item").slice(0, 50) + "”?"`
 *
 * A DIFFERENT FALLBACK AND A DIFFERENT LENGTH from `listRowTitle()`, and both
 * are reproduced rather than normalised: "Remove “Untitled”?" would name a
 * placeholder as though it were the operator's own words, where "Remove this
 * item?" reads as the question it is.
 */
export function removeItemConfirm(first: unknown): string {
  return `Remove “${String(first || "this item").slice(0, 50)}”?`
}

/** The confirm's body — `cf.b`, `:206`. */
export const REMOVE_ITEM_BODY =
  "It comes off the draft. The live site keeps it until you publish."

/** Its verb — `cf.ok`, `:206`. The ground is `cf.okBg`, `var(--neg)`. */
export const REMOVE_ITEM_VERB = "Remove"

/**
 * A new row's starting values — `add`, `:201`.
 *
 * ```js
 * LL.fields.forEach(f => n[f[0]] = f[2] === "img" ? null
 *   : f[2] === "icon" ? Q.ICONS[0]
 *   : f[0] === "lv" ? "1" : "New")
 * ```
 *
 * NOT AN EMPTY OBJECT, which is what shipped. An empty row has no title to
 * collapse under and no icon to render, so the canvas seeds every field: a
 * photo stays absent, an icon takes the first of the registry, the quick-links
 * `lv` column takes the tab it belongs to, and everything else says "New" —
 * a word the operator overtypes rather than a blank they must find.
 */
export function seedListRow(
  fields: ReadonlyArray<{ key: string; kind: string }>,
  icons: ReadonlyArray<string>
): Record<string, unknown> {
  const row: Record<string, unknown> = {}

  for (const field of fields) {
    row[field.key] =
      field.kind === "img"
        ? null
        : field.kind === "icon"
          ? (icons[0] ?? null)
          : field.key === "lv"
            ? "1"
            : "New"
  }

  return row
}

/* ───────────────────────────── a field's two editors ───────────────────── */

/**
 * A photo field's thumbnail ground — `thumb()`, `Website Builder.dc.html:168`.
 *
 * ```js
 * v => v ? 'url("' + v + '") center / cover no-repeat'
 *        : "repeating-linear-gradient(135deg, rgba(20,28,45,.06) 0 8px, "
 *          + "rgba(20,28,45,0) 8px 16px), var(--panel)"
 * ```
 *
 * THE EMPTY STATE IS A HATCH, not a word. What shipped printed the stored
 * value as text — so a hero's background photo read as
 * `https://api.qhub…/storage/site-photos/9/f3a1….jpg` beside a "Choose"
 * button, and an operator could not tell from the console which photo was on
 * their own front page.
 *
 * The field holds a RENDERABLE URL (`SitePhoto::url()`, chosen in
 * `pickPhoto`), so the thumbnail needs nothing the inspector does not have.
 */
export function photoThumb(value: unknown): string {
  return value
    ? `url("${String(value)}") center / cover no-repeat`
    : "repeating-linear-gradient(135deg, rgba(20,28,45,.06) 0 8px, rgba(20,28,45,0) 8px 16px), var(--panel)"
}

/**
 * The upload control's verb — `upL`, `:192`.
 *
 * `val ? "Replace" : "Upload"`. The shipped control said "Choose" in both
 * states, which on a field that already holds a photo is the one word that
 * does not say what the press will do to it.
 */
export function photoVerb(value: unknown): string {
  return value ? "Replace" : "Upload"
}

/**
 * Whether the field offers to clear itself — `rmOn`, `:192`.
 *
 * `k === "img" && !!val`. ABSENT on an empty field rather than disabled, and
 * absent entirely before this: once a photo was chosen there was no way back
 * to the placeholder without replacing it with another photo.
 */
export function photoRemovable(kind: string, value: unknown): boolean {
  return kind === "img" && !!value
}

/**
 * An icon cell's edge and ground — `icons[]`, `:193`.
 *
 * `brd: n === val ? "var(--accent)" : "transparent"` and
 * `bg: n === val ? "var(--accent-soft)" : "var(--card)"`.
 *
 * A TRANSPARENT EDGE, not a missing one: every cell reserves the same 1.5px,
 * so selecting one does not move the grid.
 */
export function iconCellTone(
  icon: string,
  selected: unknown
): { edge: string; ground: string } {
  return icon === selected
    ? { edge: "var(--accent)", ground: "var(--accent-soft)" }
    : { edge: "transparent", ground: "var(--card)" }
}

/**
 * Where an icon's artwork lives — `assets/site-icons/{n}.svg`, `:66`.
 *
 * The canvas path is relative to the canvas; all 23 of `ICONS` are already
 * served from the console's own `public/site-icons/`, verified name by name
 * against that list, so the picker is a lift and not an asset import.
 *
 * It is a MASK over `var(--txt2)`, not an `<img>`: the artwork is monochrome
 * line work and has to take the console's text tone in both themes.
 */
export function iconAsset(icon: string): string {
  return `url(/site-icons/${icon}.svg) center / contain no-repeat`
}
