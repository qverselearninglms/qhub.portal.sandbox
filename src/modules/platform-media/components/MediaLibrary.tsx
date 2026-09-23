"use client"

import { useState } from "react"

import { dayWat } from "@/lib/datetime"
import { useInstitutions } from "@/modules/institutions/hooks/use-institutions"
import {
  mediaStorageOff,
  NO_OBJECT_STORAGE,
  UploadMediaDialog,
} from "@/modules/platform-media/components/UploadMediaDialog"
import { useMediaLibrary } from "@/modules/platform-media/hooks/use-media"
import type {
  MediaItem,
  MediaKind,
  MediaStats,
} from "@/modules/platform-media/types"
import { useNavCounts } from "@/modules/platform-nav/use-nav-counts"

const GRID = "minmax(220px,2fr) 1.4fr 1fr .8fr .9fr 110px"

/** Eight to a page, as drawn. */
export const MEDIA_PER_PAGE = 8

/** What the list is narrowed by. A page number means nothing outside it. */
export interface MediaFilters {
  institution: number | ""
  search: string
}

/** What the list shows: its filters and the page turned under them. */
export interface MediaView {
  filters: MediaFilters
  page: number
}

/** The whole library, from the first page. */
export const MEDIA_VIEW_START: MediaView = {
  filters: { institution: "", search: "" },
  page: 1,
}

/**
 * Narrow the list.
 *
 * Any change to the search or the institution starts again at page one, as
 * the draft's pager does (MI:7630-7631) — page 3 of one search is not page 3
 * of the next, and may not exist at all. The reset is part of the change
 * itself, so putting a filter back does not bring the old page back.
 */
export function refilter(
  view: MediaView,
  change: Partial<MediaFilters>
): MediaView {
  return { filters: { ...view.filters, ...change }, page: 1 }
}

/** Turn to a page, held between the first and the last. */
export function turnPage(
  view: MediaView,
  next: number,
  lastPage: number
): MediaView {
  return { ...view, page: Math.min(Math.max(1, next), lastPage) }
}

/** The request for one page of the library under these filters. */
export function mediaListParams(filters: MediaFilters, page: number) {
  const search = filters.search.trim()

  return {
    institution: filters.institution,
    search: search === "" ? undefined : search,
    perPage: MEDIA_PER_PAGE,
    page,
  }
}

/** The pager's label, in the draft's words. */
export function pageLabel(page: number, lastPage: number): string {
  return `Page ${page} of ${lastPage}`
}

/**
 * The SIZE · LENGTH cell.
 *
 * Length is left off until the transcode has measured it. The check is
 * `!= null` on purpose: a payload that omits the field altogether (undefined)
 * is just as unmeasured as one that sends null, and letting it through
 * printed "NaNm" on every row.
 */
export function sizeLength(
  item: Pick<MediaItem, "bytes" | "durationSeconds">
): string {
  return item.durationSeconds != null
    ? `${formatBytes(item.bytes)} · ${runtime(item.durationSeconds)}`
    : formatBytes(item.bytes)
}

/** One cell of the stat strip: a figure, and the drawn line beside it. */
export interface MediaStatCell {
  label: string
  value: string
  /** The line the draft sets beside the figure (MI:7625-7628). */
  delta: string
  /** Set only where the draft tones the figure itself. */
  tone?: string
}

/**
 * The stat strip, in the draft's labels and deltas (MI:7625-7628).
 *
 * Three of the four deltas are fixed prose — they say what the figure above
 * them means rather than how it moved — and only the video count carries a
 * measured one, `stats.videosThisWeek` counted over the same population as
 * the figure it sits under.
 *
 * The figures read zero rather than "—" before the first page lands: the
 * strip is drawn from the same answer as the rows, so em-dashes here would
 * only ever flash for the length of one request, and a library that really
 * holds nothing does read zero.
 *
 * The estate-wide count that used to ride on the last cell is gone: the
 * draft gives that slot to "targeted delivery" (G20), and the reach of
 * estate-wide uploads is stated on every row that has it ("All institutions"
 * in the INSTITUTION · TARGET cell) rather than summed here.
 */
