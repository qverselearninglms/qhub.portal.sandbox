import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  get,
  post,
  patch,
  put,
  delete: del,
} = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post, patch, put, delete: del },
}))

import {
  registrationFormKeys,
  registrationFormService,
} from "@/modules/registration-form/services/registration-form.service"
import { REGISTRY_HOST } from "@/modules/registration-form/host"

const AUTH = { access_token: true }

/**
 * A DRAFT READ AS THE API ACTUALLY ANSWERS IT, not a convenient stand-in.
 *
 * The first version of these tests passed `{ draft: {}, palette: [], … }`
 * with a FLAT checklist array, and the module's types agreed with it — so
 * three type defects shipped together and tsc had nothing to object to: a
 * flat `checklist` the API never sends, a `severity` key that does not exist,
 * a `label` on the locked fields that is never served, and three missing
 * palette booleans. A fixture that is not a payload the server produces
 * cannot catch any of that.
 */
const aDraftRead = () => ({
  draft: {
    slug: "kasu",
    school: "Kaduna State University",
    short: "KASU",
    brand: {
      color: "#1D5FBF",
      logo: null,
      title: "KASU — 2026/2027 registration",
      welcome: "Complete every step to register for the session.",
      helpEmail: "registry@kasu.edu.ng",
    },
    settings: {
      session: "2026/2027",
      opensOn: "2026-10-01",
      closesOn: null,
      lateUntil: null,
      matricPattern: "YYYY/NNNNN",
      matricExample: "2026/41207",
      admissionCheck: true,
      oneSubmissionPerMatric: true,
      indigeneState: "Kaduna",
      afterSubmitMessage: "Thank you.",
    },
    steps: [
      {
        id: 1,
        position: 1,
        title: "About you",
        description: null,
        editable: true,
        fields: [],
      },
      {
        /* The appended review step: not a row, never editable. */
        id: "review" as const,
        position: 2,
        title: "Review & submit",
        description: null,
        editable: false,
        fields: [],
      },
    ],
    consent: null,
    footer: { notice: "Powered by Qverse Technologies" },
  },
  palette: [
    {
      type: "text",
      addable: true,
      takesOptions: false,
      takesPlaceholder: true,
      takesLengthBounds: true,
      takesNumberBounds: false,
      takesFileRules: false,
      takesRequired: true,
      takesCondition: true,
      canBeConditionSource: false,
    },
  ],
  lockedFields: [
    {
      key: "jamb",
      badge: null,
      reason: null,
      usedForFees: false,
      optionsPinned: false,
    },
  ],
  checklist: {
    blocks: [
      { code: "LOCKED_FIELD_MISSING", context: { lockedField: "jamb" } },
    ],
    warns: [],
    informs: [],
    canPublish: false,
  },
})

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  patch.mockReset()
  put.mockReset()
  del.mockReset()
})

/**
 * WHAT A WRITE ANSWERS — the narrow envelope, and nothing else.
 *
 * `{ draft, checklist }` with NO palette and NO locked fields: neither can
 * change as a result of a write, so the server does not resend them.
 */
const aWriteRead = () => ({
  draft: aDraftRead().draft,
  checklist: { blocks: [], warns: [], informs: [], canPublish: true },
})

/**
 * S9A.1's three reads.
 *
 * THE PATHS CARRY NO TENANT, which is the fact worth pinning: these are
 * tenant-host routes, so the host the portal is on decides whose form this
 * is. A `/platform/tenants/{id}/…` path would reach a route that does not
 * exist, and `ResolveTenant` unbinds the tenant connection on the platform
 * host anyway.
 */
