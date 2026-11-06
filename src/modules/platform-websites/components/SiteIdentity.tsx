"use client"

import type { Site } from "@/modules/platform-websites/types"
import { themeById } from "@/modules/platform-websites/types"

/**
 * The drawn mono stack.
 *
 * THIS FILE ASKED FOR A VARIABLE THAT DOES NOT EXIST. It read
 * `var(--mono, ui-monospace)`, and nothing in this app defines `--mono` —
 * `app/layout.tsx` publishes the Next font as `--font-mono`. So every mono
 * run here fell through to `ui-monospace`, which is the system face and not
 * the one the canvas draws.
 *
 * The stack below is the one the platform sign-in card, the enrolment walk
 * and the session dialog already spell. The same mistake sits in three other
 * files outside this module and is raised separately.
 */
const MONO = "var(--font-mono), 'Geist Mono', monospace"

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

  /*
   * `Website Builder.dc.html:31` — THE PILL'S OWN TREATMENT, and five of its
   * six values had drifted:
   *
   *   drawn   `font-family:'Geist Mono'; font-size:9.5px;
   *            letter-spacing:.07em; padding:4px 10px; border-radius:999px`
   *   shipped  no mono, 11px, weight 700, .04em, padding 4/9, plus a 1px
   *            border the drawing does not have.
   *
   * THE BORDER IS THE ONE THAT MATTERED. The drawn pill is a tinted ground
   * with no edge; an edge on a 999px capsule beside a card that also has one
   * reads as a control — something to press — rather than as a state. The
   * weight went with it: at 9.5px in a mono face, 700 fills the glyphs in
   * and the tracking stops doing its job.
   *
   * `brd` is kept on `colour` rather than deleted: the Fee collection
   * header's own pill (`CollectionIdentity`) is drawn WITH an edge, and the
   * three tones are shared with it.
   */
  return (
    <span
      style={{
        fontFamily: MONO,
        fontSize: 9.5,
        letterSpacing: "0.07em",
        padding: "4px 10px",
        borderRadius: 999,
        color: colour.fg,
        background: colour.bg,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </span>
  )
}

/**
 * The template and the theme, as the header card names them — THE DRAWER'S
 * headline, per B167 §1.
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
 * The school's name — `Website Builder.dc.html:30`, THE BUILDER'S headline.
 *
 * ===================================================================
 * TWO HEADLINES, ONE PILL — B167 §1(b)
 * ===================================================================
 * The question this answers was whether to make the headline the same in both
 * surfaces. It is not: the institution drawer's header already names the
 * school a few pixels above its Website signpost, so the name there would be
 * the same fact twice on one pane, while in the builder — which opens full
 * screen, with no drawer around it — the name is the point.
 *
 * So the headline is the SURFACE's and the pill is SHARED. The pill is the one
 * that had to stay shared: two copies of a status pill is two answers to "is
 * this school's site live", and the one in the pane an operator glances at
 * would be the one to go stale. A headline cannot go stale that way, because
 * each surface composes it from the same `site` in the same render.
 *
 * `SiteIdentity` therefore takes its headline as a prop rather than choosing
 * by a surface flag. A flag would put the decision inside this file, where
 * neither caller can see which branch it is getting.
 */
export function schoolHeadline(site: Site): string {
  return site.schoolName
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

/**
 * The headline, the address and the pill, in B114's order.
 *
 * `headline` is the caller's — see `schoolHeadline` above for why.
 */
export function SiteIdentity({
  site,
  headline,
}: {
  site: Site
  headline: string
}) {
  return (
    <>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{headline}</div>
        <div
          style={{
            fontFamily: MONO,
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
