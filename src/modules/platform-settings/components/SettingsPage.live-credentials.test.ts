import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The platform's own live-class credentials, on the console's Settings page.
 *
 * These keys are one Video SDK account, held by QHub and billed to QHub, and a
 * school that holds none of its own runs on them. So the section makes exactly
 * the promise the institution drawer's Secrets card makes — entered once,
 * stored encrypted, never shown again — and these pin the four ways that
 * promise, or the scope it is made in, can break:
 *
 *  - the rows say set or not set from the endpoint's answer and nothing else;
 *  - a write hands react-query the KEY, sends the per-write confirmation, and
 *    leaves no value anywhere on the screen afterwards;
 *  - an account the API would refuse the READ is not shown the section;
 *  - an account the API would refuse the WRITE gets no way to paste one —
 *    the two grants are separate, and SUPPORT holds only the first;
 *  - the authored sentences — who runs on these, and how far that reaches —
 *    are actually drawn, and neither claims more than its reader supports.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const state = vi.hoisted(() => ({
  permissions: ["infrastructure.read"] as string[],
  answer: { data: [] } as PlatformSecretsRead,
}))

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

/*
 * The real module registers a refresh handler on the apiClient the moment it
 * is imported, and the client here is a mock with no such method. Mocked the
 * same way platform-settings.service's own suite mocks it — nothing on this
 * page's read or write path touches a stored token directly.
 */
vi.mock("@/lib/auth/backendAuth", () => ({
  getStoredRefreshToken: () => null,
  storeAccessToken: vi.fn(),
  storeRefreshToken: vi.fn(),
}))

/**
 * The react-query mock KEEPS what the section hands it, for the same reason
 * the drawer card's suite does: a useMutation that throws its argument away
 * would leave the write path — the body, the success arm, the refusal arm —
 * unreachable from any test, and the one guarantee this section exists to
 * make could be deleted with the suite still green.
 */
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: state.answer }),
  useMutation: (options: unknown) => {
    captured = options as MutationOptions
    return { isPending: false, mutate: vi.fn() }
  },
  useQueryClient: () => ({
    invalidateQueries: (arg: { queryKey: unknown }) => {
      invalidated.push(arg)
    },
  }),
}))

vi.mock("next-auth/react", () => ({
  useSession: () => ({
    data: {
      user: {
        username: "A. Rivera",
        email: "a.rivera@qhub.io",
        roles: ["OWNER"],
        permissions: state.permissions,
      },
    },
  }),
}))

vi.mock("@/modules/platform-settings/hooks/use-platform-settings", () => {
  const mutation = () => ({ mutate: vi.fn(), isPending: false })

  return {
    useMfaStatus: () => ({ data: undefined, isLoading: false }),
    useBeginMfa: mutation,
    useConfirmMfa: mutation,
    useChangePassword: mutation,
    useEndSession: mutation,
    useSetNotificationPreference: mutation,
    useSignOutEverywhere: mutation,
    usePlatformSessions: () => ({ data: [], isLoading: false }),
    useNotificationPreferences: () => ({ data: undefined, isLoading: false }),
  }
})

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn(async () => "data:image/png;base64,") },
}))

import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { SecretEntryPanel } from "@/modules/institutions/drawer/SecretsCard"
import {
  LIVE_CREDENTIALS_INHERITANCE,
  LIVE_CREDENTIALS_WEBHOOK_REACH,
  LiveCredentialsSection,
  SettingsPage,
  platformStoreOptions,
} from "@/modules/platform-settings/components/SettingsPage"
import {
  platformSecretsKeys,
  platformSecretsService,
  type PlatformSecretRow,
  type PlatformSecretsRead,
} from "@/modules/platform-settings/services/platform-secrets.service"

/** The options object the section builds and the mock above keeps. */
type MutationOptions = ReturnType<typeof platformStoreOptions>

let captured: MutationOptions | null = null
const invalidated: Array<{ queryKey: unknown }> = []

