import { describe, expect, it } from "vitest"

import {
  ALL_AREAS,
  ALL_STAFF,
  CONFIG_AREAS,
  CONFIG_HISTORY_EMPTY,
  configArea,
  configAreaOptions,
  configCsvText,
  configHistoryCount,
  configHistoryCsv,
  configHistoryFilename,
  configSentence,
  configStaffOptions,
  configStamp,
  matchesConfigFilters,
  ownerTag,
  resolveConfigFilters,
  type ConfigHistoryRow,
} from "@/modules/institutions/drawer/config-history"

/**
 * The Configuration history card's derivations — MI:3753-3767, MI:7701-7709.
 *
 * The areas and the sentences are the two things a reader holds us to, so
 * they carry most of the cases: a row placed in the wrong area is invisible
 * under a filter, and a sentence that names the wrong operand is a false
 * record of what somebody did.
 */

const row = (over: Partial<ConfigHistoryRow> = {}): ConfigHistoryRow => ({
  id: 1,
  action: "TENANT_QUOTA_SET",
  actor: "t.banda",
  at: "2026-09-19T08:12:00Z",
  entityType: "Tenant",
  entityId: "41",
  newValues: null,
  oldValues: null,
  ...over,
})

describe("the area vocabulary", () => {
  it("is the ten the canvas names and no eleventh", () => {
    expect([...CONFIG_AREAS]).toEqual([
      "Fees & contract",
      "Feature flags",
      "Identity",
      "Ownership",
      "Payments",
      "Programmes",
      "Provisioning",
      "Registration form",
      "Settings",
      "Settlements",
    ])
  })

  it("places every area it returns inside that vocabulary", () => {
    const actions = [
      "TENANT_PROVISIONED",
      "TENANT_DOMAIN_ADDED",
      "TENANT_GATEWAY_CONFIG_SET",
      "TENANT_SETTLEMENT_ACCOUNT_VERIFIED",
      "TENANT_PROGRAMME_CREATED",
      "TENANT_ROLL_IMPORTED",
      "TENANT_FEATURE_SET",
      "TENANT_SECRET_SET",
      "SUPPORT_SESSION_OPENED",
      "SOMETHING_NOBODY_HAS_WRITTEN_YET",
    ]

    for (const action of actions) {
      expect(CONFIG_AREAS).toContain(configArea(action))
    }
  })
})

describe("configArea", () => {
  it("places a bare PUBLISH by its entity, not by its verb", () => {
    expect(configArea("PUBLISH", "FeeContract")).toBe("Fees & contract")
    expect(configArea("PUBLISH", "PlatformAnnouncement")).toBe("Settings")
  })

  it("keeps the payment family apart from the settlement family", () => {
    expect(configArea("TENANT_GATEWAY_CONFIG_SET")).toBe("Payments")
    expect(configArea("TENANT_SETTLEMENT_ROUTING_SET")).toBe("Settlements")
    expect(configArea("TENANT_STATEMENT_REMITTED")).toBe("Settlements")
  })

  it("puts the whole provisioning run and the go-live marks together", () => {
    for (const action of [
      "TENANT_PROVISIONING_STARTED",
      "TENANT_PROVISIONED",
      "TENANT_PROVISIONING_FAILED",
      "TENANT_MIGRATIONS_RUN",
      "tenant.go_live.marked",
    ]) {
      expect(configArea(action)).toBe("Provisioning")
    }
  })

  it("defaults an action it does not know to the canvas's own default", () => {
    expect(configArea("TENANT_BACKUP_TAKEN")).toBe("Settings")
    expect(configArea("WHATEVER_SHIPS_NEXT")).toBe("Settings")
  })
})

