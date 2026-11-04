"use client"

import { useEffect, useState, type ReactNode } from "react"

import {
  DRAWER_FAILED_TITLE,
  DRAWER_SKELETON_BARS,
  DRAWER_SKELETON_TILES,
  drawerFailureBody,
  drawerLoadingLine,
  drawerRetryLabel,
} from "@/modules/institutions/drawer/drawer-read-state"

/**
 * The drawer's shell — B163.
 *
 * WHY THIS IS ITS OWN COMPONENT. The canvas draws the loading and failure
 * states as overlays INSIDE one panel (MI:2376, 2391: `position:absolute;
 * inset:0; z-index:5`), not as three panels that take turns. That is not a
 * stylistic detail: a shell per state would unmount one fixed panel and mount
 * another on every transition, so the drawer would slide out and back in the
 * moment the first read landed. One shell owns the slide; only its contents
 * change.
 *
 * `overlays` renders INSIDE the fixed root and OUTSIDE the panel, which is
 * where the drawer's dialogs already live and have to stay: the panel carries
 * a `transform`, and a transformed ancestor becomes the containing block for
 * its `position: fixed` descendants AND clips them with its `overflow:
 * hidden`. Moving a dialog inside the panel would trap it there.
 */
export function InstitutionDrawerShell({
  ariaLabel,
  overlays,
  alreadyOpen = false,
  children,
}: {
  ariaLabel: string
  overlays?: ReactNode
  /**
   * A shell for this same drawer is already on screen and open — B163.
   *
   * The loading and failure states are one component and the loaded record is
   * another, so the swap between them unmounts one fixed panel and mounts the
   * next. Left to animate, the panel would slide out and back in the moment
   * the first read landed. With this set the incoming panel renders already
   * at rest, so the operator sees the contents change and the panel hold
   * still — which is what the canvas draws, where all three states are
   * overlays inside ONE panel.
   */
  alreadyOpen?: boolean
  children: ReactNode
}) {
  // Mounted closed, then opened on the next frame, so the transform actually
  // animates instead of rendering already-open — unless a shell for this
  // drawer is already open, in which case there is nothing to animate.
  const [shown, setShown] = useState(alreadyOpen)

  useEffect(() => {
    if (alreadyOpen) return

    const id = requestAnimationFrame(() => setShown(true))

    return () => cancelAnimationFrame(id)
  }, [alreadyOpen])

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 100 }}>
      {/*
        THE DIM IS DECORATION, not a control: a plain div, so there is nothing
        here to click, nothing in the tab order and nothing for a screen
        reader to announce as a second Close.
      */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
          opacity: shown ? 1 : 0,
          transition: "opacity .34s",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          width: "calc(95vw / var(--zoom))",
          background: "var(--bg)",
          borderLeft: "1px solid var(--drawer-edge)",
          boxShadow: "-30px 0 70px rgba(8,12,18,.3)",
          transform: shown ? "translateX(0)" : "translateX(100%)",
          transition: "transform .4s cubic-bezier(.32,.72,.28,1)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {children}
      </div>

      {overlays}
    </div>
  )
}

/** The ✕ both read states carry, drawn identically in each (MI:2380, 2394). */
function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      title="Close"
      style={{
        width: 38,
        height: 38,
        borderRadius: 11,
        border: "1px solid var(--line-strong)",
        background: "var(--panel)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        fontSize: 15,
        color: "var(--txt2)",
      }}
    >
      ✕
    </button>
  )
}

/** One muted bar of the skeleton. */
function Bar({ width, height }: { width: string | number; height: number }) {
  return (
    <div
      aria-hidden="true"
      style={{
        height,
        width,
        borderRadius: 6,
        background: "var(--panel)",
      }}
    />
  )
}

/**
 * §1 — the first open, with nothing to show yet (MI:2376-2389).
 *
 * "The drawer opens immediately. It never renders nothing." No spinner and no
 * timer copy: a header with two muted bars and a working Close, a left rail of
 * eight muted bars, four tile shapes and one card shape.
 */
export function InstitutionDrawerLoading({
  name,
  onClose,
}: {
  name: string | null
  onClose: () => void
}) {
  const line = drawerLoadingLine(name)

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 5,
        background: "var(--bg)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "18px 26px",
          borderBottom: "1px solid var(--line-strong)",
        }}
      >
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <Bar width={240} height={18} />
          <div
            aria-hidden="true"
            style={{
              height: 11,
              width: 380,
              maxWidth: "70%",
              borderRadius: 6,
              background: "var(--panel)",
            }}
          />
        </div>

        <CloseButton onClose={onClose} />
      </div>

      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <div
          style={{
            width: 220,
            flex: "0 0 220px",
            borderRight: "1px solid var(--line)",
            padding: "18px 14px",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {DRAWER_SKELETON_BARS.map((width, at) => (
            <Bar key={at} width={width} height={12} />
          ))}
        </div>

        <div
          style={{
            flex: 1,
            padding: "22px 26px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, minmax(0,1fr))",
              gap: 12,
            }}
          >
            {DRAWER_SKELETON_TILES.map((tile) => (
              <div
                key={tile}
                aria-hidden="true"
                style={{
                  height: 78,
                  borderRadius: 14,
                  background: "var(--card)",
                  boxShadow: "var(--shadow-card)",
                }}
              />
            ))}
          </div>

          <div
            aria-hidden="true"
            style={{
              height: 220,
              borderRadius: 16,
              background: "var(--card)",
              boxShadow: "var(--shadow-card)",
            }}
          />

          {line !== null && (
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>{line}</div>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * §2 — the read failed, or the cache was evicted with no data (MI:2391-2403).
 *
 * The URL keeps `/platform/{id}` throughout, so a reload is never the only way
 * back; "Back to institutions" is the drawn way, and it closes the drawer and
 * clears `openId` like any other Close.
 */
export function InstitutionDrawerFailure({
  name,
  why,
  retrying,
  onRetry,
  onClose,
}: {
  name: string | null
  why: string
  retrying: boolean
  onRetry: () => void
  onClose: () => void
}) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 5,
        background: "var(--bg)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "18px 26px",
          borderBottom: "1px solid var(--line-strong)",
        }}
      >
        <div style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>
          {name ?? ""}
        </div>

        <CloseButton onClose={onClose} />
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "72px 26px",
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: "100%",
            background: "var(--card)",
            border: "1px solid var(--line-strong)",
            borderRadius: 14,
            padding: "24px 24px 20px",
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            {DRAWER_FAILED_TITLE}
          </div>

          <div
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              marginTop: 6,
              lineHeight: 1.55,
            }}
          >
            {drawerFailureBody(why)}
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              style={{
                background: "var(--accent)",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                border: "none",
                cursor: retrying ? "default" : "pointer",
              }}
            >
              {drawerRetryLabel(retrying)}
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                background: "transparent",
                border: "1px solid var(--line-strong)",
                padding: "9px 16px",
                borderRadius: 10,
                cursor: "pointer",
              }}
            >
              Back to institutions
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
