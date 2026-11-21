// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { StudentsSeeCard } from "@/modules/institutions/drawer/StudentsSeeCard"

/**
 * WHAT STUDENTS SEE, rendered — the Payments pane's ninth card.
 *
 * `drawn.test.ts` proves the six branches compose the right sentence, the
 * right link and the right tone. This proves the card puts them on screen: the
 * drawn wrapper and title, the pane's subtitle chrome, B187 ask 3's warn ink,
 * and the link's element, placement and action.
 *
 * THE ELEMENT IS ASSERTED, not assumed. B187 ask 1 said "an `onClick` div";
 * every bundle README since b75 carries ruling 8 — "buttons are real buttons
 * to a keyboard" — and the premise B187 ruled on was one WE supplied and got
 * wrong (the pane's cards hold fifteen buttons and no clickable divs). So the
 * link ships as a button and a case pins the tag name, because a later
 * well-meaning "lift it as Design wrote it" would take a keyboard off it.
 */

const mocks = vi.hoisted(() => ({ config: vi.fn(), query: vi.fn() }))

vi.mock("@/modules/platform-gateway/hooks/use-platform-gateway", () => ({
  useTenantGatewayConfig: (id: number) => mocks.config(id),
}))

vi.mock("@tanstack/react-query", () => ({
  useQuery: (args: { queryKey: unknown[] }) => mocks.query(args),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn() },
}))

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const onSettlements = vi.fn()

/** The gateway read, with the `credo_bearer` row where the card looks for it. */
const gateway = (provider: string, credoBearer: string | null) => ({
  data: {
    provider,
    data: [
      // Deliberately NOT first: the card must find the row by key. A reader
      // that took `data[0]` would pass every case if this were the only row.
      { key: "credo_public_key", set: true, value: "pk_x" },
      ...(credoBearer === null
        ? []
        : [{ key: "credo_bearer", set: true, value: credoBearer }]),
      { key: "gateway_provider", set: true, value: provider },
    ],
  },
})

/** The settlement read; `terms: null` is the no-row state B184 ask 10 words. */
const settlement = (bearer: string | null) => ({
  data: { terms: bearer === null ? null : { gatewayFeeBearer: bearer } },
})

const mount = async (
  gatewayRead: unknown,
  settlementRead: unknown,
  shortName = "EBSU"
) => {
  mocks.config.mockReturnValue(gatewayRead)
  mocks.query.mockReturnValue(settlementRead)

  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(
      <StudentsSeeCard
        tenantId={41}
        schoolShortName={shortName}
        onSettlements={onSettlements}
      />
    )
  })
}

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
  vi.clearAllMocks()
})

const text = () => host.textContent ?? ""
const link = () => host.querySelector("button")
const body = () =>
  Array.from(host.querySelectorAll("div")).find((d) =>
    (d.getAttribute("style") ?? "").includes("font-size: 12px")
  )

describe("what students see · while the reads are in flight", () => {
  it("renders nothing until BOTH reads have answered", async () => {
    /*
     * Either alone is not enough. The branch is undecidable without the pair,
     * and a card that rendered on the first to arrive would show branch 4's
     * "isn't set yet" to every school for as long as the settlement read was
     * outstanding — then silently correct itself, which is worse than a blank.
     */
    await mount({ data: undefined }, settlement("school"))
    expect(text()).toBe("")

    await act(async () => {
      root.unmount()
    })
    host.remove()

    await mount(gateway("credo", "1"), { data: undefined })
    expect(text()).toBe("")
  })
})

