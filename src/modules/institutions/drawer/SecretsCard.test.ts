import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The Secrets card makes one promise in its own copy — "entered once, stored
 * encrypted, never shown again" — and the whole card exists to keep it.
 *
 * These pin the two ways that promise can break. A value that outlives the
 * save is the first: the entry panel is the only place on this console a
 * credential exists, so a stored write has to close it, and nothing the card
 * draws afterwards can carry one. The second is the eight-character rule
 * (Q23), which has to hold on the control rather than in a toast after a
 * refusal — a card that offers to store a five-character paste is a card that
 * teaches operators to ignore it.
 *
 * Also pinned: the drawn copy word for word (MI:2882-2915, MI:6918-6956), the
 * two lines that are rulings rather than drawings (README 1248-1249, and the
 * wave-1 attendance correction to the no-webhook line), a row for EVERY key
 * the API answers rather than the canvas's five, that no word of this card
 * names Moodle (D-17), and the webhook URLs on the served host (Q13/Q15).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

/**
 * The react-query mock KEEPS what the card hands it.
 *
 * A `useMutation` that throws its argument away compiles the write path and
 * never constructs it into behaviour: the mutation body, the success arm, the
 * refusal arm and the service underneath would all be unreachable from any
 * test, and the one guarantee this card exists to make — that a pasted
 * credential does not outlive the panel — could be deleted with the suite
 * still green. The options are captured and driven below.
 */
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: queryAnswer() }),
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

import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import {
  HEALTH_LINES,
  MINIMUM_SECRET_LENGTH,
  SecretEntryPanel,
  SecretsCard,
  beginStore,
  canStore,
  entryAfterStore,
  healthLine,
  healthTone,
  rowState,
  secretsKeys,
  storeBody,
  storeOptions,
  storeTone,
  tenantSecretsService,
  webhookUrls,
  type SecretEntry,
  type SecretsRead,
} from "@/modules/institutions/drawer/SecretsCard"

/** The options object the card builds and the mock above keeps. */
type MutationOptions = ReturnType<typeof storeOptions>

let captured: MutationOptions | null = null
const invalidated: Array<{ queryKey: unknown }> = []

/** The six rows W2-INF-4's GET answers, in the order it answers them. */
const KEYS = [
  "credo_secret_key",
  "credo_business_code",
  "live_sdk_key",
  "live_sdk_secret",
  "live_webhook_secret",
] as const

let answer: SecretsRead = { data: [], health: "NONE_SET" }

function queryAnswer(): SecretsRead {
  return answer
}

function readAnswers(set: boolean, health: string): SecretsRead {
  return {
    data: KEYS.map((key) => ({
      key,
      set,
      setAt: set ? "2026-09-19T10:04:00.000Z" : null,
    })),
    health,
  }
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

function card(over: Partial<SecretsRead> = {}, host: string | null = null) {
  answer = { ...readAnswers(false, "NONE_SET"), ...over }

  return plain(
    renderToStaticMarkup(createElement(SecretsCard, { tenantId: 7, host }))
  )
}

function panel(value: string, key = "live_sdk_key"): string {
  return plain(
    renderToStaticMarkup(
      createElement(SecretEntryPanel, {
        entry: { key, value },
        storing: false,
        onChange: () => {},
        onCancel: () => {},
        onStore: () => {},
      })
    )
  )
}

beforeEach(() => {
  vi.mocked(apiClient.get)
    .mockReset()
    .mockResolvedValue(readAnswers(true, "ALL_SET"))
  vi.mocked(apiClient.put)
    .mockReset()
    .mockResolvedValue({
      data: { key: "live_sdk_key", set: true, setAt: null },
      health: "ALL_SET",
    })
  vi.mocked(toast.error).mockReset()
  captured = null
  invalidated.length = 0
})

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/SecretsCard.tsx"
  ),
  "utf8"
)

const tabSource = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/InfrastructureTab.tsx"
  ),
  "utf8"
)

