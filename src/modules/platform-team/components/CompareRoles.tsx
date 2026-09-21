"use client"

import { useState } from "react"

import type {
  PermissionCatalog,
  PlatformRole,
} from "@/modules/platform-team/types"

/*
 * A superuser role holds no permission rows — it bypasses the check entirely.
 * Diffing its empty list against a real role would report that it can do
 * nothing, which is the opposite of true. So it is not on offer at all: the
 * draft's chip rows list only the roles that can actually be diffed
 * (MI:6597-6604), which also keeps the panel off the bypass sentence on the
 * very first look.
 */
export function comparableRoles(roles: PlatformRole[]): PlatformRole[] {
  return roles.filter((r) => r.isSuperuser !== true)
}

/**
 * The pair the panel opens on: support against read_only (MI:4680).
 *
 * That is the comparison actually made before granting somebody a role, and
 * the one the heading already names. Falling back to the first two comparable
 * roles keeps the panel useful on a fleet whose roles were renamed, and never
 * puts one role on both sides.
 */
export function defaultPair(roles: PlatformRole[]): {
  a: number | null
  b: number | null
} {
  const comparable = comparableRoles(roles)
  const named = (name: string) =>
    comparable.find((r) => r.name === name)?.id ?? null

  const a = named("support") ?? comparable[0]?.id ?? null
  const readOnly = named("read_only")
  const b =
    readOnly !== null && readOnly !== a
      ? readOnly
      : (comparable.find((r) => r.id !== a)?.id ?? null)

  return { a, b }
}

/** A is the accent side and B the series2 side, as drawn (MI:6597-6604). */
const TONE = {
  A: { ink: "var(--accent)", bg: "var(--accent-soft)" },
  B: { ink: "var(--series2)", bg: "var(--warn-bg)" },
} as const

/**
 * Two roles, side by side, lifted from the draft.
 *
 * It answers "how does support differ from read_only" without opening either
 * one — which is the question actually asked before granting somebody a role,
 * and the one that otherwise gets answered by opening both in turn and
 * remembering.
 *
 * Only the differences are listed. A diff that also prints every permission
 * the two share is a diff you have to read to find the diff.
 */
export function CompareRoles({
  roles,
  catalog,
}: {
  roles: PlatformRole[]
  /** Keyed by module, which is exactly what the MODULE column needs. */
  catalog: PermissionCatalog
}) {
  const [open, setOpen] = useState(false)
  const [a, setA] = useState<number | null>(() => defaultPair(roles).a)
  const [b, setB] = useState<number | null>(() => defaultPair(roles).b)

  const comparable = comparableRoles(roles)

  const roleA = roles.find((r) => r.id === a) ?? null
  const roleB = roles.find((r) => r.id === b) ?? null

  const flat = Object.entries(catalog).flatMap(([group, items]) =>
    items.map((p) => ({ ...p, group }))
  )

  const moduleOf = (name: string) =>
    flat.find((p) => p.name === name)?.group ?? "—"

  const describe = (name: string) =>
    flat.find((p) => p.name === name)?.description ?? ""

  const bypasses = (r: PlatformRole | null) => r?.isSuperuser === true

  const held = (r: PlatformRole | null) => new Set(r?.permissions ?? [])

  const differences =
    roleA === null || roleB === null || bypasses(roleA) || bypasses(roleB)
      ? []
      : [...new Set([...held(roleA), ...held(roleB)])]
          .filter((p) => held(roleA).has(p) !== held(roleB).has(p))
          .sort((x, y) =>
            moduleOf(x) === moduleOf(y)
              ? x.localeCompare(y)
              : moduleOf(x).localeCompare(moduleOf(y))
          )

  const identical =
    roleA !== null &&
    roleB !== null &&
    !bypasses(roleA) &&
    !bypasses(roleB) &&
    differences.length === 0

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ fontSize: 14.5, fontWeight: 600 }}>Compare two roles</div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{
            border: "1px solid var(--line-strong)",
            background: "transparent",
            color: "var(--txt2)",
            fontSize: 12,
            fontWeight: 500,
            fontFamily: "inherit",
            padding: "6px 12px",
            borderRadius: 9,
            cursor: "pointer",
          }}
        >
          Toggle
        </button>
        <div style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt3)" }}>
          Answers &quot;how does support differ from read_only&quot; without
          opening either.
        </div>
      </div>

      {open && (
        <>
          <div
            style={{
              display: "flex",
              gap: 20,
              marginTop: 14,
              flexWrap: "wrap",
            }}
          >
            <ChipRow
              label="A"
              roles={comparable}
              selected={a}
              onSelect={setA}
            />
            <ChipRow
              label="B"
              roles={comparable}
              selected={b}
              onSelect={setB}
            />
          </div>

          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              marginTop: 12,
            }}
          >
            {compareSummary(roleA, roleB, differences.length, flat.length)}
          </div>

          {identical && (
            <div style={{ fontSize: 13, color: "var(--txt3)", marginTop: 10 }}>
              These two roles hold exactly the same permissions.
            </div>
          )}

          {roleA !== null && roleB !== null && (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "150px minmax(0,1fr) 90px 90px",
                  columnGap: 14,
                  padding: "12px 4px 6px",
                  fontSize: 10.5,
                  letterSpacing: ".09em",
                  color: "var(--txt4)",
                }}
              >
                <div>MODULE</div>
                <div>PERMISSION</div>
                <div style={{ textAlign: "center" }}>{roleA.name}</div>
                <div style={{ textAlign: "center" }}>{roleB.name}</div>
              </div>

              {differences.map((permission) => (
                <div
                  key={permission}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "150px minmax(0,1fr) 90px 90px",
                    columnGap: 14,
                    alignItems: "center",
                    padding: "9px 4px",
                    borderTop: "1px solid var(--line2)",
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ color: "var(--txt3)" }}>
                    {moduleOf(permission)}
                  </div>
                  <div>
                    <span
                      className="qhub-mono"
                      style={{ fontSize: 11, color: "var(--txt2)" }}
                    >
                      {permission}
                    </span>
                    {describe(permission) !== "" && (
                      <span style={{ color: "var(--txt4)" }}>
                        {" "}
                        — {describe(permission)}
                      </span>
                    )}
                  </div>
                  <Mark held={held(roleA).has(permission)} ink={TONE.A.ink} />
                  <Mark held={held(roleB).has(permission)} ink={TONE.B.ink} />
                </div>
              ))}
            </>
          )}
        </>
      )}
    </div>
  )
}

