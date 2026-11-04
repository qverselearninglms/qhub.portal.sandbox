"use client"

import { useState } from "react"

import { sizeLength } from "@/modules/platform-media/components/MediaLibrary"
import {
  mediaStorageOff,
  NO_OBJECT_STORAGE,
} from "@/modules/platform-media/components/UploadMediaDialog"
import { useMediaLibrary } from "@/modules/platform-media/hooks/use-media"
import type { MediaItem, MediaKind } from "@/modules/platform-media/types"
import { useNavCounts } from "@/modules/platform-nav/use-nav-counts"

const GRID = "minmax(200px,2fr) .8fr 1fr .8fr 100px"

const FILTERS: Array<{ key: "" | MediaKind; label: string }> = [
  { key: "", label: "All" },
  { key: "VIDEO", label: "Video" },
  { key: "AUDIO", label: "Audio" },
  { key: "PDF", label: "PDF" },
]

/**
 * The TYPE cell's word — `m.type` in the drawn rows, which are TITLE CASE
 * ("Video", "Audio").
 *
 * The cell showed the wire enum straight through, so it read VIDEO where the
 * canvas draws Video — and the filter chips directly above it were already
 * using the drawn casing, so one tab spelled the same concept two ways.
 *
 * READ OFF `FILTERS`, not a second table: those labels are the same drawn
 * words, and a separate map would be a second answer to "what is this kind
 * called". A kind with no chip falls back to the wire value rather than being
 * given an invented title — the filter row is the drawn vocabulary, and
 * anything outside it has none.
 */
function kindLabel(kind: MediaKind): string {
  return FILTERS.find((filter) => filter.key === kind)?.label ?? kind
}

/**
 * The footnote, in the draft's words (MI:3243).
 *
 * A constant rather than JSX text so the apostrophe is the straight one the
 * canvas draws: `&rsquo;` is what JSX needs to carry an apostrophe in text,
 * and it renders a curly quote this surface never asked for.
 */
export const MEDIA_TAB_FOOTNOTE =
  "Delivery follows the level targeting · opening any item from the tenant side is written to the school's audit log"

/**
 * The subtitle under the tab title (MI:6852).
 *
 * The count is the school's whole shelf, not the rows on this page: the
 * drawer asks for 32 at a time and a school can hold more than that, so
 * counting what came back would understate it.
 *
 * It does not move with the chips, because the sentence it sits in does not
 * narrow with them: the draft builds this line from a list filtered only by
 * institution (MI:6852) while the rows beside it add the type filter
 * (MI:6858). Counting the filtered list would have the tab describe three
 * audio files as "video, audio and PDF", and redefine the number every time
 * a chip moved.
 */
export function mediaSubtitle(total: number): string {
  return `${total} items · video, audio and PDF · uploaded from the platform media library`
}

/**
 * The TARGET cell (MI:6860).
 *
 * An estate-wide item's levels are prefixed with "All institutions · ", so
 * one cell carries both halves of where it lands: every school, and which
 * levels inside them. The marker used to sit in the by-line under the title,
 * where it read as though "all institutions" were the credit.
 */
export function targetCell(
  item: Pick<MediaItem, "estateWide" | "levelLabels">
): string {
  const levels = item.levelLabels.join(" · ")

  if (!item.estateWide) return levels === "" ? "—" : levels

  // No trailing separator with nothing after it: the prefix is the whole
  // answer when no level is recorded.
  return levels === "" ? "All institutions" : `All institutions · ${levels}`
}

/**
 * The row's by-line: who is credited, and who put it there (G21; the drawn
 * shapes are MI:5375 and MI:7706, drawn into this row at MI:3230).
 *
 * The draft credits the tutor and names the uploader in one line, and says
 * so plainly when no tutor was credited — an upload with no lecturer behind
 * it is a fact about the recording, not a blank. Neither known is the only
 * case that renders "—": inventing a credit is worse than admitting one is
 * missing, and claiming an uploader we were not told is inventing one.
 */
export function byLine(item: Pick<MediaItem, "tutor" | "uploadedBy">): string {
  const tutor = item.tutor ?? ""
  const uploadedBy = item.uploadedBy ?? ""

  if (uploadedBy === "") return tutor === "" ? "—" : tutor

  return tutor === ""
    ? `Uploaded by ${uploadedBy} · no tutor credited`
    : `${tutor} · uploaded by ${uploadedBy}`
}

/**
 * What this school can see, lifted from the draft.
 *
 * Its own uploads AND the estate-wide ones — the server's visibleTo() answers
 * both halves, which is the point: filtering to this tenant alone would hide
 * every lecture uploaded for all institutions from the school it was meant
 * for, and the omission would look like an empty shelf rather than a bug.
 */