describe("configSentence", () => {
  it("words a feature switched on with the label on the payload", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_FEATURE_SET",
          entityType: "FeatureFlag",
          entityId: "accommodation",
          newValues: { enabled: true, label: "Accommodation" },
        })
      )
    ).toEqual({ kind: "said", text: "Switched on Accommodation" })
  })

  it("words a feature switched off the other way round", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_FEATURE_SET",
          newValues: { enabled: false, label: "Messaging" },
        })
      )
    ).toEqual({ kind: "said", text: "Switched off Messaging" })
  })

  it("falls back rather than printing a verb with no feature after it", () => {
    const said = configSentence(
      row({ action: "TENANT_FEATURE_SET", entityId: null, newValues: null })
    )

    expect(said).toEqual({ kind: "recorded", event: "TENANT_FEATURE_SET" })
  })

  /**
   * THIS CASE PASSED WHILE THE PRODUCT WAS BROKEN, which is the only
   * interesting thing about it.
   *
   * Its fixture was `key: "payments.gateway.provider"`, `value: "Global
   * Pay"` — and BOTH are wrong. The server writes
   * `gateway_provider` (`GatewayKeys::POINTER_KEY`), and it writes the
   * provider SLUG, not its drawn name. So the test mirrored the
   * implementation's guess rather than the wire, the two agreed, and every
   * real gateway change fell through to `Set {key}`: thirteen identical
   * "Set gateway_provider" lines on one sandbox school's history.
   *
   * The fixture is the WIRE's shape now. The second case pins the old guess
   * as unworded, so restoring it fails here rather than shipping again.
   */
  it("words the gateway pointer with the provider that was chosen", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_GATEWAY_CONFIG_SET",
          newValues: { key: "gateway_provider", value: "globalpay" },
        })
      )
    ).toEqual({
      kind: "said",
      text: "Chose Global Pay as the payment gateway",
    })
  })

  it("does not word the key the server never writes", () => {
    // `payments.gateway_provider` IS a real string in the API — a payments
    // TABLE COLUMN read by RemittanceStatementLines — which is most likely
    // where the dotted guess came from. Neither spelling is a settings key.
    for (const key of [
      "payments.gateway.provider",
      "payments.gateway_provider",
    ]) {
      expect(
        configSentence(
          row({
            action: "TENANT_GATEWAY_CONFIG_SET",
            newValues: { key, value: "globalpay" },
          })
        )
      ).toEqual({ kind: "said", text: `Set ${key}` })
    }
  })

  it("names a provider Design has not named by its slug", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_GATEWAY_CONFIG_SET",
          newValues: { key: "gateway_provider", value: "newgateway" },
        })
      )
    ).toEqual({
      kind: "said",
      text: "Chose newgateway as the payment gateway",
    })
  })

  it("words a credential by its key and never by its value", () => {
    const set = configSentence(
      row({
        action: "TENANT_GATEWAY_CONFIG_SET",
        newValues: { key: "payments.globalpay.secret", value: "[set]" },
      })
    )

    expect(set).toEqual({
      kind: "said",
      text: "Set payments.globalpay.secret",
    })
    expect(JSON.stringify(set)).not.toContain("[set]")
  })

  it("words a cleared credential as cleared", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_GATEWAY_CONFIG_SET",
          newValues: { key: "payments.credo.secret", value: "[cleared]" },
        })
      )
    ).toEqual({ kind: "said", text: "Cleared payments.credo.secret" })
  })

  it("words the fee contract publish, and only on a fee contract", () => {
    expect(
      configSentence(row({ action: "PUBLISH", entityType: "FeeContract" }))
    ).toEqual({ kind: "said", text: "Published the fee contract" })

    expect(
      configSentence(row({ action: "PUBLISH", entityType: "Website" }))
    ).toEqual({ kind: "recorded", event: "PUBLISH" })
  })

  it("falls back to the ruled form for an action nobody has worded", () => {
    expect(configSentence(row({ action: "TENANT_BACKUP_TAKEN" }))).toEqual({
      kind: "recorded",
      event: "TENANT_BACKUP_TAKEN",
    })
  })

  /*
   * ===================================================================
   * THE ACADEMIC CALENDAR'S EIGHT
   * ===================================================================
   * Every sentence here is a `C.logIt(...)` call in `calendar.js`, and these
   * rows are read by TWO cards: the calendar's own History card beside its
   * session list, and the Configuration history card on the Audit pane. They
   * word the events in which a school's session dates change — which is to
   * say the date its fees are raised on — so the operand cases matter as much
   * as the wording.
   */

  /**
   * `"Owner changed to " + o[1]` (:126), with the DRAWN NAME and not the wire
   * key. The pending-proposal clause the canvas appends is deliberately not
   * carried: `setOwner()` does not re-open any session, so the clause would
   * describe a sweep this API does not perform.
   */
  it("names the calendar's new owner as the picker names them", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_OWNER_SET",
          newValues: { owner: "school_approve" },
        })
      )
    ).toEqual({
      kind: "said",
      text: "Owner changed to The school, with Qverse approval",
    })
  })

  it("prints an owner key it does not know rather than the wrong name", () => {
    expect(
      configSentence(
        row({ action: "TENANT_CALENDAR_OWNER_SET", newValues: { owner: "x" } })
      )
    ).toEqual({ kind: "said", text: "Owner changed to x" })
  })

  /**
   * TWO DRAWN SENTENCES FOR ONE ACTION, and which one depends on WHERE THE
   * WRITE LANDED: a school on `school_approve` lands PENDING, and calling
   * that "scheduled" would claim a session is on the calendar when it is
   * still waiting. The state is on the payload precisely so this is read
   * rather than guessed.
   */
  it("says a session was scheduled when it went live at once", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SESSION_SCHEDULED",
          newValues: {
            session: "2027/2028",
            startDate: "2027-09-13",
            endDate: "2028-08-12",
            state: "APPROVED",
          },
        })
      )
    ).toEqual({
      kind: "said",
      text: "2027/2028 scheduled · 2027-09-13 to 2028-08-12",
    })
  })

  it("says it went to Qverse when it landed awaiting approval", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SESSION_SCHEDULED",
          newValues: {
            session: "2027/2028",
            startDate: "2027-09-13",
            endDate: "2028-08-12",
            state: "PENDING",
          },
        })
      )
    ).toEqual({
      kind: "said",
      text: "2027/2028 sent to Qverse for approval · 2027-09-13 to 2028-08-12",
    })
  })

  /** The narrow go-live date write words the same event as the editor's save. */
  it("words a date change the same way whichever verb made it", () => {
    const said = {
      kind: "said",
      text: "2027/2028 changed · 2027-09-13 to 2028-08-12",
    }

    const values = {
      session: "2027/2028",
      startDate: "2027-09-13",
      endDate: "2028-08-12",
      state: "APPROVED",
    }

    expect(
      configSentence(
        row({ action: "TENANT_CALENDAR_SESSION_SAVED", newValues: values })
      )
    ).toEqual(said)
    expect(
      configSentence(
        row({ action: "TENANT_CALENDAR_SESSION_DATES_SET", newValues: values })
      )
    ).toEqual(said)
  })

  /**
   * `withChanges` IS ON THE PAYLOAD because the approve verb accepts
   * corrections with the approval, and an operator reading the trail needs to
   * know whether what went live is what the registry proposed.
   */
  it("says whether an approval carried corrections", () => {
    const values = {
      session: "2027/2028",
      startDate: "2027-09-13",
      endDate: "2028-08-12",
    }

    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SESSION_APPROVED",
          newValues: { ...values, withChanges: false },
        })
      )
    ).toEqual({
      kind: "said",
      text: "2027/2028 approved · 2027-09-13 to 2028-08-12",
    })

    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SESSION_APPROVED",
          newValues: { ...values, withChanges: true },
        })
      )
    ).toEqual({
      kind: "said",
      text: "2027/2028 approved with changes · 2027-09-13 to 2028-08-12",
    })
  })

  it("carries the reason a session was sent back", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SESSION_SENT_BACK",
          newValues: {
            session: "2027/2028",
            reason: "Second semester overlaps NYSC",
          },
        })
      )
    ).toEqual({
      kind: "said",
      text: "2027/2028 sent back · Second semester overlaps NYSC",
    })
  })

  it("names the draft that was deleted", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SESSION_DELETED",
          newValues: { session: "2027/2028" },
        })
      )
    ).toEqual({ kind: "said", text: "2027/2028 draft deleted" })
  })

  /**
   * HALF A SENTENCE NAMES NO DATES AT ALL, so a payload missing an operand
   * falls to the ruled fallback — the rule this composer follows throughout.
   * Asserted per field, because a check written against one of the three
   * passes on a composer that reads only that one.
   */
  it("falls back rather than printing a date range it has not got", () => {
    for (const missing of ["session", "startDate", "endDate"]) {
      const values: Record<string, string> = {
        session: "2027/2028",
        startDate: "2027-09-13",
        endDate: "2028-08-12",
      }

      delete values[missing]

      expect(
        configSentence(
          row({ action: "TENANT_CALENDAR_SESSION_SAVED", newValues: values })
        ),
        `a payload with no ${missing} should not word itself`
      ).toEqual({ kind: "recorded", event: "TENANT_CALENDAR_SESSION_SAVED" })
    }
  })

  it("falls back for a send-back with no reason on it", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SESSION_SENT_BACK",
          newValues: { session: "2027/2028" },
        })
      )
    ).toEqual({
      kind: "recorded",
      event: "TENANT_CALENDAR_SESSION_SENT_BACK",
    })
  })

  /**
   * THE SEMESTER DATE WRITE IS DELIBERATELY NOT WORDED. The canvas has no
   * sentence for it because it has no verb for it — its editor saves a session
   * and its semesters as one draft, so a period's dates never move on their
   * own. Its nearest drawn sentence is the engine's "{period} of {session}
   * opened", which is a period OPENING and not a period being dated: using it
   * would put a billing event in the trail where an edit happened.
   *
   * Pinned so that wording it later is a decision somebody makes on purpose,
   * with the design note in hand, rather than a gap somebody fills.
   */
  it("leaves a semester's dates at the ruled fallback", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_CALENDAR_SEMESTER_DATES_SET",
          newValues: {
            semester: "First semester",
            startDate: "2027-09-13",
            endDate: "2028-02-12",
          },
        })
      )
    ).toEqual({
      kind: "recorded",
      event: "TENANT_CALENDAR_SEMESTER_DATES_SET",
    })
  })

  /**
   * AND THEY ALL LAND ON "Settings", which is not an omission: the ten areas
   * are drawn (`changelog.js`'s seed) and none of them is a calendar, so the
   * canvas's own `add()` default applies. An eleventh name invented here would
   * also add a filter option the canvas does not draw.
   */
  it("files every calendar action under the drawn default area", () => {
    for (const action of [
      "TENANT_CALENDAR_OWNER_SET",
      "TENANT_CALENDAR_SESSION_SCHEDULED",
      "TENANT_CALENDAR_SESSION_SAVED",
      "TENANT_CALENDAR_SESSION_DELETED",
      "TENANT_CALENDAR_SESSION_APPROVED",
      "TENANT_CALENDAR_SESSION_SENT_BACK",
      "TENANT_CALENDAR_SESSION_DATES_SET",
      "TENANT_CALENDAR_SEMESTER_DATES_SET",
    ]) {
      expect(configArea(action, "AcademicSession"), action).toBe("Settings")
    }
  })
})

