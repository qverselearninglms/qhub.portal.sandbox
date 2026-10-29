import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The custom domain card is the one card on the Infrastructure tab whose
 * content is not a control but a sentence somebody forwards to a university's
 * IT department. Its wording is therefore the feature: an operator reading
 * "Nothing for QHub to do until they have" goes looking for the retry that
 * does not exist, and a forwarded sentence missing "in your DNS panel" is a
 * sentence a registrar has to interpret.
 *
 * These pin the four drawn states word for word against the draft
 * (MI:2813-2851), the badge tone per state (MI:2899-2900), the amber elapsed
 * wait from day one (MI:2826, cdWaitColor is unconditional), and the absence
 * of the undrawn "last lookup resolved to …" line.
 *
 * And, from bundle 67 ruling 38 (README:1539-1543), the rule editor's four
 * SUB-states: the invalid-domain words, the unset placeholder and caption, the
 * read-only missing-permission state, and the card an institution with no
 * custom domain gets. Each of the four ruled strings is asserted by code point
 * as well as in place, because three of them turn on one character — a
 * straight apostrophe, an em dash — that a keyboard and an editor both like to
 * replace.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), patch: vi.fn() },
}))

/**
 * The react-query mock KEEPS what the domain-rule row hands it.
 *
 * The row's read, its write and both of the write's arms are the whole of the
 * D12 feature — a mock that threw the options away would compile them and
 * leave every one of them unreachable from any test, so the row could go on
 * PATCHing the wrong route, or go on drawing the operator's keystrokes as the
 * rule in force, with the suite green. They are captured here and driven
 * below.
 */
let ruleAnswer: StaffEmailDomainRule | undefined
let readError: unknown = undefined
let savePending = false
let queryOptions: QueryOptions | null = null
let mutationOptions: MutationOptions | null = null
let cached: { key: readonly unknown[]; data: unknown }[] = []
let invalidated: (readonly unknown[])[] = []

type StaffEmailDomainRule = { staffEmailDomain: string | null }

type QueryOptions = {
  queryKey: readonly unknown[]
  queryFn: () => unknown
  enabled?: boolean
}

type MutationOptions = {
  mutationFn: (domain: string) => unknown
  onSuccess: (answer: StaffEmailDomainRule) => void
  onError: (error: unknown) => void
}

vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => {
    queryOptions = options as QueryOptions

    return {
      data: ruleAnswer,
      isError: readError !== undefined,
      error: readError,
    }
  },
  useMutation: (options: unknown) => {
    mutationOptions = options as MutationOptions

    return { isPending: savePending, mutate: vi.fn() }
  },
  useQueryClient: () => ({
    setQueryData: (key: readonly unknown[], data: unknown) => {
      cached.push({ key, data })
    },
    invalidateQueries: ({ queryKey }: { queryKey: readonly unknown[] }) => {
      invalidated = [...invalidated, queryKey]
    },
  }),
}))

import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import {
  CustomDomainCard,
  RULE_COPY,
  StaffEmailDomainRow,
  domainRefusal,
  staffEmailDomainKey,
} from "@/modules/institutions/drawer/CustomDomainCard"
import { institutionKeys } from "@/modules/institutions/hooks/query-keys"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"

type Domain = NonNullable<Infrastructure["customDomain"]>

beforeEach(() => {
  vi.clearAllMocks()
  ruleAnswer = { staffEmailDomain: "mak.ac.ug" }
  readError = undefined
  savePending = false
  queryOptions = null
  mutationOptions = null
  cached = []
  invalidated = []
})

/**
 * The row on its own, through its render seams.
 *
 * The card mounts it with neither seam, so these render states an operator
 * reaches by clicking — which a string renderer cannot do — rather than
 * states the card can produce.
 */
function row(
  seams: { initialEditing?: boolean; initialRefused?: string | null } = {}
): string {
  return renderToStaticMarkup(
    createElement(StaffEmailDomainRow, { tenantId: 7, ...seams })
  )
}