export function mediaStatStrip(stats: MediaStats | undefined): MediaStatCell[] {
  const processing = stats?.processing ?? 0

  return [
    {
      label: "Videos in the library",
      value: String(stats?.videos ?? 0),
      delta: `+${stats?.videosThisWeek ?? 0} this week`,
    },
    {
      label: "Storage used",
      value: formatBytes(stats?.storageBytes ?? 0),
      delta: "of tenant media pool",
    },
    {
      label: "Transcoding now",
      value: String(processing),
      delta: "flips to READY",
      // Toned only while something is actually in the encoder, as drawn.
      ...(processing > 0 ? { tone: "var(--warn)" } : {}),
    },
    {
      label: "Institutions covered",
      value: String(stats?.institutionsCovered ?? 0),
      delta: "targeted delivery",
    },
  ]
}

/**
 * The count beside the layout toggle (MI:7633).
 *
 * "{shown} of {matching} videos": the rows on the page, and everything the
 * filters match. The draft counts against the whole library because its list
 * is in the browser; here the pager is the server's, and the only two numbers
 * on the wire are this page and the matching total — so the denominator is
 * the one the filters produced, which is also the library total when nothing
 * is filtered.
 */
export function countLabel(shown: number, matching: number): string {
  return `${shown} of ${matching} videos`
}

/**
 * The row's by-line: who is credited, and who put it there (G21, MI:7706).
 *
 * The draft credits the tutor and names the uploader in one line, and says
 * plainly when no tutor was credited — an upload with no lecturer behind it
 * is a fact about the recording, not a blank. Neither known is the only case
 * that renders "—": claiming an uploader we were not told is inventing one.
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
 * The media library, lifted from the draft.
 *
 * Every row states who it reaches — the institution and the levels — because
 * that pair is the whole point of an upload here and getting it wrong is not
 * visible anywhere else.
 */
