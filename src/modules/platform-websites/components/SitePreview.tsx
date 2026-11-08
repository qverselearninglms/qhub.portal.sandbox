"use client"

import { useEffect, useRef, useState } from "react"

import { todayWat } from "@/lib/datetime"

import { type PreviewFrame, previewFrame } from "../drawn"
import { type Site, type SiteSection, themeById } from "../types"

/**
 * The draft as a visitor would see it — lifted from `University Site.dc.html`.
 *
 * ===================================================================
 * EVERY MEASUREMENT HERE IS THE CANVAS'S
 * ===================================================================
 * Padding, type scale, weights, `clamp()` ranges, grid minima, aspect ratios,
 * shadow values, the hero's gradient stops, the announcement card's
 * `clip-path` and its skewed white bar, the programme tile's 5px accent
 * bottom-border — all transcribed from that file. Nothing in this component is
 * a visual decision, which is the only basis on which the project disciplines
 * allow it to exist at all.
 *
 * WHY A RENDERER AND NOT AN IFRAME. The canvas previews the site by embedding
 * the published page. There is no draft-preview endpoint — the one public read
 * serves the LIVE version only — so an embed could not show the thing an
 * operator is editing. That is a mechanism substitution, and it is the same
 * one the registration form's preview had to make for the same reason.
 *
 * SELECTION IS THE CANVAS'S OWN MECHANISM, not an addition: every block is
 * wrapped in `<div data-sec="{{ b.id }}" style="outline:{{ b.ol }};
 * outline-offset:-3px">`, so outlining the chosen section and scrolling to it
 * is what the draft already describes.
 *
 * THE FONT IS GEIST, which the canvas loads from Google Fonts. The console does
 * not, so the stack falls back to the system UI face rather than this file
 * adding a webfont to the admin bundle. The preview is then faithful in
 * everything but the typeface, which is stated rather than hidden.
 */

const SITE_FONT =
  'Geist, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'

/** The canvas's own ink colours, which are not theme-derived. */
const INK = "#1E2633"
const INK_STRONG = "#141B27"
const INK_SOFT = "#5B6676"
const INK_FAINT = "#6B7585"
const INK_FAINTER = "#8A93A1"

const icon = (name: string, colour: string, size: number) => ({
  width: size,
  height: size,
  background: colour,
  WebkitMask: `url(/site-icons/${name}.svg) center / contain no-repeat`,
  mask: `url(/site-icons/${name}.svg) center / contain no-repeat`,
  display: "inline-block",
  flex: "0 0 auto",
})

/**
 * A photo slot.
 *
 * The canvas fills these from `img.bg`, which in its own data model is a base64
 * data URL. Production stores what the upload answered, so a filled slot is a
 * real `background-image`. An EMPTY slot is drawn as a flat theme-tinted block
 * with NO text in it: the canvas's placeholder label is its own fixture copy,
 * and the inspector beside this preview already says in words that a slot is a
 * placeholder, so inventing a caption here would be inventing copy twice over.
 */
