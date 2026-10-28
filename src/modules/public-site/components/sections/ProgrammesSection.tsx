"use client"

import { useState } from "react"

import { NO_PROGRAMMES, programmeCount } from "../../drawn"
import { siteTones, type SiteTheme } from "../../theme"
import type { ProgrammesData } from "../../types"
import { SiteHeading } from "../SiteHeading"
import { siteIconMask } from "../site-icon"
import { sitePhotoBand } from "../site-photo"
import { BAND_LITE, INK, INK_FAINT } from "../site-ink"

/**
 * `progs` — canvas:127-136.
 *
 * A centred heading, three level tabs, and a grid of programme cards filtered
 * to the open tab. Unlike the four carousel sections this one pages by TAB and
 * not by arrows: every programme in the open level is drawn at once.
 *
 * ===================================================================
 * WHY THIS IS A CLIENT COMPONENT
 * ===================================================================
 * The tabs are the only control on this section, they are drawn with
 * `onClick` (canvas:130), and what they change is which cards the grid holds
 * (canvas:214's `d.items.filter(x => String(x.lv) === t)`) — so the state and
 * the markup it selects are the same subtree. `"1"` is the open tab on
 * arrival, as canvas:176 declares. The section is still server-RENDERED: the
 * first level's cards are in the HTML, and hydration attaches three handlers
 * to tabs that are already drawn.
 *
 * ===================================================================
 * `lv` IS COMPARED AS A STRING, WITH NO DEFAULT
 * ===================================================================
 * `website.js:24` makes the level a free TEXT field — `["lv", "Tab (1, 2 or
 * 3)", "text"]` — so what arrives is whatever was typed, and canvas:214
 * compares `String(x.lv) === k`. That is reproduced exactly, including its
 * consequence: a programme whose `lv` is empty, null or "4" belongs to NO tab
 * and is counted in none. Defaulting an unset `lv` to tab 1 would move a
 * school's programmes between levels, which is a content decision this
 * renderer has no standing to make.
 *
 * ===================================================================
 * THE TABS ARE REAL BUTTONS, AND THE CARDS ARE NOT LINKS
 * ===================================================================
 * The tabs carry `onClick` and so must be `<button>`s — the repo's
 * clickable-elements sweep holds clickable `div`s to a named list, and a tab
 * strip a keyboard cannot reach would hide two thirds of a school's
 * programmes. The UA button's own border, padding and font are undone so the
 * 240×76 box draws as the canvas's `div` did.
 *
 * The CARDS are the opposite case: canvas:132 draws each `<a href="#">`, and a
 * programme carries `name`, `lv`, `icon` and `img` (`website.js:24`) with no
 * url and no per-programme page in this product to point at. So a card is a
 * `<div>` that draws exactly what the anchor drew, and "where a programme card
 * goes" is reported as a design gap. `text-decoration:none` is not ported —
 * it existed only to cancel the canvas's own `a:hover { text-decoration:
 * underline }` (canvas:19).
 *
 * ===================================================================
 * THE EMPTY STATE IS PER TAB
 * ===================================================================
 * "No programmes in this group yet." (canvas:134) is drawn when the OPEN
 * tab's filtered list is empty — `b.emptyOn = !b.items.length` (canvas:214) —
 * not when the section has none at all, a case the publish checklist blocks
 * before a site can go live.
 */
export function ProgrammesSection({
  data,
  theme,
}: {
  data: ProgrammesData
  theme: SiteTheme
}) {
  /** canvas:176 — `state = { tab: "1", … }`. */
  const [tab, setTab] = useState("1")

  const items = data.items ?? []
  const tones = siteTones(theme)

  /** canvas:214's three, in order, each keyed to its own label field. */
  const tabs = [
    { key: "1", label: data.lv1 },
    { key: "2", label: data.lv2 },
    { key: "3", label: data.lv3 },
  ].filter((entry) => Boolean(entry.label))

  const shown = items.filter((item) => String(item.lv) === tab)

  return (
    <div style={{ background: "#fff" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "80px 24px" }}>
        <div style={{ textAlign: "center" }}>
          <SiteHeading
            kicker={data.kicker}
            title={data.title}
            accent={theme.accent}
            titleGap={6}
          />
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: 14,
            marginTop: 28,
            flexWrap: "wrap",
          }}
        >
          {tabs.map((entry) => {
            const open = entry.key === tab
            const ink = open ? "#fff" : INK

            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => setTab(entry.key)}
                style={{
                  position: "relative",
                  width: 240,
                  height: 76,
                  borderRadius: 6,
                  overflow: "hidden",
                  background: open
                    ? theme.deep
                    : `repeating-linear-gradient(135deg, rgba(20,28,45,.05) 0 14px, rgba(20,28,45,0) 14px 28px), ${BAND_LITE}`,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: open ? "0 10px 24px rgba(20,28,45,.22)" : "none",
                  /* Undoing the UA button; see `SiteCarouselButtons`. */
                  border: "none",
                  padding: 0,
                  fontFamily: "inherit",
                  boxSizing: "border-box",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: open ? "transparent" : "rgba(255,255,255,.35)",
                  }}
                />
                <span
                  style={{
                    position: "relative",
                    fontSize: 14,
                    fontWeight: 800,
                    letterSpacing: ".04em",
                    textTransform: "uppercase",
                    color: ink,
                  }}
                >
                  {entry.label}
                </span>
                <span
                  style={{
                    position: "relative",
                    fontSize: 11,
                    color: ink,
                    opacity: 0.85,
                  }}
                >
                  (
                  {programmeCount(
                    items.filter((item) => String(item.lv) === entry.key).length
                  )}
                  )
                </span>
              </button>
            )
          })}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: 22,
            marginTop: 34,
          }}
        >
          {shown.map((item, index) => (
            <div
              key={index}
              style={{
                position: "relative",
                height: 180,
                borderRadius: 4,
                overflow: "hidden",
                borderBottom: `5px solid ${theme.accent}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
                color: "#fff",
                boxShadow: "0 8px 22px rgba(20,28,45,.14)",
                ...sitePhotoBand(item.imgUrl, tones[index % 4]),
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(16,22,36,.52)",
                }}
              />
              <span
                style={{
                  position: "relative",
                  width: 42,
                  height: 42,
                  borderRadius: 99,
                  background: theme.accent,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {item.icon ? (
                  <span style={siteIconMask(item.icon, "#fff", 22)} />
                ) : null}
              </span>
              {item.name ? (
                <span
                  style={{
                    position: "relative",
                    fontSize: 13.5,
                    fontWeight: 800,
                    letterSpacing: ".04em",
                    textTransform: "uppercase",
                    textAlign: "center",
                    padding: "0 14px",
                    lineHeight: 1.35,
                  }}
                >
                  {item.name}
                </span>
              ) : null}
            </div>
          ))}
        </div>

        {shown.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              fontSize: 14,
              color: INK_FAINT,
              padding: "30px 0",
            }}
          >
            {NO_PROGRAMMES}
          </div>
        ) : null}
      </div>
    </div>
  )
}