/** The three rows GET /platform/secrets answers, in the order it answers them. */
const KEYS = ["live_sdk_key", "live_sdk_secret", "live_webhook_secret"] as const

function rows(set: boolean): PlatformSecretRow[] {
  return KEYS.map((key) => ({
    key,
    set,
    setAt: set ? "2026-09-22T10:04:00.000Z" : null,
    setBy: set ? "a.rivera" : null,
  }))
}

/**
 * The rendered text as a person reads it. The server renderer separates
 * adjacent text children with an empty comment and escapes the apostrophes;
 * neither is visible on screen.
 */
function plain(markup: string): string {
  return markup
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
}

function section(
  answered: PlatformSecretRow[] = rows(false),
  canManage = true
): string {
  state.answer = { data: answered }

  return plain(
    renderToStaticMarkup(createElement(LiveCredentialsSection, { canManage }))
  )
}

/**
 * Just this section out of a whole-page render.
 *
 * It is drawn last, so everything from its title on is it — which is what
 * keeps a count of inert controls from picking up the password form's.
 */
function tail(markup: string): string {
  const at = markup.indexOf("Live-class credentials")

  expect(at).toBeGreaterThan(-1)

  return markup.slice(at)
}

function page(
  permissions: string[],
  answered: PlatformSecretRow[] = rows(false)
): string {
  state.permissions = permissions
  state.answer = { data: answered }

  return plain(renderToStaticMarkup(createElement(SettingsPage)))
}

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-settings/components/SettingsPage.tsx"
  ),
  "utf8"
)

/** The component source with its line breaks flattened, so an assertion
 *  about what gates what does not also assert how prettier wrapped it. */
const squashed = () => source.replace(/\s+/g, " ")

const serviceSource = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-settings/services/platform-secrets.service.ts"
  ),
  "utf8"
)

beforeEach(() => {
  state.permissions = ["infrastructure.read", "infrastructure.manage"]
  vi.mocked(apiClient.get)
    .mockReset()
    .mockResolvedValue({ data: rows(true) })
  vi.mocked(apiClient.put)
    .mockReset()
    .mockResolvedValue({ data: rows(true)[0] })
  vi.mocked(toast.error).mockReset()
  captured = null
  invalidated.length = 0
})

describe("the rows read set or not set from the endpoint", () => {
  it("draws a row per key the API answers, with the drawn empty state", () => {
    const drawn = section(rows(false))

    for (const key of KEYS) {
      expect(drawn).toContain(key)
    }
    expect(drawn.match(/Not set/g)?.length).toBe(3)
    expect(drawn).toContain("Enter")
    expect(drawn).not.toContain("Replace")
  })

  it("draws the drawn set state, word for word, once each key is stored", () => {
    const drawn = section(rows(true))

    expect(drawn.match(/Set · stored encrypted · never shown/g)?.length).toBe(3)
    expect(drawn).toContain("Replace")
    expect(drawn).not.toContain("Not set")
  })

  it("reads each row on its own, not the section as a whole", () => {
    const drawn = section([
      { key: "live_sdk_key", set: true, setAt: null, setBy: "a.rivera" },
      { key: "live_sdk_secret", set: true, setAt: null, setBy: "a.rivera" },
      { key: "live_webhook_secret", set: false, setAt: null, setBy: null },
    ])

    expect(drawn.match(/Set · stored encrypted · never shown/g)?.length).toBe(2)
    expect(drawn.match(/Not set/g)?.length).toBe(1)
    expect(drawn).toContain("Enter")
    expect(drawn).toContain("Replace")
  })

  it("draws nothing but the key, the state and the action", () => {
    // No date and no author, though the API answers both: a moment beside
    // "Not set" is whoever emptied the row posing as whoever set it.
    const drawn = section(rows(true))

    expect(drawn).not.toContain("a.rivera</")
    expect(drawn).not.toContain("2026-09-22")
  })

  it("draws the rows in the shipped card's own treatment", () => {
    // Not a second copy of the words: the state sentence, the action label,
    // the eight-character rule and the entry panel are the drawer card's,
    // imported. Two copies are two copies free to drift.
    expect(source).toContain(
      '} from "@/modules/institutions/drawer/SecretsCard"'
    )
    expect(source).toContain("const state = rowState(row.set)")
    expect(source).toContain("<SecretEntryPanel")
  })

  it("says what the card says about itself, minus the gate it does not have", () => {
    // The drawer's card ends this line with "the 30-minute writes gate does
    // not apply here" — that window is a drawer session's, and this page has
    // none to except itself from.
    expect(section()).toContain(
      "Write-only — entered once, stored encrypted, never shown again; replacing is the only edit. Each write is confirmed and logged individually."
    )
    expect(section()).not.toContain("30-minute")
  })

  it("names no provider in its prose (D-17)", () => {
    // The key strings are the API's own and are drawn as-is; the prose names
    // nobody.
    const drawn = section(rows(true))

    expect(drawn).not.toMatch(/\bZoom\b/)
    expect(drawn).not.toMatch(/\bCredo\b/)
    expect(drawn).not.toMatch(/\bMoodle\b/)
  })
})

