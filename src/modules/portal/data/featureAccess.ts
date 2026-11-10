import type { FeatureRegistryRecord } from "@/schemas/featureRegistry.schema"
import type { FeatureFlagMap } from "@/schemas/featureFlags.schema"

/**
 * The school's own Feature access card: what is switched on, and which rows
 * are not theirs to switch.
 *
 * Drawn at `Institution Portal.dc.html:2258-2268` (B176 §3) with its row
 * builder at `:3774-3777`. Every string below is the ruling's, verbatim —
 * `RULINGS_B176.md:14-18` gives the anatomy ("the label, a mono tag, a
 * one-line note, and plain 'On' / 'Off' on the right") and all four copy
 * strings already templated on `{short}`.
 *
 * THE CANVAS'S FIVE ROWS ARE SEED DATA, not the row set. Its `R` array lists
 * courses / notifications / messaging / installments / hostel_management the
 * same way its sub-line says "UNILAG" — as a sample of the real thing. One of
 * those keys is not even a feature key (`courses`; the registry has
 * `course_management`), which is what makes it unmistakably a mock rather
 * than a specification. So the card draws the institution's OWN registry,
 * every row of it, which is the only reading under which the card tells a
 * school the truth about what it has.
 *
 * FLAT, AND IN THE CODEBASE'S OWN DRAWN ORDER. The canvas draws one flat list
 * with no category headings, so this does too. Within that, rows come in the
 * order the rest of the estate calls drawn order — category, then label —
 * which is what `PlatformTenantActionService::features()` orders by and what
 * `FeatureRefusal::labelsInDrawnOrder` means by "the order the console draws
 * the switches in". The registry endpoint's own `orderBy('key')` is not that
 * order, so the sort happens here.
 */

/**
 * The card's sub-line, drawn at `Institution Portal.dc.html:2260`.
 *
 * "UNILAG" there is the `{short}` placeholder, the same substitution the two
 * PAID ADD-ON notes take. With no short name the first clause has nothing to
 * name, so only the second sentence is drawn — the rule `drawsHost` and
 * `chromeFor` already apply to an institution whose record is incomplete:
 * draw no identity rather than one that is not this one.
 */
export function featureAccessSubLine(short: string): string {
  const scope = short === "" ? "" : `What's switched on for ${short}. `

  return `${scope}Some modules are set by Qverse and can't be changed here.`
}

/** The four kinds the canvas draws, plus the one it does not. See `kindOf`. */
export type FeatureAccessKind =
  | "live"
  | "subscribed"
  | "pending"
  | "retired"
  | "follows"

export type FeatureAccessRow = {
  key: string
  label: string
  /** `var(--txt)` or `var(--txt2)` — the canvas's own `f.c`. */
  colour: string
  kind: FeatureAccessKind
  /** True for a row the school may actually switch. */
  live: boolean
  on: boolean
  /** "" when the row draws no tag. */
  tag: string
  /** "" when the row draws no note. */
  note: string
  /** "On" / "Off" — only drawn on a locked row. */
  state: string
}

/**
 * Which kind a registry row is, and the precedence when it could be more
 * than one.
 *
 * The canvas hands each of its five rows a kind by hand, so it never has to
 * decide this. Real rows can carry several marks at once, and the order below
 * is `FeatureFlagController`'s own refusal order — retired, then surfaces,
 * then add-on — rather than a new one invented here. Its reasoning carries
 * over unchanged: retirement is final whatever else is true, a module with no
 * screens cannot be on at any school, and only then is "you have not bought
 * it" the thing worth saying.
 *
 * `follows` is the fifth, DRAWN BY B177 §1 after B176 §3's four had no slot
 * for it. `fee_management` carries `follows => 'payments'` — a retired key
 * kept for one release as a read-only alias (B83 #3c, "never toggleable") —
 * and it is first here because an alias is not a switch whatever else it
 * carries: its state is the followed key's, so a REPLACED or PAID ADD-ON tag
 * on it would describe a decision nobody can act on through this row.
 *
 * It shipped locked with no tag and no note while the question was open,
 * which invented no words. B177 gave it both.
 */
export function kindOf(row: FeatureRegistryRecord): FeatureAccessKind {
  if (row.follows !== null) return "follows"
  if (row.retired) return "retired"
  if (row.surfaces.portal === "pending" || row.surfaces.student === "pending") {
    return "pending"
  }
  if (row.addOn) return "subscribed"

  return "live"
}

/**
 * The mono tag, or "" where the row draws none.
 *
 * FOLLOWS carries the followed module's label IN CAPITALS — the canvas's
 * `"FOLLOWS " + String(r[4] || "").toUpperCase()` — so `payments`, labelled
 * "Fee payments", gives `FOLLOWS FEE PAYMENTS`. Upper-cased here rather than
 * by CSS because the other three tags are already capitals in their source
 * strings and the canvas's tag span sets no `text-transform`; doing it in the
 * style would make this tag the only one whose text and appearance disagree.
 */
function tagFor(kind: FeatureAccessKind, followedLabel: string): string {
  if (kind === "subscribed") return "PAID ADD-ON"
  if (kind === "pending") return "COMING SOON"
  if (kind === "retired") return "REPLACED"
  if (kind === "follows") {
    return followedLabel === "" ? "" : `FOLLOWS ${followedLabel.toUpperCase()}`
  }

  return ""
}

