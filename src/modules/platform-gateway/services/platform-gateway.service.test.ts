import { describe, expect, it, vi } from "vitest"

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get, put } }))

import {
  platformGatewayKeys,
  platformGatewayService,
} from "@/modules/platform-gateway/services/platform-gateway.service"

/**
 * The two gateway routes, as the console calls them.
 *
 * The paths are asserted literally because they are the one thing no type
 * can check: a wrong segment is a 404 at runtime and nothing earlier.
 */
describe("the gateway card's transport", () => {
  it("reads one school's card, with the bearer", () => {
    get.mockResolvedValue({})

    void platformGatewayService.getConfig(7)

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/gateway-config", {
      access_token: true,
    })
  })

  it("writes one row under its own key", () => {
    put.mockResolvedValue({})

    void platformGatewayService.setRow(7, "globalpay_public_key", {
      value: "a".repeat(64),
    })

    expect(put).toHaveBeenCalledWith(
      "/platform/tenants/7/gateway-config/globalpay_public_key",
      { value: "a".repeat(64) },
      { access_token: true }
    )
  })

  it("refuses an empty value before it reaches the wire", () => {
    put.mockClear()

    expect(() =>
      platformGatewayService.setRow(7, "globalpay_public_key", { value: "" })
    ).toThrow()

    expect(put).not.toHaveBeenCalled()
  })

  it("sends only the value, whatever else it is handed", () => {
    put.mockResolvedValue({})
    put.mockClear()

    void platformGatewayService.setRow(7, "globalpay_base_url", {
      value: "https://api.globalpay.test",
      // Not on the schema, so the parse drops it rather than posting it.
      mode: "live",
    } as never)

    expect(put.mock.calls[0]![1]).toEqual({
      value: "https://api.globalpay.test",
    })
  })

  it("keys one school's card apart from another's", () => {
    expect(platformGatewayKeys.config(7)).not.toEqual(
      platformGatewayKeys.config(8)
    )
    expect(platformGatewayKeys.config(7)).toEqual([
      "platform-gateway",
      "config",
      7,
    ])
  })
})
