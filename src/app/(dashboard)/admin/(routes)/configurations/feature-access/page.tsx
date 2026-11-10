import { redirect } from "next/navigation"

/**
 * Retired. B177 §3.
 *
 * "`(dashboard)/admin/(routes)/configurations/feature-access` redirects to
 * the portal shell's Settings → Feature access. One screen. No treatment is
 * applied to the legacy page. The nav entry that reaches it is removed in the
 * same change."
 *
 * WHAT WAS HERE, and why it had to go rather than be fixed: 249 lines drawing
 * a bare `<Checkbox>` for every registry row, reading none of the five marks.
 * So it offered a live control for `hostel_management` (retired),
 * `installments` (pending surfaces) and, once B176 landed, `messaging` (a paid
 * add-on) — three switches the server refuses. That is the dead control
 * product rule 1 forbids, and it predated this slice: the first two have been
 * refused since B82.
 *
 * B176 §3 drew the treatment that fixes it — label, mono tag, one-line note
 * and a plain On/Off where the switch would be — in the PORTAL shell's
 * Settings view. Applying it twice, in two apps with two layout
 * vocabularies, would have been two screens telling one school the same
 * thing in two voices. §3 of B177 settles it the other way: one screen.
 *
 * A SERVER REDIRECT, not a client one, so the browser never renders a frame
 * of the old screen and `next/navigation`'s redirect throws before any of
 * this component's body runs. The file stays as the route's own marker rather
 * than being deleted, because a deleted route 404s and this one has been in
 * an institution's bookmarks and its nav for months.
 *
 * ONE THING THE RULING ASKS FOR THAT THIS CANNOT DELIVER: landing on the
 * Settings VIEW. The target is `/portal`, not `/portal?view=settings`,
 * because the portal shell holds `view` in local state initialised to
 * "overview" and keeps no session across a load — the one `?view=` it reads
 * (`forgot`) is a signed-OUT card, consumed and stripped on mount. So a deep
 * link to a signed-in view would need the sign-in landing reworked, which is
 * its own slice and not this one. An admin following this redirect lands in
 * the portal and opens Settings themselves. Reported rather than silently
 * approximated.
 */
export default function RetiredFeatureAccessPage() {
  redirect("/portal")
}
