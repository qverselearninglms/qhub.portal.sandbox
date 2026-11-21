// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { GatewayProviderCard } from "@/modules/institutions/drawer/GatewayProviderCard"

/**
 * The Provider card, rendered — MI:3487-3496.
 *
 * The chips are a WRITE on a money path: the row they set decides which
 * adapter a checkout resolves. So the cases that matter are which providers
 * are offered, and that the card cannot offer one the server refuses.
 */

const mocks = vi.hoisted(() => ({ config: vi.fn(), mutate: vi.fn() }))

vi.mock("@/modules/platform-gateway/hooks/use-platform-gateway", () => ({
  useTenantGatewayConfig: (id: number) => mocks.config(id),
  useSetGatewayRow: () => ({ mutate: mocks.mutate, isPending: false }),
}))

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async () => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<GatewayProviderCard tenantId={41} />)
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
const chips = () =>
  Array.from(host.querySelectorAll("button")).map((b) =>
    (b.textContent ?? "").trim()
  )

const config = (over: Record<string, unknown> = {}) => ({
  data: {
    provider: "globalpay",
    hasAdapter: true,
    /*
     * `bearerRecordable` IS SET ON EVERY ROW, and it has to be.
     *
     * The hook is mocked, so zod never runs and its `.default(true)` never
     * applies — an omitted flag arrives as `undefined`, and B186's predicate
     * reads `!bearerRecordable`, so `!undefined` is TRUE and EVERY chip came
     * back refused. Both chips greyed, silently, and only the one case that
     * presses a chip noticed.
     *
     * THE VALUES WERE THE SERVER'S OWN AND PAYSTACK'S NO LONGER IS. Since
     * the payer-bears ruling `GatewayChargePayer::RECORDS_THE_BEARER` holds
     * four providers (credo, paystack, transactpay, globalpay), so the server
     * sends `bearerRecordable: true` for Paystack too. The `false` below
     * CONSTRUCTS B186's dormant state rather than reporting the live wire.
     * B190 rules that state stays tested — do not align it with production.
     */
    providers: [
      {
        provider: "globalpay",
        hasAdapter: true,
        opensCheckouts: true,
        bearerRecordable: true,
      },
      {
        provider: "paystack",
        hasAdapter: true,
        opensCheckouts: true,
        bearerRecordable: false,
      },
      // Verify-only: registered, opens nothing, and B84 says not selectable.
      {
        provider: "credo",
        hasAdapter: true,
        opensCheckouts: false,
        bearerRecordable: true,
      },
      {
        provider: "remita",
        hasAdapter: false,
        opensCheckouts: false,
        bearerRecordable: false,
      },
    ],
    mode: "live",
    modeLabel: "Live",
    apiHost: "paygw.globalpay.com.ng",
    legacy: null,
    status: "ready_live",
    webhookUrl: null,
    readiness: [],
    data: [
      {
        key: "globalpay_checkout_key",
        label: "Checkout key",
        kind: "secret",
        owner: "platform",
        requiredFor: "checkout",
        set: true,
        value: null,
      },
      {
        key: "globalpay_verify_key",
        label: "Verify key",
        kind: "secret",
        owner: "institution",
        requiredFor: "verify",
        set: false,
        value: null,
      },
      {
        key: "gateway_provider",
        label: "Payment gateway",
        kind: "choice",
        owner: "platform",
        requiredFor: "nothing",
        set: true,
        value: "globalpay",
      },
    ],
    ...over,
  },
})

