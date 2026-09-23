"use client"

import { useEffect, useRef } from "react"

import type { MediaItem } from "@/modules/learn/components/MediaLibrary"
import { useEscape } from "@/modules/learn/useEscape"

/**
 * One media item, opened.
 *
 * The shelf had no way to open anything at all — the rows were inert, and the
 * component carried a note that a button had been removed because the canvas
 * drew none. Bundle 54 drew the affordance and bundle 55 drew what it opens.
 *
 * FOUR STATES, and the first of them is the only one reachable today. No
 * object storage is provisioned anywhere in this estate, so every item's `url`
 * is null and every open lands on the not-yet card. That is the point of
 * gating the three player branches behind the url rather than behind the kind:
 * a row with nothing behind it can never reach a black player.
 */
export function MediaViewer({
  item,
  url,
  onClose,
  onOpenPdf,
}: {
  item: MediaItem
  /** Minted per item, by the server, when it was opened. Null until storage exists. */
  url: string | null
  onClose: () => void
  /** Opens the document in its own tab. Absent when there is nothing to open. */
  onOpenPdf: (() => void) | undefined
}) {
  useEscape(onClose)

  const player = useRef<HTMLVideoElement | HTMLAudioElement | null>(null)

  /**
   * The source is set on the element rather than rendered as an attribute.
   *
   * A signed link is a short-lived credential. Putting it in the markup leaves
   * it in the DOM for anything that reads the page — and in a screenshot, or a
   * copied element, it is a live grant until it expires.
   */
  useEffect(() => {
    const el = player.current

    if (el === null || url === null) return

    el.src = url

    return () => {
      el.removeAttribute("src")
      el.load()
    }
  }, [url])

  const playable = url !== null

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(10,14,20,.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "Geist, sans-serif",
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={item.title}
        style={{
          width: 720,
          maxWidth: "calc(92vw / var(--zoom, 1))",
          background: "var(--surface-solid)",
          borderRadius: 20,
          boxShadow: "var(--shadow-pop)",
          padding: "22px 24px",
          color: "var(--txt)",
        }}
        onClick={(e) => e.stopPropagation()}
        // Defence in depth, and deliberately NOT claimed as bundle 65 #8
        // (README:1419): that ruling is about controls, and this is a
        // role="dialog" container with no tabIndex and no action of its own.
        // Nothing dismisses this viewer from the keyboard today — the
        // backdrop above carries onClick and no key handler, and both
        // controls in here (Close and the PDF open) are real <button>s, so
        // an Enter or a Space on either already arrives as a bubbling click
        // that the onClick above stops. The twin costs nothing and keeps the
        // guard honest if the backdrop ever listens for keys. No
        // preventDefault: a container must not swallow the activation of the
        // control inside it. Escape is left out on purpose — it has to reach
        // the document listener useEscape installs, or this viewer stops
        // closing on it.
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") e.stopPropagation()
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 15,
                fontWeight: 600,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {item.title}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 2 }}>
              {meta(item)} · this open is logged
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{
              marginLeft: "auto",
              fontSize: 13,
              color: "var(--txt3)",
              cursor: "pointer",
              padding: "4px 8px",
              background: "transparent",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            ✕
          </button>
        </div>

        {!playable && (
          <div
            style={{
              background: "var(--panel)",
              borderRadius: 12,
              marginTop: 14,
              padding: "30px 16px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 500 }}>
              This item isn&apos;t playable yet
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 5,
                lineHeight: 1.6,
                maxWidth: 380,
                marginLeft: "auto",
                marginRight: "auto",
              }}
            >
              Your institution&apos;s media storage is still being set up — the
              file is catalogued but not yet streamable. It plays from this same
              card the moment storage is live.
            </div>
          </div>
        )}

        {playable && item.type === "Video" && (
          <div
            style={{
              aspectRatio: "16/9",
              background: "#0C1118",
              borderRadius: 12,
              marginTop: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <video
              ref={player as React.RefObject<HTMLVideoElement>}
              controls
              playsInline
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 12,
                objectFit: "contain",
              }}
            />
          </div>
        )}

        {playable && item.type === "Audio" && (
          <div
            style={{
              background: "var(--panel)",
              borderRadius: 12,
              marginTop: 14,
              padding: "18px 16px",
            }}
          >
            <audio
              ref={player as React.RefObject<HTMLAudioElement>}
              controls
              style={{ width: "100%" }}
            />
          </div>
        )}

        {playable && item.type === "PDF" && onOpenPdf !== undefined && (
          <div
            style={{
              background: "var(--panel)",
              borderRadius: 12,
              marginTop: 14,
              padding: "26px 16px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 500 }}>
              Opens as a document
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 4 }}>
              The PDF opens in its own tab — the download is logged like any
              open.
            </div>
            <button
              type="button"
              onClick={onOpenPdf}
              style={{
                display: "inline-block",
                marginTop: 12,
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 18px",
                borderRadius: 10,
                cursor: "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Open PDF
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * "CSC101 · 1h 42m · Week 6" — the course only when there is one.
 *
 * The separator goes with the part it separates, so an item attached to no
 * course does not open with a stray middle dot.
 */
function meta(item: MediaItem): string {
  return [item.course, item.meta].filter((part) => part !== "").join(" · ")
}