describe("configStamp", () => {
  it("is day first with the year, on Lagos's clock", () => {
    expect(configStamp("2026-09-19T08:12:00Z")).toBe("19 Sep 2026 · 09:12")
  })

  it("is empty for a row with no time", () => {
    expect(configStamp(null)).toBe("")
  })
})

describe("ownerTag", () => {
  it("marks the deployment owner's own rows", () => {
    expect(ownerTag("t.banda", "t.banda")).toBe(" · owner")
  })

  it("marks nobody else", () => {
    expect(ownerTag("a.rivera", "t.banda")).toBe("")
  })

  it("marks nothing at all where no owner was recorded", () => {
    expect(ownerTag("t.banda", null)).toBe("")
  })
})

describe("the filter options", () => {
  const rows = [
    row({ id: 1, action: "TENANT_FEATURE_SET", actor: "t.banda" }),
    row({ id: 2, action: "TENANT_GATEWAY_CONFIG_SET", actor: "a.rivera" }),
    row({ id: 3, action: "TENANT_FEATURE_SET", actor: "a.rivera" }),
  ]

  it("offers only the areas actually present, sorted, with all first", () => {
    expect(configAreaOptions(rows)).toEqual([
      ALL_AREAS,
      "Feature flags",
      "Payments",
    ])
  })

  it("offers only the staff actually present, sorted, with all first", () => {
    expect(configStaffOptions(rows)).toEqual([ALL_STAFF, "a.rivera", "t.banda"])
  })

  it("has just the all-options when there is nothing to list", () => {
    expect(configAreaOptions([])).toEqual([ALL_AREAS])
    expect(configStaffOptions([])).toEqual([ALL_STAFF])
  })

  it("falls a stale selection back to all rather than to nothing", () => {
    expect(
      resolveConfigFilters({ area: "Settlements", staff: "k.osei" }, rows)
    ).toEqual({ area: ALL_AREAS, staff: ALL_STAFF })
  })

  it("leaves a selection that is still on its list alone", () => {
    expect(
      resolveConfigFilters({ area: "Payments", staff: "a.rivera" }, rows)
    ).toEqual({ area: "Payments", staff: "a.rivera" })
  })
})