/**
 * The four ruled strings, written out by code point (README:1539-1543).
 *
 * U+0027 is the straight apostrophe the ruling is written with and U+2014 the
 * em dash: the two characters an editor, a paste or a well-meaning "smart
 * quotes" pass turns into U+2019 and a hyphen without anybody noticing, and
 * the two this lift is judged on. Written as escapes here so this file cannot
 * be corrupted by the same pass it is guarding against.
 */
const RULED_INVALID = "that doesn\u0027t look like a domain"
const RULED_UNSET = "no rule \u2014 any address accepted"
const RULED_PERMISSION = "institutions.manage"
const RULED_NOT_STARTED = "custom domain not started"

/**
 * The banner's sentence as the renderer splits it.
 *
 * "Missing permission:" and the id are two elements — the id is drawn mono
 * and negative, as a field rather than a word in a sentence — so the ruled
 * sentence is asserted in the two pieces it is rendered in.
 */
const RULED_BANNER_ID = `<span class="qhub-mono" style="font-size:12px;font-weight:500;color:var(--neg)">${RULED_PERMISSION}</span>`

/**
 * The two refusals the shipped API actually raises here, verbatim.
 *
 * `platform.can:institutions.read` guards the read and
 * `platform.can:institutions.update` the write (routes/api/platform.php:140),
 * so neither payload names the permission the RULING does — which is the
 * point of both fixtures: the banner must read the ruled name over either of
 * them.
 */
const refusedRead = {
  status: 403,
  data: {
    message: "This action requires the institutions.read permission.",
    error: { code: "MISSING_PERMISSION", permission: "institutions.read" },
  },
}

const refusedSave = {
  status: 403,
  data: {
    message: "This action requires the institutions.update permission.",
    error: { code: "MISSING_PERMISSION", permission: "institutions.update" },
  },
}

/** A 422 from the D12 route for a rule that is not a domain. */
const notADomain = {
  status: 422,
  data: { message: "must contain a dot" },
}

/** The row's options, from a render that actually mounted it. */
function mounted(): MutationOptions {
  markup()

  if (mutationOptions === null) throw new Error("no domain-rule write mounted")

  return mutationOptions
}

function domain(over: Partial<Domain> = {}): Domain {
  return {
    host: "lms.mak.ac.ug",
    state: "PENDING",
    cname: "lms.mak.ac.ug   CNAME   edge.qverselearning.org",
    cnameTarget: "edge.qverselearning.org",
    waitingDays: 9,
    worthChasing: true,
    pointedAt: null,
    checkedAt: "2026-09-19T06:00:00Z",
    resolvedTo: null,
    certExpiresAt: null,
    daysUntilExpiry: null,
    lastError: null,
    ...over,
  }
}

function markup(over: Partial<Domain> = {}, slug = "mak"): string {
  return renderToStaticMarkup(
    createElement(CustomDomainCard, {
      domain: domain(over),
      slug,
      tenantId: 7,
      onRetry: () => {},
      retrying: false,
    })
  )
}

/** The card an institution with no hostname of its own gets (README:1543). */
function noDomain(slug = "mak"): string {
  return renderToStaticMarkup(
    createElement(CustomDomainCard, {
      domain: null,
      slug,
      tenantId: 7,
      onRetry: () => {},
      retrying: false,
    })
  )
}

/**
 * The card when the infrastructure read has NOT answered — in flight, or
 * failed.
 *
 * Distinct from `noDomain()` above, which passes `null`: null is an answer
 * ("this institution has no custom domain"), while `undefined` and `loading`
 * are the absence of one. The ruled no-custom-domain card is a claim about an
 * institution, so it may only be drawn on the answer.
 */
function unanswered(
  over: { domain?: Domain | null | undefined; loading?: boolean } = {}
): string {
  return renderToStaticMarkup(
    createElement(CustomDomainCard, {
      domain: undefined,
      slug: "mak",
      tenantId: 7,
      onRetry: () => {},
      retrying: false,
      ...over,
    })
  )
}

/**
 * The rendered text as a person reads it.
 *
 * The server renderer separates adjacent text children with an empty comment
 * and escapes the apostrophes and quotation marks; neither is visible on
 * screen, and asserting around them would pin the renderer instead of the
 * copy.
 */