describe("a value is never rendered after the save", () => {
  const SECRET = "paste-this-live-sdk-secret"

  it("holds the paste in a password field while the panel is open", () => {
    const open = panel(SECRET)

    // It has to be somewhere while it is being typed — in a field that does
    // not show it, which is the only concession the copy makes.
    expect(open).toContain('type="password"')
    expect(open).toContain(SECRET)
  })

  it("does not invite a password manager into the field", () => {
    // Without it a browser may autofill the operator's own platform password
    // into a field that writes a school's provider credential, and may offer
    // to keep that credential in the operator's personal vault. The shipped
    // treatment for the value of a secret setting (SettingFormModal,
    // PlatformTeamPanel) sets exactly this.
    expect(panel("")).toMatch(/autocomplete="new-password"/i)
  })

  it("closes the panel on a stored write, and a closed panel draws nothing", () => {
    expect(entryAfterStore()).toBeNull()

    const closed = renderToStaticMarkup(
      createElement(SecretEntryPanel, {
        entry: entryAfterStore(),
        storing: false,
        onChange: () => {},
        onCancel: () => {},
        onStore: () => {},
      })
    )

    expect(closed).toBe("")
    expect(closed).not.toContain(SECRET)
  })

  it("draws nothing but the key, the state and the action once it is stored", () => {
    const stored = card(readAnswers(true, "ALL_SET"), "unilag.edu.ng")

    expect(stored).not.toContain(SECRET)
    // One row per key, each saying the same three things and no fourth.
    // Counted from KEYS rather than written as a literal: the card went from
    // six rows to five when the LMS integration was removed, and a literal
    // would have had to be found by hand.
    for (const key of KEYS) {
      expect(stored).toContain(key)
    }
    expect(stored.match(/Set · stored encrypted · never shown/g)?.length).toBe(
      KEYS.length
    )
    expect(stored).toContain("Replace")
    expect(stored).not.toContain("Not set")
  })

  it("has no reader for a value anywhere on the card", () => {
    // The card's props and the two response types carry `key`, `set`, `setAt`
    // and a health code. A `value` appears in exactly one place in this file —
    // the entry the operator is typing — and in the body that carries it to
    // the API. Nothing built from the server's answer can hold one.
    expect(source).not.toMatch(/data\.value|row\.value|\.data\.data\[/)
    expect(source).toContain("export type SecretRow = {")
    expect(
      source.slice(
        source.indexOf("export type SecretRow"),
        source.indexOf("/** GET /platform")
      )
    ).not.toContain("value")
  })
})

describe("the eight-character rule", () => {
  it("is the rule the API enforces, counted the way the API counts it", () => {
    expect(MINIMUM_SECRET_LENGTH).toBe(8)
    expect(canStore("1234567")).toBe(false)
    expect(canStore("12345678")).toBe(true)
    // Eight spaces is what the canvas's raw length check would have offered
    // to store; the API refuses it, so the control must not offer it.
    expect(canStore("        ")).toBe(false)
    // Padding is not length: the API's own rule counts what survives the trim
    // its writer applies, so seven characters in a ten-character paste is
    // seven characters here too.
    expect(canStore("  1234567  ")).toBe(false)
    expect(canStore("  12345678  ")).toBe(true)
  })

  it("holds the affirmative shut, and inert, until it is met", () => {
    const short = panel("1234567")

    expect(short).toContain("Store encrypted")
    expect(short).toMatch(/Store encrypted/)
    expect(short).toContain('disabled=""')
    expect(short).toContain("background:var(--line-strong);color:var(--txt4)")

    const ready = panel("12345678")

    expect(ready).not.toContain('disabled=""')
    expect(ready).toContain("background:var(--accent);color:#fff")
  })

  it("is stated in the panel, as Q23 requires", () => {
    expect(panel("")).toContain(
      "Pasted once, stored encrypted, never displayed. At least 8 characters. Closing without saving stores nothing."
    )
  })

  it("tones the affirmative from the same rule the button is gated on", () => {
    expect(storeTone("1234567")).toEqual({
      background: "var(--line-strong)",
      color: "var(--txt4)",
    })
    expect(storeTone("12345678")).toEqual({
      background: "var(--accent)",
      color: "#fff",
    })
  })
})

describe("the per-write confirmation", () => {
  it("carries the key being stored, never a bare yes", () => {
    expect(storeBody({ key: "credo_secret_key", value: "abcdefgh" })).toEqual({
      value: "abcdefgh",
      confirm: "credo_secret_key",
    })
  })

  it("titles the panel with the one key it is confirming", () => {
    expect(panel("", "credo_business_code")).toContain(
      "Enter credo_business_code"
    )
  })
})

describe("the drawn rows", () => {
  it("says what a set row and an empty row say", () => {
    expect(rowState(true)).toEqual({
      state: "Set · stored encrypted · never shown",
      tone: "var(--txt3)",
      actLabel: "Replace",
    })
    expect(rowState(false)).toEqual({
      state: "Not set",
      tone: "var(--neg)",
      actLabel: "Enter",
    })
  })

  it("draws a row for every key the API answers, not the canvas's five", () => {
    const drawn = card()

    for (const key of KEYS) {
      expect(drawn).toContain(key)
    }
    expect(drawn.match(/Not set/g)?.length).toBe(KEYS.length)
    expect(drawn).toContain("Enter")
  })

  it("carries the card's own write-only statement", () => {
    expect(card()).toContain(
      "Write-only — entered once, stored encrypted, never shown again; replacing is the only edit. Each write is confirmed and logged individually; the 30-minute writes gate does not apply here."
    )
  })

  it("names no provider the health table does not cover (D-17)", () => {
    // The key string is the one the API already uses and is drawn as-is; the
    // prose never names it.
    expect(card()).not.toMatch(/\bMoodle\b/)
    expect(card()).not.toMatch(/\bZoom\b/)
  })
})

describe("the health line", () => {
  // Two of the three below are the canvas's words; PAYMENTS_MISSING quotes
  // Design's B84 refusal instead of the canvas's "Credo is not configured",
  // because Credo is verify-only from B84 on and a line naming it would send
  // an operator to rows for a gateway that takes no money. The sentence is
  // Design's exactly, full stop included, and names no provider — see
  // HEALTH_LINES.
  it("draws the canvas lines word for word, and B84's refusal for the payments one", () => {
    expect(HEALTH_LINES.NONE_SET).toBe(
      "Nothing set — gateway payments refuse and live classes cannot open until these land."
    )
    expect(HEALTH_LINES.PAYMENTS_MISSING).toBe(
      "Live classes fully configured · payment secrets missing — gateway payments refuse with “Online payments aren't set up for this school yet.”"
    )
    expect(HEALTH_LINES.ALL_SET).toBe(
      "All five set · payments and live classes fully configured for this school."
    )
  })

  it("draws the README's payments-set/live-missing line, not the canvas fall-through", () => {
    expect(HEALTH_LINES.LIVE_MISSING).toBe(
      "Payment secrets set · live keys missing — rooms cannot open."
    )
  })

  it("withholds the clause that is false of attendance", () => {
    const line = HEALTH_LINES.LIVE_KEYS_NO_WEBHOOK

    // Who was in the room comes only from provider deliveries: with no
    // webhook secret every class sweeps as unmeasured.
    expect(line).not.toContain("only reconciles")
    expect(line).toBe(
      "SDK keys set · webhook secret missing — rooms open and go LIVE when the host arrives, but no attendance is recorded; store the secret BEFORE registering the URL or every delivery is refused."
    )
  })

  it("collapses rather than guessing at a code it cannot read", () => {
    expect(healthLine(undefined)).toBeNull()
    expect(healthLine("SOMETHING_NEW")).toBeNull()
    expect(card({ health: "SOMETHING_NEW" })).not.toContain(
      "border-radius:10px;padding:9px 12px"
    )
  })

  it("tones the band the way the canvas computes it", () => {
    expect(healthTone("ALL_SET")).toEqual({
      tone: "var(--accent)",
      bg: "var(--accent-soft)",
    })
    expect(healthTone("NONE_SET")).toEqual({
      tone: "var(--neg)",
      bg: "var(--neg-bg)",
    })
    for (const warn of [
      "LIVE_KEYS_NO_WEBHOOK",
      "PAYMENTS_MISSING",
      "LIVE_MISSING",
    ]) {
      expect(healthTone(warn)).toEqual({
        tone: "var(--warn)",
        bg: "var(--warn-bg)",
      })
    }
  })

  it("renders the line the API named", () => {
    expect(card({ health: "LIVE_MISSING" })).toContain(
      "Payment secrets set · live keys missing — rooms cannot open."
    )
  })
})

describe("the webhook URLs", () => {
  it("builds both on the school's served host", () => {
    expect(webhookUrls("unilag.edu.ng")).toEqual({
      pay: "https://unilag.edu.ng/api/v1/fees/payments/webhook",
      live: "https://unilag.edu.ng/api/v1/live/webhook",
    })
  })

  it("is withheld when the school has no host to name", () => {
    expect(webhookUrls(null)).toBeNull()
    expect(webhookUrls("  ")).toBeNull()

    const none = card({}, null)

    expect(none).not.toContain("Webhook URLs to register with the providers")
    expect(none).not.toContain("https:///")
  })

  it("draws the drawn line above them", () => {
    const drawn = card({}, "unilag.edu.ng")

    expect(drawn).toContain(
      "Webhook URLs to register with the providers — on this school"
    )
    expect(drawn).toContain(
      "https://unilag.edu.ng/api/v1/fees/payments/webhook"
    )
    expect(drawn).toContain("https://unilag.edu.ng/api/v1/live/webhook")
  })
})

describe("where the card is mounted", () => {
  it("sits on the Infrastructure tab, on the host that tab already reads", () => {
    expect(tabSource).toContain(
      'import { SecretsCard } from "@/modules/institutions/drawer/SecretsCard"'
    )
    expect(tabSource).toContain("host={data?.customDomain?.host ?? null}")
  })

  it("is not behind the 30-minute writes window", () => {
    // Every named operation goes through `permitted`, and every gated control
    // is handed the window. This one must be handed neither: Q23 takes secret
    // writes out of that gate deliberately.
    const opened = tabSource.indexOf("<SecretsCard")
    const mount = tabSource.slice(opened, tabSource.indexOf("/>", opened))

    expect(opened).toBeGreaterThan(-1)
    expect(mount).not.toContain("writesEnabled")
    expect(mount).not.toContain("enabled")
    expect(mount).not.toContain("onBlocked")
    expect(source).not.toContain("permitted")
  })
})

/** A refusal as `apiClient` normalises one: the envelope, and a status. */
function refusal(message: string, status = 500) {
  return {
    status,
    message: "Server error (500)",
    data: { error: { code: "SECRET_AUDIT_FAILED", message } },
  }
}

describe("the paste never becomes react-query's business", () => {
  const SECRET = "paste-this-live-sdk-secret"

  it("hands the mutation the key, and holds the value where only the write reads it", () => {
    const pending = { current: "" }
    const mutate = vi.fn()

    beginStore({ key: "live_sdk_secret", value: SECRET }, pending, mutate)

    // The variable is the key. react-query keeps `state.variables` after the
    // write settles and only collects it minutes later, and the devtools this
    // app mounts in development print it verbatim — so a value handed over
    // as the variable is a value displayed after the save, on the one card
    // that promises it never is.
    expect(mutate).toHaveBeenCalledWith("live_sdk_secret")
    expect(JSON.stringify(mutate.mock.calls)).not.toContain(SECRET)
    expect(pending.current).toBe(SECRET)
  })

  it("stores nothing at all below the eight-character rule", () => {
    const pending = { current: "" }
    const mutate = vi.fn()

    beginStore({ key: "live_sdk_secret", value: "1234567" }, pending, mutate)

    expect(mutate).not.toHaveBeenCalled()
    expect(pending.current).toBe("")
  })

  it("stores nothing with no panel open", () => {
    const mutate = vi.fn()

    beginStore(null, { current: "" }, mutate)

    expect(mutate).not.toHaveBeenCalled()
  })

  it("is the path the card itself takes", () => {
    // The two seams above are the card's own; nothing hands the entry object
    // to react-query behind them.
    expect(source).toContain("beginStore(entry, pending, store.mutate)")
    expect(source).toMatch(
      /const store = useMutation\([\s\S]{0,900}?storeOptions\(\{/
    )
    expect(source).not.toMatch(/mutate\(entry\)/)
  })
})

describe("the write's own options", () => {
  const SECRET = "paste-this-live-sdk-secret"

  function harness(value = SECRET) {
    const pending = { current: value }
    const closed: Array<SecretEntry | null> = []
    const invalidations: number[] = []

    return {
      pending,
      closed,
      invalidations,
      opts: storeOptions({
        tenantId: 7,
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
      "/platform/tenants/7/secrets/live_sdk_secret",
      { value: SECRET, confirm: "live_sdk_secret" },
      { access_token: true }
    )
  })

  it("closes the panel on a stored write", () => {
    const { opts, closed } = harness()

    opts.onSuccess()

    // The panel is the only place on this console a value exists, so closing
    // it is what makes "never displayed" true a moment after the paste.
    expect(closed).toEqual([null])
  })

  it("drops the plaintext and re-asks the read however the write settles", () => {
    const { opts, pending, invalidations } = harness()

    opts.onSettled()

    expect(pending.current).toBe("")
    // On a refusal as well as a success: an ambiguous failure — a timeout, a
    // connection dropped after the row was written — must not leave the rows
    // and the health line asserting a state nobody has checked since.
    expect(invalidations).toHaveLength(1)
  })

  it("carries the refusal's own words, not a generic failure", () => {
    const { opts } = harness()

    opts.onError(
      refusal("The write was not recorded, so nothing was stored. Try again.")
    )

    /* ONE ARGUMENT — B144 §A1. The refusal's own sentence IS the toast now;
     * "That operation did not run" was one of the 48 per-verb headlines §A1
     * deleted, and it sat above the only words that said anything. */
    expect(toast.error).toHaveBeenCalledWith(
      "The write was not recorded, so nothing was stored. Try again."
    )
  })

  it("says §A1's connection sentence when the request never left", () => {
    const { opts } = harness()

    opts.onError(new Error("Network Error"))

    /*
     * THIS USED TO SAY "Nothing was changed." — true, and no help. B144 §A1
     * words a dropped connection, and `writeFailure` checks for one before it
     * asks the server what it said, because a request that never arrived has
     * no words to give.
     */
    expect(toast.error).toHaveBeenCalledWith(
      "Couldn't reach Qverse. Check your connection and try again."
    )
  })
})

describe("the options the card actually opened", () => {
  function options() {
    card()

    if (captured === null) throw new Error("the card opened no mutation")

    return captured
  }

  it("writes through the per-write confirmation", async () => {
    await options().mutationFn("credo_secret_key")

    // Without `confirm` equal to the key, W2-INF-4 refuses every save.
    expect(apiClient.put).toHaveBeenCalledWith(
      "/platform/tenants/7/secrets/credo_secret_key",
      { value: "", confirm: "credo_secret_key" },
      { access_token: true }
    )
  })

  it("speaks the API's words on a refusal", () => {
    options().onError(refusal("Confirm the key you are storing."))

    expect(toast.error).toHaveBeenCalledWith("Confirm the key you are storing.")
  })

  it("re-asks this tenant's read when the write settles", () => {
    options().onSettled()

    expect(invalidated).toEqual([{ queryKey: secretsKeys.tenant(7) }])
    expect(secretsKeys.tenant(7)).toEqual(["platform-tenant-secrets", 7])
  })
})

describe("the two endpoints", () => {
  it("reads the rows from the platform secrets endpoint", async () => {
    await tenantSecretsService.index(7)

    expect(apiClient.get).toHaveBeenCalledWith("/platform/tenants/7/secrets", {
      access_token: true,
    })
  })

  it("writes one key, with the key repeated as the confirmation", async () => {
    await tenantSecretsService.store(7, {
      key: "credo_secret_key",
      value: "abcdefgh",
    })

    expect(apiClient.put).toHaveBeenCalledWith(
      "/platform/tenants/7/secrets/credo_secret_key",
      { value: "abcdefgh", confirm: "credo_secret_key" },
      { access_token: true }
    )
  })
})