describe("the chips", () => {
  it("offers only providers that open checkouts", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(chips()).toEqual(["Global Pay", "Paystack"])
  })

  it("does NOT offer the verify-only provider", async () => {
    // B84: Credo "never opens a checkout and isn't selectable". It has an
    // adapter, so a card drawn off `hasAdapter` would have offered it — and
    // the write refuses it, so the chip would 422 on press.
    mocks.config.mockReturnValue(config())

    await render()

    expect(chips()).not.toContain("Credo")
    expect(text()).not.toContain("Credo")
  })

  it("writes the pointer row when another provider is pressed", async () => {
    /*
     * PAYSTACK IS RECORDABLE HERE — AND SINCE 2026-11-21, IN PRODUCTION TOO.
     *
     * When this was written `RECORDS_THE_BEARER` was `[credo, globalpay]`, so
     * Global Pay was the ONLY checkout provider B186 left selectable, it was
     * already this school's, there was no second choosable chip to press, and
     * the override existed so this case could exercise the write at all. "A
     * provider whose bearer Qverse does record is a state the estate reaches
     * the day one is added to that list" — the payer-bears ruling added two,
     * so this row now MATCHES the live wire and the case presses a chip an
     * operator really can press. The override has become the fact.
     */
    mocks.config.mockReturnValue(
      config({
        providers: [
          {
            provider: "globalpay",
            hasAdapter: true,
            opensCheckouts: true,
            bearerRecordable: true,
          },
          {
            provider: "paystack",
            hasAdapter: true,
            opensCheckouts: true,
            bearerRecordable: true,
          },
        ],
      })
    )

    await render()

    const paystack = Array.from(host.querySelectorAll("button")).find(
      (b) => (b.textContent ?? "").trim() === "Paystack"
    )

    await act(async () => {
      paystack?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(mocks.mutate).toHaveBeenCalledTimes(1)
    expect(mocks.mutate.mock.calls[0]![0]).toEqual({
      tenantId: 41,
      key: "gateway_provider",
      payload: { value: "paystack" },
    })
  })

  it("greys a provider whose charge bearer Qverse cannot record", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    const chip = (name: string) =>
      Array.from(host.querySelectorAll("button")).find(
        (b) => (b.textContent ?? "").trim() === name
      )

    const paystack = chip("Paystack")
    const globalpay = chip("Global Pay")

    // B186: "the chip uses the selectable geometry with --txt4 text and
    // --panel fill … and isn't focusable as a choice". `disabled` is what
    // takes it out of the tab order while keeping the <button> the
    // product-wide focus ruling asks for.
    expect(paystack?.hasAttribute("disabled")).toBe(true)
    expect(paystack?.getAttribute("style")).toContain("var(--txt4)")

    // And the discriminating half: the one Qverse CAN record is untouched.
    expect(globalpay?.hasAttribute("disabled")).toBe(false)
    expect(globalpay?.getAttribute("style")).not.toContain("var(--txt4)")
  })

  it("writes nothing when a greyed provider is pressed", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    const paystack = Array.from(host.querySelectorAll("button")).find(
      (b) => (b.textContent ?? "").trim() === "Paystack"
    )

    await act(async () => {
      paystack?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(mocks.mutate).not.toHaveBeenCalled()
  })

  it("says why, in B186's words, under the chip row", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    const text = host.textContent ?? ""

    expect(text).toContain(
      "Paystack is connected, but can't be selected until Qverse records " +
        "who bears its charge."
    )

    const line = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").startsWith("Paystack is connected, but")
    )
    const style = line?.getAttribute("style") ?? ""

    // 12px / --txt3 are B186's; marginTop 6 and the 1.5 are B188 item 1's.
    expect(style).toContain("font-size: 12px")
    expect(style).toContain("var(--txt3)")
    expect(style).toContain("margin-top: 6px")
    expect(style).toContain("line-height: 1.5")
  })

  it("puts the reason line BEFORE B170 §11's muted line", async () => {
    /*
     * B188 item 1, the value this mount waited on: "The reason line comes
     * first, directly under the chip row … B170 §11's muted line follows it
     * with its own unchanged spacing. The reason line explains why the chips
     * above it look the way they do, so it sits against them. The muted line
     * is general and goes last."
     *
     * Both lines live in one slot, so nothing but their order distinguishes a
     * correct mount from an inverted one — and a card that rendered them the
     * other way round would pass every other case in this file.
     */
    mocks.config.mockReturnValue(config())

    await render()

    const text = host.textContent ?? ""
    const reason = text.indexOf("Paystack is connected, but")
    const muted = text.indexOf("Remita")

    expect(reason).toBeGreaterThan(-1)
    // Named rather than passed as a message: toBeGreaterThan takes no second
    // argument, and the pair only discriminates if BOTH lines are on screen.
    expect(muted, "§11's muted line did not render at all").toBeGreaterThan(-1)
    expect(reason).toBeLessThan(muted)
  })

  it("draws no reason line when every connected provider is recordable", async () => {
    mocks.config.mockReturnValue(
      config({
        providers: [
          {
            provider: "globalpay",
            hasAdapter: true,
            opensCheckouts: true,
            bearerRecordable: true,
          },
        ],
      })
    )

    await render()

    expect(host.textContent ?? "").not.toContain(
      "can't be selected until Qverse"
    )
  })

  it("writes nothing when the school's current provider is pressed", async () => {
    // Not a no-op for politeness: the write is audited, so a press that
    // changes nothing would put a row on the trail saying it did.
    mocks.config.mockReturnValue(config())

    await render()

    const current = Array.from(host.querySelectorAll("button")).find(
      (b) => (b.textContent ?? "").trim() === "Global Pay"
    )

    await act(async () => {
      current?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(mocks.mutate).not.toHaveBeenCalled()
  })
})

describe("the field list", () => {
  it("draws a row per credential, with its tier and its owner", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("Checkout key")
    expect(text()).toContain("Before checkout")
    expect(text()).toContain("Platform-owned · Qverse config")
    expect(text()).toContain("Verify key")
    expect(text()).toContain("Before verify")
    expect(text()).toContain("Institution-owned · this school")
  })

  it("leaves the pointer row out of its own field list", async () => {
    // `gateway_provider` is `required_for: nothing` — it is this card's
    // control, not one of its fields.
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).not.toContain("Payment gateway")
  })

  it("heads the list with the school's provider", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("Global Pay fields")
  })
})