export function MediaLibrary() {
  const [view, setView] = useState<MediaView>(MEDIA_VIEW_START)
  const [layout, setLayout] = useState<"list" | "grid">("list")
  const [uploading, setUploading] = useState(false)

  // The shell's nav already asks for these and shares this query key, so
  // this reads the cached answer rather than firing a second request.
  const { data: counts } = useNavCounts(true)
  const { data: institutionPage } = useInstitutions()
  const institutions = institutionPage?.data ?? []
  const { filters, page } = view
  const { data, isPending, isPlaceholderData } = useMediaLibrary(
    mediaListParams(filters, page)
  )

  const rows = data?.data ?? []
  const strip = mediaStatStrip(data?.meta.stats)
  const total = data?.meta.total ?? 0
  const lastPage = Math.max(1, data?.meta.lastPage ?? 1)

  const turnTo = (next: number) => setView(turnPage(view, next, lastPage))

  // The library shrank under this page (the list refreshes every 15s), so
  // fall back to its new last page, as the draft's pager clamps. Only this
  // list's own answer counts: a placeholder is still the previous request's.
  if (data !== undefined && !isPlaceholderData && page > lastPage) {
    setView(turnPage(view, page, lastPage))
  }

  // The estate has no object storage, so there is no shelf to draw: the page
  // keeps its heading and stands the Tier-3 placard where the stat strip and
  // the list would be, with the upload control withheld beside it. Ruling 27
  // (README:1515-1518) overturns D-42, which hid the whole page instead.
  //
  // The strip and the list both describe a library. Four zeroes over an empty
  // table would describe one that exists and happens to be empty, which is a
  // different thing from one that was never provisioned.
  if (mediaStorageOff(counts?.mediaStorageConfigured)) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <LibraryHeading />

          <div style={{ marginLeft: "auto" }}>
            <UploadWithheld />
          </div>
        </div>

        <StorageOffPlacard />
      </div>
    )
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <LibraryHeading />

        <div style={{ marginLeft: "auto" }}>
          <button
            type="button"
            onClick={() => setUploading(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "var(--accent)",
              color: "#fff",
              fontSize: 13.5,
              fontWeight: 500,
              padding: "11px 18px",
              borderRadius: 11,
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#fff"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 16V5M7 10l5-5 5 5M4 19h16" />
            </svg>
            Upload media
          </button>
        </div>
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
        }}
      >
        {strip.map((cell, i) => (
          <Stat key={cell.label} cell={cell} last={i === strip.length - 1} />
        ))}
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <input
            value={filters.search}
            onChange={(e) =>
              setView(refilter(view, { search: e.target.value }))
            }
            placeholder="Search title, course, uploader…"
            style={{
              width: 280,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "9px 12px",
              fontSize: 13,
              color: "var(--txt)",
              // No inline `outline`: the ruled ring — "2px accent outline, 2px
              // offset" (bundle 65 ruling #8, README:1418-1419) — is a
              // stylesheet rule in platform-tokens.css, and an inline outline
              // beats it outright.
              fontFamily: "inherit",
            }}
          />

          <select
            value={filters.institution}
            onChange={(e) =>
              setView(
                refilter(view, {
                  institution:
                    e.target.value === "" ? "" : Number(e.target.value),
                })
              )
            }
            style={{
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "9px 12px",
              fontSize: 13,
              color: "var(--txt)",
              // No inline `outline`: the ruled ring — "2px accent outline, 2px
              // offset" (bundle 65 ruling #8, README:1418-1419) — is a
              // stylesheet rule in platform-tokens.css, and an inline outline
              // beats it outright.
              fontFamily: "inherit",
            }}
          >
            <option value="">All institutions</option>
            {institutions.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>

          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div style={{ fontSize: 12, color: "var(--txt4)" }}>
              {countLabel(rows.length, total)}
            </div>

            <div
              style={{
                display: "flex",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                overflow: "hidden",
              }}
            >
              <LayoutButton
                on={layout === "list"}
                onClick={() => setLayout("list")}
                label="List"
                glyph="list"
              />
              <LayoutButton
                on={layout === "grid"}
                onClick={() => setLayout("grid")}
                label="Grid"
                glyph="grid"
                divider
              />
            </div>
          </div>
        </div>

        {layout === "list" && rows.length > 0 && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                gap: 14,
                padding: "10px 12px",
                borderBottom: "1px solid var(--line-strong)",
                fontSize: 11,
                letterSpacing: ".08em",
                color: "var(--txt4)",
              }}
            >
              <div>TITLE</div>
              <div>INSTITUTION · TARGET</div>
              <div>COURSE</div>
              <div>SIZE · LENGTH</div>
              <div>UPLOADED</div>
              <div style={{ textAlign: "right" }}>STATUS</div>
            </div>

            {rows.map((m) => (
              <div
                key={m.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: GRID,
                  gap: 14,
                  padding: "13px 12px",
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
                  <KindTile kind={m.kind} />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13.5,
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

                <div>
                  <div style={{ fontSize: 13 }}>{institutionLabel(m)}</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--accent)",
                      fontWeight: 500,
                    }}
                  >
                    {m.levelLabels.join(" · ")}
                  </div>
                </div>

                <div
                  className="qhub-mono"
                  style={{ fontSize: 12, color: "var(--txt2)" }}
                >
                  {m.course ?? "—"}
                </div>

                <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                  {sizeLength(m)}
                </div>

                <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                  {when(m.createdAt)}
                </div>

                <div style={{ textAlign: "right" }}>
                  <StatusPill item={m} />
                </div>
              </div>
            ))}
          </>
        )}

        {layout === "grid" && rows.length > 0 && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 14,
              paddingTop: 4,
            }}
          >
            {rows.map((m) => (
              <div
                key={m.id}
                style={{
                  border: "1px solid var(--line)",
                  borderRadius: 14,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: 110,
                    background: tone(m.kind).bg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    position: "relative",
                  }}
                >
                  <KindGlyph kind={m.kind} size={30} />
                  <span
                    className="qhub-mono"
                    style={{
                      position: "absolute",
                      top: 9,
                      left: 9,
                      fontSize: 9.5,
                      letterSpacing: ".07em",
                      padding: "3px 8px",
                      borderRadius: 999,
                      color: tone(m.kind).fg,
                      background: "var(--card)",
                    }}
                  >
                    {m.kind}
                  </span>
                  <span style={{ position: "absolute", top: 9, right: 9 }}>
                    <StatusPill item={m} />
                  </span>
                </div>

                <div style={{ padding: "12px 14px" }}>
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
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 3,
                    }}
                  >
                    {institutionLabel(m)} ·{" "}
                    <span style={{ color: "var(--accent)", fontWeight: 500 }}>
                      {m.levelLabels.join(" · ")}
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      marginTop: 8,
                      fontSize: 11.5,
                      color: "var(--txt3)",
                    }}
                  >
                    <span className="qhub-mono">{m.course ?? "—"}</span>
                    {/* The card carries the same SIZE · LENGTH as the row
                        (MI:1713) — the length is half of what tells a
                        two-minute clip from a two-hour lecture. */}
                    <span style={{ marginLeft: "auto" }}>{sizeLength(m)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!isPending && rows.length === 0 && (
          <div
            style={{
              padding: "26px 12px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            No media matches these filters.
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: "12px 12px 6px",
          }}
        >
          <div style={{ fontSize: 12, color: "var(--txt4)" }}>
            {pageLabel(page, lastPage)}
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <PageButton
              label="Prev"
              disabled={page <= 1}
              onClick={() => turnTo(page - 1)}
            />
            <PageButton
              label="Next"
              disabled={page >= lastPage}
              onClick={() => turnTo(page + 1)}
            />
          </div>
        </div>
      </div>

      {uploading && <UploadMediaDialog onClose={() => setUploading(false)} />}
    </div>
  )
}