describe("matchesConfigFilters", () => {
  const feature = row({ action: "TENANT_FEATURE_SET", actor: "t.banda" })

  it("passes everything with both filters off", () => {
    expect(
      matchesConfigFilters(feature, { area: ALL_AREAS, staff: ALL_STAFF })
    ).toBe(true)
  })

  it("filters on the area", () => {
    expect(
      matchesConfigFilters(feature, {
        area: "Feature flags",
        staff: ALL_STAFF,
      })
    ).toBe(true)
    expect(
      matchesConfigFilters(feature, { area: "Payments", staff: ALL_STAFF })
    ).toBe(false)
  })

  it("filters on the staff member", () => {
    expect(
      matchesConfigFilters(feature, { area: ALL_AREAS, staff: "t.banda" })
    ).toBe(true)
    expect(
      matchesConfigFilters(feature, { area: ALL_AREAS, staff: "a.rivera" })
    ).toBe(false)
  })

  it("needs BOTH to match, not either", () => {
    expect(
      matchesConfigFilters(feature, {
        area: "Feature flags",
        staff: "a.rivera",
      })
    ).toBe(false)
  })
})

describe("configHistoryCount", () => {
  it("is singular for one", () => {
    expect(configHistoryCount(1)).toBe("1 change")
  })

  it("is plural for none and for many", () => {
    expect(configHistoryCount(0)).toBe("0 changes")
    expect(configHistoryCount(12)).toBe("12 changes")
  })
})