describe("the verify-only legacy block", () => {
  it("appears for a school with Credo history, and says why Credo is absent", async () => {
    mocks.config.mockReturnValue(
      config({
        legacy: { credo: { payments: 1284, last: "2026-08-14T10:00:00Z" } },
      })
    )

    await render()

    expect(text()).toContain("VERIFY-ONLY")
    expect(text()).toContain("1,284 past Credo payments")
    expect(text()).toContain("it can't be selected.")
  })

  it("is absent for a school that never used Credo", async () => {
    mocks.config.mockReturnValue(config({ legacy: null }))

    await render()

    expect(text()).not.toContain("VERIFY-ONLY")
    expect(text()).not.toContain("Credo")
  })
})

describe("the API host row", () => {
  it("states the address a charge actually reaches", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("API host")
    expect(text()).toContain("paygw.globalpay.com.ng")
  })

  it("draws the em dash when there is no adapter to ask", async () => {
    // Null rather than a guess from the provider's name: the address is the
    // adapter's to own, and a wrong one sends an operator to the wrong
    // dashboard looking for a payment.
    mocks.config.mockReturnValue(config({ apiHost: null, hasAdapter: false }))

    await render()

    expect(text()).toContain("API host")
    expect(text()).toContain("—")
  })

  it("never composes a host from the provider slug", async () => {
    mocks.config.mockReturnValue(config({ apiHost: null }))

    await render()

    expect(text()).not.toContain("globalpay.com")
  })
})

describe("the drawn prose", () => {
  it("carries the subtitle and the footer", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("money settles to the school, never to Qverse")
    expect(text()).toContain("Qverse never takes money it can't verify.")
  })

  it("renders nothing before the read lands", async () => {
    mocks.config.mockReturnValue({ data: undefined })

    await render()

    expect(host.innerHTML).toBe("")
  })
})

