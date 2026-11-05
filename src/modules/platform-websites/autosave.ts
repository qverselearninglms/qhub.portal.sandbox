/**
 * WHEN THE WEBSITE BUILDER WRITES, and whether it needs to.
 *
 * ===================================================================
 * THE CANVAS HAS NO SAVE BUTTON
 * ===================================================================
 * `Website Builder.dc.html` gives every field's `onChange` a direct call to
 * `act()` (`:162`), which applies the change to the store and re-renders from
 * it. There is no Save control anywhere in the drawing, and no saved line
 * beside one: `savedLine` in the header (`:32`) is the whole of the feedback.
 *
 * What the console shipped instead was a "Save section" button, a "Save
 * settings" button, and a second saved line beside the first — so an operator
 * could fill in a hero, switch to Theme, and lose it.
 *
 * ===================================================================
 * ON BLUR, NOT ON EVERY KEYSTROKE
 * ===================================================================
 * The canvas writes to `localStorage`, where per-keystroke costs nothing. A
 * PUT per keystroke is not free: it would store every half-typed value, and
 * each one answers with the whole site, so the preview beside the inspector
 * would redraw on every letter.
 *
 * The Registration Form Builder settled this already and this module follows
 * it rather than inventing a second rule — a text field commits when it is
 * LEFT, guarded on being dirty, with no debounce interval to choose and no
 * in-flight state on the control (`FieldInspector.tsx:263-277`, and
 * `isPending` appears in none of that builder's four panes). A press that is
 * not typing — an icon, a photo, an add, a remove, a reorder — commits on the
 * press itself, because there is nothing half-finished about one.
 */

/**
 * Whether a text field holds something other than what the server holds.
 *
 * COMPARED AS TEXT, not by identity. A stored value arrives as whatever JSON
 * held — `null` for a field never filled in, a number for a row's `lv` —
 * while a control always hands back a string. So `null` and `""` are one
 * state here, and `1` and `"1"` are too.
 *
 * Without that, the first blur on an untouched field would write `""` over a
 * `null`, and then every blur after it would write again, because the answer
 * would come back as the `null` the control is not holding.
 */
export function textDirty(next: unknown, stored: unknown): boolean {
  return String(next ?? "") !== String(stored ?? "")
}

/**
 * A contact detail as the settings PUT sends it.
 *
 * `updateSettings` validates `nullable|string` and fills the column with what
 * it is given, so an emptied field has to arrive as `null` rather than `""`:
 * the column means "no phone number" with one and "a phone number that is
 * blank" with the other, and the published page reads the column.
 *
 * It trims, because the shipped write trimmed and the stored value is what
 * the guard compares against — an untrimmed `"abc "` would be dirty for ever
 * against the `"abc"` it just stored.
 */
export function trimmedOrNull(value: string): string | null {
  return value.trim() === "" ? null : value.trim()
}

/**
 * A social link as the server will HOLD it after the write.
 *
 * `updateSettings` filters the record it is handed on `trim($url) !== ''`
 * (`TenantSiteService.php:535`), so a link of spaces is stored as ABSENT. The
 * dirty guard has to compare against that rather than against what was typed,
 * or a field holding one space is dirty for ever: every blur sends it, the
 * server drops it, and the answer comes back without the key.
 *
 * NOTE THE ASYMMETRY WITH `trimmedOrNull`. The server stores a social link
 * UNTRIMMED — `array_filter` tests `trim()` but keeps the value — so `" x "`
 * stays `" x "`. This mirrors what the server does rather than tidying it.
 */
export function socialStored(value: string): string {
  return value.trim() === "" ? "" : value
}
