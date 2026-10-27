import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"

// The platform host is read when the proxy module loads, so it is pinned
// first — the same order the root page's test uses.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_PLATFORM_HOST = "platform.test"
})

import {
  LEGACY_ROUTES,
  legacyChromeHome,
  legacyReplacement,
} from "@/lib/legacy/routeMap"
import proxy from "@/proxy"

const SRC = fileURLToPath(new URL("../../", import.meta.url))
const DASHBOARD = join(SRC, "app", "(dashboard)")

const on = (host: string, path: string) =>
  proxy(
    new NextRequest(`http://${host}${path}`, {
      headers: { "x-forwarded-host": host },
    })
  )

/**
 * Every page under `(dashboard)`, as the address it is served at: route groups
 * — the `(…)` folders — are organisation only and never reach the URL.
 */
function pagePaths(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      const segment =
        entry.name.startsWith("(") && entry.name.endsWith(")")
          ? prefix
          : `${prefix}/${entry.name}`

      return pagePaths(join(dir, entry.name), segment)
    }

    return entry.name === "page.tsx" ? [prefix] : []
  })
}

describe("the legacy (dashboard) route map", () => {
  const onDisk = pagePaths(DASHBOARD)
  const inMap = LEGACY_ROUTES.map((route) => route.path)

  it("enumerates the whole legacy app", () => {
    // The guard against a filesystem walk that quietly found nothing.
    expect(onDisk.length).toBeGreaterThan(100)
  })

  it("carries a decision for every page that ships", () => {
    const undecided = onDisk.filter((path) => !inMap.includes(path))

    expect(undecided).toEqual([])
  })

  it("names no page that is not there", () => {
    // A decision for a page that has gone is harmless, and for a REDIRECTED
    // one it is better than harmless: the entry is what still sends a reader
    // to the replacement instead of a 404.
    //
    // W4-LEG-1d deletes the first outright in the same wave. The second is the
    // Moodle removal: its page imported the deleted moodle-sync module, but
    // the route is LEARN-redirected, so dropping the entry too would turn a
    // working redirect into a 404. Every Moodle entry that was KEEP went with
    // its page, because KEEP plus no page IS a 404.
    const deletedInThisWave = [
      "/admin/configurations/admission-config",
      "/student/assessments/my-assessments/upcoming",
    ]

    const strays = inMap.filter(
      (path) => !onDisk.includes(path) && !deletedInThisWave.includes(path)
    )

    expect(strays).toEqual([])
  })

  it("decides each page once, and says why", () => {
    expect(new Set(inMap).size).toBe(inMap.length)

    const unexplained = LEGACY_ROUTES.filter(
      (route) => route.reason.trim() === ""
    ).map((route) => route.path)

    expect(unexplained).toEqual([])
  })

  it("only ever sends a reader at a page that ships", () => {
    const destinations = [
      ...new Set(
        LEGACY_ROUTES.flatMap((route) =>
          route.replacement === null ? [] : [route.replacement]
        )
      ),
    ].sort()

    expect(destinations).toEqual(["/learn", "/portal"])

    expect(existsSync(join(SRC, "app", "(portal)", "portal", "page.tsx"))).toBe(
      true
    )
    expect(existsSync(join(SRC, "app", "(learn)", "learn", "page.tsx"))).toBe(
      true
    )
  })

  it("resolves a literal page ahead of a [param] one", () => {
    // "my-assessments" is its own page, not an assessment with that id.
    expect(legacyReplacement("/student/assessments/my-assessments")).toBe(
      "/learn"
    )
    expect(legacyReplacement("/student/assessments/4120")).toBe("/learn")
    expect(legacyReplacement("/admin/configurations/roles/7/edit")).toBeNull()
  })

  it("leaves everything outside the legacy app alone", () => {
    for (const path of [
      "/",
      "/portal",
      "/learn",
      "/auth/signin",
      "/admission-application-form",
      "/set-password",
    ]) {
      expect(legacyReplacement(path)).toBeNull()
    }
  })

  it("reads an address with a trailing slash as the same page", () => {
    expect(legacyReplacement("/admin/dashboard/")).toBe("/portal")
    expect(legacyReplacement("/student/fees/")).toBeNull()
  })
})