/**
 * What the comparison amounts to, in a sentence (MI:6610).
 *
 * The draft counts the differences against the whole permission set rather
 * than on their own: "differ on 3" is a number you cannot read without knowing
 * what it is 3 out of.
 *
 * A superuser cannot be picked on either side, but if one is ever put there it
 * is called out rather than diffed: it holds no permission rows because it
 * bypasses the check, so a diff would report it can do nothing.
 */
export function compareSummary(
  a: PlatformRole | null,
  b: PlatformRole | null,
  count: number,
  total: number
): string {
  if (a === null || b === null) return "Pick a role on each side."

  if (a.id === b.id) return "That is the same role on both sides."

  if (a.isSuperuser || b.isSuperuser) {
    const name = a.isSuperuser ? a.name : b.name

    return `${name} bypasses permission checks entirely, so there is nothing to compare against.`
  }

  return `${a.name} and ${b.name} differ on ${count} of ${total} permissions`
}

function ChipRow({
  label,
  roles,
  selected,
  onSelect,
}: {
  label: "A" | "B"
  roles: PlatformRole[]
  selected: number | null
  onSelect: (id: number) => void
}) {
  const tone = TONE[label]

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span
        style={{ fontSize: 11, color: "var(--txt4)", letterSpacing: ".06em" }}
      >
        {label}
      </span>
      {roles.map((r) => {
        const on = r.id === selected

        return (
          <button
            key={r.id}
            type="button"
            onClick={() => onSelect(r.id)}
            className="qhub-mono"
            style={{
              fontSize: 11,
              color: on ? tone.ink : "var(--txt2)",
              border: `1px solid ${on ? tone.ink : "var(--line-strong)"}`,
              background: on ? tone.bg : "transparent",
              padding: "5px 10px",
              borderRadius: 999,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {r.name}
          </button>
        )
      })}
    </div>
  )
}

/** Held or not. A tick and a dash, never a cross — nothing here has failed. */
function Mark({ held, ink }: { held: boolean; ink: string }) {
  return (
    <div
      style={{
        textAlign: "center",
        fontWeight: 600,
        color: held ? ink : "var(--txt4)",
      }}
    >
      {held ? "✓" : "—"}
    </div>
  )
}