describe("the draft read", () => {
  it("asks the tenant-host route, with the bearer", async () => {
    get.mockResolvedValue({ data: aDraftRead() })

    await registrationFormService.draft()

    expect(get).toHaveBeenCalledWith("/registration-forms/draft", AUTH)
  })

  it("never asks a platform path", async () => {
    get.mockResolvedValue({ data: aDraftRead() })

    await registrationFormService.draft()

    expect(get.mock.calls[0]?.[0]).not.toContain("/platform")
    expect(get.mock.calls[0]?.[0]).not.toContain("tenants")
  })

  it("unwraps the envelope and keeps all four parts", async () => {
    const payload = aDraftRead()

    get.mockResolvedValue({ data: payload })

    await expect(registrationFormService.draft()).resolves.toEqual(payload)
  })

  /**
   * THE CHECKLIST IS AN OBJECT OF THREE LISTS AND A VERDICT, not a flat
   * array — severity is expressed by WHICH LIST an entry is in, and an entry
   * carries `{ code, context }` with no severity key of its own.
   */
  it("carries the checklist as three lists and a verdict", async () => {
    get.mockResolvedValue({ data: aDraftRead() })

    const answer = await registrationFormService.draft()

    expect(Object.keys(answer.checklist).sort()).toEqual([
      "blocks",
      "canPublish",
      "informs",
      "warns",
    ])
    expect(answer.checklist.canPublish).toBe(false)
    expect(answer.checklist.blocks[0]).toEqual({
      code: "LOCKED_FIELD_MISSING",
      context: { lockedField: "jamb" },
    })
    expect(answer.checklist.blocks[0]).not.toHaveProperty("severity")
  })

  /**
   * NINE CAPABILITY FLAGS. The three the first type dropped —
   * `takesRequired`, `takesCondition`, `canBeConditionSource` — are what the
   * inspector gates its Required switch and its conditional control on.
   */
  it("carries all nine palette capability flags", async () => {
    get.mockResolvedValue({ data: aDraftRead() })

    const answer = await registrationFormService.draft()

    expect(Object.keys(answer.palette[0] ?? {}).sort()).toEqual([
      "addable",
      "canBeConditionSource",
      "takesCondition",
      "takesFileRules",
      "takesLengthBounds",
      "takesNumberBounds",
      "takesOptions",
      "takesPlaceholder",
      "takesRequired",
      "type",
    ])
  })

  /**
   * AND NO LABELS, by the controller's explicit decision: "the labels are
   * drawn copy and belong in the builder". A client waiting for one would
   * draw an empty palette.
   */
  it("carries no label on a palette row or a locked field", async () => {
    get.mockResolvedValue({ data: aDraftRead() })

    const answer = await registrationFormService.draft()

    expect(answer.palette[0]).not.toHaveProperty("label")
    expect(answer.lockedFields[0]).not.toHaveProperty("label")
    expect(Object.keys(answer.lockedFields[0] ?? {}).sort()).toEqual([
      "badge",
      "key",
      "optionsPinned",
      "reason",
      "usedForFees",
    ])
  })

  /**
   * THE REVIEW STEP ARRIVES WITH THE STEPS, with the literal id "review" and
   * `editable: false`. It is appended by the serializer and is not a row, so
   * a client that assumed numeric ids throughout would break on it.
   */
  it("carries the appended review step, with a non-numeric id", async () => {
    get.mockResolvedValue({ data: aDraftRead() })

    const answer = await registrationFormService.draft()
    const last = answer.draft.steps.at(-1)

    expect(last?.id).toBe("review")
    expect(last?.editable).toBe(false)
    expect(last?.title).toBe("Review & submit")
  })
})

