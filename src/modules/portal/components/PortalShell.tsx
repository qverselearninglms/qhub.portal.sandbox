"use client"

import { useState, type ReactNode } from "react"
import { useTheme } from "next-themes"

import "./portal-tokens.css"
import {
  SessionWarningDialog,
  type SessionWarningDialogProps,
} from "@/lib/session/SessionWarningDialog"
import {
  portalNavFor,
  type PortalNotice,
  type PortalRole,
  type PortalView,
} from "@/modules/portal/types"
import {
  ROLE_SWITCH_TITLE,
  roleSwitchLabel,
} from "@/modules/portal/data/shells"
import {
  drawsHost,
  drawsLettermark,
  type TenantChrome,
} from "@/lib/tenant/chrome"
import { TenantIncidentBanner } from "@/modules/announcements/components/TenantIncidentBanner"
import {
  visibleNav,
  PORTAL_SURFACE_BUILT,
} from "@/lib/feature-flags/moduleGate"
import { portalViewFlag } from "@/modules/portal/data/moduleGate"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"

/**
 * The institution portal's frame, lifted from the bundle 25 canvas.
 *
 * One shell, two roles. The nav set, the role tag and the crumb all come from
 * the role rather than from a permission check inside each screen, so a
 * lecturer is never shown a door that then refuses them.
 *
 * An account that holds both roles gets the D14c pill beside the role tag and
 * moves between the two on one login (IP39:202-203) — it is handed the
 * switch, not a second sign-in.
 *
 * Rendered at 80%, like the console and the portal's own sign-in page. The
 * zoom sits on the root below, and anything here sized to the viewport divides
 * by `--zoom`.
 */

/**
 * How a nav pill prints its count (Q102, README:629-630).
 *
 * One format everywhere: hidden at zero — which the caller's own guard does,
 * because a badge showing 0 trains people to ignore it — literal from one to
 * nine, "9+" past nine. The RESULTS badge counts a whole institution's marks
 * awaiting approval, so the raw number printed "312" into a pill drawn for a
 * single digit. Same rule the student app's rail draws (LearnShell).
 */
export function badgeLabel(n: number): string {
  return n > 9 ? "9+" : String(n)
}

