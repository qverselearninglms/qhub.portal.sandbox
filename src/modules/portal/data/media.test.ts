import { describe, expect, it } from "vitest"

import {
  formatDuration,
  formatSize,
  mediaWhen,
  sizeLen,
  toMediaItem,
} from "@/modules/portal/data/media"
import type { WireMediaItem } from "@/services/institutionMediaApi"

const wire = (over: Partial<WireMediaItem> = {}): WireMediaItem => ({
  id: 518,
  title: "CSC 201 — Data structures: trees and heaps",
  kind: "VIDEO",
  status: "READY",
  levels: ["200L"],
  courseId: 1,
  courseLabel: "CSC 201",
  tutor: "Dr. F. Adeyemi",
  bytes: 1_800_000_000,
  durationSeconds: 6120,
  estateWide: false,
  failedReason: null,
  readyAt: "2026-08-24T09:12:41Z",
  createdAt: "2026-08-24T09:12:41Z",
  ...over,
})

describe("formatSize", () => {
  it("writes gigabytes with a decimal and megabytes without", () => {
    // Both forms are the canvas's own: "1.8 GB" and "940 MB".
    expect(formatSize(1_800_000_000)).toBe("1.8 GB")
    expect(formatSize(940_000_000)).toBe("940 MB")
    expect(formatSize(8_200_000)).toBe("8 MB")
  })
})

describe("formatDuration", () => {
  it("pads minutes only when hours precede them", () => {
    // The canvas writes "1h 02m" but "58m" — the padding belongs to the
    // two-part form, not to minutes generally.
    expect(formatDuration(3720)).toBe("1h 02m")
    expect(formatDuration(6120)).toBe("1h 42m")
    expect(formatDuration(3480)).toBe("58m")
  })
})

describe("sizeLen", () => {
  it("joins size and length as the canvas does", () => {
    expect(sizeLen(wire())).toBe("1.8 GB · 1h 42m")
  })

  it("shows the size alone when there is no duration", () => {
    // The canvas's PDF form is "8.2 MB · 34 pages" and nothing stores a page
    // count, so the second segment is omitted rather than fabricated.
    expect(sizeLen(wire({ kind: "PDF", durationSeconds: null }))).toBe("1.8 GB")
  })
})

describe("mediaWhen", () => {
  it('is day first — "24 Sep", never en-GB\'s "Sept"', () => {
    expect(mediaWhen("2026-09-24T09:00:00Z")).toBe("24 Sep")
    expect(mediaWhen("2026-08-24T09:00:00Z")).toBe("24 Aug")
  })

  it("names the day in WAT, under Tokyo and Los Angeles alike", () => {
    // 23:30Z on the 23rd is the 24th in Lagos, still the 23rd in Los Angeles.
    expect(mediaWhen("2026-08-23T23:30:00Z")).toBe("24 Aug")
    // 22:30Z on the 24th is still the 24th in Lagos, the 25th in Tokyo.
    expect(mediaWhen("2026-08-24T22:30:00Z")).toBe("24 Aug")
  })

  it("has nothing to say about a missing date", () => {
    expect(mediaWhen(null)).toBe("")
  })
})

describe("toMediaItem", () => {
  it("title-cases the kind for the canvas's filter", () => {
    // The filter offers "Video"/"Audio"/"PDF"; the backend stores upper case.
    expect(toMediaItem(wire()).type).toBe("Video")
    expect(toMediaItem(wire({ kind: "AUDIO" })).type).toBe("Audio")
    expect(toMediaItem(wire({ kind: "PDF" })).type).toBe("PDF")
  })

  it("calls an estate-wide item PLATFORM and anything else PORTAL", () => {
    expect(toMediaItem(wire({ estateWide: true })).src).toBe("PLATFORM")
    expect(toMediaItem(wire({ estateWide: false })).src).toBe("PORTAL")
  })

  it("leaves an unnamed tutor blank rather than labelling them", () => {
    // The canvas has no "Unknown" label, so inventing one would put a word in
    // its mouth.
    expect(toMediaItem(wire({ tutor: null })).by).toBe("")
  })

  it("lists several levels rather than picking one", () => {
    expect(toMediaItem(wire({ levels: ["100L", "200L"] })).target).toBe(
      "100L, 200L"
    )
  })

  it("carries the transcode state through rather than dropping it", () => {
    // The mapper used to discard status and failedReason entirely, so a
    // failed upload was pixel-identical to a ready one on the shelf.
    expect(toMediaItem(wire()).status).toBe("READY")
    expect(toMediaItem(wire({ status: "PROCESSING" })).status).toBe(
      "PROCESSING"
    )
  })

  it("carries a failure reason verbatim", () => {
    // Paraphrasing a transcoder's reason gives a lecturer nothing to act on.
    const reason = "Unsupported audio codec (ac-3) in stream 1"
    const item = toMediaItem(wire({ status: "FAILED", failedReason: reason }))

    expect(item.status).toBe("FAILED")
    expect(item.failedReason).toBe(reason)
  })

  it("has no reason to give when nothing failed", () => {
    expect(toMediaItem(wire()).failedReason).toBeNull()
  })

  it("survives a row whose course was deleted from the catalogue", () => {
    // course_id carries no foreign key by design, so a label can go missing
    // while the id remains.
    expect(toMediaItem(wire({ courseLabel: null })).course).toBe("")
  })
})
