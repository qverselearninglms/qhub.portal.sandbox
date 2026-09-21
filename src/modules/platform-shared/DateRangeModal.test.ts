import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  DateRangeChip,
  DateRangeModal,
  RANGE_SCOPES,
  inDateRange,
  monthGrid,
  monthSerial,
  pickDay,
  rangeLabel,
  rangeReady,
  type RangeTarget,
} from "@/modules/platform-shared/DateRangeModal"

/**
 * The shared date-range modal (rgOpenFlag, MI:3869-3917).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file, as the
 * suite is set up (vitest.config.ts).
 */

/** September 2026, the month the grid cases are pinned to. */
const SEP_2026 = 2026 * 12 + 8

function markup(props: {
  target?: RangeTarget
  value?: { from: string; to: string } | null
}) {
  return (
    renderToStaticMarkup(
      createElement(DateRangeModal, {
        target: props.target ?? "tix",
        value: props.value ?? null,
        onCancel: () => {},
        onApply: () => {},
      })
    )
      // The scope lines carry an apostrophe, which the renderer escapes; the
      // assertions read the sentence, not its encoding.
      .replaceAll("&#x27;", "'")
  )
}

/** The Apply range button's inline style, as rendered. */
function applyButton(html: string): { disabled: boolean; style: string } {
  const match = /<button([^>]*)>Apply range<\/button>/.exec(html)

  if (match === null) throw new Error("no Apply range button was rendered")

  return {
    disabled: / disabled=""/.test(match[1]!),
    style: /style="([^"]*)"/.exec(match[1]!)?.[1] ?? "",
  }
}

describe("Apply range is gated on a whole range", () => {
  it("refuses one day, no days, and an end before its start", () => {
    expect(rangeReady("", "")).toBe(false)
    expect(rangeReady("2026-09-03", "")).toBe(false)
    expect(rangeReady("", "2026-09-03")).toBe(false)
    expect(rangeReady("2026-09-09", "2026-09-03")).toBe(false)
  })

  it("takes two days in order, and a single day picked at both ends", () => {
    expect(rangeReady("2026-09-03", "2026-09-09")).toBe(true)
    expect(rangeReady("2026-09-03", "2026-09-03")).toBe(true)
  })

  it("draws Apply disabled, on --line-strong, with nothing picked", () => {
    const apply = applyButton(markup({}))

    expect(apply.disabled).toBe(true)
    expect(apply.style).toContain("background:var(--line-strong)")
    expect(apply.style).toContain("color:var(--txt4)")
  })

  it("draws Apply live, on the accent, once a whole range is in", () => {
    const apply = applyButton(
      markup({ value: { from: "2026-09-03", to: "2026-09-09" } })
    )

    expect(apply.disabled).toBe(false)
    expect(apply.style).toContain("background:var(--accent)")
  })

  it("names the empty ends, and reads picked ones back day first", () => {
    expect(markup({})).toContain("Start date")
    expect(markup({})).toContain("End date")

    const picked = markup({ value: { from: "2026-09-03", to: "2026-09-09" } })

    expect(picked).toContain("3 Sep 2026")
    expect(picked).toContain("9 Sep 2026")
    expect(picked).not.toContain("Sep 3, 2026")
  })
})

describe("the modal's scope line", () => {
  it.each([
    ["tix", "Applies to this tenant's tickets"],
    ["inv", "Applies to this tenant's invoices"],
    ["audit", "Applies to this tenant's audit events"],
  ] as const)("names what %s filters", (target, line) => {
    expect(RANGE_SCOPES[target]).toBe(line)
    expect(markup({ target })).toContain(line)
  })

  it("titles itself as drawn, and draws two months at once", () => {
    const html = markup({ value: { from: "2026-09-03", to: "2026-09-09" } })

    expect(html).toContain("Filter by date range")
    expect(html).toContain("Sep 2026")
    expect(html).toContain("Oct 2026")
    expect(html).toContain("Today")
  })
})

describe("picking the two ends", () => {
  it("starts a range on the first click", () => {
    expect(pickDay("", "", "2026-09-03")).toEqual({
      from: "2026-09-03",
      to: "",
    })
  })

  it("ends it on the second", () => {
    expect(pickDay("2026-09-03", "", "2026-09-09")).toEqual({
      from: "2026-09-03",
      to: "2026-09-09",
    })
  })

  it("swaps rather than refuses when the second click is earlier", () => {
    expect(pickDay("2026-09-09", "", "2026-09-03")).toEqual({
      from: "2026-09-03",
      to: "2026-09-09",
    })
  })

  it("starts over once both ends are in", () => {
    expect(pickDay("2026-09-03", "2026-09-09", "2026-09-21")).toEqual({
      from: "2026-09-21",
      to: "",
    })
  })
})

