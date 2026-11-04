"use client"

/**
 * A drawer pane's title, purpose line and full-screen link — B132 §3.
 *
 * §3 rules the pattern for every pane of this kind in as many words: "both now
 * follow the Settlements / Academic calendar signpost: title, one-line
 * purpose, 'Open full screen ↗', then the embedded screen." The MI canvas
 * draws it four times — `dTabStream` (3410), `dTabCollect` (3420),
 * `dTabSettle` (3452) and `dTabContract` (3468) — identically each time, down
 * to the baseline alignment and the 10px gap.
 *
 * ONE COMPONENT BECAUSE IT IS ONE DRAWING. Three of the four panes shipped
 * without any header at all while the fourth built its own inline, so the one
 * drawn row existed in one place and was missing from three. A shared
 * component means a correction to the row reaches every pane, and it is why
 * this file holds no copy: each pane's words come from its own signpost
 * module, which is where §3 puts them.
 *
 * THE LINK IS OPTIONAL, AND THAT IS NOT A STYLISTIC CHOICE. "Open full screen
 * ↗" implies a working route, which is exactly the class of claim a handoff is
 * supposed to be checked for. `/platform/settlements` exists; there is no
 * standalone streaming or fees-contract page, so those two panes draw the
 * title and the purpose and no link. A CTA to a 404 is worse than an absent
 * one, and §3's own note — "'Open full screen ↗' shows only inside the drawer
 * (B94 §12)" — already treats the link as conditional on where it sits.
 */
export function DrawerPaneHeader({
  title,
  purpose,
  href,
  openLabel,
}: {
  title: string
  purpose: string
  /** The console route, when one exists. No link is drawn without it. */
  href?: string
  openLabel?: string
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: 10,
        flexWrap: "wrap",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>

      <div style={{ fontSize: 12, color: "var(--txt3)" }}>{purpose}</div>

      {href !== undefined && openLabel !== undefined && (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          style={{ marginLeft: "auto", fontSize: 12, whiteSpace: "nowrap" }}
        >
          {openLabel}
        </a>
      )}
    </div>
  )
}