describe("a write sends the key, and the value is never answered back", () => {
  const SECRET = "paste-this-platform-sdk-secret"

  function harness(value = SECRET) {
    const pending = { current: value }
    const closed: Array<{ key: string; value: string } | null> = []
    const invalidations: number[] = []

    return {
      pending,
      closed,
      invalidations,
      opts: platformStoreOptions({
        readPending: () => pending.current,
        dropPending: () => {
          pending.current = ""
        },
        setEntry: (next) => closed.push(next),
        invalidate: () => invalidations.push(1),
      }),
    }
  }

  it("sends the key from the variable and the value from the holder", async () => {
    const { opts } = harness()

    await opts.mutationFn("live_sdk_secret")

    expect(apiClient.put).toHaveBeenCalledWith(
      "/platform/secrets/live_sdk_secret",
      { value: SECRET, confirm: "live_sdk_secret" },
      { access_token: true }
    )
  })

  it("carries the per-write confirmation, never a bare yes", async () => {
    // Without `confirm` equal to the key, the API refuses the save — which is
    // what stops one "yes" from covering a credential the operator was not
    // looking at.
    await opts().mutationFn("live_webhook_secret")

    expect(apiClient.put).toHaveBeenCalledWith(
      "/platform/secrets/live_webhook_secret",
      { value: "", confirm: "live_webhook_secret" },
      { access_token: true }
    )
  })

  it("closes the panel on a stored write, and a closed panel draws nothing", () => {
    const { opts, closed } = harness()

    opts.onSuccess()

    expect(closed).toEqual([null])

    const shut = renderToStaticMarkup(
      createElement(SecretEntryPanel, {
        entry: null,
        storing: false,
        onChange: () => {},
        onCancel: () => {},
        onStore: () => {},
      })
    )

    expect(shut).toBe("")
    expect(shut).not.toContain(SECRET)
  })

  it("drops the plaintext and re-asks the read however the write settles", () => {
    const { opts, pending, invalidations } = harness()

    opts.onSettled()

    expect(pending.current).toBe("")
    expect(invalidations).toHaveLength(1)
  })

  it("re-asks this page's own read when the write settles", () => {
    opts().onSettled()

    expect(invalidated).toEqual([{ queryKey: platformSecretsKeys.live() }])
    expect(platformSecretsKeys.live()).toEqual([
      "platform",
      "settings",
      "live-credentials",
    ])
  })

  it("speaks the API's words on a refusal", () => {
    opts().onError({
      status: 500,
      message: "Server error (500)",
      data: {
        error: {
          code: "SECRET_AUDIT_FAILED",
          message: "The write was not recorded, so nothing was stored.",
        },
      },
    })

    expect(toast.error).toHaveBeenCalledWith("That operation did not run", {
      description: "The write was not recorded, so nothing was stored.",
    })
  })

  it("falls back to its own words when the refusal said none", () => {
    opts().onError(new Error("Network Error"))

    expect(toast.error).toHaveBeenCalledWith("That operation did not run", {
      description: "Nothing was changed.",
    })
  })

  it("renders no value anywhere once the rows come back set", () => {
    const stored = section(rows(true))

    expect(stored).not.toContain(SECRET)
    // Three rows, each saying the same three things and no fourth.
    for (const key of KEYS) {
      expect(stored).toContain(key)
    }
  })

  /**
   * Source with comments removed.
   *
   * EVERY ASSERTION BELOW THAT SEARCHES FOR CODE NEEDS THIS, because the code it
   * searches for is also DESCRIBED in the docblocks beside it — "the compiler
   * refuses `row.value`", "NO `value` FIELD" — and a comment is part of the
   * haystack. Three assertions in this repo have been made unfalsifiable that
   * way; two of them were caught only because the thing they guarded was
   * deliberately broken to check.
   */
  function withoutComments(code: string): string {
    return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")
  }

  it("has no reader for a CREDENTIAL's value, on the section or its service", () => {
    /*
     * NARROWED AT B126 §4, not relaxed. Two rows are now identifiers rather
     * than secrets — Bunny's library id and pull zone host, which appear in
     * every playback URL — and the drawn card shows them in full. Every OTHER
     * row keeps the guarantee this test was written for.
     *
     * The service still reads no value at all: `index` and `store` hand back
     * whatever the API answered, and nothing here reaches into it.
     */
    expect(withoutComments(serviceSource)).not.toMatch(/data\.value|row\.value/)

    /*
     * AND THE CREDENTIAL CARD STILL READS NONE. Scoped to its own block —
     * from its title to the identifier card's — because a check over the whole
     * file would now pass only by being deleted, and the claim is worth
     * keeping: the card that promises "never shown again" must have no way to
     * show one.
     */
    const credentialCard = source.slice(
      source.indexOf('title="Live-class credentials"'),
      source.indexOf('title="Bunny library"')
    )

    expect(credentialCard).not.toBe("")
    expect(withoutComments(credentialCard)).not.toMatch(/row\.value/)
  })

  it("keeps the guarantee in the TYPE, which is stronger than this file", () => {
    /*
     * The real guard is now the discriminated union: `PlatformCredentialRow`
     * has no `value` field, so `row.value` on a credential is a COMPILE error
     * rather than something a regex has to notice. Verified by making the
     * change and watching tsc refuse it, not assumed.
     *
     * Asserted structurally so the union cannot be flattened back into one
     * row type with an optional `value` — which would compile, pass the case
     * above, and quietly give every credential row somewhere a value could be
     * read from.
     */
    expect(serviceSource).toContain("export type PlatformCredentialRow")
    expect(serviceSource).toContain("export type PlatformIdentifierRow")
    expect(serviceSource).toContain(
      "export type PlatformSecretRow = PlatformCredentialRow | PlatformIdentifierRow"
    )

    const credentialType = serviceSource.slice(
      serviceSource.indexOf("export type PlatformCredentialRow"),
      serviceSource.indexOf("export type PlatformIdentifierRow")
    )

    // The FIELD, not the word: this type's own docblock explains that it has
    // no value field, so a `toContain("value")` matches the explanation.
    expect(withoutComments(credentialType)).not.toMatch(/\bvalue\s*[?:]/)
  })

  it("hands react-query the key, and holds the paste off to one side", () => {
    // react-query keeps `state.variables` after a write settles and the
    // devtools this app mounts in development print it verbatim, so a value
    // handed over as the variable is a value displayed after the save.
    expect(source).toContain("beginStore(entry, pending, store.mutate)")
    expect(source).toContain('const pending = useRef("")')
    expect(source).not.toMatch(/mutate\(entry\)/)
  })

  it("reads the rows from the platform endpoint, with no tenant in the path", async () => {
    await platformSecretsService.index()

    expect(apiClient.get).toHaveBeenCalledWith("/platform/secrets", {
      access_token: true,
    })
  })

  it("writes one key, with the key repeated as the confirmation", async () => {
    await platformSecretsService.store({
      key: "live_sdk_key",
      value: "abcdefgh",
    })

    expect(apiClient.put).toHaveBeenCalledWith(
      "/platform/secrets/live_sdk_key",
      { value: "abcdefgh", confirm: "live_sdk_key" },
      { access_token: true }
    )
  })

  /** The options the section itself opened. */
  function opts(): MutationOptions {
    section()

    if (captured === null) throw new Error("the section opened no mutation")

    return captured
  }
})