export function MediaTab({ tenantId }: { tenantId: number }) {
  const [kind, setKind] = useState<"" | MediaKind>("")

  // The same answer the nav reads — one query key, so this is the cached one
  // the shell already holds rather than a second request.
  const { data: counts } = useNavCounts(true)

  const { data, isPending } = useMediaLibrary({
    institution: tenantId,
    kind: kind === "" ? undefined : kind,
    perPage: 32,
  })

  // The shelf the subtitle counts: this school's media, whatever chip is
  // pressed. A question of its own, asked separately, so pressing Audio
  // cannot rewrite the sentence — one row is fetched and thrown away; only
  // meta.total is read.
  const { data: shelf } = useMediaLibrary({
    institution: tenantId,
    perPage: 1,
  })

  // No object storage, so there is no shelf behind this tab — and ruling 27
  // (README:1515-1518) says so out loud rather than standing the tab down, as
  // D-42 had it. The title stays: what is missing is the shelf, not the
  // section. The line sits in the tab's own empty-state treatment, because
  // that is the shape this surface already uses for "nothing to show".
  //
  // After every hook — both list queries — so React calls them in the same
  // order on every render.
  if (mediaStorageOff(counts?.mediaStorageConfigured)) {
    return (
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "18px 22px",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          Media attached to this school
        </div>

        <div
          style={{
            padding: "24px 2px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          {NO_OBJECT_STORAGE}
        </div>
      </div>
    )
  }

  const rows = data?.data ?? []

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 4,
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>
            Media attached to this school
          </div>
          {/* Nothing is said until the count is known: a subtitle reading
              "0 items" while the first page is still in flight states
              something false about the shelf. */}
          {shelf !== undefined && (
            <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
              {mediaSubtitle(shelf.meta.total)}
            </div>
          )}
        </div>

        <div style={{ marginLeft: "auto", display: "flex", gap: 7 }}>
          {FILTERS.map((f) => {
            const on = kind === f.key

            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setKind(f.key)}
                style={{
                  fontSize: 12,
                  fontWeight: 500,
                  padding: "7px 12px",
                  borderRadius: 9,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  color: on ? "var(--accent)" : "var(--txt3)",
                  background: on ? "var(--accent-soft)" : "transparent",
                  border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                }}
              >
                {f.label}
              </button>
            )
          })}
        </div>
      </div>

      {rows.map((m) => (
        <div
          key={m.id}
          style={{
            display: "grid",
            gridTemplateColumns: GRID,
            gap: 14,
            padding: "13px 2px",
            borderBottom: "1px solid var(--line)",
            alignItems: "center",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              minWidth: 0,
            }}
          >
            <div
              style={{
                width: 34,
                height: 24,
                flex: "0 0 34px",
                borderRadius: 6,
                background: tone(m.kind).bg,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke={tone(m.kind).fg}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={GLYPH[m.kind]} />
              </svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {m.title}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                {byLine(m)}
              </div>
            </div>
          </div>

          <div
            className="qhub-mono"
            style={{ fontSize: 11, color: tone(m.kind).fg }}
          >
            {kindLabel(m.kind)}
          </div>

          {/* Says where it lands: a lecture that reaches this school because
              it was sent to everybody is a different fact from one uploaded
              for this school alone. */}
          <div
            style={{ fontSize: 12, color: "var(--accent)", fontWeight: 500 }}
          >
            {targetCell(m)}
          </div>

          <div style={{ fontSize: 12, color: "var(--txt3)" }}>
            {sizeLength(m)}
          </div>

          <div style={{ textAlign: "right" }}>
            <span
              className="qhub-mono"
              title={m.failedReason ?? undefined}
              style={{
                fontSize: 10,
                letterSpacing: ".07em",
                padding: "4px 9px",
                borderRadius: 999,
                whiteSpace: "nowrap",
                ...statusTone(m.status),
              }}
            >
              {m.status}
            </span>
          </div>
        </div>
      ))}

      {!isPending && rows.length === 0 && (
        <div
          style={{
            padding: "24px 2px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          Nothing here yet — media uploaded from the library and targeted to
          this school (or to all institutions) appears here.
        </div>
      )}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
        {MEDIA_TAB_FOOTNOTE}
      </div>
    </div>
  )
}

const GLYPH: Record<MediaKind, string> = {
  VIDEO: "M3 5h18v14H3zM10 9.5l5 2.5-5 2.5z",
  AUDIO:
    "M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zm12-2a3 3 0 11-6 0 3 3 0 016 0z",
  PDF: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6",
}

function tone(kind: MediaKind): { fg: string; bg: string } {
  switch (kind) {
    case "VIDEO":
      return { fg: "var(--accent)", bg: "var(--accent-soft)" }
    case "AUDIO":
      return { fg: "var(--series2)", bg: "var(--warn-bg)" }
    default:
      return { fg: "var(--neg)", bg: "var(--neg-bg)" }
  }
}

function statusTone(status: MediaItem["status"]): {
  color: string
  background: string
} {
  switch (status) {
    case "READY":
      return { color: "var(--accent)", background: "var(--good-bg)" }
    case "PROCESSING":
      return { color: "var(--series2)", background: "var(--warn-bg)" }
    default:
      return { color: "var(--neg)", background: "var(--neg-bg)" }
  }
}