/**
 * The page's heading, in the draft's words.
 *
 * One copy of it, because the page has two shapes now — the library, and the
 * placard that stands where the library would be (ruling 27) — and the title
 * and the sentence under it are the same on both.
 */
function LibraryHeading() {
  return (
    <div>
      <div
        style={{
          fontSize: 20,
          fontWeight: 600,
          letterSpacing: "-0.015em",
        }}
      >
        Media library
      </div>
      <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
        Pre-recorded lectures uploaded on behalf of instructors · targeted per
        institution and level · every upload and view is audited
      </div>
    </div>
  )
}

/**
 * The library with no object storage behind it (ruling 27, README:1515-1518).
 *
 * The Tier-3 placard treatment the ruling names, lifted from the
 * infrastructure tab's NotProvisioned card: 1.5px dashed --line-strong, 16
 * radius, dimmed to 0.75. Dimmed and dashed is how this console already draws
 * a thing that was never provisioned, as against one that is merely empty.
 */
function StorageOffPlacard() {
  return (
    <div
      style={{
        border: "1.5px dashed var(--line-strong)",
        borderRadius: 16,
        padding: "16px 20px",
        opacity: 0.75,
      }}
    >
      <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--txt3)" }}>
        {NO_OBJECT_STORAGE}
      </div>
    </div>
  )
}

/**
 * "Upload media" with nowhere to upload to (ruling 27, README:1515-1518).
 *
 * Withheld, not removed: the drawn control in the console's unarmed treatment
 * — the --line-strong ground and --txt4 label ConfirmProvider gives an
 * affirmative that is not reachable yet — with the reason as its caption. Up
 * to bundle 67 (D-42) the button was simply absent, which told an operator
 * nothing about why, and left the estate's own missing storage looking like a
 * missing permission.
 */
function UploadWithheld() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 5,
      }}
    >
      <button
        type="button"
        disabled
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "var(--line-strong)",
          color: "var(--txt4)",
          fontSize: 13.5,
          fontWeight: 500,
          padding: "11px 18px",
          borderRadius: 11,
          border: "none",
          cursor: "default",
          whiteSpace: "nowrap",
          fontFamily: "inherit",
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--txt4)"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 16V5M7 10l5-5 5 5M4 19h16" />
        </svg>
        Upload media
      </button>

      <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
        {NO_OBJECT_STORAGE}
      </div>
    </div>
  )
}

function Stat({ cell, last }: { cell: MediaStatCell; last?: boolean }) {
  const { label, value, delta, tone } = cell

  return (
    <div
      style={{
        padding: "18px 20px",
        borderRight: last === true ? undefined : "1px solid var(--line)",
      }}
    >
      <div style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}>
        {label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          whiteSpace: "nowrap",
        }}
      >
        <span
          style={{
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: tone ?? "var(--txt)",
          }}
        >
          {value}
        </span>
        <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--txt4)" }}>
          {delta}
        </span>
      </div>
    </div>
  )
}

