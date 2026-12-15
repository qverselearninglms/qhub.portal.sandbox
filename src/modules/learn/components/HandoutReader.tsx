"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { handoutsApi } from "@/services/handoutsApi"

/**
 * The handout reader, lifted from Design's B211/B214 canvas — `rd.on`.
 *
 * === WHY THE COLOURS ARE LITERAL AND NOT TOKENS ===
 *
 * Every other surface in this module takes its colours from
 * `learn-tokens.css`. This one does not, and that is B211 §1: the reader has
 * "its own dark chrome in both themes". A token here would follow the
 * student's light/dark setting and give a page of printed text two different
 * surrounds — the page image itself is white in both. `LiveRoom` is the
 * existing precedent in this module for a full-bleed layer with literal dark
 * colours.
 *
 * === FIT WIDTH IS 720 CSS PX, WHICH IS NOT THE IMAGE'S WIDTH ===
 *
 * B214 §1 settles what 1600px meant: it is the RESOLUTION the server renders
 * at, not a display size. At 100% the page is laid out 720 CSS px wide, so the
 * 1600px image is drawn at about 2.2× density and stays sharp on a retina
 * screen. Rendering it at 1600 CSS px would have been a page wider than most
 * laptops.
 *
 * Narrower viewports take the viewport minus 40px instead, which is the
 * ruling's own figure and matches the 20px padding either side of the scroll
 * area.
 *
 * ZOOM IS RELATIVE TO FIT WIDTH, 50% to 200%, and above fit width the page
 * PANS rather than being cropped — hence a scrolling container and a page that
 * refuses to shrink (`flex: 0 0 auto`). The watermark needs no handling at all
 * here: it is burnt into the image server-side, so it scales with the page by
 * construction and no zoom can crop it away.
 *
 * === WHAT IT ASKS THE SERVER, AND WHY TWICE ===
 *
 * `GET /handouts/sales/{ref}` once, for the title, the lecturer and the page
 * count. Then `GET /handouts/sales/{ref}/pages/{n}/link` per page, because a
 * page link is signed and short-lived — it is minted for the page being read
 * rather than handed out for the whole handout at once, which is what stops a
 * bought handout becoming a shareable folder of images.
 *
 * That second call is why "Loading page n…" is a real state and not a
 * flourish.
 */

/** B214 §1 — the display width of a page at 100%. */
const FIT_WIDTH_PX = 720

/** The ruling's own figure: the scroll area's padding, both sides. */
const FIT_WIDTH_GUTTER_PX = 40

/** B214 §8 — below this the reader is the phone one. */
const PHONE_MAX_PX = 640

const ZOOM_MIN = 0.5
const ZOOM_MAX = 2
const ZOOM_STEP = 0.25