const photo = (value: unknown, tint: string): React.CSSProperties =>
  typeof value === "string" && value.length > 0
    ? {
        backgroundImage: `url(${value})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : { background: tint }

const str = (data: Record<string, unknown>, key: string): string =>
  typeof data[key] === "string" ? (data[key] as string) : ""

const rows = (data: Record<string, unknown>, key: string) =>
  Array.isArray(data[key]) ? (data[key] as Array<Record<string, unknown>>) : []

const WRAP: React.CSSProperties = {
  maxWidth: 1200,
  margin: "0 auto",
}

/** A kicker over an uppercase title, the pattern five sections share. */
function Heading({
  kicker,
  title,
  accent,
  onDark,
  centred,
}: {
  kicker: string
  title: string
  accent: string
  onDark?: boolean
  centred?: boolean
}) {
  return (
    <div style={{ minWidth: 0, textAlign: centred ? "center" : "left" }}>
      <div
        style={{
          fontSize: 11.5,
          fontWeight: 700,
          letterSpacing: "0.08em",
          color: accent,
        }}
      >
        {kicker}
      </div>
      <div
        style={{
          fontSize: "clamp(24px, 2.6vw, 32px)",
          fontWeight: 800,
          textTransform: "uppercase",
          marginTop: 6,
          color: onDark ? "#fff" : INK_STRONG,
        }}
      >
        {title}
      </div>
    </div>
  )
}

function Arrows({ onDark }: { onDark?: boolean }) {
  const edge = onDark ? "#fff" : INK

  return (
    <>
      {["‹", "›"].map((glyph) => (
        <span
          key={glyph}
          style={{
            width: 38,
            height: 38,
            border: `1.5px solid ${edge}`,
            borderRadius: 6,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 16,
            color: edge,
          }}
        >
          {glyph}
        </span>
      ))}
    </>
  )
}

function Cta({
  label,
  background,
  colour,
}: {
  label: string
  background: string
  colour: string
}) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        background,
        color: colour,
        fontSize: 13.5,
        fontWeight: 600,
        padding: "11px 18px",
        borderRadius: 6,
      }}
    >
      {label} <span>›</span>
    </span>
  )
}

function Section({ site, section }: { site: Site; section: SiteSection }) {
  const c = themeById(site.theme)
  const d = section.data
  const tint = c.soft

  switch (section.type) {
    case "topbar":
      return (
        <div style={{ background: c.deep, color: "#fff" }}>
          <div
            style={{
              ...WRAP,
              padding: "9px 24px",
              display: "flex",
              alignItems: "center",
              gap: 22,
              flexWrap: "wrap",
              fontSize: 12.5,
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={icon("phone", c.accent, 15)} />
              {site.contact.phone ?? ""}
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={icon("letter", c.accent, 15)} />
              {site.contact.email ?? ""}
            </span>
            <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              {Object.entries(site.socials)
                .filter(([, href]) => href)
                .map(([name]) => (
                  <span
                    key={name}
                    aria-label={name}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 99,
                      border: "1px solid rgba(255,255,255,.55)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  >
                    {name.slice(0, 1).toUpperCase()}
                  </span>
                ))}
            </span>
          </div>
        </div>
      )

    case "header":
      return (
        <div style={{ background: "#fff", borderBottom: "1px solid #EEF1F5" }}>
          <div
            style={{
              ...WRAP,
              padding: "14px 24px",
              display: "flex",
              alignItems: "center",
              gap: 24,
              flexWrap: "wrap",
            }}
          >
            {site.logoUrl ? (
              <div
                style={{
                  width: 160,
                  height: 46,
                  background: `url(${site.logoUrl}) left center / contain no-repeat`,
                }}
              />
            ) : (
              /*
               * The lettermark: the canvas's fallback when there is no logo,
               * with the short name underlined in the accent. The console read
               * carries no short name, so the template name stands in — the
               * mark is drawn either way rather than leaving a hole where a
               * school's identity goes.
               */
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  style={{
                    position: "relative",
                    fontSize: 28,
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    color: c.dark,
                    lineHeight: 1,
                  }}
                >
                  LOGO
                  <span
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      bottom: -5,
                      height: 3,
                      background: c.accent,
                      borderRadius: 2,
                    }}
                  />
                </div>
              </div>
            )}

            <nav
              style={{
                flex: "1 1 auto",
                display: "flex",
                justifyContent: "center",
                gap: 26,
                flexWrap: "wrap",
              }}
            >
              {rows(d, "nav").map((n, i) => (
                <span
                  key={i}
                  style={{ fontSize: 14, fontWeight: 600, color: INK }}
                >
                  {typeof n.l === "string" ? n.l : ""}
                </span>
              ))}
            </nav>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={icon("magnifer", INK, 20)} />
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: c.dark,
                  border: `1.5px solid ${c.dark}`,
                  padding: "8px 14px",
                  borderRadius: 6,
                  whiteSpace: "nowrap",
                }}
              >
                Student login
              </span>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#fff",
                  background: c.accent,
                  padding: "9.5px 15px",
                  borderRadius: 6,
                  whiteSpace: "nowrap",
                }}
              >
                Apply now
              </span>
            </div>
          </div>
        </div>
      )

    case "hero": {
      const news = rows(d, "news")

      return (
        <div
          style={{
            position: "relative",
            color: "#fff",
            minHeight: 520,
            display: "flex",
            ...photo(d.img, c.dark),
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(90deg, rgba(10,14,24,.88) 0%, rgba(10,14,24,.62) 45%, rgba(10,14,24,.25) 100%)",
            }}
          />
          <div
            style={{
              position: "relative",
              flex: 1,
              width: "100%",
              ...WRAP,
              padding: "56px 24px 36px",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
              <div style={{ maxWidth: 560 }}>
                <div
                  style={{
                    fontSize: "clamp(24px, 3vw, 36px)",
                    fontWeight: 800,
                    lineHeight: 1.18,
                    letterSpacing: "-0.015em",
                    textWrap: "balance",
                  }}
                >
                  {str(d, "title")}
                </div>
                <div
                  style={{
                    fontSize: 14.5,
                    lineHeight: 1.65,
                    color: "rgba(255,255,255,.82)",
                    marginTop: 14,
                  }}
                >
                  {str(d, "text")}
                </div>
                <div style={{ marginTop: 22 }}>
                  <Cta
                    label={str(d, "btn")}
                    background={c.accent}
                    colour="#fff"
                  />
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                paddingTop: 40,
                fontSize: 12,
                color: "rgba(255,255,255,.7)",
              }}
            >
              <span>
                {str(d, "rail")} 1/{news.length}
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  color: "#fff",
                  fontWeight: 600,
                  fontSize: 12.5,
                }}
              >
                {str(d, "more")} →
              </span>
            </div>
            <div
              style={{
                position: "relative",
                height: 1,
                background: "rgba(255,255,255,.28)",
                margin: "10px 0 14px",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: -1,
                  height: 3,
                  width: news.length ? `${100 / news.length}%` : "0%",
                  background: "#fff",
                  borderRadius: 2,
                }}
              />
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 14,
              }}
            >
              {news.map((n, i) => (
                <div
                  key={i}
                  style={{
                    /* The first card is outlined in the accent (B114 §3). */
                    border:
                      i === 0
                        ? `1px solid ${c.accent}`
                        : "1px solid rgba(255,255,255,.22)",
                    background: "rgba(255,255,255,.04)",
                    borderRadius: 6,
                    padding: "18px 18px 16px",
                    minHeight: 156,
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div
                    style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.4 }}
                  >
                    {typeof n.t === "string" ? n.t : ""}
                  </div>
                  <div
                    style={{
                      marginTop: "auto",
                      paddingTop: 12,
                      fontSize: 11.5,
                      color: "rgba(255,255,255,.55)",
                    }}
                  >
                    {typeof n.d === "string" ? n.d : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )
    }

    case "tiles":
      return (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          }}
        >
          {rows(d, "items").map((t, i) => (
            <div
              key={i}
              style={{
                position: "relative",
                height: 280,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 16,
                color: "#fff",
                ...photo(t.img, tint),
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(10,14,24,.5)",
                }}
              />
              {typeof t.icon === "string" && t.icon && (
                <span
                  style={{ position: "relative", ...icon(t.icon, "#fff", 70) }}
                />
              )}
              <span
                style={{
                  position: "relative",
                  fontSize: 14.5,
                  fontWeight: 800,
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  textAlign: "center",
                  padding: "0 16px",
                }}
              >
                {typeof t.label === "string" ? t.label : ""}
              </span>
            </div>
          ))}
        </div>
      )

    case "about":
      return (
        <div style={{ background: "#fff" }}>
          <div
            style={{
              ...WRAP,
              padding: "84px 24px",
              display: "flex",
              flexWrap: "wrap",
              gap: 56,
              alignItems: "center",
            }}
          >
            <div
              style={{
                flex: "1 1 440px",
                position: "relative",
                padding: "18px 0 0 18px",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  right: 30,
                  bottom: 30,
                  border: "1px solid #D3D9E2",
                  borderRadius: 6,
                }}
              />
              <div
                style={{
                  position: "relative",
                  aspectRatio: "4 / 3",
                  borderRadius: 6,
                  boxShadow: "0 18px 40px rgba(20,28,45,.16)",
                  ...photo(d.img, tint),
                }}
              />
            </div>
            <div style={{ flex: "1 1 400px", minWidth: 0 }}>
              <Heading
                kicker={str(d, "kicker")}
                title={str(d, "title")}
                accent={c.accent}
              />
              <div
                style={{
                  fontSize: 14.5,
                  lineHeight: 1.75,
                  color: INK_SOFT,
                  marginTop: 16,
                }}
              >
                {str(d, "text")}
              </div>
              <div
                style={{
                  fontSize: 14.5,
                  lineHeight: 1.75,
                  color: INK_SOFT,
                  marginTop: 12,
                }}
              >
                {str(d, "text2")}
              </div>
              <div style={{ marginTop: 24 }}>
                <Cta
                  label={str(d, "btn")}
                  background={c.accent}
                  colour="#fff"
                />
              </div>
            </div>
          </div>
        </div>
      )

    case "stats":
      return (
        <div style={{ background: c.dark, color: "#fff" }}>
          <div style={{ ...WRAP, padding: "72px 24px 84px" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 22,
              }}
            >
              {rows(d, "items").map((s, i) => (
                <div
                  key={i}
                  style={{
                    background: c.soft,
                    border: "1px solid rgba(255,255,255,.28)",
                    borderRadius: 4,
                    padding: "28px 18px 24px",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 8,
                    textAlign: "center",
                  }}
                >
                  {typeof s.icon === "string" && s.icon && (
                    <span style={icon(s.icon, c.accent, 44)} />
                  )}
                  <div
                    style={{
                      fontSize: 36,
                      fontWeight: 800,
                      letterSpacing: "-0.02em",
                      lineHeight: 1.1,
                    }}
                  >
                    {typeof s.n === "string" ? s.n : ""}
                  </div>
                  <div
                    style={{ fontSize: 13.5, color: "rgba(255,255,255,.82)" }}
                  >
                    {typeof s.label === "string" ? s.label : ""}
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 56,
                alignItems: "center",
                marginTop: 84,
              }}
            >
              <div style={{ flex: "1 1 400px", minWidth: 0 }}>
                <Heading
                  kicker={str(d, "kicker")}
                  title={str(d, "title")}
                  accent={c.accent}
                  onDark
                />
                <div
                  style={{
                    fontSize: 14.5,
                    lineHeight: 1.75,
                    color: "rgba(255,255,255,.8)",
                    marginTop: 16,
                  }}
                >
                  {str(d, "text")}
                </div>
                <div
                  style={{
                    fontSize: 14.5,
                    lineHeight: 1.75,
                    color: "rgba(255,255,255,.8)",
                    marginTop: 12,
                  }}
                >
                  {str(d, "text2")}
                </div>
                <div style={{ marginTop: 24 }}>
                  <Cta
                    label={str(d, "btn")}
                    background="#fff"
                    colour={INK_STRONG}
                  />
                </div>
              </div>
              <div
                style={{
                  flex: "1 1 440px",
                  position: "relative",
                  padding: "18px 18px 0 0",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: 0,
                    left: 30,
                    bottom: 30,
                    border: "1px solid rgba(255,255,255,.35)",
                    borderRadius: 6,
                  }}
                />
                <div
                  style={{
                    position: "relative",
                    aspectRatio: "16 / 10",
                    borderRadius: 6,
                    boxShadow: "0 18px 40px rgba(0,0,0,.25)",
                    ...photo(d.img, c.soft),
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )

    case "news":
      return (
        <div style={{ background: "#fff" }}>
          <div style={{ ...WRAP, padding: "80px 24px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <Heading
                kicker={str(d, "kicker")}
                title={str(d, "title")}
                accent={c.accent}
              />
              <div
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    background: c.accent,
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    padding: "10px 18px",
                    borderRadius: 6,
                  }}
                >
                  {str(d, "btn")}
                </span>
                <Arrows />
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: 24,
                marginTop: 30,
              }}
            >
              {rows(d, "items").map((n, i) => (
                <div
                  key={i}
                  style={{
                    background: "#fff",
                    borderRadius: 6,
                    boxShadow: "0 6px 24px rgba(20,28,45,.10)",
                    padding: 12,
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div
                    style={{
                      height: 210,
                      borderRadius: 4,
                      ...photo(n.img, "#E9ECF1"),
                    }}
                  />
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 800,
                      lineHeight: 1.4,
                      marginTop: 16,
                      color: INK_STRONG,
                    }}
                  >
                    {typeof n.t === "string" ? n.t : ""}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      lineHeight: 1.6,
                      color: INK_FAINT,
                      marginTop: 8,
                    }}
                  >
                    {typeof n.text === "string" ? n.text : ""}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      marginTop: "auto",
                      paddingTop: 18,
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: INK_FAINTER }}>
                      {typeof n.d === "string" ? n.d : ""}
                    </span>
                    <span
                      style={{
                        marginLeft: "auto",
                        color: c.accent,
                        fontWeight: 600,
                      }}
                    >
                      Read more →
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )

    case "ann":
      return (
        <div style={{ background: c.dark, color: "#fff" }}>
          <div style={{ ...WRAP, padding: "80px 24px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <Heading
                kicker={str(d, "kicker")}
                title={str(d, "title")}
                accent={c.accent}
                onDark
              />
              <div
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    background: c.accent,
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    padding: "10px 18px",
                    borderRadius: 6,
                  }}
                >
                  {str(d, "btn")}
                </span>
                <Arrows onDark />
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(min(420px, 100%), 1fr))",
                gap: 24,
                marginTop: 30,
              }}
            >
              {rows(d, "items").map((a, i) => (
                <div
                  key={i}
                  style={{
                    background: "#fff",
                    color: INK,
                    borderRadius: 6,
                    overflow: "hidden",
                    display: "flex",
                    minHeight: 180,
                    boxShadow: "0 10px 30px rgba(0,0,0,.18)",
                  }}
                >
                  <div
                    style={{
                      flex: "1 1 58%",
                      minWidth: 0,
                      padding: "20px 18px 16px 22px",
                      display: "flex",
                      flexDirection: "column",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 800,
                        lineHeight: 1.35,
                        color: INK_STRONG,
                      }}
                    >
                      {typeof a.t === "string" ? a.t : ""}
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        lineHeight: 1.6,
                        color: INK_FAINT,
                        marginTop: 8,
                      }}
                    >
                      {typeof a.text === "string" ? a.text : ""}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 24,
                        marginTop: "auto",
                        paddingTop: 14,
                        fontSize: 12,
                      }}
                    >
                      <span style={{ color: c.accent, fontWeight: 600 }}>
                        Read more →
                      </span>
                      <span style={{ color: INK_FAINTER }}>
                        {typeof a.d === "string" ? a.d : ""}
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      flex: "0 0 42%",
                      position: "relative",
                      clipPath: "polygon(22% 0, 100% 0, 100% 100%, 0 100%)",
                      ...photo(a.img, tint),
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        left: "14%",
                        top: 0,
                        bottom: 0,
                        width: 6,
                        background: "#fff",
                        transform: "skewX(-12deg)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )

    case "progs": {
      const items = rows(d, "items")
      const tabs = [
        { key: "1", label: str(d, "lv1") },
        { key: "2", label: str(d, "lv2") },
        { key: "3", label: str(d, "lv3") },
      ]
      /*
       * The first tab is the open one, as the canvas opens on Degree (B93 §7).
       * The preview does not make the tabs interactive: an operator is editing
       * content, and a tab they could click would invite them to believe the
       * preview is the site.
       */
      const shown = items.filter((p) => String(p.lv ?? "1") === "1")

      return (
        <div style={{ background: "#fff" }}>
          <div style={{ ...WRAP, padding: "80px 24px" }}>
            <Heading
              kicker={str(d, "kicker")}
              title={str(d, "title")}
              accent={c.accent}
              centred
            />
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 14,
                marginTop: 28,
                flexWrap: "wrap",
              }}
            >
              {tabs.map((t, i) => (
                <div
                  key={t.key}
                  style={{
                    position: "relative",
                    width: 240,
                    height: 76,
                    borderRadius: 6,
                    overflow: "hidden",
                    background: i === 0 ? c.dark : "#F3F5F8",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow:
                      i === 0 ? "0 8px 22px rgba(20,28,45,.18)" : "none",
                  }}
                >
                  <span
                    style={{
                      position: "relative",
                      fontSize: 14,
                      fontWeight: 800,
                      letterSpacing: "0.04em",
                      textTransform: "uppercase",
                      color: i === 0 ? "#fff" : INK,
                    }}
                  >
                    {t.label}
                  </span>
                  <span
                    style={{
                      position: "relative",
                      fontSize: 11,
                      color: i === 0 ? "#fff" : INK,
                      opacity: 0.85,
                    }}
                  >
                    ({items.filter((p) => String(p.lv ?? "1") === t.key).length}
                    )
                  </span>
                </div>
              ))}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                gap: 22,
                marginTop: 34,
              }}
            >
              {shown.map((p, i) => (
                <div
                  key={i}
                  style={{
                    position: "relative",
                    height: 180,
                    borderRadius: 4,
                    overflow: "hidden",
                    borderBottom: `5px solid ${c.accent}`,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 12,
                    color: "#fff",
                    boxShadow: "0 8px 22px rgba(20,28,45,.14)",
                    ...photo(p.img, tint),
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
                      background: c.accent,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {typeof p.icon === "string" && p.icon && (
                      <span style={icon(p.icon, "#fff", 22)} />
                    )}
                  </span>
                  <span
                    style={{
                      position: "relative",
                      fontSize: 13.5,
                      fontWeight: 800,
                      letterSpacing: "0.04em",
                      textTransform: "uppercase",
                      textAlign: "center",
                      padding: "0 14px",
                      lineHeight: 1.35,
                    }}
                  >
                    {typeof p.name === "string" ? p.name : ""}
                  </span>
                </div>
              ))}
            </div>

            {shown.length === 0 && (
              <div
                style={{
                  textAlign: "center",
                  fontSize: 14,
                  color: INK_FAINT,
                  padding: "30px 0",
                }}
              >
                No programmes in this group yet.
              </div>
            )}
          </div>
        </div>
      )
    }

    case "training":
      return (
        <div style={{ background: c.dark, color: "#fff" }}>
          <div style={{ ...WRAP, padding: "80px 24px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                gap: 16,
                flexWrap: "wrap",
              }}
            >
              <Heading
                kicker={str(d, "kicker")}
                title={str(d, "title")}
                accent={c.accent}
                onDark
              />
              <div
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    background: c.accent,
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    padding: "10px 18px",
                    borderRadius: 6,
                  }}
                >
                  {str(d, "btn")}
                </span>
                <Arrows onDark />
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: 24,
                marginTop: 30,
              }}
            >
              {rows(d, "items").map((n, i) => (
                <div
                  key={i}
                  style={{
                    background: "#fff",
                    color: INK,
                    borderRadius: 6,
                    padding: 12,
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div
                    style={{
                      height: 200,
                      borderRadius: 4,
                      ...photo(n.img, "#E9ECF1"),
                    }}
                  />
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 800,
                      lineHeight: 1.4,
                      marginTop: 16,
                      color: INK_STRONG,
                    }}
                  >
                    {typeof n.t === "string" ? n.t : ""}
                  </div>
                  <div
                    style={{
                      fontSize: 13,
                      lineHeight: 1.6,
                      color: INK_FAINT,
                      marginTop: 8,
                    }}
                  >
                    {typeof n.text === "string" ? n.text : ""}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 22,
                      marginTop: "auto",
                      paddingTop: 18,
                      fontSize: 12.5,
                      color: "#3B4554",
                    }}
                  >
                    <span
                      style={{ display: "flex", alignItems: "center", gap: 7 }}
                    >
                      <span style={icon("calendar", c.dark, 16)} />
                      {typeof n.d === "string" ? n.d : ""}
                    </span>
                    <span
                      style={{ display: "flex", alignItems: "center", gap: 7 }}
                    >
                      <span style={icon("clock-circle", c.dark, 16)} />
                      {typeof n.dur === "string" ? n.dur : ""}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )

    case "voices": {
      /* The canvas draws ONE quote at a time, with arrows. The first stands. */
      const v = rows(d, "items")[0] ?? {}

      return (
        <div style={{ background: "#fff", overflow: "hidden" }}>
          <div style={{ ...WRAP, padding: "80px 24px 90px" }}>
            <div
              style={{
                fontSize: "clamp(22px, 2.4vw, 30px)",
                fontWeight: 800,
                textTransform: "uppercase",
                textAlign: "center",
                color: INK_STRONG,
              }}
            >
              {str(d, "title")}
            </div>
            <div
              style={{
                position: "relative",
                marginTop: 34,
                border: "1px solid #E3E7EE",
                borderRadius: 8,
                padding: "30px 30px 30px 0",
                display: "flex",
                flexWrap: "wrap",
                gap: 36,
                alignItems: "center",
              }}
            >
              <div
                style={{
                  flex: "0 1 380px",
                  position: "relative",
                  margin: "-50px 0 -50px -14px",
                }}
              >
                <div
                  style={{
                    aspectRatio: "9 / 10",
                    borderRadius: 4,
                    boxShadow: "0 18px 40px rgba(20,28,45,.18)",
                    ...photo(v.img, tint),
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    right: 12,
                    top: 46,
                    background: c.accent,
                    color: "#fff",
                    fontSize: 15,
                    fontWeight: 700,
                    padding: "14px 22px",
                    borderRadius: 4,
                    boxShadow: "0 10px 24px rgba(0,0,0,.15)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {typeof v.name === "string" ? v.name : ""}
                </div>
              </div>
              <div
                style={{
                  flex: "1 1 360px",
                  minWidth: 0,
                  padding: "40px 0 0 40px",
                }}
              >
                <div
                  style={{ fontSize: 16, lineHeight: 1.8, color: "#3B4554" }}
                >
                  “{typeof v.quote === "string" ? v.quote : ""}”
                </div>
                <div
                  style={{ fontSize: 13, color: INK_FAINTER, marginTop: 14 }}
                >
                  {typeof v.role === "string" ? v.role : ""}
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    }

    case "footer":
      return (
        <div style={{ background: c.deep, color: "#fff" }}>
          <div style={{ ...WRAP, padding: "56px 24px 22px" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                gap: 36,
              }}
            >
              <div>
                <div style={{ fontSize: 24, fontWeight: 800 }}>LOGO</div>
                <div
                  style={{
                    fontSize: 13.5,
                    lineHeight: 1.7,
                    color: "rgba(255,255,255,.72)",
                    marginTop: 10,
                  }}
                >
                  {str(d, "about")}
                </div>
              </div>
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    color: c.accent,
                  }}
                >
                  CONTACT
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    marginTop: 12,
                    fontSize: 13.5,
                    color: "rgba(255,255,255,.85)",
                  }}
                >
                  <span>{site.contact.phone ?? ""}</span>
                  <span>{site.contact.email ?? ""}</span>
                  <span>{site.contact.address ?? ""}</span>
                </div>
              </div>
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    color: c.accent,
                  }}
                >
                  QUICK LINKS
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 8,
                    marginTop: 12,
                    fontSize: 13.5,
                  }}
                >
                  {rows(d, "links").map((l, i) => (
                    <span key={i} style={{ color: "rgba(255,255,255,.85)" }}>
                      {typeof l.l === "string" ? l.l : ""}
                    </span>
                  ))}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  alignItems: "flex-start",
                }}
              >
                <span
                  style={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: "#fff",
                    background: c.accent,
                    padding: "11px 18px",
                    borderRadius: 6,
                  }}
                >
                  Apply now
                </span>
                <span
                  style={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: "#fff",
                    border: "1.5px solid rgba(255,255,255,.6)",
                    padding: "10px 17px",
                    borderRadius: 6,
                  }}
                >
                  Student login
                </span>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                marginTop: 40,
                paddingTop: 18,
                borderTop: "1px solid rgba(255,255,255,.14)",
                fontSize: 12.5,
                color: "rgba(255,255,255,.6)",
              }}
            >
              <span>
                {/*
                  THE YEAR IN WAT, not the reader's. A local-zone year getter
                  reads the viewer's own zone, so a visitor in Sydney would see a
                  Nigerian university's copyright rolling over a day early —
                  and `console-dates` rightly refuses it.
                */}
                © {todayWat().slice(0, 4)}
              </span>
              <span style={{ marginLeft: "auto" }}>Powered by Qverse</span>
            </div>
          </div>
        </div>
      )

    default:
      return null
  }
}

/**
 * The preview pane.
 *
 * SCALED, NOT RESPONSIVE-SHRUNK. The site's own breakpoints are written for a
 * 1200px page; letting it reflow into a 700px console panel would show an
 * operator a layout no visitor will see. So it renders at its real width and
 * is scaled down whole — the equivalent of a browser zoom, which is a
 * presentation mechanism rather than a design decision.
 */
export function SitePreview({
  site,
  selected,
  frame = previewFrame("Desktop", 0, 900, true),
}: {
  site: Site
  selected: string | null
  /**
   * The geometry, derived by `previewFrame()` off the MEASURED column width.
   *
   * It defaults to the canvas's own pre-measure state (`S.cw` starts at 900,
   * `:143`) so a caller that has not measured yet draws a sensible frame
   * rather than a collapsed one. It must NOT default to a fixed scale: that
   * was the defect this replaced.
   */
  frame?: PreviewFrame
}) {
  const { width, scale } = frame
  const host = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const [pageHeight, setPageHeight] = useState(0)
  const c = themeById(site.theme)

  /*
   * A `transform: scale()` shrinks what is PAINTED and not what is LAID OUT:
   * the element keeps its full-size box, so the pane would scroll through
   * hundreds of pixels of nothing below the site. So the natural height is
   * measured and the wrapper is given that height times the scale, which is
   * the height the painted page actually occupies.
   *
   * A ResizeObserver rather than a one-off measure, because the height changes
   * with every edit — hiding a section, adding a news card, a longer headline
   * wrapping to two lines.
   */
  useEffect(() => {
    const node = page.current

    if (!node || typeof ResizeObserver === "undefined") return

    /*
     * `offsetHeight`, NOT `getBoundingClientRect().height`: the rect of a
     * transformed element is already scaled, so dividing it back out would
     * feed the measurement its own output. `offsetHeight` is the layout box,
     * which the transform does not touch — and it is read off the inner page,
     * whose height is never set, so there is no loop.
     */
    const observer = new ResizeObserver(() => {
      setPageHeight(node.offsetHeight * scale)
    })

    observer.observe(node)

    return () => observer.disconnect()
  }, [scale])

  /* The canvas's own behaviour: the preview scrolls to the chosen section. */
  useEffect(() => {
    if (!selected || !host.current) return

    const target = host.current.querySelector(`[data-sec="${selected}"]`)

    target?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [selected])

  const drawn = [...site.sections]
    .sort((a, b) => a.position - b.position)
    .filter((s) => s.visible || s.alwaysOn)

  return (
    <div
      ref={host}
      style={{
        /*
         * `H` from the canvas (`:231`) and no longer a 560 literal. The box is
         * what the operator sees through; the page inside it scrolls.
         */
        height: frame.height,
        overflow: "auto",
        borderRadius: 8,
        border: "1px solid var(--line)",
        /* `pvBg` — white behind a desktop page, the panel behind a phone. */
        background: frame.background,
      }}
    >
      {/* The collapsed box: as tall as the PAINTED page, so the pane's scroll
          ends where the site does. */}
      <div style={{ height: pageHeight > 0 ? pageHeight : undefined }}>
        <div
          ref={page}
          style={{
            width,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            fontFamily: SITE_FONT,
            color: INK,
            /*
             * `fx` / `fy` / `fr` — zero for a desktop page, which fills the
             * box, and the phone's centring and 22px corners. A margin rather
             * than a `translate()`, because the transform slot already carries
             * the scale and a translate written into it would be scaled too.
             */
            marginLeft: frame.offsetX,
            marginTop: frame.offsetY,
            borderRadius: frame.radius,
            overflow: frame.radius === "0" ? undefined : "hidden",
          }}
        >
          {drawn.map((section) => (
            <div
              key={section.type}
              data-sec={section.type}
              style={{
                position: "relative",
                outline:
                  selected === section.type ? `3px solid ${c.accent}` : "none",
                outlineOffset: -3,
              }}
            >
              <Section site={site} section={section} />
            </div>
          ))}

          {drawn.length === 0 && (
            <div style={{ padding: 60, textAlign: "center", color: INK_FAINT }}>
              Every section is hidden, so the site would have nothing on it but
              the header and footer.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