describe("the CSV export", () => {
  const rows = [
    row({
      id: 1,
      action: "TENANT_FEATURE_SET",
      actor: "t.banda",
      newValues: { enabled: true, label: 'Accommodation "beta"' },
    }),
    row({ id: 2, action: "TENANT_BACKUP_TAKEN", actor: "a.rivera" }),
  ]

  it("writes the canvas's own four columns", () => {
    expect(configHistoryCsv([]).split("\n")[0]).toBe(
      '"When","Staff","Area","Change"'
    )
  })

  it("writes the instant in full, not the card's stamp", () => {
    expect(configHistoryCsv(rows)).toContain('"2026-09-19T08:12:00Z"')
  })

  it("doubles a quote inside a value rather than breaking the row", () => {
    expect(configHistoryCsv(rows)).toContain(
      '"Switched on Accommodation ""beta"""'
    )
  })

  it("gives an unworded row the ruled words rather than an empty cell", () => {
    // B171 §12: "Raw verbs in capitals are never shown" — in the export as
    // well as on the card, so the two read the same words.
    expect(configCsvText(row({ action: "TENANT_BACKUP_TAKEN" }))).toBe(
      "Recorded tenant backup taken"
    )
    expect(configHistoryCsv(rows)).toContain('"Recorded tenant backup taken"')
    expect(configHistoryCsv(rows)).not.toContain("TENANT_BACKUP_TAKEN")
  })

  it("has one line per row behind the header", () => {
    expect(configHistoryCsv(rows).split("\n")).toHaveLength(3)
  })
})

describe("configHistoryFilename", () => {
  it("slugs the school's name", () => {
    expect(configHistoryFilename("University of Lagos")).toBe(
      "University-of-Lagos-change-history.csv"
    )
  })

  it("leaves no leading or trailing dash from punctuation", () => {
    expect(configHistoryFilename("“Kaduna State University”")).toBe(
      "Kaduna-State-University-change-history.csv"
    )
  })

  it("never writes a nameless file", () => {
    expect(configHistoryFilename("")).toBe("institution-change-history.csv")
    expect(configHistoryFilename("———")).toBe("institution-change-history.csv")
  })
})

describe("the empty state", () => {
  it("is the drawn sentence", () => {
    expect(CONFIG_HISTORY_EMPTY).toBe("No changes match.")
  })
})
