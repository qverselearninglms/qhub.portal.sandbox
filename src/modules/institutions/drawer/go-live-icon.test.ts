import { describe, expect, it } from "vitest"

import {
  GLYPH_PATHS,
  goLiveIcon,
} from "@/modules/institutions/drawer/go-live-icon"
import {
  jumpFor,
  type GoLiveClause,
} from "@/modules/institutions/drawer/go-live-jumps"

const BURSARY: GoLiveClause = {
  key: "bursary_contact",
  label: "Bursary contact added",
}
const SHORT_NAME: GoLiveClause = {
  key: "short_name_confirmed",
  label: "Short name confirmed",
}

const iconFor = (
  clause: GoLiveClause,
  state: "done" | "todo" | "unavailable"
) => goLiveIcon(clause, jumpFor(clause)!, state)

describe("B206 §2 / B207 ask 8 · the jump icon", () => {
  it("says 'go' and points away for a row fixed on another tab", () => {
    const icon = iconFor(BURSARY, "todo")

    expect(icon.label).toBe(
      "Go to Settlements to finish: Bursary contact added"
    )
    expect(icon.tooltip).toBe("Open Settlements")
    expect(icon.glyph).toBe("up-right")
  })

  it("says 'below' and points down for a row fixed on Overview itself", () => {
    /*
     * B207 ask 8. B206 §2 gave every row "Go to {Area}" and the travelling
     * arrow — which on this row promises a journey that never happens, since
     * the Identity card is on the same screen as the checklist.
     */
    const icon = iconFor(SHORT_NAME, "todo")

    expect(icon.label).toBe(
      "Jump to the Overview card to finish: Short name confirmed"
    )
    expect(icon.tooltip).toBe("Jump to Overview below")
    expect(icon.glyph).toBe("down")
  })

  it("draws the two glyphs the canvas draws", () => {
    expect(GLYPH_PATHS["up-right"]).toBe("M7 17L17 7M9 7h8v8")
    expect(GLYPH_PATHS.down).toBe("M12 5v14M6 13l6 6 6-6")
  })

  it("is loud on a row still to do", () => {
    const icon = iconFor(BURSARY, "todo")

    expect(icon.color).toBe("var(--accent)")
    expect(icon.background).toBe("var(--accent-soft)")
    expect(icon.borderColor).toBe("var(--accent-brd)")
  })

  it("goes quiet on a row already met, but keeps the icon", () => {
    // §2: "It still works, because staff sometimes need to revisit a met
    // item, but it stays quiet." Every row has an icon, met or not.
    const icon = iconFor(BURSARY, "done")

    expect(icon.color).toBe("var(--txt4)")
    expect(icon.background).toBe("transparent")
    expect(icon.borderColor).toBe("var(--line)")
    expect(icon.label).not.toBe("")
  })

  it("stays LOUD on a row the server could not evaluate", () => {
    /*
     * THE ARM IS `state === "done"`, not `state !== "todo"`, and this row is
     * the only one that tells the two apart. The canvas tests `x[1] === true`
     * — strictly met — so an unknown takes the same accent arm as an unmet
     * row: it is a thing to go and look at, not a thing to quieten.
     *
     * Written as `!== "todo"` this row alone would go grey, and no screenshot
     * of a healthy school would ever show it.
     */
    const unavailable = iconFor(BURSARY, "unavailable")
    const todo = iconFor(BURSARY, "todo")

    expect(unavailable.color).toBe(todo.color)
    expect(unavailable.background).toBe(todo.background)
    expect(unavailable.borderColor).toBe(todo.borderColor)
    expect(unavailable.color).not.toBe("var(--txt4)")
  })

  it("names the area from the menu, for the row that branches on its label", () => {
    // The manual variant of row 3 goes to Fee collection, so its icon must
    // say Fee collection — not Payments.
    const manual: GoLiveClause = {
      key: "money_can_be_collected",
      label: "Manual collection configured",
    }

    expect(iconFor(manual, "todo").tooltip).toBe("Open Fee collection")
    expect(iconFor(manual, "todo").label).toBe(
      "Go to Fee collection to finish: Manual collection configured"
    )
  })
})