describe("what students see · the card on screen", () => {
  it("draws the canvas's title and wrapper", async () => {
    await mount(gateway("credo", "1"), settlement("school"))

    // MI:3551, byte-exact, and B183 §10's "Title stays".
    expect(text()).toContain("What students see")

    const card = host.firstElementChild as HTMLElement
    const style = card.getAttribute("style") ?? ""

    // MI:3550 — the wrapper lifts character for character, and it has NO
    // border: the canvas declares none on this card.
    expect(style).toContain("border-radius: 20px")
    expect(style).toContain("var(--shadow-card)")
    expect(style).toContain("18px 22px")
    expect(style).not.toContain("border:")
  })

  it("puts the body in the pane's own subtitle chrome", async () => {
    // B187 confirmed this is the pane's convention and not a decision of
    // ours: 12px / var(--txt3) / marginTop 2 / lineHeight 1.5, as drawn five
    // times in dTabPay and as WebhookCard already ships on this same tab.
    await mount(gateway("credo", "1"), settlement("school"))

    const style = body()?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 12px")
    expect(style).toContain("var(--txt3)")
    expect(style).toContain("margin-top: 2px")
    expect(style).toContain("line-height: 1.5")
  })

  it("words branch 1 and offers the Settlements link", async () => {
    await mount(gateway("credo", "1"), settlement("school"))

    expect(text()).toContain(
      "Students pay the invoice amount. Nothing is added at checkout. The " +
        "gateway fee (1.5%, capped at ₦2,000) is deducted at settlement and " +
        "borne by EBSU."
    )
    expect(link()?.textContent).toBe("Change in Settlements")
  })

  it("words branch 2 with Qverse", async () => {
    await mount(gateway("credo", "1"), settlement("qverse"))

    expect(text()).toContain("borne by Qverse.")
    expect(link()?.textContent).toBe("Change in Settlements")
  })

  it("finds credo_bearer by key, not by position", async () => {
    // The fixture puts another credential row first on purpose.
    await mount(gateway("credo", "0"), settlement("school"))

    expect(text()).toContain(
      "Students pay the invoice amount plus the gateway's charge on top. " +
        "Nothing is deducted at settlement."
    )
  })
})

describe("what students see · B187 ask 1's link, on screen", () => {
  it("is a real button, so a keyboard can reach it", async () => {
    /*
     * B187 ask 1 asked for an onClick div "matching the pane's other
     * affordances". That premise was ours and it was wrong — the pane's cards
     * carry fifteen <button> elements and zero clickable divs — and every
     * bundle README since b75 carries ruling 8 at :1420: "buttons are real
     * buttons to a keyboard". Nothing visual differs; a reset button renders
     * as the text link ask 1 describes.
     */
    await mount(gateway("credo", "1"), settlement("school"))

    expect(link()?.tagName).toBe("BUTTON")
    expect(host.querySelector("a")).toBeNull()
  })

  it("wears ask 1's treatment and sits on its own line", async () => {
    await mount(gateway("credo", "1"), settlement("school"))

    const style = link()?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 12px")
    expect(style).toContain("font-weight: 500")
    expect(style).toContain("var(--accent)")
    expect(style).toContain("cursor: pointer")
    // Its own line under the sentence, not inline at the end of it.
    expect(style).toContain("display: block")
    expect(style).toContain("margin-top: 6px")
    // No fill and no border, and NO arrow or icon.
    expect(style).toContain("background: transparent")
    expect(style).toContain("border: none")
    expect(link()?.querySelector("svg")).toBeNull()
  })

  it("never disables its own focus ring", async () => {
    /*
     * `focus-ring.test.ts` reads this module's source for exactly this: an
     * inline `outline` beats the sheet by cascade origin, not specificity, so
     * one `outline: none` here would put the control outside the product-wide
     * ruling no matter what the stylesheet says. Asserted on the rendered
     * element as well as scanned in the source, because the two can diverge.
     */
    await mount(gateway("credo", "1"), settlement("school"))

    expect(link()?.getAttribute("style") ?? "").not.toContain("outline")
  })

  it("calls the handler the tab threaded in", async () => {
    await mount(gateway("credo", "1"), settlement("school"))

    await act(async () => {
      link()?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(onSettlements).toHaveBeenCalledTimes(1)
  })

  it("underlines on hover AND on focus, not on hover alone", async () => {
    /*
     * B187 ruled "underline on hover only". A bare `onMouseEnter` is forbidden
     * across this module, and `focus-ring.test.ts` says why: a wash painted
     * out of React state "is not in the cascade at all, and a row whose hover
     * is a lone boolean has to answer FOCUS itself or a keyboard sits on it
     * while it stays flat". So both sources are tracked, via the same shared
     * `litRow` pair three other surfaces in this module use.
     */
    await mount(gateway("credo", "1"), settlement("school"))

    expect(link()?.getAttribute("style")).toContain("text-decoration: none")

    await act(async () => {
      link()?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
    })
    expect(link()?.getAttribute("style")).toContain(
      "text-decoration: underline"
    )

    await act(async () => {
      link()?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }))
    })
    expect(link()?.getAttribute("style")).toContain("text-decoration: none")

    await act(async () => {
      link()?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }))
    })
    expect(link()?.getAttribute("style")).toContain(
      "text-decoration: underline"
    )
  })

  it("draws no link on the three branches ask 1 gives none", async () => {
    // 3 · payer bears — that fact is credo_bearer, not a Settlements field.
    await mount(gateway("credo", "0"), settlement("school"))
    expect(link()).toBeNull()

    await act(async () => {
      root.unmount()
    })
    host.remove()

    // 5 · non-Credo — the sentence points at the statement instead.
    await mount(gateway("globalpay", null), settlement("school"))
    expect(text()).toContain("depends on the merchant account")
    expect(link()).toBeNull()

    await act(async () => {
      root.unmount()
    })
    host.remove()

    // 6 · the flag is missing — the fix is on Credo's configuration.
    await mount(gateway("credo", null), settlement("school"))
    expect(link()).toBeNull()
  })

  it("carries ask 1's other wording on branch 4", async () => {
    await mount(gateway("credo", "1"), settlement(null))

    expect(text()).toContain(
      "Students pay the invoice amount. Who bears the gateway fee isn't set " +
        "for EBSU yet."
    )
    expect(link()?.textContent).toBe("Set it in Settlements")

    // B187 shortened the body so the action is not said twice. On screen that
    // means the phrase appears exactly once, in the link.
    expect(text().match(/Set it in Settlements/g)).toHaveLength(1)
  })
})