describe("the 'Not available yet' line — B170 §11", () => {
  /*
   * The server's whole catalogue, in `PaymentGatewayRegistry::PROVIDERS`
   * order. TransactPay reads `hasAdapter: true, opensCheckouts: true` since
   * B164 registered its adapter; this fixture said false/false until
   * 2026-11-20 and so described an estate the server had stopped answering.
   * The consequence is visible two tests down: TransactPay is a CHIP now.
   */
  const catalogue = [
    { provider: "credo", hasAdapter: true, opensCheckouts: false },
    { provider: "paystack", hasAdapter: true, opensCheckouts: true },
    { provider: "flutterwave", hasAdapter: false, opensCheckouts: false },
    { provider: "remita", hasAdapter: false, opensCheckouts: false },
    { provider: "interswitch", hasAdapter: false, opensCheckouts: false },
    { provider: "transactpay", hasAdapter: true, opensCheckouts: true },
    { provider: "globalpay", hasAdapter: true, opensCheckouts: true },
  ]

  const soonLine = () =>
    Array.from(host.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").startsWith("Not available yet:")
    )

  it("names every provider waiting on an adapter", async () => {
    /*
     * THE QUESTION THAT PRODUCED B170. Before this line the card dropped
     * every adapter-less provider silently, so Flutterwave, Remita and
     * Interswitch — and TransactPay, until its adapter shipped — were not
     * merely unselectable but absent, and read as if the estate had never
     * heard of them.
     */
    mocks.config.mockReturnValue(config({ providers: catalogue }))

    await render()

    expect(text()).toContain(
      "Not available yet: Flutterwave · Remita · Interswitch. Each one appears here once Qverse connects it."
    )
  })

  it("offers a chip for each connected provider beside it, and no other", async () => {
    /*
     * The line is ADDITIVE: §11 keeps the `opensCheckouts` filter, so naming
     * the waiting providers must not put any of them back in the picker.
     *
     * ALL THREE CHIPS ARE WRITABLE NOW, AND THE EXPECTED VALUE IS UNCHANGED.
     * When this was written TransactPay and Paystack were both offered here
     * while the pointer write refused to store either, because no charge
     * bearer could be recorded for them — two of these three chips were a
     * write the API 422s, which is the gap B186's disabled-chip modifier
     * closes. The payer-bears ruling put both on
     * `GatewayChargePayer::RECORDS_THE_BEARER` (four providers now), so the
     * write accepts all three and the modifier has no live members. This row
     * never read the bearer flag — it filters on `opensCheckouts` — which is
     * why the expectation did not move. Asserted by exact value and in
     * catalogue order: a `not.toContain` here would also pass if the row
     * collapsed to nothing.
     */
    mocks.config.mockReturnValue(config({ providers: catalogue }))

    await render()

    expect(chips()).toEqual(["Paystack", "TransactPay", "Global Pay"])
  })

  it("is not a control", async () => {
    /*
     * §11: "not clickable". A chip here would offer a write the server
     * refuses — which is the 422 the whole `opensCheckouts` filter exists to
     * prevent — so the assertion is on the element's own kind, not on a
     * handler, because React's delegation leaves nothing on the node to read.
     */
    mocks.config.mockReturnValue(config({ providers: catalogue }))

    await render()

    const line = soonLine()

    expect(line).toBeDefined()
    expect(line!.tagName).toBe("DIV")
    expect(line!.getAttribute("tabindex")).toBeNull()
    expect(line!.querySelector("button")).toBeNull()

    // And no control anywhere on the card names one of the waiting three.
    const pressable = Array.from(host.querySelectorAll("button")).map(
      (b) => b.textContent ?? ""
    )

    /*
     * TRANSACTPAY IS DELIBERATELY NOT IN THIS LIST ANY MORE. It is connected,
     * so it is a chip and SHOULD be pressable here; the sibling test above
     * asserts that by value. What this loop protects is the line's own names
     * never becoming controls, and TransactPay stopped being one of them when
     * its adapter shipped. Leaving it in would have turned a true assertion
     * about the line into a false one about the chip row.
     */
    for (const name of ["Flutterwave", "Remita", "Interswitch"]) {
      expect(pressable.some((label) => label.includes(name))).toBe(false)
    }
  })

  it("is drawn in the muted tone, at the drawn size", async () => {
    // MI:3491 — `font-size:11.5px; color:var(--txt4)`. The size is a
    // non-integer the canvas chose; a lift that rounded it to 12 would read
    // as the caption above it rather than as a footnote under the chips.
    mocks.config.mockReturnValue(config({ providers: catalogue }))

    await render()

    const style = soonLine()!.getAttribute("style") ?? ""

    expect(style).toContain("11.5px")
    expect(style).toContain("var(--txt4)")
  })

  it("hides once every provider has an adapter", async () => {
    // §11: "The line hides when the list is empty."
    mocks.config.mockReturnValue(
      config({
        providers: catalogue.map((entry) => ({ ...entry, hasAdapter: true })),
      })
    )

    await render()

    expect(text()).not.toContain("Not available yet")
  })

  it("leaves Credo off the line", async () => {
    /*
     * Credo has an adapter and opens no checkout, so it belongs to neither
     * the chips nor this line — it has its own VERIFY-ONLY block. Two sibling
     * tests above already assert `text()` carries no "Credo" at all, which
     * is what makes a wrong predicate here fail twice over; this one states
     * the rule where a reader of the line will look for it.
     */
    mocks.config.mockReturnValue(config({ providers: catalogue }))

    await render()

    expect(soonLine()!.textContent).not.toContain("Credo")
  })
})