describe("the versions read", () => {
  it("asks the versions route", async () => {
    get.mockResolvedValue({ data: [], meta: { publicUrl: "x" } })

    await registrationFormService.versions()

    expect(get).toHaveBeenCalledWith("/registration-forms/versions", AUTH)
  })

  /**
   * THE LIVE VERSION IS THE FLAGGED ROW'S. The endpoint orders by version
   * descending and decides `live` the same way, so the first row IS the live
   * one and the old derivation was right — but reading the flag means a
   * change of ordering cannot silently relabel the header.
   *
   * THE KEY IS `live`, NOT `isLive`. The first version of this service typed
   * it as `isLive`, which the controller has never emitted; unused, so it
   * broke nothing, and it would have read `undefined` the moment anything
   * drew the badge from it.
   */
  it("reads the live version off the flagged row, not the first one", async () => {
    get.mockResolvedValue({
      data: [
        { version: 5, live: false },
        { version: 4, live: true },
      ],
      meta: { publicUrl: "https://kasu.qhub.qverselearning.org/register" },
    })

    /* An ordering the server does not currently produce, which is the point:
       the flag decides, so this answers 4 and not 5. */
    await expect(registrationFormService.versions()).resolves.toMatchObject({
      liveVersion: 4,
    })
  })

  it("falls back to the first row when no row is flagged", async () => {
    get.mockResolvedValue({
      data: [{ version: 5 }, { version: 4 }],
      meta: { publicUrl: "x" },
    })

    await expect(registrationFormService.versions()).resolves.toMatchObject({
      liveVersion: 5,
    })
  })

  /** Nothing published is zero, not undefined — the chip keys on a number. */
  it("answers zero when nothing has been published", async () => {
    get.mockResolvedValue({ data: [], meta: { publicUrl: "" } })

    await expect(registrationFormService.versions()).resolves.toMatchObject({
      liveVersion: 0,
    })
  })

  /**
   * THE ROWS ARE MAPPED NOW, and they were deliberately not before: this
   * read's own note said the list "belongs to S9A.9's tab", and S9A.9 is the
   * slice that draws it. `meta.total` and `meta.limit` stay out — the tab
   * renders the capped list the endpoint chose to send and does not paginate.
   */
  it("carries the rows through, and nothing from meta but the address", async () => {
    get.mockResolvedValue({
      data: [{ version: 2, live: true, publishedAt: "2026-10-01" }],
      meta: { publicUrl: "https://a.test/register", total: 9, limit: 5 },
    })

    const answer = await registrationFormService.versions()

    expect(Object.keys(answer).sort()).toEqual([
      "liveVersion",
      "publicUrl",
      "rows",
    ])
    expect(answer.rows).toHaveLength(1)
    expect(answer.rows[0]?.version).toBe(2)
  })

  it("answers an empty list rather than undefined with no versions", async () => {
    /* The tab maps over this, so undefined would throw where "Not published
       yet." belongs. */
    get.mockResolvedValue({ data: undefined, meta: { publicUrl: "x" } })

    await expect(registrationFormService.versions()).resolves.toMatchObject({
      rows: [],
      liveVersion: 0,
    })
  })

  /** The publish verb takes no body — the server cuts the next version. */
  it("publishes with an empty body", async () => {
    post.mockResolvedValue({ data: { version: 3, live: true } })

    await expect(
      registrationFormService.publishVersion()
    ).resolves.toMatchObject({
      version: 3,
    })

    expect(post).toHaveBeenCalledWith("/registration-forms/versions", {}, AUTH)
  })

  /**
   * THE ADDRESS IS THE SERVER'S, WHOLE. It is built from
   * `Tenant::hostLabel()`, so a client that composed it from a slug would be
   * wrong for every institution whose slug needs normalising.
   */
  it("passes the server's address through untouched", async () => {
    get.mockResolvedValue({
      data: [{ version: 1 }],
      meta: { publicUrl: "https://fed-poly.qhub.qverselearning.org/register" },
    })

    await expect(registrationFormService.versions()).resolves.toMatchObject({
      publicUrl: "https://fed-poly.qhub.qverselearning.org/register",
    })
  })
})

describe("the admission-list count", () => {
  it("asks the admission-list route and keeps only the total", async () => {
    get.mockResolvedValue({
      data: [{ matric: "A" }, { matric: "B" }],
      meta: { total: 92, registered: 7, limit: 50 },
    })

    await expect(registrationFormService.admissionListCount()).resolves.toBe(92)
    expect(get).toHaveBeenCalledWith("/registration-forms/admission-list", AUTH)
  })

  /**
   * `meta.total` AND NOT THE ROW COUNT. The endpoint caps the roll it
   * returns, so counting `data` would under-report every school with more
   * students than the cap — which is every real one.
   */
  it("counts the table and not the page", async () => {
    get.mockResolvedValue({
      data: [{ matric: "A" }, { matric: "B" }],
      meta: { total: 1840, limit: 50 },
    })

    await expect(registrationFormService.admissionListCount()).resolves.toBe(
      1840
    )
  })

  it("answers zero when the meta is missing a total", async () => {
    get.mockResolvedValue({ data: [], meta: {} })

    await expect(registrationFormService.admissionListCount()).resolves.toBe(0)
  })
})

