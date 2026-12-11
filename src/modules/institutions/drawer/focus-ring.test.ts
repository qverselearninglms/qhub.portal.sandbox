import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The focus ring across the institution drawer.
 *
 * "Focus: 2px accent outline, 2px offset — the product-wide rule; buttons are
 * real buttons to a keyboard." (bundle 65 ruling #8, handoff README:1418-1419.)
 *
 * The declaration itself is one line in platform-tokens.css, and the console
 * shell's suite (institutions/components/focus-ring.test.ts) holds it. This
 * one holds the half a stylesheet cannot reach on its own, which is where the
 * drawer's whole share of the ruling lives:
 *
 *   AN INLINE `outline` BEATS A SHEET OUTRIGHT. Not by specificity — by
 *     cascade origin, on the property it sets. Fifteen `outline: "none"`
 *     sites across thirteen files in this module were fifteen controls with
 *     no focus state at all, no matter what the sheet said, and out-
 *     specifying them was never the answer: they are deleted.
 *
 *   A WASH PAINTED OUT OF REACT STATE IS NOT IN THE CASCADE AT ALL. The sheet
 *     paints the ring and never the ground, so a button whose hover wash is a
 *     `useState` boolean has to answer focus itself or a keyboard sits on it
 *     while it stays flat.
 *
 *   A CLIP IS AS GOOD AS A DELETION. The ring is painted OUTSIDE the border
 *     box, so an `overflow: hidden` ancestor cuts it off a control that spans
 *     that ancestor exactly — which is every full-bleed list row. The sheet
 *     reaches the tickets row and the row defeats nothing, and it was still
 *     arriving as two orphaned horizontal bars until the card left it room.
 *
 * Both are read off the tree rather than a list of files: a sweep told which
 * thirteen files to look at says nothing about the fourteenth anybody adds,
 * and one inline `outline` is all it takes to put a control back outside the
 * ruling.
 *
 * Node-only, no JSX (vitest.config.ts says why), so the wiring is read out of
 * the source it ships in rather than off a rendered drawer.
 */

const ROOT = process.cwd()
const MODULE = path.join(ROOT, "src/modules/institutions")

/** Every .tsx under a tree. Suites are not rendered surfaces. */
function tsxFiles(dir: string): string[] {
  const found: string[] = []

  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)

    if (statSync(full).isDirectory()) found.push(...tsxFiles(full))
    else if (full.endsWith(".tsx") && !full.endsWith(".test.tsx")) {
      found.push(full)
    }
  }

  return found
}

/**
 * A file's source with its comments removed.
 *
 * Every deletion below is explained in a comment that quotes the thing it
 * deleted, so prose about a defeat would otherwise read as the defeat.
 */