export function HandoutReader({
  saleRef,
  courseCode,
  onClose,
}: {
  saleRef: string
  /**
   * NOT ON THE READER'S OWN RESPONSE, and passed in rather than fetched. The
   * drawn subtitle is "{lecturer} · {course}", and `GET /handouts/sales/{ref}`
   * answers the handout's own questions — title, lecturer, pages — without the
   * course. The caller is the course page, so it already knows.
   */
  courseCode: string
  onClose: () => void
}) {
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(1)

  /*
   * MEASURED, NOT ASSUMED. Fit width needs the viewport, and the viewport is
   * not knowable during a server render — so this starts at the full 720 and
   * corrects on mount. Starting from the narrow case instead would flash a
   * small page on every desktop open.
   */
  const [viewport, setViewport] = useState<number | null>(null)

  useEffect(() => {
    const measure = () => setViewport(window.innerWidth)

    measure()
    window.addEventListener("resize", measure)

    return () => window.removeEventListener("resize", measure)
  }, [])

  const phone = viewport !== null && viewport < PHONE_MAX_PX

  const fitWidth =
    viewport === null
      ? FIT_WIDTH_PX
      : Math.min(FIT_WIDTH_PX, viewport - FIT_WIDTH_GUTTER_PX)

  const pageWidth = Math.round(fitWidth * zoom)

  const reader = useQuery({
    queryKey: ["handouts", "reader", saleRef] as const,
    queryFn: () => handoutsApi.reader(saleRef),
  })

  const pageLink = useQuery({
    queryKey: ["handouts", "reader", saleRef, "page", page] as const,
    queryFn: () => handoutsApi.pageLink(saleRef, page),
    enabled: reader.data?.ready === true,
    /*
     * NOT RETRIED. A refused page link is one of two refusals the server
     * distinguishes on purpose — 409 "still being prepared" or 404 "that page
     * is not in this handout" — and neither improves by asking again. The
     * drawn failure state has its own Try again button, which is the retry.
     */
    retry: false,
  })

  const pages = reader.data?.pages ?? null

  const goTo = useCallback(
    (n: number) => {
      if (pages === null) return

      setPage(Math.max(1, Math.min(pages, n)))
    },
    [pages]
  )

  /*
   * ESCAPE CLOSES IT. A full-screen layer with no keyboard way out is a trap
   * for anyone not using a mouse, and the drawn Close button is the only other
   * exit.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
      if (e.key === "ArrowLeft") goTo(page - 1)
      if (e.key === "ArrowRight") goTo(page + 1)
    }

    window.addEventListener("keydown", onKey)

    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, goTo, page])

  /*
   * SWIPE AND PINCH, B214 §8, built on pointer events so one pair of handlers
   * serves touch and trackpad alike.
   *
   * A SWIPE IS HORIZONTAL AND LONG. The threshold exists because the scroll
   * container is itself draggable at zoom: without it, panning a zoomed page
   * sideways would turn the page under the reader's finger.
   */
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const pinchStart = useRef<{ span: number; zoom: number } | null>(null)
  const swipeStart = useRef<{ x: number; y: number } | null>(null)

  const spanOf = () => {
    const [a, b] = Array.from(touches.current.values())

    return a === undefined || b === undefined
      ? 0
      : Math.hypot(a.x - b.x, a.y - b.y)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={reader.data?.title ?? "Handout"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "#0E1116",
        color: "#E6EAF0",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* --- top bar --------------------------------------------------- */}
      <div
        style={{
          height: 58,
          flex: "0 0 58px",
          display: "flex",
          alignItems: "center",
          gap: phone ? 10 : 14,
          padding: phone ? "0 12px" : "0 18px",
          borderBottom: "1px solid rgba(255,255,255,.08)",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{
            border: 0,
            background: "rgba(255,255,255,.08)",
            color: "#E6EAF0",
            borderRadius: 9,
            padding: phone ? "8px 11px" : "8px 12px",
            fontSize: 13,
            cursor: "pointer",
            flex: "0 0 auto",
          }}
        >
          {/* B214 §8 — the phone bar keeps the chevron and drops the word. */}
          {phone ? "‹" : "← Close"}
        </button>

        <div style={{ minWidth: 0, flex: phone ? 1 : "0 1 auto" }}>
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              maxWidth: phone ? "100%" : 340,
            }}
          >
            {reader.data?.title ?? "…"}
          </div>
          {!phone && (
            <div style={{ fontSize: 11.5, color: "#8E97A3" }}>
              {reader.data === undefined
                ? ""
                : `${reader.data.lecturer} · ${courseCode}`}
            </div>
          )}
        </div>

        {phone ? (
          /*
           * B214 §8 — ON A PHONE THE PAGER IS A READOUT, not a control. The
           * input and the zoom buttons go; the slider at the foot and the
           * swipe take over, which is where a thumb already is.
           */
          <span
            className="mono"
            style={{ fontSize: 13, color: "#8E97A3", flex: "0 0 auto" }}
          >
            {page} / {pages ?? "…"}
          </span>
        ) : (
          <>
            <div
              style={{
                margin: "0 auto",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <button
                type="button"
                onClick={() => goTo(page - 1)}
                aria-label="Previous page"
                aria-disabled={page > 1 ? "false" : "true"}
                style={{
                  width: 34,
                  height: 34,
                  border: 0,
                  borderRadius: 9,
                  background: "rgba(255,255,255,.08)",
                  color: page > 1 ? "#E6EAF0" : "#4A525E",
                  fontSize: 16,
                  cursor: "pointer",
                }}
              >
                ‹
              </button>

              <input
                value={page}
                onChange={(e) => {
                  const n = parseInt(e.target.value.replace(/[^0-9]/g, ""), 10)

                  if (!Number.isNaN(n)) goTo(n)
                }}
                aria-label="Page number"
                inputMode="numeric"
                className="mono"
                style={{
                  width: 54,
                  textAlign: "center",
                  border: "1px solid rgba(255,255,255,.16)",
                  background: "rgba(255,255,255,.06)",
                  color: "#E6EAF0",
                  borderRadius: 8,
                  padding: "7px 6px",
                  fontSize: 13,
                  outline: "none",
                }}
              />

              <span className="mono" style={{ fontSize: 13, color: "#8E97A3" }}>
                / {pages ?? "…"}
              </span>

              <button
                type="button"
                onClick={() => goTo(page + 1)}
                aria-label="Next page"
                aria-disabled={
                  pages !== null && page < pages ? "false" : "true"
                }
                style={{
                  width: 34,
                  height: 34,
                  border: 0,
                  borderRadius: 9,
                  background: "rgba(255,255,255,.08)",
                  color: pages !== null && page < pages ? "#E6EAF0" : "#4A525E",
                  fontSize: 16,
                  cursor: "pointer",
                }}
              >
                ›
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) =>
                    Math.max(ZOOM_MIN, Math.round((z - ZOOM_STEP) * 100) / 100)
                  )
                }
                aria-label="Zoom out"
                style={zoomButton}
              >
                −
              </button>
              <span
                className="mono"
                style={{
                  width: 48,
                  textAlign: "center",
                  fontSize: 12.5,
                }}
              >
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) =>
                    Math.min(ZOOM_MAX, Math.round((z + ZOOM_STEP) * 100) / 100)
                  )
                }
                aria-label="Zoom in"
                style={zoomButton}
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                style={{
                  border: 0,
                  borderRadius: 8,
                  background: "rgba(255,255,255,.08)",
                  color: "#E6EAF0",
                  fontSize: 12.5,
                  padding: "8px 10px",
                  cursor: "pointer",
                }}
              >
                Fit width
              </button>
            </div>
          </>
        )}
      </div>

      {/* --- the page ---------------------------------------------------- */}
      <div
        style={{
          flex: 1,
          overflow: "auto",
          padding: phone ? "14px 12px 20px" : "28px 20px 40px",
          display: "flex",
          justifyContent: "center",
        }}
        onPointerDown={(e) => {
          touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

          if (touches.current.size === 1) {
            swipeStart.current = { x: e.clientX, y: e.clientY }
          }

          if (touches.current.size === 2) {
            pinchStart.current = { span: spanOf(), zoom }
            swipeStart.current = null
          }
        }}
        onPointerMove={(e) => {
          if (!touches.current.has(e.pointerId)) return

          touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

          const start = pinchStart.current

          if (touches.current.size === 2 && start !== null && start.span > 0) {
            const next = (start.zoom * spanOf()) / start.span

            setZoom(
              Math.max(
                ZOOM_MIN,
                Math.min(ZOOM_MAX, Math.round(next * 100) / 100)
              )
            )
          }
        }}
        onPointerUp={(e) => {
          const from = swipeStart.current

          touches.current.delete(e.pointerId)

          if (touches.current.size === 0) pinchStart.current = null

          if (from === null) return

          swipeStart.current = null

          const dx = e.clientX - from.x
          const dy = e.clientY - from.y

          /*
           * HORIZONTAL AND DECISIVE. 60px, and further across than down —
           * otherwise a thumb scrolling a tall page would turn it.
           */
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
            goTo(dx < 0 ? page + 1 : page - 1)
          }
        }}
        onPointerCancel={(e) => {
          touches.current.delete(e.pointerId)
          swipeStart.current = null
          pinchStart.current = null
        }}
      >
        <PageSurface
          width={pageWidth}
          page={page}
          url={pageLink.data?.url}
          loading={reader.isPending || pageLink.isPending}
          failed={reader.isError || pageLink.isError}
          notReady={reader.data?.ready === false}
          onRetry={() => void pageLink.refetch()}
        />
      </div>

      {/* --- the foot ----------------------------------------------------- */}
      {phone && pages !== null && pages > 1 && (
        <div style={{ padding: "10px 20px 4px", flex: "0 0 auto" }}>
          <input
            type="range"
            min={1}
            max={pages}
            value={page}
            onChange={(e) => goTo(Number(e.target.value))}
            aria-label="Page"
            style={{ width: "100%", accentColor: "#7C5CFF" }}
          />
        </div>
      )}

      <div
        style={{
          height: 38,
          flex: "0 0 38px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: phone ? "0 12px" : "0 18px",
          borderTop: "1px solid rgba(255,255,255,.08)",
          fontSize: 11.5,
          color: "#8E97A3",
        }}
      >
        {/*
         * B214 §8 — the phone line is the short one. Both say the same two
         * things; the long one has room to say them in sentences.
         */}
        <span>
          {phone
            ? "No download · your name is on every page"
            : "Download and print are off for handouts. Every page carries your name and matric."}
        </span>
      </div>
    </div>
  )
}