describe("the cache keys", () => {
  it("share one root so the module can be invalidated whole", () => {
    expect(registrationFormKeys.draft(REGISTRY_HOST)[0]).toBe(
      "registration-form"
    )
    expect(registrationFormKeys.versions(REGISTRY_HOST)[0]).toBe(
      "registration-form"
    )
    expect(registrationFormKeys.admissionListCount(REGISTRY_HOST)[0]).toBe(
      "registration-form"
    )
  })

  it("keeps the three reads apart", () => {
    const keys = [
      registrationFormKeys.draft(REGISTRY_HOST),
      registrationFormKeys.versions(REGISTRY_HOST),
      registrationFormKeys.admissionListCount(REGISTRY_HOST),
    ].map((k) => JSON.stringify(k))

    expect(new Set(keys).size).toBe(3)
  })

  /**
   * NO TENANT IN THE KEY. The request cannot vary by tenant — the host
   * decides — so a tenant id here would be a second source of truth for
   * something that has only one.
   */
  it("carries no tenant id", () => {
    expect(
      JSON.stringify(registrationFormKeys.draft(REGISTRY_HOST))
    ).not.toMatch(/\d/)
  })
})

describe("the step verbs", () => {
  /**
   * A TITLE THE SERVICE COULD NOT HAVE GUESSED. "New step" is what the strip's
   * add control sends, so asserting it here cannot tell a passed-through title
   * from a hardcoded one — a mutation replacing `title` with the literal
   * "New step" survived exactly that. The default belongs at the call site.
   */
  it("adds a step with the title the caller chose", async () => {
    post.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.addStep("Documents")

    expect(post).toHaveBeenCalledWith(
      "/registration-forms/draft/steps",
      { title: "Documents" },
      AUTH
    )
  })

  /**
   * BOTH PATCH KEYS ARE `sometimes`, so an absent key leaves the column alone
   * while an explicit null clears it. A one-field edit must send ONE key —
   * sending both to change a title would wipe the description.
   */
  it("patches only the key it was given", async () => {
    patch.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.updateStep(4, { title: "About you" })

    expect(patch).toHaveBeenCalledWith(
      "/registration-forms/draft/steps/4",
      { title: "About you" },
      AUTH
    )
    expect(patch.mock.calls[0]?.[1]).not.toHaveProperty("description")
  })

  it("passes an explicit null through, which is how a description is cleared", async () => {
    patch.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.updateStep(4, { description: null })

    expect(patch.mock.calls[0]?.[1]).toEqual({ description: null })
  })

  /**
   * THE WHOLE ORDER UNDER ONE KEY. `stepIds` is validated size-exact against
   * the stored step count, so a partial list is a 422 — the server will not
   * take "move step 4 up" and work out the rest.
   */
  it("sends the complete order as stepIds", async () => {
    put.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.reorderSteps([3, 1, 2])

    expect(put).toHaveBeenCalledWith(
      "/registration-forms/draft/steps/order",
      { stepIds: [3, 1, 2] },
      AUTH
    )
  })

  it("removes a step with no body at all", async () => {
    del.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.removeStep(7)

    expect(del).toHaveBeenCalledWith("/registration-forms/draft/steps/7", AUTH)
    expect(del.mock.calls[0]).toHaveLength(2)
  })

  /**
   * EVERY VERB UNWRAPS THE NARROW ENVELOPE and carries no palette. A caller
   * that set its whole cache from one of these would blank the palette and
   * the locked fields, which is why the merge keeps them.
   */
  it("answers the narrow envelope on every verb", async () => {
    for (const [fn, mock] of [
      [() => registrationFormService.addStep("x"), post],
      [() => registrationFormService.updateStep(1, { title: "x" }), patch],
      [() => registrationFormService.reorderSteps([1]), put],
      [() => registrationFormService.removeStep(1), del],
    ] as const) {
      mock.mockResolvedValue({ data: aWriteRead() })

      const answer = await fn()

      expect(Object.keys(answer).sort()).toEqual(["checklist", "draft"])
      expect(answer).not.toHaveProperty("palette")
      expect(answer).not.toHaveProperty("lockedFields")
    }
  })

  /** All four are tenant-host paths, with no platform prefix and no tenant. */
  it("asks tenant-host paths throughout", async () => {
    post.mockResolvedValue({ data: aWriteRead() })
    patch.mockResolvedValue({ data: aWriteRead() })
    put.mockResolvedValue({ data: aWriteRead() })
    del.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.addStep("x")
    await registrationFormService.updateStep(1, { title: "x" })
    await registrationFormService.reorderSteps([1])
    await registrationFormService.removeStep(1)

    for (const mock of [post, patch, put, del]) {
      const path = mock.mock.calls[0]?.[0] as string

      expect(path.startsWith("/registration-forms/draft/steps")).toBe(true)
      expect(path).not.toContain("/platform")
    }
  })
})