describe("the month grid", () => {
  it("lays six weeks out from Monday, with the month's own days named", () => {
    const month = monthGrid(SEP_2026, "", "", "2026-09-04")

    expect(month.label).toBe("Sep 2026")
    expect(month.dows).toEqual(["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"])
    expect(month.cells).toHaveLength(42)
    // 1 Sep 2026 is a Tuesday, so the grid opens on 31 Aug.
    expect(month.cells[0]).toMatchObject({ day: "2026-08-31", inMonth: false })
    expect(month.cells[1]).toMatchObject({
      day: "2026-09-01",
      n: "1",
      inMonth: true,
    })
  })

  it("bands the picked span and rounds it only at its ends", () => {
    const cells = monthGrid(SEP_2026, "2026-09-03", "2026-09-06", "").cells
    const at = (day: string) => cells.find((c) => c.day === day)!

    expect(at("2026-09-02").banded).toBe(false)
    expect(at("2026-09-03")).toMatchObject({
      banded: true,
      bandEdge: "start",
      isEnd: true,
    })
    expect(at("2026-09-04")).toMatchObject({ banded: true, bandEdge: null })
    expect(at("2026-09-06")).toMatchObject({
      banded: true,
      bandEdge: "end",
      isEnd: true,
    })
    expect(at("2026-09-07").banded).toBe(false)
  })

  it("marks a half-picked day as an end without banding anything", () => {
    const cells = monthGrid(SEP_2026, "2026-09-03", "", "").cells

    expect(cells.find((c) => c.day === "2026-09-03")).toMatchObject({
      isEnd: true,
      banded: false,
    })
    expect(cells.some((c) => c.banded)).toBe(false)
  })

  it("rings today, and drops the ring once today is an end", () => {
    const plain = monthGrid(SEP_2026, "", "", "2026-09-04")
    const picked = monthGrid(SEP_2026, "2026-09-04", "", "2026-09-04")

    expect(plain.cells.filter((c) => c.isToday)).toHaveLength(1)
    expect(picked.cells.find((c) => c.day === "2026-09-04")!.isEnd).toBe(true)
  })

  it("counts months as serials, so the second pane is one on", () => {
    expect(monthSerial("2026-09-03")).toBe(SEP_2026)
    expect(monthGrid(SEP_2026 + 1, "", "", "").label).toBe("Oct 2026")
    expect(monthGrid(SEP_2026 + 4, "", "", "").label).toBe("Jan 2027")
  })
})

describe("the chip the modal opens from", () => {
  it("reads 'Custom range' with no range on, and stays unlit", () => {
    const html = renderToStaticMarkup(
      createElement(DateRangeChip, {
        range: null,
        onOpen: () => {},
        onClear: () => {},
      })
    )

    expect(html).toContain("Custom range")
    expect(html).toContain("color:var(--txt3)")
    expect(html).not.toContain("Clear date range")
  })

  it("reads the range day first, lights up, and offers the clear", () => {
    const range = { from: "2026-08-26", to: "2026-09-03" }
    const html = renderToStaticMarkup(
      createElement(DateRangeChip, {
        range,
        onOpen: () => {},
        onClear: () => {},
      })
    )

    expect(rangeLabel(range)).toBe("26 Aug – 3 Sep")
    expect(html).toContain("26 Aug – 3 Sep")
    expect(html).toContain("color:var(--accent)")
    expect(html).toContain("Clear date range")
  })
})

describe("what a range takes in", () => {
  const range = { from: "2026-09-03", to: "2026-09-09" }

  it("takes both ends, and nothing outside them", () => {
    expect(inDateRange("2026-09-03", range)).toBe(true)
    expect(inDateRange("2026-09-09", range)).toBe(true)
    expect(inDateRange("2026-09-06", range)).toBe(true)
    expect(inDateRange("2026-09-02", range)).toBe(false)
    expect(inDateRange("2026-09-10", range)).toBe(false)
  })

  it("takes everything when no range is on, and never an unread day", () => {
    expect(inDateRange("2026-01-01", null)).toBe(true)
    expect(inDateRange("", null)).toBe(true)
    expect(inDateRange("", range)).toBe(false)
  })
})
