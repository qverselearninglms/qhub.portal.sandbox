import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The card's source, comments stripped, for the one assertion that is about
 * a string the card no longer SENDS rather than one it renders: a toast fires
 * on a mutation and never reaches `renderToStaticMarkup`.
 */
const CODE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/GatewayKeysCard.tsx"
  ),
  "utf8"
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

/**
 * The gateway card replaces a surface that was reporting the wrong thing: the
 * one credentials screen in the console writes the legacy CREDO key set and
 * calls that "payments fully configured", while new checkouts run on Global
 * Pay, whose keys had no screen at all. An operator could read a green line on
 * a school that could not take a payment.
 *
 * Two cases carry the weight:
 *
 *  - A PROVIDER THAT DOES NOT OPEN CHECKOUTS SAYS SO. That is the sentence the
 *    old card could not say, and it is asserted against its opposite, because
 *    a card that never says it looks identical to one pointed at a working
 *    provider.
 *  - AN INSTITUTION-OWNED KEY IS LISTED AND NOT EDITABLE. PUT
 *    /gateway-config/{key} answers 422 INSTITUTION_OWNED_KEY for those, so an
 *    input here would be the surface offering what the API takes away.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  envelopeMessage: (_error: unknown, fallback: string) => fallback,
}))

let answer: unknown

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: answer }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

/**
 * THE FIXTURE IS THE ENDPOINT'S REAL PAYLOAD, AND IT DID NOT USED TO BE.
 *
 * This fixture previously carried `descriptors: [...]` and a separate
 * `credentials: {}` map, with `group` and `mode` on each row. The endpoint
 * returns none of that. `TenantGatewayConfigService::describe()` answers
 * `{ provider, hasAdapter, providers, mode, modeLabel, status, webhookUrl,
 * readiness, data }` with the credential rows under `data`, each shaped
 * `{ key, label, kind, owner, requiredFor, set, value }`.
 *
 * So the card read `data.descriptors.map` on a payload with no `descriptors`
 * key and white-screened the whole Payments tab in production — and THIS TEST
 * PASSED THROUGHOUT, because it fed the card the same invented shape the card
 * expected. The type did not catch it either: the type declared `descriptors`,
 * so tsc was asserting the lie rather than checking it.
 *
 * That is the failure worth remembering: a fixture written from the same
 * assumption as the code cannot discriminate. Verified by calling describe()
 * against a real tenant, not by reading the service.
 */
const config = (over: Record<string, unknown> = {}) => ({
  provider: "globalpay",
  hasAdapter: true,
  mode: "live",
  data: [
    /*
     * THE REAL DECLARATION, which is not what this said.
     *
     * `GatewayKeys.php:594-601` declares `globalpay_public_key` with
     * `'owner' => self::OWNER_INSTITUTION`, and the endpoint projects the
     * declaration raw. This fixture said `owner: "platform"` — a value the
     * endpoint never answers for this key — so the card's ownership gate was
     * being exercised against a payload that could not exist, and the one row
     * the gate got WRONG never reached it.
     *
     * Same failure as the `descriptors` lie above, and from the same cause: a
     * fixture written from the code's assumption cannot discriminate.
     */
    {
      key: "globalpay_public_key",
      label: "Public key (sent as apiKey)",
      kind: "public",
      owner: "institution",
      platformWritten: true,
      requiredFor: "checkout",
      set: false,
      value: null,
    },
  ],
  providers: [
    { provider: "globalpay", hasAdapter: true, opensCheckouts: true },
  ],
  ...over,
})

async function render(state: unknown): Promise<string> {
  answer = state
  const { GatewayKeysCard } = await import("./GatewayKeysCard")

  return renderToStaticMarkup(createElement(GatewayKeysCard, { tenantId: 7 }))
}

