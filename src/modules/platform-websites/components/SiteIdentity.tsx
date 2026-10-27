"use client"

import type { Site } from "@/modules/platform-websites/types"
import { themeById } from "@/modules/platform-websites/types"

/**
 * WHAT A SCHOOL'S SITE IS, AND WHETHER IT IS LIVE — the left of B114's header
 * card, and the whole of what the drawer's signpost pane shows.
 *
 * ===================================================================
 * SHARED BECAUSE IT IS ONE STATEMENT MADE IN TWO PLACES
 * ===================================================================
 * The builder draws it at the top of its own header (B114), and the
 * institution drawer's Website pane draws it as the thing its "Open full
 * screen ↗" link leads to (B132 §3). Two copies of a status pill is two
 * answers to "is this school's site live", and the one in the pane an operator
 * glances at would be the one to go stale.
 *
 * The builder keeps its own controls — the device toggle, the saved line, the
 * live link and Publish — because those act on a draft this component does not
 * own.
 */

/** B114's three pill states, in its own words. */
export function pillCopy(site: Site): {
  text: string
  tone: "idle" | "warn" | "good"
} {
  if (site.status === "LIVE") {
    return { text: `V${site.liveVersion} LIVE`, tone: "good" }
  }

  if (site.status === "LIVE_WITH_UNPUBLISHED_CHANGES") {
    return {
      text: `V${site.liveVersion} LIVE · CHANGES UNPUBLISHED`,
      tone: "warn",
    }
  }

  return { text: "DRAFT · NOT LIVE", tone: "idle" }
}

export function StatusPill({ site }: { site: Site }) {
  const { text, tone } = pillCopy(site)

  const colour =
    tone === "good"
      ? { fg: "var(--accent)", bg: "var(--good-bg)", brd: "var(--accent-brd)" }
      : tone === "warn"
        ? { fg: "var(--warn)", bg: "var(--warn-bg)", brd: "var(--warn)" }
        : { fg: "var(--txt3)", bg: "var(--panel)", brd: "var(--line-strong)" }

  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.04em",
        padding: "4px 9px",
        borderRadius: 999,
        color: colour.fg,
        background: colour.bg,
        border: `1px solid ${colour.brd}`,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </span>
  )
}

/**
 * The template and the theme, as the header card names them.
 *
 * `campus` is title-cased to "Campus" and anything else is passed through:
 * one template exists, and a second one arriving should read as whatever the
 * server calls it rather than as a key this file failed to recognise.
 */
export function siteHeadline(site: Site): string {
  const template = site.template === "campus" ? "Campus" : site.template

  return `${template} · ${themeById(site.theme).name} theme`
}

/**
 * The school's address, or the sentence for a school that has none.
 *
 * The INSTANT host, which is the one the site answers on. A custom domain is
 * the Infrastructure tab's subject — it has the state machine, the CNAME to
 * hand the school's IT and the elapsed-days line that go with it — and naming
 * it here would be a second, stateless report of a thing that is mostly state.
 */
export function siteAddress(site: Site): string {
  return site.domain.instant.host ?? "No address yet"
}

/** The headline, the address and the pill, in B114's order. */
export function SiteIdentity({ site }: { site: Site }) {
  return (
    <>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          {siteHeadline(site)}
        </div>
        <div
          style={{
            fontFamily: "var(--mono, ui-monospace), monospace",
            fontSize: 11.5,
            color: "var(--txt3)",
            marginTop: 2,
          }}
        >
          {siteAddress(site)}
        </div>
      </div>

      <StatusPill site={site} />
    </>
  )
}