describe("the account the API would refuse is not shown the section", () => {
  it("withholds it from an account without infrastructure.read", () => {
    const drawn = page([])

    expect(drawn).not.toContain("Live-class credentials")
    for (const key of KEYS) {
      expect(drawn).not.toContain(key)
    }
    // The rest of the page is untouched.
    expect(drawn).toContain("Two-factor authentication")
    expect(drawn).toContain("Sessions & devices")
  })

  it("withholds it from an account holding some other grant entirely", () => {
    expect(page(["tickets.read", "tenant_data.read"])).not.toContain(
      "Live-class credentials"
    )
  })

  it("draws it for an account the read is gated on", () => {
    const drawn = page(["infrastructure.read"], rows(true))

    expect(drawn).toContain("Live-class credentials")
    expect(drawn).toContain("live_webhook_secret")
    expect(drawn).toContain("Set · stored encrypted · never shown")
  })

  it("gates on the permission the endpoint itself requires", () => {
    // GET /platform/secrets is behind platform.can:infrastructure.read. The
    // console hides what the API would refuse; the API is what enforces it.
    expect(squashed()).toContain(
      'can("infrastructure.read") && ( <LiveCredentialsSection'
    )
  })
})

describe("the account the API would refuse the WRITE gets nowhere to paste", () => {
  it("draws every row inert for an account that may read but not manage", () => {
    const drawn = section(rows(true), false)

    // The rows are still drawn, and still say what the drawn card says — the
    // canvas gives every row an action, so none is taken away.
    for (const key of KEYS) {
      expect(drawn).toContain(key)
    }
    expect(drawn.match(/Set · stored encrypted · never shown/g)?.length).toBe(3)
    expect(drawn).toContain("Replace")

    // Three rows, three inert actions. The treatment is the one the row
    // already has for a write in flight; nothing new was drawn.
    expect(drawn.match(/disabled=""/g)?.length).toBe(3)
  })

  it("leaves every row live for an account that holds the write", () => {
    const drawn = section(rows(true), true)

    expect(drawn).toContain("Replace")
    expect(drawn).not.toContain('disabled=""')
  })

  it("is the state the shipped role catalogue actually produces", () => {
    // PlatformRbacSeeder::roles() grants SUPPORT — the largest non-owner role
    // — 'tenant_data.read' and 'infrastructure.read' and no
    // infrastructure.manage. So this is a real operator's view of the
    // section, not a hypothetical one, and without the gate that operator
    // could paste the platform's own SDK secret into a request the
    // middleware always refuses.
    const drawn = tail(
      page(
        ["institutions.read", "tenant_data.read", "infrastructure.read"],
        rows(true)
      )
    )

    expect(drawn).toContain("Live-class credentials")
    expect(drawn.match(/disabled=""/g)?.length).toBe(3)
  })

  it("leaves it live for a role holding both grants", () => {
    const drawn = tail(
      page(["infrastructure.read", "infrastructure.manage"], rows(true))
    )

    expect(drawn).toContain("Live-class credentials")
    expect(drawn).not.toContain('disabled=""')
  })

  it("withholds the entry panel itself, rather than merely not reaching it", () => {
    // Nothing could open it anyway — the only thing that sets `entry` is the
    // row action — but a panel that cannot render is a stronger promise than
    // one that is merely unreachable, and it is MaintenancePanel's shipped
    // treatment for a control this account has no grant for.
    expect(squashed()).toContain("{canManage && ( <SecretEntryPanel")
  })

  it("gates the action on the write's own permission, not on the read", () => {
    // PUT /platform/secrets/{key} is behind platform.can:infrastructure.manage
    // — a different grant from the read that decided the section is drawn.
    expect(source).toContain("disabled={!canManage || store.isPending}")
    expect(squashed()).toContain(
      '<LiveCredentialsSection canManage={can("infrastructure.manage")} />'
    )
  })
})