describe("the add-field verb", () => {
  it("posts to the step's fields collection", async () => {
    post.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.addField(4, {
      type: "select",
      label: "New dropdown question",
      required: true,
      options: ["Option 1", "Option 2"],
    })

    expect(post).toHaveBeenCalledWith(
      "/registration-forms/draft/steps/4/fields",
      {
        type: "select",
        label: "New dropdown question",
        required: true,
        options: ["Option 1", "Option 2"],
      },
      AUTH
    )
  })

  /**
   * THE BODY IS PASSED THROUGH UNTOUCHED. The service adds no key of its own:
   * `options` and `placeholder` are the two attributes the server refuses on a
   * type that does not take them, so a default added here would 422 on a date
   * or a text block — which is exactly what the canvas's own field object
   * does.
   */
  it("adds no key of its own to the body", async () => {
    post.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.addField(4, {
      type: "date",
      label: "New date question",
      required: true,
    })

    expect(Object.keys(post.mock.calls[0]?.[1] as object).sort()).toEqual([
      "label",
      "required",
      "type",
    ])
  })

  /**
   * S9A.3's THREE VERBS — the duplicate, the delete and the step move.
   *
   * THESE ARE HERE BECAUSE THE MOUNT CANNOT SEE THEM. The screen's tests
   * mock the hooks module wholesale, so the path, the HTTP verb and the body
   * of every one of these calls were invisible to it: mutations swapping
   * `/duplicate` for `/copy`, `delete` for `post`, and the label for an empty
   * string all survived the whole suite. A wrong verb or path is a 404 in
   * production and nothing anywhere else can catch it.
   */
  it("posts the copy's label to the duplicate path", async () => {
    post.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.duplicateField(11, "Full name (copy)")

    expect(post).toHaveBeenCalledWith(
      "/registration-forms/draft/fields/11/duplicate",
      { label: "Full name (copy)" },
      AUTH
    )
  })

  /**
   * THE LABEL IS THE ONLY KEY, and it must be there: duplicate validates it
   * `['required', …]` where every other write has it `sometimes|nullable`,
   * so an empty body or an empty string is a validation 422 rather than a
   * copy.
   */
  it("sends the label and nothing else", async () => {
    post.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.duplicateField(11, "Hostel (copy)")

    const body = post.mock.calls[0]?.[1] as Record<string, unknown>

    expect(Object.keys(body)).toEqual(["label"])
    expect(body.label).not.toBe("")
  })

  it("deletes a field with no body at all", async () => {
    del.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.removeField(11)

    expect(del).toHaveBeenCalledWith(
      "/registration-forms/draft/fields/11",
      AUTH
    )
    /* Two arguments: the path and the auth. A third would be a body on a
     * route that takes none. */
    expect(del.mock.calls[0]).toHaveLength(2)
    expect(post).not.toHaveBeenCalled()
  })

  /**
   * PUT, AND THE DESTINATION STEP RATHER THAN A POSITION. The server appends
   * the field last in the step it arrives in, so there is nothing else to
   * send.
   */
  it("puts the destination step on the field's step path", async () => {
    put.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.moveFieldToStep(11, 2)

    expect(put).toHaveBeenCalledWith(
      "/registration-forms/draft/fields/11/step",
      { stepId: 2 },
      AUTH
    )
  })

  it("carries the step it was given and not the field", async () => {
    /* 11 and 2 are different numbers on purpose: a body built from the wrong
     * argument is visible only when they differ. */
    put.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.moveFieldToStep(11, 2)

    expect(put.mock.calls[0]?.[1]).toEqual({ stepId: 2 })
  })

  /**
   * THE LOGO UPLOAD — S9A.5, the module's one multipart call.
   */
  it("posts the file as FormData under the key the endpoint validates", async () => {
    post.mockResolvedValue({ data: aWriteRead() })

    const file = new File(["x"], "mark.png", { type: "image/png" })

    await registrationFormService.uploadLogo(file)

    const [path, body, config] = post.mock.calls[0] as [
      string,
      FormData,
      Record<string, unknown>,
    ]

    expect(path).toBe("/registration-forms/draft/branding/logo")
    expect(body).toBeInstanceOf(FormData)
    /* `logo` is the key the `mimes:`/`max:` rules are written against. */
    expect(body.get("logo")).toBe(file)
    /*
     * Accept MATTERS HERE AND NOWHERE ELSE in this service: Laravel answers a
     * failed validation with a 302 to the referrer unless the request asks
     * for JSON, and this is the one route whose refusals a registrar meets.
     */
    expect(config.headers).toEqual({ Accept: "application/json" })
  })

  it("sets no Content-Type, so the multipart boundary is the browser's", async () => {
    post.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.uploadLogo(
      new File(["x"], "mark.png", { type: "image/png" })
    )

    const config = post.mock.calls[0]?.[2] as Record<string, unknown>

    expect(config.headers).not.toHaveProperty("Content-Type")
  })

  /**
   * THE BRANDING WRITE — and the names on it, which are not the canvas's.
   */
  it("patches branding under the keys the API names", async () => {
    patch.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.updateBranding({
      welcome: "It takes ten minutes.",
      helpEmail: "registry@kasu.edu.ng",
    })

    expect(patch).toHaveBeenCalledWith(
      "/registration-forms/draft/branding",
      { welcome: "It takes ten minutes.", helpEmail: "registry@kasu.edu.ng" },
      AUTH
    )

    /* The canvas calls these two `intro` and `contact`. Every branding rule
     * is `sometimes`, so those names would be a 200 with nothing written. */
    const body = patch.mock.calls[0]?.[1] as Record<string, unknown>

    expect(body).not.toHaveProperty("intro")
    expect(body).not.toHaveProperty("contact")
  })

  it("removes the logo with an explicit null, not a route of its own", async () => {
    patch.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.updateBranding({ logo: null })

    expect(patch.mock.calls[0]?.[1]).toEqual({ logo: null })
    expect(del).not.toHaveBeenCalled()
  })

  /**
   * THE SETTINGS WRITE — S9A.6. Its path is declared as `/settings` inside the
   * `draft` prefix group, so a grep for the literal "draft/settings" finds
   * nothing; this asserts the composed path the client actually calls.
   */
  it("patches the settings under the draft prefix", async () => {
    patch.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.updateSettings({ session: "2027/2028" })

    expect(patch).toHaveBeenCalledWith(
      "/registration-forms/draft/settings",
      { session: "2027/2028" },
      AUTH
    )
  })

  it("sends only the key it was given, because every rule is `sometimes`", async () => {
    patch.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.updateSettings({ admissionCheck: false })

    expect(Object.keys(patch.mock.calls[0]?.[1] as object)).toEqual([
      "admissionCheck",
    ])
  })

  it("passes an explicit null through, which is the late window's Clear", async () => {
    /* `lateUntil` is the one settings key that is `nullable`, and that null is
     * what the Clear control sends. */
    patch.mockResolvedValue({ data: aWriteRead() })

    await registrationFormService.updateSettings({ lateUntil: null })

    expect(patch.mock.calls[0]?.[1]).toEqual({ lateUntil: null })
  })

  it("answers the narrow envelope on all three", async () => {
    const answer = aWriteRead()

    post.mockResolvedValue({ data: answer })
    del.mockResolvedValue({ data: answer })
    put.mockResolvedValue({ data: answer })

    for (const call of [
      () => registrationFormService.duplicateField(1, "x"),
      () => registrationFormService.removeField(1),
      () => registrationFormService.moveFieldToStep(1, 2),
    ]) {
      const got = await call()

      expect(Object.keys(got).sort()).toEqual(["checklist", "draft"])
    }
  })
})

