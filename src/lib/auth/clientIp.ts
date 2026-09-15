import { isIP } from "node:net"

/**
 * The signing-in browser's address, for a sign-in the Next.js server makes on
 * its behalf.
 *
 * NextAuth's authorize() calls the API from this server, so the API sees the
 * server's own address — on the Docker deploy the bridge gateway — for every
 * sign-in. The login throttle keys on the address, which put every NextAuth
 * sign-in on one host into one bucket. nginx's `location /` sets X-Real-IP to
 * the address it accepted the connection from, overwriting whatever the
 * browser sent, and this reads it back so the API request can carry it.
 *
 * Server-only: `node:net` does not exist in the browser. Import this from
 * options.ts, never from a module a client component loads.
 *
 * Refused, giving null: no header, an empty one, one sent more than once (a
 * list, or several spellings of the name on a plain object), and anything
 * isIP() does not accept. No address is better than a wrong one: without it
 * the API falls back to the address the request arrived from, which is today's
 * behaviour.
 */

type HeaderBag = Headers | Record<string, unknown> | null | undefined

const HEADER = "x-real-ip"

const isHeaders = (headers: object): headers is Headers =>
  typeof (headers as { get?: unknown }).get === "function"

function rawValue(headers: HeaderBag): unknown {
  if (!headers) return null

  // A Headers object joins repeats into one "a, b" value, which isIP() refuses.
  if (isHeaders(headers)) return headers.get(HEADER)

  const keys = Object.keys(headers).filter((k) => k.toLowerCase() === HEADER)
  if (keys.length !== 1) return null

  return headers[keys[0]]
}

export function clientIpFromHeaders(headers: HeaderBag): string | null {
  let value = rawValue(headers)

  if (Array.isArray(value)) {
    value = value.length === 1 ? value[0] : null
  }

  if (typeof value !== "string" || isIP(value) === 0) return null

  return value
}