function code(full: string): string {
  return readFileSync(full, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

/** Relative to the repo root, so a failure names the file a reader can open. */
function rel(full: string): string {
  return path.relative(ROOT, full)
}

const SOURCES = tsxFiles(MODULE)

/* ------------------------------------------------- nothing defeats the ring */

describe("no inline outline anywhere in the institutions module", () => {
  it("looks at the whole module, not at a list that can go stale", () => {
    // Thirteen files carried the fifteen defeats; the module is forty-odd.
    expect(SOURCES.length).toBeGreaterThan(13)
  })

  it.each(SOURCES.map(rel))("%s sets no inline outline", (file) => {
    // `outline:` followed by a quote — a style object's value. `variant=
    // "outline"` on a Badge is a different word in a different place, and
    // InstitutionStatusBadge.tsx is allowed to keep it.
    expect(code(path.join(ROOT, file))).not.toMatch(/outline:\s*["'`]/)
  })

  it("leaves none of them across the module, counted", () => {
    const total = SOURCES.reduce(
      (count, full) =>
        count + (code(full).match(/outline:\s*["'`]/g) ?? []).length,
      0
    )

    // Zero: the exceptions the slice was allowed to keep — an inline outline
    // on something a keyboard cannot reach — turned out not to exist. Every
    // one of the fifteen sat on an input or a textarea.
    expect(total).toBe(0)
  })
})

/* ------------------------------------------ the drawing survives the deletion */

/** The style object a named field opens with, comments already gone. */
function styleAfter(source: string, label: string): string {
  const at = source.indexOf(label)

  if (at === -1) return ""

  const opens = source.indexOf("style={{", at)

  return opens === -1 ? "" : source.slice(opens, source.indexOf("}}", opens))
}

describe("the three borderless search boxes keep their drawing", () => {
  const BOXES: [string, string][] = [
    ["drawer/AuditTab.tsx", 'aria-label="Search the audit log"'],
    ["drawer/PeopleTab.tsx", 'aria-label="Search"'],
    ["drawer/FeatureFlagsTab.tsx", 'aria-label="Find a feature"'],
  ]

  it.each(BOXES)("%s is still drawn as part of its box", (file, label) => {
    const style = styleAfter(code(path.join(MODULE, file)), label)

    // The border and the transparent ground are the drawing — the field is
    // drawn as part of the bordered search box around it, not as a field in
    // it. Only the `outline` went; taking the border with it would have
    // redrawn a surface this slice has no ruling for.
    expect(style).toContain('border: "none"')
    expect(style).toContain('background: "transparent"')
  })

  it.each(BOXES)("%s has the ring as its only focus state", (file, label) => {
    expect(styleAfter(code(path.join(MODULE, file)), label)).not.toMatch(
      /outline/
    )
  })
})

describe("the two shared style objects, where one deletion answered several", () => {
  it("still feeds the maintenance window's three fields", () => {
    const source = code(path.join(MODULE, "drawer/MaintenanceTab.tsx"))

    expect(source).toContain("const field: React.CSSProperties = {")
    expect(
      (source.match(/style=\{(?:field|\{ \.\.\.field)/g) ?? []).length
    ).toBe(3)
  })

  it("still feeds every text field in the provisioning wizard", () => {
    const source = code(
      path.join(MODULE, "components/ProvisionInstitutionDialog.tsx")
    )

    expect(source).toContain("const Text = function Text({")
    expect((source.match(/<Text\b/g) ?? []).length).toBeGreaterThan(1)
  })
})

/* ----------------------------------- the wash a stylesheet cannot reach at all */

const PANEL = path.join(MODULE, "components/ProvisioningPanel.tsx")

describe("the failure's ghost button answers the keyboard as well as the pointer", () => {
  const panel = code(PANEL)

  it("takes the console shell's answer rather than writing a second one", () => {
    expect(panel).toContain(
      'from "@/modules/institutions/components/PlatformShell"'
    )
    expect(panel).toContain("litRow,")
    expect(panel).toContain("litRowHandlers,")
  })

  it("tracks the pointer and the keyboard apart", () => {
    // One boolean shipped here. With one, taking the pointer off a button the
    // keyboard is still on would put the wash out under it.
    expect(panel).toContain(
      'const [retryHovered, setRetryHovered] = useState<"retry" | null>(null)'
    )
    expect(panel).toContain(
      'const [retryFocused, setRetryFocused] = useState<"retry" | null>(null)'
    )
    expect(panel).toContain(
      "const retryLit = litRow(retryHovered, retryFocused)"
    )
  })

  it("gives the button all four listeners in one spread", () => {
    expect(panel).toContain(
      '{...litRowHandlers("retry", setRetryHovered, setRetryFocused)}'
    )
  })

  it("washes off the combined answer, not off hover alone", () => {
    expect(panel).toMatch(
      /retryLit === "retry" \? "var\(--ghost-hover\)" : "transparent"/
    )
    expect(panel).not.toContain("retryHover ?")
    expect(panel).not.toContain("setRetryHover(")
  })

  it("is still the button the canvas drew beside Back to the form", () => {
    // The wash is the only thing this slice touched here (MI:3555).
    expect(panel).toContain("Retry as-is")
    expect(panel).toContain("onClick={onRetry}")
  })
})

describe("no control in the module is left on the pointer alone", () => {
  it("answers hover only through the shared handlers", () => {
    const offenders = SOURCES.filter((full) =>
      /onMouseEnter=/.test(code(full))
    ).map(rel)

    // `litRowHandlers` is spread, never written out attribute by attribute:
    // an `onMouseEnter=` left in this module is a wash with no focus beside
    // it, which is the bug this ruling is about.
    expect(offenders).toEqual([])
  })
})

/* ------------------------------------------ the row that is a button already */

const TOKENS = path.join(MODULE, "components/platform-tokens.css")

/**
 * How far outside a control's border box the ruled ring reaches: its offset
 * plus its own width. Read off the sheet so this cannot drift from the rule —
 * and read off the ruled rule rather than the whole file, which has other
 * `outline` declarations in it.
 */
function ringReach(sheet: string): number {
  const rule = sheet.match(
    /\.qhub-console\s+:is\([\s\S]*?\):focus-visible\s*\{([\s\S]*?)\}/
  )
  const offset = rule?.[1].match(/outline-offset:\s*(\d+)px/)
  const width = rule?.[1].match(/outline:\s*(\d+)px/)

  return Number(offset?.[1] ?? 0) + Number(width?.[1] ?? 0)
}

describe("the tickets list's row, which the sheet does reach", () => {
  const tickets = code(path.join(MODULE, "drawer/TicketsTab.tsx"))
  const row = tickets.slice(tickets.indexOf("function Row({ ticket, onOpen }"))

  it("is a real button to a keyboard, as the ruling's second clause says", () => {
    expect(row).toContain('role="button"')
    expect(row).toContain("tabIndex={0}")
    expect(row).toMatch(
      /if \(e\.key === "Enter" \|\| e\.key === " "\) onOpen\(\)/
    )
  })

  it("defeats nothing inline, so the sheet's declaration reaches it", () => {
    // `[role="button"]` and `[tabindex]` are both in the sheet's selector
    // list, so this row needs no declaration of its own — only to stay out of
    // the way, which is what the absent `outline` is. On its own that is NOT
    // enough for the ring to arrive: the row is a full-bleed child of a
    // clipping card, and the block below is the other half.
    expect(row).not.toMatch(/outline/)
  })

  describe("inside a card that clips, and therefore has to leave it room", () => {
    // The card at the top of this tab, which the row is a direct child of.
    const card = styleAfter(tickets, "return (")
    const reach = ringReach(readFileSync(TOKENS, "utf8"))
    const rowStyle = styleAfter(row, "function Row({ ticket, onOpen }")

    it("reaches 4px, which is what a clip box has to leave it", () => {
      // 2px of offset plus the 2px stroke: the paint lives at [2px, 4px]
      // outside the border box, so 2px of room leaves it entirely outside.
      expect(reach).toBe(4)
    })

    it("still clips, the way the canvas drew it", () => {
      // MI:2843 draws `overflow:hidden` on this card, so the answer is room
      // for the ring inside the clip, not the removal of the clip.
      expect(card).toContain('overflow: "hidden"')
    })

    it("does not grow outward to make that room", () => {
      // The console shell's nav pads and hands the room back with an equal
      // negative margin, which works because the nav paints nothing. This card
      // cannot: the drawer's tab body is itself a scroll container, so a card
      // 4px wider would be clipped by the body in the ring's own band — and
      // would put a horizontal scrollbar under the drawer as well. The
      // premise is read out of the drawer rather than asserted from memory.
      // Anchored on the body's own ref, not on "the first style block after
      // <DrawerMenu": B206 §3 put the go-live banner between the two, as the
      // first child of a column wrapper, and the looser locator then read the
      // WRAPPER's style and failed while the premise below was still true.
      const body = styleAfter(
        code(path.join(MODULE, "drawer/InstitutionDrawer.tsx")),
        "ref={bodyRef}"
      )

      expect(body).toContain('overflowY: "auto"')
      expect(card).not.toMatch(/margin:\s*"0 -/)
      expect(card).not.toMatch(/padding:/)
    })

    it("brings the row the whole reach inside the clip instead", () => {
      const margin = Number(rowStyle.match(/margin:\s*"0 (\d+)px"/)?.[1])

      expect(Number.isFinite(margin)).toBe(true)
      expect(margin).toBeGreaterThanOrEqual(reach)
    })

    it("takes those pixels back off the row's own drawn inset", () => {
      const margin = Number(rowStyle.match(/margin:\s*"0 (\d+)px"/)?.[1])
      const padding = Number(rowStyle.match(/padding:\s*"12px (\d+)px"/)?.[1])

      // 4 + 18 = the 22px MI:2901 draws, so every column lands where it was
      // drawn. Both have to be read, or this passes on a row that sets
      // neither: NaN is NaN as far as `toBe` is concerned.
      expect(Number.isFinite(padding)).toBe(true)
      expect(margin + padding).toBe(22)
    })

    it("still lines its columns up with the header above it", () => {
      const templates = tickets.match(/gridTemplateColumns:\s*"([^"]+)"/g) ?? []

      // The column header keeps its drawn 22px and the row is 4px + 18px, so
      // both content boxes are the same width and one template resolves to the
      // same six columns in both. Two of them in this file, and they match.
      expect(templates.length).toBe(2)
      expect(new Set(templates).size).toBe(1)
      expect(tickets).toContain('padding: "14px 22px 8px"')
      expect(rowStyle).toContain("columnGap: 16")
      expect(rowStyle).toContain(
        'gridTemplateColumns: "104px minmax(0,1fr) 84px 130px 140px 40px"'
      )
    })

    it("keeps the row rule at the card's full width, off the row", () => {
      // Drawn full-bleed (MI:2901). On the row it would come 4px inside the
      // card with it and end short at both ends, so it is on the wrapper the
      // rows are mapped into — which paints a rule and clips nothing.
      expect(rowStyle).not.toContain("borderTop")
      expect(tickets).toMatch(
        /<div key=\{ticket\.id\} style=\{\{ borderTop: "1px solid var\(--line2\)" \}\}>\s*<Row ticket=\{ticket\}/
      )
    })

    it("is the only clip between the card and the row", () => {
      const head = tickets.slice(
        tickets.indexOf("return ("),
        tickets.indexOf("{rows.map(")
      )

      // Every wrapper a row sits inside is in this span. Padding on an inner
      // wrapper cannot undo an ancestor's clip, so a second clip added here
      // would cut the side strokes off again no matter what it padded.
      expect((head.match(/overflow: "hidden"/g) ?? []).length).toBe(1)
    })
  })
})