describe("who runs on these, and how far that reaches", () => {
  it("says a school inherits the SDK PAIR unless it holds its own", () => {
    // institutionPair() answers the tenant's live_sdk_key + live_sdk_secret
    // as a pair or null when it does not hold one whole, so the condition is
    // the pair and not any one key.
    expect(LIVE_CREDENTIALS_INHERITANCE).toBe(
      "A school opens its live classes on this SDK key and secret unless it holds its own pair, entered on that school's Infrastructure tab."
    )
  })

  it("does not extend that claim across the webhook row", () => {
    // The footnote is drawn under all three rows, and the first sentence used
    // to say "these" — true of the SDK pair and false of the webhook secret.
    // One shared account is one Video SDK app with one event-notification
    // URL, so deliveries reach whichever ONE tenant host is registered there
    // and every other school's class sweeps unmeasured.
    expect(LIVE_CREDENTIALS_INHERITANCE).not.toContain("webhook")
    expect(LIVE_CREDENTIALS_INHERITANCE).not.toContain("these")

    expect(LIVE_CREDENTIALS_WEBHOOK_REACH).toBe(
      "The webhook secret does not reach as far: the shared account posts to one school's address, so only that school records attendance on it. Any other school needs its own SDK pair and its own webhook secret."
    )
    expect(LIVE_CREDENTIALS_WEBHOOK_REACH).toContain("attendance")
  })

  it("draws both sentences on the section and on the page", () => {
    expect(section()).toContain(LIVE_CREDENTIALS_INHERITANCE)
    expect(section()).toContain(LIVE_CREDENTIALS_WEBHOOK_REACH)

    const drawn = page(["infrastructure.read"])

    expect(drawn).toContain(LIVE_CREDENTIALS_INHERITANCE)
    expect(drawn).toContain(LIVE_CREDENTIALS_WEBHOOK_REACH)
  })

  it("draws them for the account that cannot write, too", () => {
    // The operator who most needs to know what these reach is the one who
    // cannot store them.
    const drawn = section(rows(true), false)

    expect(drawn).toContain(LIVE_CREDENTIALS_INHERITANCE)
    expect(drawn).toContain(LIVE_CREDENTIALS_WEBHOOK_REACH)
  })

  it("names the tab those keys are actually entered on", () => {
    // The drawer's Secrets card sits on the Infrastructure tab, and the pair
    // it writes there is what the readers prefer over these.
    expect(LIVE_CREDENTIALS_INHERITANCE).toContain("Infrastructure tab")
    expect(LIVE_CREDENTIALS_INHERITANCE).toContain("key and secret")
  })

  it("names no provider in either sentence (D-17)", () => {
    for (const sentence of [
      LIVE_CREDENTIALS_INHERITANCE,
      LIVE_CREDENTIALS_WEBHOOK_REACH,
    ]) {
      expect(sentence).not.toMatch(/\bZoom\b/)
      expect(sentence).not.toMatch(/\bCredo\b/)
      expect(sentence).not.toMatch(/\bMoodle\b/)
    }
  })
})