describe("what students see · B187 ask 3's sixth state", () => {
  it("words the missing-flag sentence in warn, with no link", async () => {
    await mount(gateway("credo", null), settlement("school"))

    expect(text()).toContain(
      "EBSU's Credo charge setting is missing, so its monthly statement " +
        "can't be produced until Qverse sets it."
    )

    const style = body()?.getAttribute("style") ?? ""

    expect(style).toContain("var(--warn)")
    expect(style).not.toContain("var(--txt3)")
    expect(link()).toBeNull()
  })

  it("is the only state that is not in the subtitle ink", async () => {
    for (const read of [
      [gateway("credo", "1"), settlement("school")],
      [gateway("credo", "0"), settlement("school")],
      [gateway("globalpay", null), settlement("school")],
      [gateway("credo", "1"), settlement(null)],
    ] as const) {
      await mount(read[0], read[1])
      expect(body()?.getAttribute("style") ?? "").toContain("var(--txt3)")

      await act(async () => {
        root.unmount()
      })
      host.remove()
    }
  })
})

describe("what students see · when it renders nothing at all", () => {
  it("draws no card for a school that has chosen no provider", async () => {
    /*
     * THE ONE STATE LEFT, and it is not the same as an unnamed provider. A
     * school with no gateway takes no payments through any, so branch 5's
     * sentence would describe a checkout that cannot happen. Silence here is
     * a MISSING CARD and not an empty one — "an empty card with a heading
     * reads as a broken feature".
     */
    await mount(gateway("", null), settlement("school"))
    expect(text()).toBe("")
  })

  it("draws the card for a provider Design has not named", async () => {
    // B188 ended this silence: "the gateway" in the slot, never the slug.
    await mount(gateway("monnify", null), settlement("school"))

    expect(text()).toContain(
      "Whether the gateway's charge is added at checkout"
    )
    expect(text()).not.toContain("monnify")
  })

  it("draws the card for a school with no short name", async () => {
    // B188: "this school" in every branch that interpolates it, and the card
    // is kept — "as B184 ask 10 meant".
    await mount(gateway("credo", "1"), settlement(null), "")

    expect(text()).toContain("isn't set for this school yet")
  })
})