function reads(over: Partial<Domain> = {}, slug = "mak"): string {
  return markup(over, slug)
    .replace(/<!-- -->/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
}

/** The state badge: its words and the tone it is drawn in. */
function badge(over: Partial<Domain> = {}) {
  const found = markup(over).match(
    /<span class="qhub-mono" style="margin-left:auto;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/
  )

  if (!found) throw new Error("no state badge rendered")

  const [, color, background, text] = found

  return { text, color, background }
}

describe("the waiting-on-their-IT state", () => {
  it("says there is nothing to retry, and hands over the record", () => {
    expect(reads()).toContain(
      "Waiting on the university's IT department to create one DNS record. Nothing for QHub to do or retry — hand them this and watch for it:"
    )
  })

  it("no longer implies QHub is merely idle until they act", () => {
    expect(reads()).not.toContain("Nothing for QHub to do until they have")
  })

  it("forwards a sentence that names the DNS panel and the target", () => {
    expect(reads()).toContain(
      "Forwardable version: “Please add a CNAME record pointing lms.mak.ac.ug to edge.qverselearning.org — one entry in your DNS panel; nothing else changes.”"
    )
    expect(reads()).not.toContain("— one entry, nothing else changes")
  })

  it("labels the copy control with what gets copied", () => {
    expect(reads()).toContain("Copy CNAME")
    expect(reads()).toContain("lms.mak.ac.ug   CNAME   edge.qverselearning.org")
  })

  it("draws the elapsed wait in amber from the first day", () => {
    const dayOne = markup({ waitingDays: 1, worthChasing: false })

    expect(dayOne).toContain(
      '<div style="font-size:12px;font-weight:500;color:var(--warn)">Waiting 1 day</div>'
    )
    // Scoped to the wait line rather than the whole card: the muted tone this
    // guards against was the wait's own, drawn until the wait was "worth
    // chasing", and the D12 row's label is drawn in the same variable
    // (MI:2806) — a card-wide assertion would now read that label as the
    // regression.
    expect(dayOne).not.toContain(
      '<div style="font-size:12px;font-weight:500;color:var(--txt3)">Waiting 1 day</div>'
    )
    expect(markup({ waitingDays: 9, worthChasing: true })).toContain(
      '<div style="font-size:12px;font-weight:500;color:var(--warn)">Waiting 9 days</div>'
    )
  })

  it("keeps the registry line beside the wait", () => {
    expect(reads()).toContain(
      "· a week of silence means somebody should telephone the registry"
    )
  })

  it("does not report what the last lookup resolved to — it is undrawn", () => {
    const wrongServer = reads({ resolvedTo: "203.0.113.10" })

    expect(wrongServer).not.toContain("Last lookup resolved to")
    expect(wrongServer).not.toContain("203.0.113.10")
  })

  it("draws the no-custom-domain card instead of nothing at all", () => {
    // Bundle 67 ruling 38 corrects D-26's empty render: a school that has not
    // started on a hostname of its own is the state furthest from LIVE, and
    // was the only one the tab said nothing about.
    expect(noDomain()).not.toBe("")
  })
})

describe("the pointed-and-securing state", () => {
  it("says the wait is on the certificate and on nobody", () => {
    expect(reads({ state: "SECURING" })).toContain(
      "DNS resolves to us — that is the proof of ownership. Issuing the certificate for exactly this hostname; seconds to a minute, nothing required of anybody."
    )
  })

  it("drops the older, wordier ending", () => {
    expect(reads({ state: "SECURING" })).not.toContain(
      "and nothing is required of anybody"
    )
  })

  it("reads the same once DNS has been seen but issuance has not begun", () => {
    expect(reads({ state: "POINTED" })).toContain(
      "seconds to a minute, nothing required of anybody."
    )
  })
})

describe("the issuance-failed state", () => {
  it("separates the reassurance with a semicolon, as drawn", () => {
    expect(reads({ state: "FAILED" })).toContain(
      "The institution is provisioned and healthy throughout — only its public address is not ready. This is not a failed onboarding; nothing needs rebuilding."
    )
    expect(reads({ state: "FAILED" })).not.toContain(
      "This is not a failed onboarding, and nothing needs rebuilding"
    )
  })

  it("repeats the copyable record under its own label", () => {
    const failed = reads({
      state: "FAILED",
      lastError:
        "The record currently points at an IP address instead of the CNAME.",
    })

    expect(failed).toContain(
      "The record currently points at an IP address instead of the CNAME."
    )
    expect(failed).toContain("Copy CNAME")
    expect(failed).toContain("Retry issuance")
  })
})

describe("the state badge", () => {
  it("is warm only while somebody outside the company still has to act", () => {
    expect(badge({ state: "PENDING" })).toEqual({
      text: "WAITING ON THEIR IT",
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
  })

  it("turns to the accent once the record resolves to us", () => {
    expect(badge({ state: "POINTED" })).toEqual({
      text: "POINTED · SECURING",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
    expect(badge({ state: "SECURING" })).toEqual({
      text: "POINTED · SECURING",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("stays on the accent when the hostname is serving", () => {
    expect(badge({ state: "LIVE" })).toEqual({
      text: "LIVE",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("is negative only when issuance failed", () => {
    expect(badge({ state: "FAILED" })).toEqual({
      text: "ISSUANCE FAILED",
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
  })
})

describe("the card's apostrophes", () => {
  it("stay straight in every state", () => {
    for (const state of [
      "PENDING",
      "POINTED",
      "SECURING",
      "LIVE",
      "FAILED",
    ] as const) {
      expect(markup({ state })).not.toContain("’")
    }
  })
})

/**
 * D5 (README:846-849) gives every institution an address the moment it is
 * registered, and the card draws BOTH (MI:2799-2803). The sentence beside it
 * is the whole of what an operator needs to answer "which address does this
 * link use?" — so it is pinned word for word, in every state: the two rules
 * it states do not depend on whether the custom domain has come up.
 */
describe("the instant address", () => {
  it("names the tenant's address and the two rules that govern it", () => {
    expect(reads()).toContain("mak.qhub.qverselearning.org")
    expect(reads()).toContain(
      "instant address — live from provisioning; webhooks stay here permanently; emailed links switch to the custom domain once it is LIVE"
    )
  })

  it("maps an underscore slug to the host it actually answers on", () => {
    expect(reads({}, "fed_poly")).toContain("fed-poly.qhub.qverselearning.org")
    expect(reads({}, "fed_poly")).not.toContain("fed_poly.qhub")
  })

  it("is drawn in every state, beside the custom domain", () => {
    for (const state of [
      "PENDING",
      "POINTED",
      "SECURING",
      "LIVE",
      "FAILED",
    ] as const) {
      expect(reads({ state })).toContain("mak.qhub.qverselearning.org")
      expect(reads({ state })).toContain("instant address — live from")
    }
  })

  it("is quieter than the custom domain, which is the one being waited on", () => {
    expect(markup()).toContain(
      '<div class="qhub-mono" style="font-size:12px;color:var(--txt2)">mak.qhub.qverselearning.org</div>'
    )
  })
})

/**
 * D12 (README 878-880, 899-901; MI:2805-2817) makes the staff email-domain
 * rule a SETTING on this card rather than a constant somewhere in the build:
 * the portal compares every staff invitation against it, and the console can
 * correct it.
 *
 * These pin the drawn row word for word — the label, the caption's two
 * promises, and the three controls — plus the three things that decide whether
 * the row tells the truth: that it draws the rule the SERVER stored rather
 * than the keystrokes, that an unanswered or unset rule reads "—" rather than
 * posing as a rule (D-26), and that the write goes to the D12 route.
 */
describe("the staff email-domain rule", () => {
  it("draws the row, the rule in force and the way in", () => {
    const html = reads()

    expect(html).toContain("Staff email domain rule")
    expect(html).toContain("mak.ac.ug")
    expect(html).toContain("Edit")
  })

  it("sits in the pill the canvas draws, with nothing added (MI:2805)", () => {
    // Byte for byte against the drawn style attribute. The row is a fixed
    // baseline — label, rule, Edit at margin-left:auto — and a wrap added to
    // it drops the Edit control onto a second line in a narrow drawer.
    expect(markup()).toContain(
      '<div style="display:flex;align-items:center;gap:10px;background:var(--panel);border-radius:10px;padding:9px 12px;margin-top:10px"><div style="font-size:11.5px;color:var(--txt3)">Staff email domain rule</div>'
    )
  })

  it("states both promises of the caption, word for word", () => {
    expect(reads()).toContain(
      "Invitations to staff must be on this domain — the portal reads this setting; it is never hard-coded. Changing it never breaks existing accounts."
    )
  })

  it("is drawn in every state of the hostname beside it", () => {
    for (const state of [
      "PENDING",
      "POINTED",
      "SECURING",
      "LIVE",
      "FAILED",
    ] as const) {
      expect(reads({ state })).toContain("Staff email domain rule")
      expect(reads({ state })).toContain("Changing it never breaks existing")
    }
  })

  it("reads — rather than posing as a rule when none is set (D-26)", () => {
    ruleAnswer = { staffEmailDomain: null }

    expect(markup()).toContain(
      '<div class="qhub-mono" style="font-size:11.5px;color:var(--txt)">—</div>'
    )
  })

  /*
   * "—" is reserved for ONE state, and it is not "we do not know".
   *
   * D-26 gives the em dash to an institution the server answered for with no
   * rule set — which switches the domain check off entirely, so staff
   * invitations are open to any address. A read that has not answered, or
   * that failed, or that was refused, must not make that claim.
   */
  const UNSET =
    '<div class="qhub-mono" style="font-size:11.5px;color:var(--txt)">—</div>'

  it("says the read has not answered rather than claiming no rule is set", () => {
    ruleAnswer = undefined

    const html = markup()

    expect(html).toContain(
      '<div style="font-size:11.5px;color:var(--txt3)">Loading…</div>'
    )
    expect(html).not.toContain(UNSET)
  })

  it("says a failed read could not be read rather than claiming no rule is set", () => {
    ruleAnswer = undefined
    readError = { status: 500, data: { message: "boom" } }

    const html = markup()

    expect(html).toContain(
      '<div style="font-size:11.5px;color:var(--neg)">Could not be read</div>'
    )
    expect(html).not.toContain(UNSET)
  })

  it("routes a read refused for want of a permission into the banner, not into —", () => {
    ruleAnswer = undefined
    readError = refusedRead

    const html = reads()

    expect(html).toContain("Missing permission:")
    // The RULING's permission, not the one the refusal carried
    // (README:1541-1542) — the sentence is a drawn state with one name in it.
    expect(html).toContain(RULED_PERMISSION)
    expect(html).not.toContain("institutions.read")
    expect(html).not.toContain(UNSET)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("opens closed: Save and Cancel belong to the edit state", () => {
    const html = reads()

    expect(html).not.toContain(">Save<")
    expect(html).not.toContain(">Cancel<")
  })

  it("stays off the no-custom-domain card, which draws the host and nothing else", () => {
    const html = noDomain()

    expect(html).not.toContain("Staff email domain rule")
    // And never reached react-query at all — the row is mounted below the
    // card's early return, so a tab rendering this case needs no provider.
    expect(mutationOptions).toBeNull()
    expect(queryOptions).toBeNull()
  })

  it("reads the rule off the institution's own record, under the platform prefix", async () => {
    markup()

    expect(queryOptions?.queryKey).toEqual(staffEmailDomainKey(7))
    expect(queryOptions?.enabled).toBe(true)

    await queryOptions?.queryFn()

    expect(apiClient.get).toHaveBeenCalledWith("/platform/tenants/7", {
      access_token: true,
    })
  })

  it("writes to the D12 route, and leaves the tidying to the API", async () => {
    await mounted().mutationFn(" UNILAG.EDU.NG ")

    expect(apiClient.patch).toHaveBeenCalledWith(
      "/platform/tenants/7/staff-email-domain",
      { domain: " UNILAG.EDU.NG " },
      { access_token: true }
    )
  })

  it("draws the rule the server stored, not the one that was typed", () => {
    const write = mounted()

    write.onSuccess({ staffEmailDomain: "unilag.edu.ng" })

    expect(cached).toEqual([
      {
        key: staffEmailDomainKey(7),
        data: { staffEmailDomain: "unilag.edu.ng" },
      },
    ])
  })

  it("says nothing to the saver on success — the bell is not theirs", () => {
    mounted().onSuccess({ staffEmailDomain: "unilag.edu.ng" })

    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  /*
   * The words of this state are the RULING's, not the API's (README:1539-1540)
   * — which corrects D-26, where the API's sentence was echoed straight
   * through. The API goes on answering "must contain a dot" to its own tests
   * and its other callers; the two are joined at the card.
   */
  it("answers a rule that is not a domain in the ruling's words", () => {
    expect(domainRefusal(notADomain)).toEqual({ words: RULED_INVALID })

    mounted().onError(notADomain)

    /* One argument — B144 §A1 deleted the headline this sat under. */
    expect(toast.error).toHaveBeenCalledWith(RULED_INVALID)
  })

  it("never puts the API's own sentence in front of an operator", () => {
    expect(domainRefusal(notADomain)).not.toEqual({
      words: "must contain a dot",
    })

    mounted().onError(notADomain)

    /*
     * ASSERTED AGAINST THE API'S SENTENCE ITSELF, not against the shape it
     * used to arrive in. Pinning the deleted headline here would have made
     * this pass the moment §A1 changed the shape, while the API's words were
     * free to reach an operator through the new one.
     */
    expect(toast.error).not.toHaveBeenCalledWith("must contain a dot")
  })

  /*
   * A map, not a blanket.
   *
   * The other refusal this route can raise is an operator-configuration error
   * — a well-formed domain too long for the column — which is not a drawn
   * state and says what to do about itself. Answering THAT in the
   * invalid-domain words would tell an operator their domain is not a domain
   * when it is, and hide the only sentence that explains the refusal.
   */
  it("leaves a configuration refusal in the API's own words", () => {
    const tooLong = {
      status: 422,
      data: { message: "A staff email domain is at most 190 characters." },
    }

    expect(domainRefusal(tooLong)).toEqual({
      words: "A staff email domain is at most 190 characters.",
    })

    mounted().onError(tooLong)

    expect(toast.error).toHaveBeenCalledWith(
      "A staff email domain is at most 190 characters."
    )
  })

  /*
   * The write surface, rendered.
   *
   * Everything below goes through the row's seams, because the editor is two
   * clicks away in a file with no DOM: without these the input, both
   * controls, the in-flight treatment and the banner are unreachable from
   * any assertion, and could be deleted or reworded with this suite green.
   */
  it("opens the editor the canvas draws (MI:2812-2814)", () => {
    const html = row({ initialEditing: true })

    // No `outline:none` at the end of that style any more: the ruled ring —
    // "2px accent outline, 2px offset" (bundle 65 ruling #8,
    // README:1418-1419) — is a stylesheet rule, and an inline outline beat
    // it outright. Asserted here, on the serialised attribute, because this
    // is the one place the editor's field is rendered at all.
    expect(html).toContain(
      '<input placeholder="no rule — any address accepted" aria-label="Staff email domain rule" class="qhub-mono" style="flex:1;background:var(--surface-solid);border:1px solid var(--line-strong);border-radius:8px;padding:6px 10px;font-size:11.5px;color:var(--txt)" value="mak.ac.ug"/>'
    )
    expect(html).toContain(
      '<button type="button" style="font-size:11px;font-weight:500;color:#fff;background:var(--accent);border:none;border-radius:7px;padding:5px 11px;cursor:pointer;opacity:1;font-family:inherit">Save</button>'
    )
    expect(html).toContain(
      '<button type="button" style="font-size:11px;color:var(--txt4);background:transparent;border:none;padding:0;cursor:pointer;font-family:inherit">Cancel</button>'
    )
    // The editor replaces the read state rather than sitting beside it.
    expect(html).not.toContain(">Edit</button>")
  })

  it("opens the editor on the rule in force, not on a blank field", () => {
    ruleAnswer = { staffEmailDomain: "unilag.edu.ng" }

    expect(row({ initialEditing: true })).toContain('value="unilag.edu.ng"')
  })

  it("refuses a second press while the first save is in flight", () => {
    savePending = true

    const html = row({ initialEditing: true })

    expect(html).toContain(
      '<button type="button" disabled="" style="font-size:11px;font-weight:500;color:#fff;background:var(--accent);border:none;border-radius:7px;padding:5px 11px;cursor:default;opacity:0.6;font-family:inherit">Save</button>'
    )
    // Cancel is never held: a save in flight is the moment an operator is
    // most likely to want out of the editor.
    expect(html).toContain(">Cancel</button>")
  })

  it("draws the refusal as the shipped banner, naming the permission to ask for", () => {
    const html = row({ initialRefused: "institutions.update" })

    expect(html).toContain("Missing permission: ")
    expect(html).toContain(
      '<span class="qhub-mono" style="font-size:12px;font-weight:500;color:var(--neg)">institutions.manage</span>'
    )
    // Not the one the refusal carried: the sentence is the ruling's
    // (README:1541-1542), and a banner that read back whichever grant the API
    // happened to check would be a different sentence per route on one card.
    expect(html).not.toContain("institutions.update")
    expect(html).toContain(
      "That action needs a permission this account does not hold — tick that box on a role this account has."
    )
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("opens with no banner, and mounts one only for a refusal", () => {
    expect(row()).not.toContain("Missing permission:")
  })

  it("refreshes the other cached copy of the same tenant record", () => {
    mounted().onSuccess({ staffEmailDomain: "unilag.edu.ng" })

    // The drawer reads /platform/tenants/{id} into ["institutions","detail",id]
    // as well, and its blanket ["platform"] invalidation shares no root with
    // that key — so without this the drawer holds the pre-save rule.
    expect(invalidated).toEqual([institutionKeys.detail(7)])
  })

  it("names the permission a refused save needed, and raises no toast for it", () => {
    // The refusal still carries what the API checked — that is what marks the
    // row refused, and therefore read-only. What the BANNER reads is the
    // ruling's name, which is asserted where the banner is rendered.
    expect(domainRefusal(refusedSave)).toEqual({
      permission: "institutions.update",
    })

    mounted().onError(refusedSave)

    expect(toast.error).not.toHaveBeenCalled()
  })
})

/**
 * The rule editor's four sub-states, in the ruling's words
 * (README:1539-1543, bundle 67 ruling 38).
 *
 * All four correct what D-26 shipped, which is ordinary scope: the invalid
 * words were the API's, the unset state had no caption and the field no
 * placeholder, the missing-permission banner named whichever grant the API
 * checked over an editor that was never put read-only, and an institution
 * with no custom domain got no card at all.
 */
describe("the ruled sub-states of the rule editor", () => {
  it("holds the four ruled strings by code point", () => {
    expect(RULE_COPY.invalid).toBe(RULED_INVALID)
    expect(RULE_COPY.unset).toBe(RULED_UNSET)
    expect(RULE_COPY.permission).toBe(RULED_PERMISSION)
    expect(RULE_COPY.noCustomDomain).toBe(RULED_NOT_STARTED)

    // The two characters the lift is judged on, named rather than trusted:
    // a straight apostrophe (U+0027, never U+2019) and an em dash (U+2014,
    // never a hyphen).
    expect(RULE_COPY.invalid.codePointAt(10)).toBe(0x27)
    expect(RULE_COPY.invalid).not.toContain("’")
    expect(RULE_COPY.unset.codePointAt(8)).toBe(0x2014)
    expect(RULE_COPY.unset).not.toContain(" - ")
  })

  it("answers a rule that is not a domain in the ruled words", () => {
    expect(domainRefusal(notADomain)).toEqual({ words: RULED_INVALID })
  })

  it("puts the ruled placeholder in the field, for the rule that is not set", () => {
    ruleAnswer = { staffEmailDomain: null }

    expect(row({ initialEditing: true })).toContain(
      `placeholder="${RULED_UNSET}"`
    )
    // Empty, so the placeholder is what an operator actually reads: the
    // editor opens on the rule in force, and there is none.
    expect(row({ initialEditing: true })).toContain('value=""')
  })

  it("captions an unset rule in warn, in the ruled words", () => {
    ruleAnswer = { staffEmailDomain: null }

    expect(markup()).toContain(
      `<div style="font-size:11px;color:var(--warn);margin-top:6px">${RULED_UNSET}</div>`
    )
  })

  it("keeps that caption off a rule that IS set", () => {
    ruleAnswer = { staffEmailDomain: "mak.ac.ug" }

    expect(markup()).not.toContain(RULED_UNSET)
  })

  it("keeps it off a read that has not answered, and off one that failed", () => {
    ruleAnswer = undefined

    expect(markup()).not.toContain(RULED_UNSET)

    readError = { status: 500, data: { message: "boom" } }

    expect(markup()).not.toContain(RULED_UNSET)
  })

  it("puts the editor read-only under the ruled banner when the read is refused", () => {
    ruleAnswer = undefined
    readError = refusedRead

    const html = reads()

    expect(html).toContain("Missing permission: ")
    expect(html).toContain(RULED_BANNER_ID)
    // Read-only, not hidden: the row keeps reading and the one control that
    // writes is not drawn for an account that cannot use it.
    expect(html).not.toContain(">Edit</button>")
    expect(html).toContain("Could not be read")
  })

  it("puts it read-only under the same banner when a SAVE is refused", () => {
    const html = row({ initialRefused: "institutions.update" })

    expect(html).toContain("Missing permission: ")
    expect(html).toContain(RULED_BANNER_ID)
    expect(html).not.toContain(">Edit</button>")
    // And the rule in force is still on screen — read-only reads.
    expect(html).toContain("mak.ac.ug")
  })

  it("closes an open editor a save was refused from", () => {
    const html = row({
      initialEditing: true,
      initialRefused: "institutions.update",
    })

    expect(html).not.toContain(">Save</button>")
    expect(html).not.toContain("<input")
    expect(html).toContain("Missing permission: ")
    expect(html).toContain(RULED_BANNER_ID)
  })

  it("draws the sandbox host and the ruled caption when no custom domain has been started", () => {
    const html = noDomain()

    expect(html).toContain("mak.qhub.qverselearning.org")
    expect(html).toContain(RULED_NOT_STARTED)
    // The custom-domain card's own copy belongs to a hostname that does not
    // exist yet, and a state badge here would be words nobody drew.
    expect(html).not.toContain("the school")
    expect(html).not.toContain("WAITING ON THEIR IT")
  })

  it("maps the slug the way the address actually resolves", () => {
    expect(noDomain("fed_poly")).toContain("fed-poly.qhub.qverselearning.org")
    expect(noDomain("fed_poly")).not.toContain("fed_poly.qhub")
  })

  it("keeps the ruled caption when a slug maps to no address at all", () => {
    const html = noDomain("__")

    expect(html).toContain(RULED_NOT_STARTED)
    expect(html).not.toContain("qhub.qverselearning.org")
  })

  it("draws no card at all while the infrastructure read is in flight", () => {
    const html = unanswered({ loading: true })

    // Neither half of the ruled card: not the caption, which would claim the
    // institution has not started, and not the sandbox host, which would name
    // the address it answers on today as though that were the whole story.
    expect(html).not.toContain(RULED_NOT_STARTED)
    expect(html).not.toContain("qhub.qverselearning.org")
    expect(html).toBe("")
  })

  it("keeps the ruled caption off a LIVE hostname whose read has not answered", () => {
    // The case the caption gets wrong most expensively: an institution already
    // serving on its own hostname, drawn for the length of a request as one
    // that never started.
    const html = unanswered({
      domain: domain({ state: "LIVE", host: "lms.mak.ac.ug" }),
      loading: true,
    })

    expect(html).not.toContain(RULED_NOT_STARTED)
    expect(html).toBe("")
  })

  it("draws no card after a read that failed, rather than claiming not started", () => {
    // A failed read is permanent, not a window: `loading` goes false and the
    // tab still knows nothing. `undefined` alone has to be enough.
    const html = unanswered({ loading: false })

    expect(html).not.toContain(RULED_NOT_STARTED)
    expect(html).toBe("")
  })

  it("still draws the ruled card on the answer itself", () => {
    // The contrast that makes the two above safe: withholding on "not known"
    // must not withhold on "known to be none".
    expect(noDomain()).toContain(RULED_NOT_STARTED)
  })
})