describe("the gateway keys card", () => {
  /**
   * THE CASE THAT WOULD HAVE CAUGHT THE PRODUCTION CRASH.
   *
   * A payload with no credential rows at all — which is what the card was
   * effectively handed, because it was reading a key the endpoint never sends.
   * Rendering must survive it. Asserted by rendering rather than by checking a
   * guard exists, because the guard is not the point: not white-screening the
   * Payments tab is.
   *
   * AND THE PAIR MATTERS. The next case renders the SAME card WITH rows and
   * asserts a row is drawn — so this one cannot pass by the card having quietly
   * stopped rendering rows altogether, which is the other way to never crash.
   */
  it("renders when the payload carries no credential rows", async () => {
    const { data: _omitted, ...withoutRows } = config()

    const html = await render(withoutRows)

    // The card still draws — asserted on its own drawn head, which is the
    // only thing on it that does not depend on the rows.
    expect(html).toContain(">Keys<")
  })

  it("draws a credential row when the payload has one", async () => {
    const html = await render(config())

    expect(html).toContain("Public key")
  })

  /*
   * ===================================================================
   * THE ROW HEADER, AS MI:3501 DRAWS IT
   * ===================================================================
   * The case above used to assert that `globalpay_public_key` — the raw row
   * name — rendered. It did, and the canvas draws no such cell: the slot
   * beside the label holds the TIER. So that assertion was pinning the
   * deviation, which is why removing it is the fix and not a weakening.
   */
  it("prints the drawn label at the drawn weight, and not the row's key", async () => {
    const html = await render(config())

    expect(html).toContain(
      '<div style="font-size:13px;font-weight:500">Public key (sent as apiKey)</div>'
    )
    expect(html).not.toContain("globalpay_public_key")
  })

  it("draws the tier chip beside it, toned by which gate the row blocks", async () => {
    // `requiredFor: "checkout"` on the fixture, so `var(--series2)`.
    expect(await render(config())).toContain(
      '<span class="qhub-mono" style="font-size:9.5px;color:var(--series2)">Before checkout</span>'
    )
  })

  it("tones a verify-tier row differently, since the two gates are not one", async () => {
    const html = await render(
      config({
        data: [
          {
            key: "globalpay_secret_key",
            label: "Secret key",
            kind: "secret",
            owner: "institution",
            platformWritten: true,
            requiredFor: "verify",
            set: true,
            value: null,
          },
        ],
      })
    )

    expect(html).toContain(
      '<span class="qhub-mono" style="font-size:9.5px;color:var(--warn)">Before verify</span>'
    )
  })

  /*
   * NO CHIP ON THE THIRD TIER. `globalpay_base_url` is `required_for`
   * FOR_NOTHING and the canvas's derivation is a two-armed ternary, so there
   * is no drawn treatment for it. A chip reading "Before checkout" on a row
   * whose own declaration says "unset is a configured state and never a gap"
   * would contradict the readiness register.
   */
  it("draws no tier chip for a row that gates neither", async () => {
    const html = await render(
      config({
        data: [
          {
            key: "globalpay_base_url",
            label: "API host",
            kind: "url",
            owner: "platform",
            platformWritten: true,
            requiredFor: "nothing",
            set: true,
            value: "https://api.globalpay.test",
          },
        ],
      })
    )

    expect(html).toContain("API host")
    expect(html).not.toContain("Before checkout")
    expect(html).not.toContain("Before verify")
  })

  /*
   * ===================================================================
   * THE STATE LINE'S THREE STATES (MI:3501, gateway.js:150)
   * ===================================================================
   * The card printed a right-aligned "Set" / "Not set" and NEVER a value, so
   * a row the API discloses in full read as the word "Set". The third state
   * is the one that was missing entirely.
   */
  it("says Not set, in the drawn refusal tone, for a row with nothing in it", async () => {
    expect(await render(config())).toContain(
      '<div class="qhub-mono" style="font-size:11px;color:var(--neg);margin-top:2px">Not set</div>'
    )
  })

  it("says stored encrypted only where the API actually withholds the value", async () => {
    const html = await render(
      config({
        data: [
          {
            key: "globalpay_secret_key",
            label: "Secret key",
            kind: "secret",
            owner: "institution",
            platformWritten: true,
            requiredFor: "verify",
            set: true,
            value: null,
          },
        ],
      })
    )

    expect(html).toContain(
      'color:var(--txt2);margin-top:2px">Set · stored encrypted · never shown<'
    )
  })

  /*
   * THE THIRD STATE, AND THE DISCRIMINATING ONE. `set: true` with a non-null
   * `value` is a row the server chose to disclose — `shownValue()` returns
   * null for a credential and for an unset row, so a value arriving at all IS
   * the server's answer to the disclosure question. The card must print it,
   * and must NOT claim it is encrypted.
   */
  it("prints the value itself for a row the server discloses", async () => {
    const html = await render(
      config({
        data: [
          {
            key: "globalpay_base_url",
            label: "API host",
            kind: "url",
            owner: "platform",
            platformWritten: true,
            requiredFor: "nothing",
            set: true,
            value: "https://api.globalpay.test",
          },
        ],
      })
    )

    expect(html).toContain(
      'color:var(--txt2);margin-top:2px">https://api.globalpay.test<'
    )
    /*
     * Scoped to the STATE LINE, not the document: the card's drawn sub-line
     * legitimately contains "stored encrypted" — that is sentence one, and it
     * is true of the two rows it names. A bare negative here was asserting
     * against the copy this same commit lifted.
     */
    expect(html).not.toContain('margin-top:2px">Set · stored encrypted')
  })

  /**
   * ===================================================================
   * THIS CARD'S DRAWN HEAD IS "Keys", AND IT WAS DRAWING ANOTHER CARD
   * ===================================================================
   * Two cases used to live here asserting "New checkouts open on this
   * provider" and "does not open new checkouts — it is kept so existing
   * payments still verify", above a mono uppercase "PAYMENT GATEWAY" eyebrow
   * and the provider's own name and mode. All of that belongs to two other
   * cards on the same pane:
   *
   *   - "Payment gateway" is `GatewayReadinessCard`'s head (MI:3478).
   *   - the provider and the mode are `GatewayProviderCard`'s, head "Provider"
   *     (MI:3487), whose lit chip IS the current one.
   *   - the verify-only sentence is DRAWN at MI:3491 as "No new checkout opens
   *     through it; it can't be selected", carried by `legacyNote` there and
   *     covered by that card's own suite ("appears for a school with Credo
   *     history, and says why Credo is absent"). The version asserted here was
   *     authored.
   *
   * So the pane drew the provider twice and the words "payment gateway" twice,
   * and re-casing the eyebrow to the drawn 15px/600 — which is what the audit
   * finding literally asks for — would have shipped a SECOND "Payment
   * gateway" head.
   *
   * This case replaces both: the drawn head is present and none of the moved
   * content is, which is the guard against the block coming back.
   */
  it("draws the drawn head and none of the provider card's content", async () => {
    const html = await render(config())

    expect(html).toContain(">Keys<")
    expect(html).not.toContain("PAYMENT GATEWAY")
    expect(html).not.toContain("New checkouts open on this provider")
    expect(html).not.toContain("does not open new checkouts")
  })

  /** MI:3496's chrome: a 20px radius and the card shadow, and no border. */
  it("draws the card with the radius and shadow this pane draws", async () => {
    const card = ((await render(config())).match(
      /background:var\(--card\);[^"]*/
    ) ?? [""])[0]

    expect(card).toContain("border-radius:20px")
    expect(card).toContain("box-shadow:var(--shadow-card)")
    expect(card).not.toContain("border:")
  })

  /**
   * The sentence the old card could not say. Credo is kept only so historical
   * payments verify; a school pointed at it takes no new money, and calling
   * that configured is the bug this card exists to end.
   */
  /**
   * AND NOT EVEN FOR A VERIFY-ONLY PROVIDER. The sentence an operator needs
   * about one — "a school pointed at it takes no new money" — is drawn on the
   * Provider card (MI:3491) and covered there; this card must not say it a
   * second time in words of its own.
   */
  it("says nothing about checkouts even on a verify-only provider", async () => {
    const html = await render(
      config({
        provider: "credo",
        providers: [
          { provider: "credo", hasAdapter: true, opensCheckouts: false },
        ],
      })
    )

    expect(html).toContain(">Keys<")
    expect(html).not.toContain("does not open new checkouts")
    expect(html).not.toContain("existing payments still verify")
  })

  it("shows whether each key is set, never its value", async () => {
    const unset = await render(config())
    expect(unset).toContain("Not set")

    const set = await render(
      config({
        // `set` is the ROW's own fact now. There is no credentials map to
        // cross-reference, which is one fewer shape to get wrong.
        data: [
          {
            key: "globalpay_public_key",
            label: "Public key",
            kind: "public",
            owner: "platform",
            requiredFor: "checkout",
            set: true,
            value: null,
          },
        ],
      })
    )
    expect(set).toContain("Set")
    /*
     * "Replace", the drawn VERB on the button (gateway.js:151) — not the
     * authored "Replace it" placeholder that used to sit in an input the card
     * rendered unconditionally. The field is behind the verb now, so its
     * absence here is the thing worth asserting.
     */
    expect(set).toContain(">Replace</button>")
    expect(set).not.toContain("<input")
  })

  /**
   * `globalpay_merchant_id` is the school's own merchant account. The server
   * answers 422 INSTITUTION_OWNED_KEY, so offering an input would be the
   * surface promising something the API refuses.
   */
  it("lists an institution-owned key without offering to write it", async () => {
    const html = await render(
      config({
        data: [
          {
            key: "globalpay_merchant_id",
            label: "Merchant ID",
            kind: "identifier",
            owner: "institution",
            platformWritten: false,
            requiredFor: "checkout",
            set: false,
            value: null,
          },
        ],
      })
    )

    expect(html).toContain("Merchant ID")
    expect(html).toContain("The school owns this one")
    expect(html).not.toContain("Enter it")
    expect(html).not.toContain("Replace it")
  })

  /**
   * ===================================================================
   * THE ROW THAT MAKES `owner` UNSAFE AS A WRITABILITY TEST
   * ===================================================================
   * `globalpay_public_key` is declared OWNER_INSTITUTION and is the
   * platform's to write: it is the AES key a Global Pay webhook delivery is
   * decrypted with, so `GatewayKeys::isPlatformWritten()` admits it and
   * `accepts()` takes the write. The school cannot write it either — its
   * generic CRUD is refused the row by
   * `SettingController::refuseWhatAuthenticatesADelivery` — so a console that
   * withholds the input leaves the row writable from nowhere at all.
   *
   * The card graded its inputs off `owner` and did exactly that, for four of
   * Global Pay's five rows. `platform-gateway/schemas/index.test.ts:115-134`
   * had named this hazard in as many words since the second provider landed:
   * "A console grading its Edit buttons off this field would disable the one
   * Global Pay row it can actually write."
   *
   * THIS IS THE DISCRIMINATING PAIR WITH THE CASE ABOVE: both rows carry
   * `owner: "institution"`, and only `platformWritten` differs. A pair that
   * varied the owner too would pass against the old gate.
   */
  it("offers an input for an institution-owned row the platform writes", async () => {
    const html = await render(config())

    expect(html).toContain("Public key (sent as apiKey)")
    // The drawn verb for a row with nothing in it, which is what a writable
    // row offers; an unwritable one gets the refusal sentence instead.
    expect(html).toContain(">Set</button>")
    expect(html).not.toContain("The school owns this one")
  })

  /**
   * AND IT FALLS BACK TO `owner` FOR AN API THAT PREDATES THE FIELD, which is
   * wrong for one row out of fourteen rather than for all of them — the state
   * this card was in. Asserted so the fallback is a decision rather than an
   * accident of `?? undefined`.
   */
  it("falls back to the ownership when writability is not served", async () => {
    const withoutTheField = await render(
      config({
        data: [
          {
            key: "globalpay_base_url",
            label: "Base URL",
            kind: "identifier",
            owner: "platform",
            requiredFor: "checkout",
            set: false,
            value: null,
          },
        ],
      })
    )

    expect(withoutTheField).toContain(">Set</button>")
    expect(withoutTheField).not.toContain("The school owns this one")
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })
})

/*
 * ===================================================================
 * THE SUB-LINE — MI:3498, AND THE SENTENCE THAT IS WITHHELD
 * ===================================================================
 * The canvas draws one static sub-line directly under the `Keys` head. It had
 * been re-authored into a single sentence and moved to the FOOT of the card,
 * after the row loop, at `var(--txt4)`/1.6 instead of `var(--txt3)`/1.5.
 *
 * The re-authoring also made it FALSE. "Keys are stored encrypted and never
 * shown again" is a universal claim, and only `KIND_SECRET` is encrypted —
 * every public, URL, identifier and choice row on this card is stored in the
 * clear and handed back in full. The drawn sentence SCOPES the claim to the
 * two rows it is true of.
 */
describe("the drawn sub-line", () => {
  it("renders sentence one with its scope intact, under the head", async () => {
    const html = await render(config())

    // Position: the head div is immediately followed by the sub-line div, as
    // MI:3497-3498 draws them. Asserted together so a sub-line that drifted
    // back to the foot fails here rather than passing on a substring.
    expect(html).toContain(
      '<div style="font-size:15px;font-weight:600">Keys</div>' +
        '<div style="font-size:12px;color:var(--txt3);margin-top:2px;line-height:1.5">' +
        "Secret key and webhook secret are write-only — stored encrypted, " +
        "never shown; Replace is the only edit."
    )
  })

  it("renders sentence three, which points at a card that ships", async () => {
    // `PaymentChangesCard` mounts on this same pane, and the write abandons
    // itself if the audit row cannot be written — so this sentence is true.
    expect(await render(config())).toContain(
      "Who changed what, and when, is in Changes."
    )
  })

  it("no longer makes the re-authored universal claim", async () => {
    const html = await render(config())

    expect(html).not.toContain("Keys are stored encrypted and never shown")
    // And the toast's copy of the same false claim is gone with it.
    expect(CODE).not.toContain("cannot be read back")
  })

  /*
   * THE WITHHELD SENTENCE. "The public key is made for the browser and shown
   * in full." True on Credo and on Paystack, FALSE on Global Pay — where
   * `globalpay_public_key` is the AES-256 key a delivery is decrypted with
   * (`GatewayKeys.php:1020`, sole entry of `WEBHOOK_AES_KEY_ROWS` at `:1215`).
   * The canvas draws the sub-line once, above a provider-dependent loop, so
   * one sentence has to be true of all three and is not.
   *
   * This guard exists because a later pass reading only the canvas would
   * "restore" it, and the restored sentence would tell an operator that the
   * key authenticating Qverse's own inbound webhooks is safe to hand to a
   * front end. The question is whether such a row should be DISCLOSED at all,
   * which is a server question — see
   * DESIGN_NOTE_the_keys_sub_line_calls_a_webhook_auth_key_a_browser_key.md.
   */
  it("withholds the middle sentence, because it is false on the live provider", async () => {
    const html = await render(config())

    expect(html).not.toContain("made for the browser")
    expect(html).not.toContain("shown in full")
  })

  it("still carries the two sentences that are true, so the guard cannot be satisfied by dropping the sub-line", async () => {
    const html = await render(config())

    expect(html).toContain("Secret key and webhook secret are write-only")
    expect(html).toContain("is in Changes.")
  })
})

/*
 * ===================================================================
 * THE TWO-STATE REVEAL — `k.editOff` / `k.editOn` (MI:3501-3502)
 * ===================================================================
 * The canvas draws a verb that OPENS a form. This card rendered the input for
 * every writable row at once, so a pane with five rows showed five live
 * credential fields the moment it opened — and the sub-line's "Replace is the
 * only edit" sat under a form already waiting for a value.
 *
 * WHAT IS ASSERTED HOW, because this file renders to a string and cannot
 * press anything: the verbs and the form's ABSENCE are read off the markup,
 * and the form's own drawn measurements are read off the SOURCE. That is the
 * weaker half and it is said rather than hidden — a rendered assertion would
 * need this suite to adopt a DOM, which `FeesContractTab.test.tsx` does and
 * this one deliberately does not.
 */
describe("the edit verb, and the form behind it", () => {
  const row = (over: Record<string, unknown>) =>
    config({
      data: [
        {
          key: "globalpay_public_key",
          label: "Public key (sent as apiKey)",
          kind: "public",
          owner: "institution",
          platformWritten: true,
          requiredFor: "checkout",
          ...over,
        },
      ],
    })

  it("says Set on a row with nothing in it", async () => {
    expect(await render(row({ set: false, value: null }))).toContain(
      ">Set</button>"
    )
  })

  it("says Replace where the server will not disclose the value", async () => {
    expect(await render(row({ set: true, value: null }))).toContain(
      ">Replace</button>"
    )
  })

  /*
   * THE THIRD VERB, AND THE ONE THAT MAKES THE RULE WORTH WRITING DOWN.
   * The canvas keys this off the field's DECLARED write-only-ness; this reads
   * `value`, because the question the verb answers is "can it be read back"
   * and the server already answers that per row. They agree on every row that
   * exists today and come apart on one that could — a public row held
   * encrypted answers `value: null` without being a secret, and "Replace" is
   * honest there where "Change" would imply the operator can see it.
   */
  it("says Change on a row the server hands back in full", async () => {
    const html = await render(
      row({ set: true, value: "https://api.globalpay.test" })
    )

    expect(html).toContain(">Change</button>")
    expect(html).not.toContain(">Replace</button>")
  })

  it("shows no field at all until the verb is pressed", async () => {
    // Three rows, all writable, none of them open.
    const html = await render(
      config({
        data: [
          {
            key: "globalpay_public_key",
            label: "Public key",
            kind: "public",
            owner: "institution",
            platformWritten: true,
            requiredFor: "checkout",
            set: false,
            value: null,
          },
          {
            key: "globalpay_secret_key",
            label: "Secret key",
            kind: "secret",
            owner: "institution",
            platformWritten: true,
            requiredFor: "verify",
            set: true,
            value: null,
          },
          {
            key: "globalpay_webhook_secret",
            label: "Webhook secret",
            kind: "secret",
            owner: "institution",
            platformWritten: true,
            requiredFor: "verify",
            set: false,
            value: null,
          },
        ],
      })
    )

    expect(html).not.toContain("<input")
    expect(html).not.toContain("Cancel")
    // Still three verbs — the rows are all there, only the fields are not.
    expect((html.match(/<\/button>/g) ?? []).length).toBe(3)
  })

  it("offers no verb on a row this console cannot write", async () => {
    const html = await render(
      row({ platformWritten: false, set: false, value: null })
    )

    expect(html).toContain("The school owns this one")
    expect(html).not.toContain("</button>")
  })

  /* ---- the form's own drawing, read off the source (see the note above) ---- */

  it("opens one row at a time, as the canvas does", () => {
    expect(CODE).toContain(
      "const [editing, setEditing] = useState<string | null>(null)"
    )
    expect(CODE).toContain("editing !== descriptor.key &&")
    expect(CODE).toContain("editing === descriptor.key ?")
  })

  it("draws the form at MI:3502's measurements, with Save and Cancel", () => {
    expect(CODE).toContain('type="password"')
    expect(CODE).toContain("fontFamily: \"'Geist Mono', monospace\"")
    expect(CODE).toContain("borderRadius: 10")
    expect(CODE).toContain('padding: "8px 13px"')
    expect(CODE).toContain("Save")
    expect(CODE).toContain("Cancel")
  })

  /*
   * THE INPUT IS A PASSWORD ON EVERY ROW, as the canvas draws it — the
   * attribute is on the markup, not behind a condition on the kind. A value
   * being typed into this card is a live credential whatever the row's
   * declaration says, and the shoulder reading it is the same either way.
   */
  it("masks every row's field, not only the ones declared secret", () => {
    expect(CODE).not.toContain('descriptor.kind === "secret" ? "password"')
  })

  /*
   * CLOSES ON SUCCESS, STAYS OPEN ON A REFUSAL. The canvas clears `kEdit` and
   * `kVal` after the write (gateway.js:157). Leaving it open on an error is
   * the half that matters: the server's refusals here are the specific ones
   * (an exact length, a required prefix, an https host), and a form that
   * closed would take the typed value away with the sentence explaining it.
   */
  it("clears the row only when the write succeeded", () => {
    expect(CODE).toContain("onSuccess: () => {")
    expect(CODE).toContain("setEditing(null)")
  })

  it("withholds the drawn placeholder rather than inventing one", () => {
    // `k.hint` is keyed off the test/live key set, which Global Pay has not
    // got, so for every row but the merchant ID the drawn hint has no value
    // on this surface. With Design.
    expect(CODE).not.toContain("placeholder=")
  })
})
