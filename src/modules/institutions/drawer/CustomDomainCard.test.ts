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

  it("renders nothing at all when no hostname has been recorded", () => {
    expect(
      renderToStaticMarkup(
        createElement(CustomDomainCard, {
          domain: null,
          slug: "mak",
          tenantId: 7,
          onRetry: () => {},
          retrying: false,
        })
      )
    ).toBe("")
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
    readError = {
      status: 403,
      data: {
        message: "This action requires the institutions.read permission.",
        error: { code: "MISSING_PERMISSION", permission: "institutions.read" },
      },
    }

    const html = reads()

    expect(html).toContain("Missing permission:")
    expect(html).toContain("institutions.read")
    expect(html).not.toContain(UNSET)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("opens closed: Save and Cancel belong to the edit state", () => {
    const html = reads()

    expect(html).not.toContain(">Save<")
    expect(html).not.toContain(">Cancel<")
  })

  it("is hidden with the card when the school has no hostname of its own", () => {
    const html = renderToStaticMarkup(
      createElement(CustomDomainCard, {
        domain: null,
        slug: "mak",
        tenantId: 7,
        onRetry: () => {},
        retrying: false,
      })
    )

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

  it("answers a rule that is not a domain in the API's own words (D-26)", () => {
    const refusal = {
      status: 422,
      data: { message: "must contain a dot" },
    }

    expect(domainRefusal(refusal)).toEqual({ words: "must contain a dot" })

    mounted().onError(refusal)

    expect(toast.error).toHaveBeenCalledWith("That operation did not run", {
      description: "must contain a dot",
    })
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

    expect(html).toContain(
      '<input aria-label="Staff email domain rule" class="qhub-mono" style="flex:1;background:var(--surface-solid);border:1px solid var(--line-strong);border-radius:8px;padding:6px 10px;font-size:11.5px;color:var(--txt);outline:none" value="mak.ac.ug"/>'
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
      '<span class="qhub-mono" style="font-size:12px;font-weight:500;color:var(--neg)">institutions.update</span>'
    )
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
    const refusal = {
      status: 403,
      data: {
        message: "This action requires the institutions.update permission.",
        error: {
          code: "MISSING_PERMISSION",
          permission: "institutions.update",
        },
      },
    }

    expect(domainRefusal(refusal)).toEqual({
      permission: "institutions.update",
    })

    mounted().onError(refusal)

    expect(toast.error).not.toHaveBeenCalled()
  })
})