describe("the student's fees pages", () => {
  const FEES = [
    "/student/fees",
    "/student/fees/8814",
    "/student/fees/payment/callback",
  ]

  it("are never redirected", () => {
    for (const path of FEES) {
      expect(legacyReplacement(path)).toBeNull()
    }

    const redirected = LEGACY_ROUTES.filter(
      (route) =>
        route.path.startsWith("/student/fees") && route.replacement !== null
    ).map((route) => route.path)

    expect(redirected).toEqual([])
  })

  it("pass through the proxy untouched on a tenant host", () => {
    for (const path of FEES) {
      const response = on("unilag.qhub.test", path)

      expect(response.headers.get("location")).toBeNull()
      expect(response.headers.get("x-middleware-rewrite")).toBeNull()
    }
  })

  it("keep the gateway's reference on the callback", () => {
    const query = "?reference=CRD-8814-9f2&status=success"
    const response = on(
      "unilag.qhub.test",
      `/student/fees/payment/callback${query}`
    )

    // Nothing rewritten and nowhere else to go: the page renders at the
    // address the gateway sent the payer back to, reference and all.
    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("x-middleware-rewrite")).toBeNull()
  })
})

describe("a redirected legacy page", () => {
  const locationOf = (host: string, path: string) =>
    new URL(on(host, path).headers.get("location") ?? "")

  it("sends staff to the portal and students to the student app", () => {
    expect(locationOf("unilag.qhub.test", "/admin/dashboard").pathname).toBe(
      "/portal"
    )
    expect(locationOf("unilag.qhub.test", "/manager").pathname).toBe("/portal")
    expect(locationOf("unilag.qhub.test", "/director/dashboard").pathname).toBe(
      "/portal"
    )
    expect(locationOf("unilag.qhub.test", "/tutor/courses").pathname).toBe(
      "/portal"
    )
    expect(locationOf("unilag.qhub.test", "/student/results").pathname).toBe(
      "/learn"
    )
  })

  it("redirects temporarily, so a retirement can be undone", () => {
    // 307 and never 308: the whole point of retiring page by page is that a
    // page can come back, and a browser that cached a permanent redirect
    // would keep sending its reader away after it did.
    expect(on("unilag.qhub.test", "/admin/dashboard").status).toBe(307)
    expect(on("unilag.qhub.test", "/student/results").status).toBe(307)
  })

  it("carries its query across", () => {
    const location = locationOf("unilag.qhub.test", "/tutor/courses?term=2")

    expect(location.pathname).toBe("/portal")
    expect(location.search).toBe("?term=2")
  })

  it("leaves a kept page where it is", () => {
    const response = on("unilag.qhub.test", "/admin/audit/logs")

    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("x-middleware-rewrite")).toBeNull()
  })

  it("changes nothing on the platform host", () => {
    const response = on("platform.test", "/admin/dashboard")
    const location = new URL(response.headers.get("location") ?? "")

    expect(response.status).toBe(307)
    expect(location.pathname).toBe("/platform")
    expect(location.search).toBe("")
  })
})

/**
 * The wave-1 close-out left every logo and sign-out pointing at "/", which now
 * redirects to /learn — so staff and applicants alike landed on the student's
 * sign-in card. Each one is repointed at the surface its reader belongs on.
 */
describe("the links that used to land on /", () => {
  const text = (file: string) => readFileSync(join(SRC, file), "utf8")

  it("sends the dashboard chrome's home link to the reader's own app", () => {
    // The chrome is the whole (dashboard) group's, students included, so the
    // link follows the reader rather than naming one app.
    expect(legacyChromeHome("STUDENT")).toBe("/learn")
    expect(legacyChromeHome("TUTOR")).toBe("/portal")
    expect(legacyChromeHome("ADMIN")).toBe("/portal")
    expect(legacyChromeHome("SUPER_ADMIN")).toBe("/portal")
    expect(legacyChromeHome("DIRECTOR")).toBe("/portal")
    // Decided, not accidental: neither has a page in this group (see the
    // note on legacyChromeHome).
    expect(legacyChromeHome("APPLICANT")).toBe("/portal")
    expect(legacyChromeHome("GUEST")).toBe("/portal")
    // No session: the chrome's staff majority signs in at the portal.
    expect(legacyChromeHome(undefined)).toBe("/portal")
  })

  it("wires both chrome links through that one rule", () => {
    expect(text("components/layout/Sidebar.tsx")).toContain(
      "href={legacyChromeHome(user.role)}"
    )
    expect(text("components/layout/Header.tsx")).toContain(
      "href={legacyChromeHome(user?.role)}"
    )
  })

  it("sends the applicant sign-in cards' logos to their own sign-in", () => {
    for (const file of [
      "app/(authentication)/auth/signin/page.tsx",
      "app/(authentication)/auth/signup/page.tsx",
      "app/(authentication)/auth/forgot-password/page.tsx",
    ]) {
      expect(text(file)).toContain('href="/auth/signin"')
    }
  })

  it("signs an applicant out onto the applicant sign-in", () => {
    for (const file of [
      "app/(admission)/components/AdmissionStatusSection.tsx",
      "components/navigation/NavBar.tsx",
    ]) {
      expect(text(file)).toContain('callbackUrl: "/auth/signin"')
      expect(text(file)).not.toContain('callbackUrl: "/"')
    }
  })
})