const zoomButton = {
  width: 32,
  height: 32,
  border: 0,
  borderRadius: 8,
  background: "rgba(255,255,255,.08)",
  color: "#E6EAF0",
  fontSize: 16,
  cursor: "pointer",
} as const

/**
 * The page itself, in its three drawn states.
 *
 * ONE ASPECT RATIO FOR ALL THREE — 1 / 1.414, which is A4. The loading and
 * failure states are the same shape as the page so the layout does not jump as
 * one replaces another, and that is the canvas's own choice.
 */
function PageSurface({
  width,
  page,
  url,
  loading,
  failed,
  notReady,
  onRetry,
}: {
  width: number
  page: number
  url: string | undefined
  loading: boolean
  failed: boolean
  notReady: boolean
  onRetry: () => void
}) {
  const frame = {
    width,
    aspectRatio: "1 / 1.414",
    flex: "0 0 auto",
    borderRadius: 4,
    background: "#1A1F27",
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    color: "#8E97A3",
    fontSize: 13,
  }

  /*
   * STILL BEING PREPARED IS NOT A FAILURE, and the server keeps them apart on
   * purpose: 409 for a handout whose pages are not written yet, 404 for a page
   * that does not exist. A reader that showed "didn't load" for the first
   * would invite a student to retry something that needs no retrying — see the
   * note on `Handout::isRendered()`, which exists for this distinction.
   */
  if (notReady) {
    return (
      <div role="status" style={frame}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "#E6EAF0" }}>
          Still being prepared
        </div>
        <div
          style={{
            maxWidth: 320,
            textAlign: "center",
            lineHeight: 1.5,
            padding: "0 30px",
          }}
        >
          This handout is still being made ready to read. Your purchase is safe;
          nothing needs paying again.
        </div>
      </div>
    )
  }

  if (failed) {
    return (
      <div role="alert" style={frame}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "#E6EAF0" }}>
          Page {page} didn&apos;t load
        </div>
        <div
          style={{
            maxWidth: 320,
            textAlign: "center",
            lineHeight: 1.5,
            padding: "0 30px",
          }}
        >
          Check your connection, then try again. Your purchase is safe; nothing
          needs paying again.
        </div>
        <button
          type="button"
          onClick={onRetry}
          style={{
            marginTop: 8,
            border: 0,
            background: "#5897F2",
            color: "#fff",
            borderRadius: 9,
            padding: "9px 16px",
            fontSize: 13,
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </div>
    )
  }

  if (loading || url === undefined) {
    return (
      <div role="status" style={frame}>
        <div
          style={{
            width: 26,
            height: 26,
            borderRadius: 99,
            border: "2.5px solid rgba(255,255,255,.16)",
            borderTopColor: "#5897F2",
            animation: "qhub-handout-spin .8s linear infinite",
          }}
        />
        Loading page {page}…
      </div>
    )
  }

  return (
    /*
     * THE WATERMARK IS NOT DRAWN HERE. It is burnt into the image the server
     * renders, which is why it scales with the page and why no amount of
     * zooming, cropping or element-inspecting removes it. The canvas draws a
     * mock page with a mock watermark overlay because a canvas has no server;
     * reproducing that overlay in the real reader would put a REMOVABLE copy
     * over an unremovable one.
     */
    /*
     * A PLAIN <img>, NOT next/image, and deliberately.
     *
     * The optimizer would have to fetch this itself, and it cannot: the URL is
     * signed, short-lived and scoped to one student. Worse, optimizing means
     * re-encoding — and what would be re-encoded is a page with a watermark
     * burnt into it, carrying this student's name and matric. Re-compressing
     * the one thing on the page that must survive is the wrong trade for a
     * smaller file.
     */
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={`Page ${page}`}
      width={width}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        width,
        aspectRatio: "1 / 1.414",
        flex: "0 0 auto",
        background: "#FFFFFF",
        borderRadius: 3,
        boxShadow: "0 10px 40px rgba(0,0,0,.5)",
        userSelect: "none",
        display: "block",
      }}
      draggable={false}
    />
  )
}
