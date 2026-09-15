import { describe, expect, it } from "vitest"

import { clientIpFromHeaders } from "@/lib/auth/clientIp"

/**
 * Reading the browser's address off a NextAuth request.
 *
 * On the App Router next-auth hands authorize() a plain object built from the
 * request's Headers, with lowercase names; the helper also takes a Headers
 * object. Anything that is not exactly one IP address gives null, so the API
 * request carries no X-Forwarded-For at all.
 */
describe("clientIpFromHeaders", () => {
  it.each([
    "203.0.113.9",
    "10.0.0.1",
    "2001:db8::1",
    "::1",
    "::ffff:203.0.113.9",
  ])("accepts %j from a plain header object", (ip) => {
    expect(clientIpFromHeaders({ "x-real-ip": ip })).toBe(ip)
  })

  it("accepts an address from a Headers object", () => {
    expect(
      clientIpFromHeaders(new Headers({ "X-Real-IP": "2001:db8::7" }))
    ).toBe("2001:db8::7")
  })

  it("reads the name case-insensitively on a plain object", () => {
    expect(clientIpFromHeaders({ "X-Real-IP": "198.51.100.7" })).toBe(
      "198.51.100.7"
    )
  })

  it.each([
    ["an empty value", ""],
    ["a word", "unknown"],
    ["a hostname", "unilag.qhub.ng"],
    ["a partial address", "203.0.113"],
    ["an address with a port", "203.0.113.9:443"],
    ["surrounding whitespace", " 203.0.113.9 "],
    ["a header-injection attempt", "203.0.113.9\r\nX-Evil: 1"],
  ])("refuses %s", (_label, value) => {
    expect(clientIpFromHeaders({ "x-real-ip": value })).toBeNull()
  })

  it("refuses a comma-joined list, which is how a repeated header arrives", () => {
    expect(
      clientIpFromHeaders({ "x-real-ip": "203.0.113.9, 198.51.100.7" })
    ).toBeNull()

    const repeated = new Headers()
    repeated.append("x-real-ip", "203.0.113.9")
    repeated.append("x-real-ip", "198.51.100.7")
    expect(clientIpFromHeaders(repeated)).toBeNull()
  })

  it("refuses several values in an array, and reads a single one", () => {
    expect(
      clientIpFromHeaders({ "x-real-ip": ["203.0.113.9", "198.51.100.7"] })
    ).toBeNull()
    expect(clientIpFromHeaders({ "x-real-ip": [] })).toBeNull()
    expect(clientIpFromHeaders({ "x-real-ip": ["203.0.113.9"] })).toBe(
      "203.0.113.9"
    )
  })

  it("refuses the name spelled twice on a plain object", () => {
    expect(
      clientIpFromHeaders({
        "x-real-ip": "203.0.113.9",
        "X-Real-IP": "198.51.100.7",
      })
    ).toBeNull()
  })

  it("is null when the header is missing, or when there are no headers", () => {
    expect(clientIpFromHeaders({ host: "unilag.qhub.ng" })).toBeNull()
    expect(clientIpFromHeaders(new Headers())).toBeNull()
    expect(clientIpFromHeaders(undefined)).toBeNull()
    expect(clientIpFromHeaders(null)).toBeNull()
  })

  it("never reads the browser's own X-Forwarded-For", () => {
    // nginx's `location /` overwrites X-Real-IP; a forwarded-for value the
    // browser typed itself is not the address the connection came from.
    expect(clientIpFromHeaders({ "x-forwarded-for": "203.0.113.9" })).toBeNull()
    expect(
      clientIpFromHeaders(new Headers({ "X-Forwarded-For": "203.0.113.9" }))
    ).toBeNull()
  })

  it("refuses a value that is not a string", () => {
    expect(clientIpFromHeaders({ "x-real-ip": 203 })).toBeNull()
  })
})
