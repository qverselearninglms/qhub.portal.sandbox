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

  it("words the gateway pointer with the provider that was chosen", () => {
    expect(
      configSentence(
        row({
          action: "TENANT_GATEWAY_CONFIG_SET",
          newValues: {
            key: "payments.gateway.provider",
            value: "Global Pay",
          },
        })
      )
    ).toEqual({
      kind: "said",
      text: "Chose Global Pay as the payment gateway",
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
    expect(configCsvText(row({ action: "TENANT_BACKUP_TAKEN" }))).toBe(
      "Recorded TENANT_BACKUP_TAKEN"
    )
    expect(configHistoryCsv(rows)).toContain('"Recorded TENANT_BACKUP_TAKEN"')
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