/**
 * One half of the layout toggle, glyph and all (MI:1666-1670).
 *
 * The glyphs carry the meaning here — the words beside them are small and the
 * pair is read at a glance — so the rules are drawn as rules and the cards as
 * four squares, in the button's own colour.
 */
function LayoutButton({
  on,
  onClick,
  label,
  glyph,
  divider,
}: {
  on: boolean
  onClick: () => void
  label: string
  glyph: "list" | "grid"
  divider?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 12,
        fontWeight: 500,
        padding: "7px 12px",
        cursor: "pointer",
        border: "none",
        borderLeft:
          divider === true ? "1px solid var(--line-strong)" : undefined,
        fontFamily: "inherit",
        color: on ? "var(--accent)" : "var(--txt3)",
        background: on ? "var(--accent-soft)" : "transparent",
      }}
    >
      <LayoutGlyph glyph={glyph} />
      {label}
    </button>
  )
}

function LayoutGlyph({ glyph }: { glyph: "list" | "grid" }) {
  return glyph === "list" ? (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  ) : (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="6.5" height="6.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" />
    </svg>
  )
}

/** The draft's pager button: muted, and inert, at either end. */
function PageButton({
  label,
  disabled,
  onClick,
}: {
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        fontSize: 12.5,
        fontWeight: 500,
        padding: "7px 14px",
        borderRadius: 9,
        border: "1px solid var(--line-strong)",
        cursor: "pointer",
        color: disabled ? "var(--txt4)" : "var(--txt2)",
        background: "transparent",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}

/** Each kind carries its own tone, as drawn. */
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

const GLYPH: Record<MediaKind, string> = {
  VIDEO: "M3 5h18v14H3zM10 9.5l5 2.5-5 2.5z",
  AUDIO:
    "M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zm12-2a3 3 0 11-6 0 3 3 0 016 0z",
  PDF: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6",
}

function KindGlyph({ kind, size }: { kind: MediaKind; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={tone(kind).fg}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={GLYPH[kind]} />
    </svg>
  )
}

function KindTile({ kind }: { kind: MediaKind }) {
  return (
    <div
      style={{
        width: 34,
        height: 24,
        flex: "0 0 34px",
        borderRadius: 6,
        background: tone(kind).bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <KindGlyph kind={kind} size={11} />
    </div>
  )
}

/**
 * Status, with the failure reason attached.
 *
 * A FAILED lecture that cannot say why is a support ticket, so the reason
 * rides along in the title rather than being dropped on the floor.
 */
function StatusPill({ item }: { item: MediaItem }) {
  const map = {
    READY: { fg: "var(--accent)", bg: "var(--good-bg)" },
    PROCESSING: { fg: "var(--series2)", bg: "var(--warn-bg)" },
    FAILED: { fg: "var(--neg)", bg: "var(--neg-bg)" },
  }[item.status]

  return (
    <span
      className="qhub-mono"
      title={item.failedReason ?? undefined}
      style={{
        fontSize: 10,
        letterSpacing: ".07em",
        padding: "4px 9px",
        borderRadius: 999,
        color: map.fg,
        background: map.bg,
        whiteSpace: "nowrap",
      }}
    >
      {item.status}
    </span>
  )
}

/** "All institutions" is a real target, not a missing name. */
function institutionLabel(item: MediaItem): string {
  return item.estateWide ? "All institutions" : (item.institution ?? "—")
}

/**
 * "1h 42m", or "58m" under the hour — the draft's own shape.
 *
 * The rounding happens once, to whole minutes, before the hours are split
 * off. Rounding the leftover seconds on their own printed "60m" for 3599 and
 * "1h 60m" for 7190 — the bogus value G19 rules out of this cell.
 */
function runtime(seconds: number): string {
  const total = Math.round(seconds / 60)
  const hours = Math.floor(total / 60)
  const minutes = total % 60

  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 MB"

  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024))
  )
  const value = bytes / 1024 ** i

  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`
}

function when(iso: string | null): string {
  if (iso === null) return "—"

  return dayWat(iso)
}
