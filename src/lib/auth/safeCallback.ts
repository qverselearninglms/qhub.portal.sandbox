/**
 * Where the tenant sign-in screen sends someone once they are signed in.
 *
 * /auth/signin takes the destination from its own address (?callbackUrl=…),
 * so anyone can put a link to it in an email or a message. The page hands the
 * value to router.replace, and the app router follows a URL on another origin
 * with a full navigation. Unchecked, the institution's own sign-in screen
 * became a redirect to wherever the link said — for someone who is already
 * signed in, without them doing anything.
 *
 * Accepted: a path on this portal — one "/", then anything but another "/".
 * Everything else gives DEFAULT_CALLBACK_PATH instead:
 *   - absolute URLs and other schemes ("https://…", "javascript:…");
 *   - protocol-relative ones ("//host"), and "/\host", which the URL parser
 *     reads the same way;
 *   - a backslash or a control character anywhere. The parser reads "\" as
 *     "/" and drops tabs and newlines, so "/\t/host" would become "//host";
 *   - any of the above percent-encoded, however many times ("%2F%2Fhost",
 *     "/%2F/host", "/%5Chost"), and anything that does not decode cleanly.
 *
 * Browser-safe: the sign-in page is a client component.
 */

/** Where a signed-in applicant goes when no usable destination was given. */
export const DEFAULT_CALLBACK_PATH = "/process-admission"

/**
 * Decoding stops after this many layers. A real link is encoded once, maybe
 * twice; a value still changing after this is refused rather than trusted.
 */
const MAX_DECODE_ROUNDS = 4

/** Backslash, C0 control characters (tab, newline, CR among them) and DEL. */
const UNSAFE_CHARACTER = /[\\\u0000-\u001f\u007f]/

const isLocalPath = (value: string): boolean =>
  value.startsWith("/") && value[1] !== "/" && !UNSAFE_CHARACTER.test(value)

/** Every percent-decoded layer of the value is a local path too. */
function decodesToLocalPaths(value: string): boolean {
  let current = value

  for (let round = 0; round < MAX_DECODE_ROUNDS; round++) {
    let decoded: string
    try {
      decoded = decodeURIComponent(current)
    } catch {
      return false
    }

    if (decoded === current) return true
    if (!isLocalPath(decoded)) return false

    current = decoded
  }

  return false
}

/**
 * The callbackUrl to follow: the value itself when it is a path on this
 * portal, DEFAULT_CALLBACK_PATH otherwise — including when there is none.
 */
export function safeCallback(raw: string | null | undefined): string {
  if (typeof raw === "string" && isLocalPath(raw) && decodesToLocalPaths(raw)) {
    return raw
  }

  return DEFAULT_CALLBACK_PATH
}
