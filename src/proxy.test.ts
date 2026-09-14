import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"

// The platform host is read when the module loads, so it is pinned first.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_PLATFORM_HOST = "platform.test"
})

import proxy from "@/proxy"

const on = (host: string, path: string) =>
  proxy(
    new NextRequest(`http://${host}${path}`, {
      headers: { "x-forwarded-host": host },
    })
  )

describe("proxy on the platform host", () => {
  it("sends a tenant set-password link to the console without its token", () => {
    for (const path of [
      "/set-password?token=abc",
      "/auth/reset-password?token=abc",
    ]) {
      const response = on("platform.test", path)
      const location = new URL(response.headers.get("location") ?? "")

      expect(response.status).toBe(307)
      expect(location.pathname).toBe("/platform")
      expect(location.search).toBe("")
      expect(response.headers.get("location")).not.toContain("abc")
    }
  })

  it("serves the console's own set-password page with no Referer", () => {
    const response = on(
      "platform.test",
      "/platform/set-password?token=abc&purpose=RESET"
    )

    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("referrer-policy")).toBe("no-referrer")
  })

  it("leaves the rest of the console's referrer policy alone", () => {
    expect(
      on("platform.test", "/platform").headers.get("referrer-policy")
    ).toBeNull()
  })
})

describe("proxy on a tenant host", () => {
  it("serves /set-password with its token and no Referer", () => {
    const response = on("unilag.qhub.test", "/set-password?token=abc")

    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("x-middleware-rewrite")).toBeNull()
    expect(response.headers.get("referrer-policy")).toBe("no-referrer")
  })

  it("leaves the other pages' referrer policy alone", () => {
    for (const path of ["/portal", "/learn?view=forgot"]) {
      expect(
        on("unilag.qhub.test", path).headers.get("referrer-policy")
      ).toBeNull()
    }
  })

  it("still hides the console", () => {
    const response = on("unilag.qhub.test", "/platform/set-password?token=abc")

    expect(response.headers.get("x-middleware-rewrite")).toContain("/404")
  })
})