export function PortalShell({
  role,
  view,
  onNavigate,
  identity,
  onSwitchRole,
  notices,
  badges,
  onSignOut,
  sessionWarning,
  flags,
  children,
}: {
  role: PortalRole
  view: PortalView
  onNavigate: (view: PortalView) => void
  identity: {
    /**
     * The institution, from the tenant record — the same chrome the sign-in
     * cards draw. The canvas's unilag strings are seed data (bundle 60 D12
     * FALLBACK), so the name, the address and the lettermark are read, never
     * written here. Null on a host that resolves to no school.
     */
    chrome: Pick<TenantChrome, "school" | "host" | "lettermark"> | null
    name: string
  }
  /**
   * The D14c switch. Passed only for an account that holds BOTH shells; with
   * no second shell there is no pill (IP39:202).
   */
  onSwitchRole?: (() => void) | undefined
  notices: PortalNotice[]
  /** Per-nav counts. A key absent means no badge, not a zero. */
  badges: Partial<Record<PortalView, number>>
  /**
   * Ends the session — the avatar row's Sign out, and also what the two-minute
   * warning's "Sign out now" runs. The page's own teardown plus the engine's
   * cross-tab notice, so a sign-out here reaches every other portal tab (bundle
   * 46 §"Bundle 71").
   */
  onSignOut: () => void
  /**
   * The countdown the session engine reports, for the warning the shell draws
   * over the app. The hook lives on the page, which is what holds the session;
   * where the modal MOUNTS is a shell decision, because the shell is the app it
   * interrupts.
   */
  sessionWarning: SessionWarningDialogProps
  /**
   * This institution's module flags, from GET /tenant/features.
   *
   * `undefined` while the read is in flight or after it failed, which hides
   * the gated entries too: a pill that opens a module the school may not own
   * is the one mistake this gate exists to stop.
   */
  flags: FeatureFlagMap | undefined
  children: ReactNode
}) {
  // next-themes rather than local state: the app already runs it, and it
  // writes the class before first paint, so nothing flashes the wrong theme.
  const { setTheme } = useTheme()
  const [bellOpen, setBellOpen] = useState(false)
  const [read, setRead] = useState(false)

  // B123 added a third shell, so which rail to draw is no longer a two-way.
  // The module gate below is unchanged and still does its own work.
  const nav = portalNavFor(role)
  /**
   * The rail. The role's nav minus the entries whose module this institution
   * does not have — README B75 GATING, "off → the menu item is removed in the
   * portal (admin)". The canvas filters its own NAV array the same way
   * (IP:3086) rather than drawing a greyed pill.
   *
   * `here` is read off the UNFILTERED nav, because the crumb over the
   * isn't-enabled card still has to say "Accommodation". Filtering both would
   * have the card headed "Overview".
   */
  const railNav = visibleNav(
    nav,
    (entry) => portalViewFlag(entry.view),
    flags,
    PORTAL_SURFACE_BUILT
  )
  const here = nav.find((n) => n.view === view) ?? nav[0]!
  const initials = identity.name
    .split(" ")
    .map((x) => x[0])
    .join("")
    .replace(".", "")
    .slice(0, 2)
    .toUpperCase()

  return (
    <div
      className="qhub-portal"
      style={{
        /*
         * 80%, the scale the console renders at (platform-tokens.css,
         * `.qhub-zoomed`). `--zoom` carries the same factor for calc():
         * viewport units resolve before the zoom and are then scaled by it,
         * so a bare 100vh would paint four fifths of the screen. Fixed
         * overlays with `inset: 0` already cover the whole viewport.
         */
        zoom: 0.8,
        ["--zoom" as string]: 0.8,
        minHeight: "calc(100vh / var(--zoom))",
        background: "var(--bg)",
        color: "var(--txt)",
        // The canvas's own floor. This is a desktop console: below it the
        // tables stop being readable, so it scrolls rather than reflows.
        minWidth: 1400,
      }}
    >
      {/* Open platform incidents, full-bleed across the top of the shell
          (B67-16, IP:206-213). b43 opened this root straight into the flex
          row; b45 splits it — the strip first, then the padded row below —
          so the band spans the whole shell rather than sitting inside the
          content column. */}
      <TenantIncidentBanner />

      {/* IP:213. The padded row the sidebar and the page share. */}
      <div style={{ display: "flex", gap: 22, padding: 22 }}>
        <aside
          style={{
            width: 236,
            flex: "0 0 236px",
            position: "sticky",
            top: 22,
            height: "calc(100vh / var(--zoom) - 44px)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {identity.chrome !== null && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 11,
                padding: "6px 10px",
              }}
            >
              {/* A name with no significant word has no initials, and an empty
                  tile is not drawn (bundle 62 ruling 7's rule, as the sign-in
                  cards apply it). */}
              {drawsLettermark(identity.chrome) && (
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 11,
                    // The accent square (bundle 62 ruling 7 strikes the navy
                    // literal IP38:194 still draws), as LearnShell's.
                    background: "var(--accent)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 14,
                    fontWeight: 700,
                    flex: "0 0 38px",
                  }}
                >
                  {identity.chrome.lettermark}
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 14.5,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {identity.chrome.school}
                </div>
                {/* The address links actually use (Q13); with no primary domain
                    the line collapses rather than drawing empty (bundle 62
                    ruling 6e). */}
                {drawsHost(identity.chrome) && (
                  <div
                    className="portal-mono"
                    style={{ fontSize: 10.5, color: "var(--txt3)" }}
                  >
                    {identity.chrome.host}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* IP39:200-204. The role tag, and beside it the D14c switch for an
              account that holds both shells. */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "18px 14px 8px",
            }}
          >
            <div
              style={{
                fontSize: 10.5,
                letterSpacing: ".1em",
                color: "var(--txt4)",
              }}
            >
              {role === "admin"
                ? "INSTITUTION ADMIN"
                : role === "bursary"
                  ? "BURSARY"
                  : "LECTURER"}
            </div>

            {onSwitchRole !== undefined && (
              <button
                type="button"
                onClick={onSwitchRole}
                title={ROLE_SWITCH_TITLE}
                style={{
                  marginLeft: "auto",
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: ".05em",
                  color: "var(--accent)",
                  background: "var(--accent-soft)",
                  border: "1px solid var(--accent-brd)",
                  borderRadius: 999,
                  padding: "3px 10px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                {roleSwitchLabel(role)}
              </button>
            )}
          </div>

          <nav
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 2,
              overflowY: "auto",
            }}
          >
            {railNav.map((n) => {
              const on = view === n.view
              const badge = badges[n.view]

              return (
                <button
                  key={n.view}
                  type="button"
                  onClick={() => onNavigate(n.view)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 11,
                    padding: "11px 14px",
                    borderRadius: 13,
                    background: on ? "var(--card)" : "transparent",
                    boxShadow: on ? "var(--shadow-nav)" : "none",
                    fontSize: 14,
                    fontWeight: on ? 600 : 400,
                    color: on ? "var(--txt)" : "var(--txt2)",
                    cursor: "pointer",
                    border: "none",
                    fontFamily: "inherit",
                    textAlign: "left",
                    width: "100%",
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={on ? "var(--accent)" : "var(--icon)"}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ flex: "0 0 16px" }}
                  >
                    <path d={n.d} />
                  </svg>
                  {n.label}
                  {badge !== undefined && badge > 0 && (
                    <span
                      style={{
                        marginLeft: "auto",
                        fontSize: 10.5,
                        fontWeight: 600,
                        color: "var(--accent)",
                        background: "var(--accent-soft)",
                        padding: "2px 8px",
                        borderRadius: 999,
                      }}
                    >
                      {badgeLabel(badge)}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          <div
            style={{
              marginTop: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                padding: "0 10px",
                fontSize: 10.5,
                color: "var(--txt4)",
              }}
            >
              Powered by
              {/* Both files are in the markup and CSS picks, so the wrong
                  lockup never paints for a frame. */}
              {/* eslint-disable-next-line @next/next/no-img-element -- supplied GIF artwork, used verbatim */}
              <img
                src="/brand/qverse-lockup-color-dark.gif"
                alt="Qverse"
                className="portal-lockup-light"
                style={{ height: 14, width: "auto", opacity: 0.8 }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element -- supplied GIF artwork, used verbatim */}
              <img
                src="/brand/qverse-lockup-color-white.gif"
                alt="Qverse"
                className="portal-lockup-dark"
                style={{ height: 14, width: "auto", opacity: 0.8 }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 8px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  padding: 4,
                  background: "var(--card)",
                  borderRadius: 999,
                  boxShadow: "var(--shadow-sm)",
                }}
              >
                {/* Both render identically and CSS lights the active one. A
                    toggle that reads resolvedTheme during render is light-active
                    on the server and dark-active on the client — a hydration
                    mismatch, and a visible flash of the wrong state. */}
                <ThemeButton
                  variant="light"
                  onClick={() => setTheme("light")}
                  label="Light theme"
                >
                  <circle cx="12" cy="12" r="3.6" />
                  <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" />
                </ThemeButton>
                <ThemeButton
                  variant="dark"
                  onClick={() => setTheme("dark")}
                  label="Dark theme"
                >
                  <path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" />
                </ThemeButton>
              </div>
            </div>
          </div>
        </aside>

        <main
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              borderBottom: "1px solid var(--line-strong)",
              paddingBottom: 14,
            }}
          >
            <div style={{ fontSize: 13, color: "var(--txt3)" }}>
              {identity.chrome === null
                ? here.label
                : `${identity.chrome.school} · ${here.label}`}
            </div>

            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 12,
              }}
            >
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  aria-label="Notifications"
                  onClick={() => setBellOpen((v) => !v)}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    background: "var(--card)",
                    boxShadow: "var(--shadow-sm)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    position: "relative",
                    border: "none",
                  }}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--icon)"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
                  </svg>
                  {!read && (
                    <div
                      style={{
                        position: "absolute",
                        top: 8,
                        right: 8,
                        width: 7,
                        height: 7,
                        borderRadius: 999,
                        background: "var(--series2)",
                      }}
                    />
                  )}
                </button>

                {bellOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 8px)",
                      right: 0,
                      zIndex: 60,
                      width: 340,
                      background: "var(--surface-solid)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 14,
                      boxShadow: "var(--shadow-pop)",
                      padding: 8,
                    }}
                  >
                    {/* An empty bell is the ordinary state, not a fault — and a
                        dropdown that opens onto nothing reads as broken. */}
                    {notices.length === 0 && (
                      <div
                        style={{
                          padding: "22px 12px",
                          fontSize: 12.5,
                          color: "var(--txt4)",
                          textAlign: "center",
                        }}
                      >
                        You&apos;re all caught up.
                      </div>
                    )}

                    {notices.slice(0, 6).map((b, i) => (
                      <div
                        key={i}
                        style={{
                          padding: "10px 12px",
                          borderBottom: "1px solid var(--line)",
                          fontSize: 12.5,
                          lineHeight: 1.5,
                        }}
                      >
                        <div style={{ color: "var(--txt2)" }}>{b.text}</div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "var(--txt4)",
                            marginTop: 3,
                          }}
                        >
                          {b.when}
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setRead(true)
                        setBellOpen(false)
                      }}
                      style={{
                        width: "100%",
                        textAlign: "center",
                        fontSize: 12,
                        color: "var(--accent)",
                        padding: "9px 0 5px",
                        cursor: "pointer",
                        border: "none",
                        background: "transparent",
                        fontFamily: "inherit",
                      }}
                    >
                      Mark all read
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                  background: "var(--card)",
                  boxShadow: "var(--shadow-sm)",
                  borderRadius: 11,
                  padding: "6px 12px 6px 6px",
                  cursor: "pointer",
                  border: "none",
                  fontFamily: "inherit",
                  textAlign: "left",
                }}
              >
                <div
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 10.5,
                    fontWeight: 600,
                    flex: "0 0 26px",
                  }}
                >
                  {initials}
                </div>
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: "var(--txt)",
                    }}
                  >
                    {identity.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: "var(--txt4)" }}>
                    {role === "admin"
                      ? "Institution admin"
                      : role === "bursary"
                        ? "Bursary"
                        : "Computer Science"}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {children}
        </main>
      </div>

      {/*
        "Still there? You'll be signed out soon" — drawn over the app, not over
        the sign-in card (IP:204-216), so it mounts here rather than on the page.

        Inside the zoom root deliberately, unlike the console's: everything the
        portal opens — every Modal, the host room, the Results drawers — is
        inside this same root, and the highest z-index among them is 75. The
        dialog's own 2100 clears all of it in one stacking context, so there is
        no sibling overlay outside the zoom for it to have to reach above, and
        keeping it inside means it renders at the portal's scale like every other
        panel here.
      */}
      <SessionWarningDialog {...sessionWarning} />
    </div>
  )
}

function ThemeButton({
  variant,
  onClick,
  label,
  children,
}: {
  variant: "light" | "dark"
  onClick: () => void
  label: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={
        variant === "light" ? "portal-theme-light" : "portal-theme-dark"
      }
      style={{
        width: 34,
        height: 34,
        borderRadius: 999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        border: "none",
      }}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  )
}
