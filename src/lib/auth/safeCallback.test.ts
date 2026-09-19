import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DEFAULT_CALLBACK_PATH, safeCallback } from "@/lib/auth/safeCallback"

/**
 * The destination /auth/signin follows once somebody is signed in. It comes
 * from the page's own address, so a link can say anything; only a path on
 * this portal is followed.
 */

/** A real institution origin, to check what the browser would do with it. */
const ORIGIN = "https://unilag.qhub.ng"

describe("safeCallback", () => {
  it("is /process-admission by default", () => {
    expect(DEFAULT_CALLBACK_PATH).toBe("/process-admission")
  })

  it.each([
    "/portal",
    "/process-admission",
    "/student/results?session=2024%2F2025&semester=first",
    "/student/fees#receipt",
    "/staff/timetable?q=level%20100",
    "/a%2520b",
  ])("follows the path %j as given", (value) => {
    expect(safeCallback(value)).toBe(value)
    expect(new URL(safeCallback(value), ORIGIN).origin).toBe(ORIGIN)
  })

  it.each([
    ["missing", null],
    ["undefined", undefined],
    ["empty", ""],
  ])("is /process-admission when the value is %s", (_case, value) => {
    expect(safeCallback(value)).toBe(DEFAULT_CALLBACK_PATH)
  })

  it.each([
    // Another origin, written out.
    ["https://evil.com", "an absolute URL"],
    ["http://evil.com/portal", "an absolute http URL"],
    ["HTTPS://evil.com", "an upper-case scheme"],
    ["javascript:alert(1)", "a javascript: URL"],
    ["data:text/html,hi", "a data: URL"],
    ["evil.com", "a bare host"],
    ["portal", "a relative path with no leading slash"],
    [" /portal", "a path behind whitespace"],
    // Protocol-relative, and the spellings a browser reads as one.
    ["//evil.com", "two slashes"],
    ["///evil.com", "three slashes"],
    ["/\\evil.com", "slash-backslash"],
    ["\\\\evil.com", "two backslashes"],
    ["/portal\\..\\..\\evil", "a backslash later on"],
    ["/\t/evil.com", "a tab the parser would drop"],
    ["/\n/evil.com", "a newline the parser would drop"],
    ["/\r/evil.com", "a carriage return the parser would drop"],
    ["/\u0000/evil.com", "a NUL"],
    // Encoded, once or more.
    ["%2F%2Fevil.com", "encoded slashes"],
    ["%2f%2fevil.com", "lower-case encoded slashes"],
    ["/%2F/evil.com", "a slash then an encoded slash"],
    ["/%2Fevil.com", "a slash then an encoded slash, no gap"],
    ["/%5Cevil.com", "an encoded backslash"],
    ["/%5cevil.com", "a lower-case encoded backslash"],
    ["/%09/evil.com", "an encoded tab"],
    ["/%252F/evil.com", "a double-encoded slash"],
    ["/%25252F/evil.com", "a triple-encoded slash"],
    ["/%2525252525252F/evil.com", "a slash encoded past the limit"],
    // Harmless once decoded, but still changing after four rounds of it.
    ["/portal%2525252520x", "anything encoded past the limit"],
    ["/%E0%A4%A", "a malformed escape"],
  ])("is /process-admission for %j (%s)", (value) => {
    expect(safeCallback(value)).toBe(DEFAULT_CALLBACK_PATH)
  })
})

/**
 * The sign-in page. This suite has no JSX runner (vitest.config.ts), so
 * nothing renders it; this guards that the address's callbackUrl reaches
 * router.replace and signIn only through safeCallback().
 */
describe("the tenant sign-in page", () => {
  /** The source with its comments removed, so only code is scanned. */
  const page = readFileSync(
    path.resolve(
      process.cwd(),
      "src/app/(authentication)/auth/signin/page.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("reads callbackUrl from the address only through safeCallback", () => {
    expect(page).toContain('safeCallback(searchParams.get("callbackUrl"))')
    expect(page.match(/\.get\(\s*"callbackUrl"\s*\)/g)).toHaveLength(1)
  })

  it("sends both router.replace calls to the checked value", () => {
    const targets = [...page.matchAll(/router\.replace\(([^)]*)\)/g)].map(
      ([, target]) => target.trim()
    )

    expect(targets).toEqual(["callbackUrl", "callbackUrl"])
  })

  it("does not follow the URL next-auth hands back", () => {
    expect(page).not.toMatch(/result\.url/)
  })
})
