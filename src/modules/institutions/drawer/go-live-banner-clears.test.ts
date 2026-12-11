import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * B207 ask 6's four clears, read out of the drawer's source.
 *
 * ===================================================================
 * WHY SOURCE AND NOT A RENDER
 * ===================================================================
 * Three of the four clears are callback wiring on a component that mounts
 * twenty tabs behind as many reads, and the module's convention for exactly
 * this (`focus-ring.test.ts`) is to read the wiring out of the source it
 * ships in rather than stand up a drawer. The fourth clear — the school guard
 * — is pure, and is tested as a unit in `GoLiveJumpBanner.test.ts`.
 *
 * THE ASYMMETRY IS THE POINT. Clearing on a menu tab click and NOT clearing
 * on the jump's own tab switch are the same line of code one level apart, and
 * collapsing them is the obvious "simplification":
 *
 *   - clear inside `setTab` itself → the jump clears the banner it is raising
 *     in the same gesture, so the banner NEVER appears and every jump looks
 *     like a silent tab switch
 *   - drop the menu clear → the banner outlives the jump and hangs over tabs
 *     the operator chose themselves, pointing back at a row they have left
 *
 * Neither shows up as a failure anywhere else: the first renders nothing, the
 * second renders something correct-looking in the wrong place.
 */
const DRAWER = path.join(__dirname, "InstitutionDrawer.tsx")
const source = readFileSync(DRAWER, "utf8")

/** The body of a named arrow function, by brace matching. */
function bodyOf(name: string): string {
  const start = source.indexOf(`const ${name} = (`)

  expect(start, `${name} not found in the drawer`).toBeGreaterThan(-1)

  const open = source.indexOf("{", start)
  let depth = 0

  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1
    if (source[i] === "}") {
      depth -= 1
      if (depth === 0) return source.slice(open, i + 1)
    }
  }

  throw new Error(`${name} never closes`)
}

describe("B207 ask 6 · the banner's clears", () => {
  it("clears when the operator picks a tab from the menu", () => {
    const menu = source.slice(
      source.indexOf("<DrawerMenu"),
      source.indexOf("tenantId={institution.id}", source.indexOf("<DrawerMenu"))
    )

    expect(menu).toContain("onTab")
    expect(menu).toContain("clearJump()")
  })

  it("does NOT clear inside the jump that raises it", () => {
    /*
     * The asymmetry. `jumpToFix` switches tab too, so a clear written one
     * level down — inside `setTab`, or as a blanket effect on `tab` — would
     * wipe the banner in the same gesture that raises it.
     */
    const jump = bodyOf("jumpToFix")

    expect(jump).toContain("setJumpOrigin({")
    expect(jump).not.toContain("clearJump")
  })

  it("clears from the Back button, which also moves the operator", () => {
    const back = source.slice(
      source.indexOf("<GoLiveJumpBanner"),
      source.indexOf("/>", source.indexOf("<GoLiveJumpBanner"))
    )

    expect(back).toContain("clearJump()")
    expect(back).toContain("backToChecklist")
  })

  it("keeps the banner out of the scrolling body", () => {
    /*
     * Ask 6 again: "outside and above the scroll container". Inside it, the
     * banner scrolls away on the first flick — precisely when an operator
     * dropped on an unfamiliar tab still needs it. Proved by ORDER: the
     * banner is rendered before the element that carries `overflowY`.
     */
    const banner = source.indexOf("<GoLiveJumpBanner")
    const scroller = source.indexOf('overflowY: "auto"', banner)

    expect(banner).toBeGreaterThan(-1)
    expect(scroller).toBeGreaterThan(banner)
  })
})