/**
 * A2's wire contract, which nothing else in this tree can check.
 *
 * ===================================================================
 * THE CONTROLLER AND THE SERVICE IT DELEGATES TO SPELL TWO PICKS
 * DIFFERENTLY, AND ONLY THE CONTROLLER'S SPELLING IS THE WIRE
 * ===================================================================
 * `RegistrationSubmissionsController::completeEnrolment()` reads `entryMode`
 * and `modeOfStudy` off the request and hands
 * `RegistrationEnrolmentRepair::complete()` an array keyed `entry` and
 * `mode`. Reading the service's signature — which is where the required-ness
 * and the label folding live, so it is the natural place to look — gives the
 * wrong two, and that is exactly how the first draft of this call was
 * written.
 *
 * IT FAILS QUIETLY. `$request->input()` reads an absent key as null,
 * `memberFrom()` reads null as unchosen, and the POST comes back 422 naming
 * the pick as missing — which the panel draws in the same slot, with the same
 * sentence, as a registrar who left the select empty. No log, no type error,
 * no failing test anywhere in the portal: the screen test asserts what
 * reaches the HOOK, and a coordinated rename across panel, hook and service
 * keeps every one of those assertions green.
 *
 * So the bytes are pinned here, at the only layer that sees them.
 */
describe("completing an enrolment", () => {
  it("posts the controller's own key spellings, not the service's", async () => {
    post.mockResolvedValue({ data: { id: 7 } })

    await registrationFormService.completeEnrolment(7, {
      programId: 11,
      levelId: 2,
      entryMode: "Direct entry",
      modeOfStudy: "Part-time",
    })

    expect(post).toHaveBeenCalledWith(
      "/registration-forms/submissions/7/enrolment",
      {
        programId: 11,
        levelId: 2,
        entryMode: "Direct entry",
        modeOfStudy: "Part-time",
      },
      AUTH
    )

    const body = post.mock.calls[0]?.[1] as Record<string, unknown>

    // Named individually too: `toHaveBeenCalledWith` on an object the test
    // also constructed would pass if BOTH sides were renamed together, which
    // is the one way this mistake actually happens.
    expect(Object.keys(body).sort()).toEqual([
      "entryMode",
      "levelId",
      "modeOfStudy",
      "programId",
    ])
    expect(body).not.toHaveProperty("entry")
    expect(body).not.toHaveProperty("mode")
    expect(body).not.toHaveProperty("programmeId")
  })

  it("sends a null level rather than dropping the key", async () => {
    post.mockResolvedValue({ data: { id: 7 } })

    await registrationFormService.completeEnrolment(7, {
      programId: 12,
      levelId: null,
      entryMode: "UTME",
      modeOfStudy: "Full-time",
    })

    const body = post.mock.calls[0]?.[1] as Record<string, unknown>

    expect(body.levelId).toBeNull()
    expect(Object.keys(body)).toContain("levelId")
  })

  it("sends no gender, which the server resolves from the submission", async () => {
    post.mockResolvedValue({ data: { id: 7 } })

    await registrationFormService.completeEnrolment(7, {
      programId: 11,
      levelId: 1,
      entryMode: "UTME",
      modeOfStudy: "Full-time",
    })

    // The canvas's panel has four selects; `SubmissionEnrolment::PICKS`
    // records the fifth as undrawn. Sending an empty one would be a pick the
    // registrar never made.
    expect(post.mock.calls[0]?.[1]).not.toHaveProperty("gender")
  })

  it("answers the whole detail, which is what lets the hook replace its cache", async () => {
    const detail = { id: 7, enrolment: { state: "ENROLLED" } }

    post.mockResolvedValue({ data: detail })

    expect(
      await registrationFormService.completeEnrolment(7, {
        programId: 11,
        levelId: 1,
        entryMode: "UTME",
        modeOfStudy: "Full-time",
      })
    ).toBe(detail)
  })
})