/**
 * The row's own label.
 *
 * B177 §1: "The row's own label is the module's short label, 'Fee
 * management'. The registry's '(retired — follows Fee payments)' suffix stays
 * operator-side." So a FOLLOWS row drops a trailing parenthetical, which is
 * where that suffix lives.
 *
 * ONLY A FOLLOWS ROW. The canvas KEEPS "(legacy)" on its retired row
 * (`hostel_management`, "Hostel management (legacy)"), so this is not a
 * general trim of every label — and reading it as one would quietly rename a
 * module on the row that is being withdrawn, which is the row whose label
 * matters most.
 */
function labelFor(kind: FeatureAccessKind, label: string): string {
  if (kind !== "follows") return label

  return label.replace(/\s*\([^)]*\)\s*$/, "").trim()
}

/**
 * The one-line note, or "" where the row draws none.
 *
 * `short` is the institution's short name — the canvas writes `{{ subSchool }}`
 * and the ruling writes `{short}`, both of which are "UNILAG" where the full
 * name is "University of Lagos".
 *
 * The REPLACED note names the successor. The canvas hardcodes "Accommodation &
 * hostels", which is the real registry label of the module that supersedes
 * `hostel_management` — so it is composed here from `supersedes` rather than
 * written out, per B81 #3's one label per flag from one place. `supersedes`
 * sits on the SUCCESSOR and names what it replaces, so the lookup is a reverse
 * one: find the row that claims this key.
 *
 * With no successor to name there is no sentence to compose, so the note is
 * "" rather than a half-written one. No catalogue row is in that state today
 * — `hostel_management` is the only retired key and `accommodation` claims it.
 */
function noteFor(
  kind: FeatureAccessKind,
  on: boolean,
  short: string,
  successorLabel: string,
  followedLabel: string
): string {
  if (kind === "subscribed") {
    return on
      ? `Included in ${short}'s plan. Qverse turns it on or off.`
      : `Not on ${short}'s plan. Ask Qverse to add it to your subscription.`
  }

  if (kind === "pending") {
    // B177 §2 gives pending-and-ON its own sentence, replacing COMING SOON's
    // for that case only. The state is reachable: a missing flag row resolves
    // to the catalogue's `default_enabled`, and B82 #1 calls it drift.
    return on
      ? "Switched on, but not released yet. It starts working in a Qverse update."
      : "Not available yet. It arrives in a Qverse update."
  }

  if (kind === "follows") {
    // Composed from the followed module's label, never hardcoded (B81 #3,
    // and B177 §1 says so explicitly). The dash is an em dash, as drawn.
    return followedLabel === ""
      ? ""
      : `Set by ${followedLabel} — it's on or off whenever ${followedLabel} is.`
  }

  if (kind === "retired") {
    return successorLabel === ""
      ? ""
      : `Replaced by ${successorLabel}. It can't be switched back on.`
  }

  return ""
}

/**
 * The card's rows, from the institution's registry and its flag map.
 *
 * `flags` is the truth about on and off. A key the map does not carry reads as
 * OFF rather than on: B176's closing line accepts fail-closed on a missing or
 * failed flag read, and on this card specifically the alternative would draw a
 * paid module as included in a plan nobody has bought.
 *
 * Returns [] with no registry, which is what a card draws while the read is in
 * flight or refused — the caller decides which sentence to show, the way the
 * Integrations card already does.
 */
export function featureAccessRows(
  registry: FeatureRegistryRecord[] | undefined,
  flags: FeatureFlagMap | undefined,
  short: string
): FeatureAccessRow[] {
  const rows = registry ?? []

  // Reverse index: which key claims to supersede each key. `supersedes` sits
  // on the SUCCESSOR, so the retired row has to be found FROM the other side.
  const successorOf = new Map<string, string>()
  // Forward index, for FOLLOWS: the row names the key it follows, so its
  // label is a plain lookup. Both notes are composed rather than hardcoded
  // (B81 #3), and these two maps are why.
  const labelOf = new Map<string, string>()
  for (const row of rows) {
    labelOf.set(row.key, row.label)
    if (row.supersedes !== null) successorOf.set(row.supersedes, row.label)
  }

  return rows
    .slice()
    .sort(
      (a, b) =>
        (a.category ?? "").localeCompare(b.category ?? "") ||
        a.label.localeCompare(b.label)
    )
    .map((row) => {
      const kind = kindOf(row)
      const live = kind === "live"
      const on = flags?.[row.key] === true
      const followedLabel =
        row.follows === null ? "" : (labelOf.get(row.follows) ?? "")

      return {
        key: row.key,
        label: labelFor(kind, row.label),
        // The canvas's `c: live || on ? "var(--txt)" : "var(--txt2)"`. JS `||`
        // binds tighter than `?:`, so a LIVE row never dims — only a locked
        // row that is off.
        colour: live || on ? "var(--txt)" : "var(--txt2)",
        kind,
        live,
        on,
        tag: tagFor(kind, followedLabel),
        note: noteFor(
          kind,
          on,
          short,
          successorOf.get(row.key) ?? "",
          followedLabel
        ),
        // B177 §2: pending AND on is its own word on a school's screen, in
        // SENTENCE case. The operator console keeps B82 #1's capitals.
        state:
          kind === "pending" && on ? "On · not released" : on ? "On" : "Off",
      }
    })
}
