/**
 * Resolves which institution's API a request should go to.
 *
 * The backend identifies the institution from the Host header, so the API base
 * URL has to carry the tenant's own hostname rather than a single fixed origin.
 * Two deployment shapes are supported:
 *
 *   Production — web app and API sit behind the same host
 *     (unilag.qhub.ng/api/v1 proxied to Laravel). Same-origin, so a relative
 *     base is both correct and automatically tenant-scoped.
 *
 *   Local dev — same hostname, different ports (web :3030, API :8000).
 *     NEXT_PUBLIC_API_PORT bridges that gap while keeping the hostname, so
 *     unilag.qhub.localhost:3030 talks to unilag.qhub.localhost:8000.
 *
 * NEXT_PUBLIC_API_BASE_URL still works as an explicit override for a
 * single-tenant or pinned setup, and takes precedence over both.
 */

const API_PATH = "/api/v1"

/** Explicit override — a full origin, e.g. http://localhost:8000. */
const EXPLICIT_ORIGIN = process.env.NEXT_PUBLIC_API_BASE_URL?.trim()

/** Dev-only: the port the API listens on, when it differs from the web app's. */
const API_PORT = process.env.NEXT_PUBLIC_API_PORT?.trim()

/**
 * @param host  Hostname (no port) to build the URL for. Required on the server,
 *              where there is no `window` to read it from — pass the value from
 *              the request's Host header.
 */
export function resolveApiBaseUrl(host?: string): string {
  if (EXPLICIT_ORIGIN) {
    return `${stripTrailingSlash(EXPLICIT_ORIGIN)}${API_PATH}`
  }

  const isBrowser = typeof window !== "undefined"
  const hostname = host ?? (isBrowser ? window.location.hostname : undefined)

  if (!hostname) {
    // Server-side with no host supplied. Returning a relative path here would
    // produce an unresolvable request rather than a wrong-tenant one, which is
    // the safer of the two failures.
    return API_PATH
  }

  const protocol = isBrowser
    ? window.location.protocol
    : serverProtocol(hostname)

  if (API_PORT) {
    return `${protocol}//${hostname}:${API_PORT}${API_PATH}`
  }

  // Same-origin: relative, so the browser sends the tenant's own Host header.
  return isBrowser && !host ? API_PATH : `${protocol}//${hostname}${API_PATH}`
}

/**
 * Which scheme the server should call the API with.
 *
 * There is no `window` on the server, so this used to assume `http:`. On a TLS
 * deployment that is not merely untidy — nginx answers plain HTTP with a 301,
 * and a client following a 301 turns the POST into a GET. The credentials
 * never reach the handler and the route replies 405, so sign-in fails for
 * every account with no failed-login recorded anywhere, because the request
 * never arrived.
 *
 * Local development is the only place http is right, and it is recognisable by
 * hostname rather than assumed.
 *
 * A deployment with no TLS at all — the sandbox — is the third case, and it
 * cannot be recognised from the hostname: `x.1.2.3.4.sslip.io` looks exactly
 * like production. It opts in with `API_INSECURE=1`.
 *
 * Deliberately NOT a `NEXT_PUBLIC_*` value. Those are inlined into the client
 * bundle at BUILD time, so setting one on a running box does nothing until the
 * image is rebuilt. This is read server-side only, at runtime, so the sandbox
 * can turn it on by editing its env file and restarting the container.
 */
function serverProtocol(hostname: string): string {
  if (process.env.API_INSECURE === "1") {
    return "http:"
  }

  return isLocalHostname(hostname) ? "http:" : "https:"
}

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".test") ||
    hostname.endsWith(".local")
  )
}

function stripTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value
}

/** The exam engine's path. A SIBLING of /api/v1, not a child. */
const ENGINE_PATH = "/exam"

/** Dev-only: the port the exam engine listens on, when it differs. */
const ENGINE_PORT = process.env.NEXT_PUBLIC_ENGINE_PORT?.trim()

/** Explicit override — a full origin, e.g. http://localhost:8090. */
const EXPLICIT_ENGINE_ORIGIN = process.env.NEXT_PUBLIC_ENGINE_BASE_URL?.trim()

/**
 * Where the exam engine lives.
 *
 * Its own resolver rather than a parameter on the one above, because the two
 * answer different questions in local development: Laravel is on 8000 and the
 * engine on 8090, so a shared port variable would send one of them to the
 * other. Deployed, both are behind the same nginx on the same origin and both
 * are relative — which is also what keeps each institution talking to its own
 * data, since a relative URL carries the tenant's own Host header.
 *
 * The engine resolves the institution from that header exactly as Laravel
 * does, and strips the port before looking it up — so a dev request to
 * unilag.qhub.localhost:8090 finds the same institution as a deployed one to
 * unilag.qhub.ng.
 */
export function resolveEngineBaseUrl(host?: string): string {
  if (EXPLICIT_ENGINE_ORIGIN) {
    return `${stripTrailingSlash(EXPLICIT_ENGINE_ORIGIN)}${ENGINE_PATH}`
  }

  const isBrowser = typeof window !== "undefined"
  const hostname = host ?? (isBrowser ? window.location.hostname : undefined)

  if (!hostname) {
    // Same reasoning as the API's: an unresolvable request beats a
    // wrong-tenant one.
    return ENGINE_PATH
  }

  const protocol = isBrowser
    ? window.location.protocol
    : serverProtocol(hostname)

  if (ENGINE_PORT) {
    return `${protocol}//${hostname}:${ENGINE_PORT}${ENGINE_PATH}`
  }

  return isBrowser && !host
    ? ENGINE_PATH
    : `${protocol}//${hostname}${ENGINE_PATH}`
}
