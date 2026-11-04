"use client"

import { useState } from "react"

import { LecturersTab } from "@/modules/platform-programmes/components/LecturersTab"
import { ProgrammesTab } from "@/modules/platform-programmes/components/ProgrammesTab"
import { StructureTab } from "@/modules/platform-structure/components/StructureTab"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  PANE_OPEN_FULL_SCREEN,
  PROGRAMMES_PANE_PURPOSE,
  PROGRAMMES_PANE_TITLE,
  programmesRouteFor,
} from "@/modules/institutions/drawer/pane-signposts"

/**
 * The Programmes screen's three tabs — `Programmes.dc.html:32-34`, whose own
 * list is
 * `[["prog","Programmes"],["struct","Faculties & departments"],["lec","Lecturers & teaching load"]]`.
 *
 * THE ROW ARRIVES WITH THE SECOND TAB. S8.15 shipped the Programmes tab alone
 * and drew no row, because a two-tab row with one tab that does nothing is
 * worse than no row. Lecturers & teaching load now exists, so the row does.
 *
 * AND THE THIRD IS INSERTED IN THE MIDDLE — B139 §6b: "Programmes gains a
 * Faculties & departments tab, the SECOND of three, beside Programmes and
 * 'Lecturers & teaching load'." The position is the ruling's and the canvas's,
 * not a preference: structure is what a programme needs before it can be
 * created, so it sits between the thing it blocks and the people who teach it.
 *
 * MOUNTED BY BOTH SURFACES. The console view and the institution drawer draw
 * different chrome around this — a title and a picker in one, the drawer's own
 * header in the other — but the tabs and the bodies are the same screen.
 *
 * THE TAB STYLES ARE THE SHIPPED PRECEDENT'S, which carries the canvas's own
 * values: SettlementsTab renders this exact row as real <button> elements with
 * the same gap, radius, padding and shadow. The one thing added back is the
 * container's `margin-top: 14px` (`:32`), which the precedent omits because it
 * sits inside a column that already spaces it.
 */

const TABS = [
  { key: "programmes" as const, label: "Programmes" },
  { key: "structure" as const, label: "Faculties & departments" },
  { key: "lecturers" as const, label: "Lecturers & teaching load" },
]

type TabKey = (typeof TABS)[number]["key"]

export function ProgrammesScreen({
  tenantId,
  shortName,
  onOpenLecturers,
}: {
  tenantId?: number
  /** Passed through for ruling 1's empty-state sentence, which names it. */
  shortName?: string
  /**
   * Switch the surrounding institution drawer to its Lecturers tab — B144
   * §B1's link, which names a tab only the drawer has.
   *
   * Omitted by the standalone /platform/programmes mount, where §B1's sentence
   * is drawn as plain guidance rather than as a control with nowhere to go.
   */
  onOpenLecturers?: () => void
}) {
  const [tab, setTab] = useState<TabKey>("programmes")

  return (
    <div>
      {/*
        MI:3436's signpost row. `/platform/programmes` exists, so the link is
        honest here — unlike the Academic calendar pane beside it.
      */}
      <DrawerPaneHeader
        title={PROGRAMMES_PANE_TITLE}
        purpose={PROGRAMMES_PANE_PURPOSE}
        href={tenantId === undefined ? undefined : programmesRouteFor(tenantId)}
        openLabel={tenantId === undefined ? undefined : PANE_OPEN_FULL_SCREEN}
      />

      <div
        style={{
          display: "flex",
          gap: 2,
          background: "var(--panel)",
          borderRadius: 12,
          padding: 3,
          marginTop: 14,
          overflowX: "auto",
        }}
      >
        {TABS.map((entry) => {
          const on = entry.key === tab

          return (
            <button
              key={entry.key}
              type="button"
              onClick={() => setTab(entry.key)}
              aria-pressed={on}
              style={{
                padding: "8px 14px",
                borderRadius: 9,
                border: "none",
                background: on ? "var(--card)" : "transparent",
                boxShadow: on ? "var(--shadow-nav)" : "none",
                color: on ? "var(--txt)" : "var(--txt2)",
                fontSize: 13,
                fontWeight: on ? 600 : 500,
                fontFamily: "inherit",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {entry.label}
            </button>
          )
        })}
      </div>

      {/*
        EACH TAB IS MOUNTED ONLY WHILE IT IS THE ONE SHOWING, not hidden with
        CSS. All three read from the API, and a hidden tab would hold a live
        query against the same school — three requests where the operator asked
        for one, and a stale table the moment they switch back.

        THREE EXPLICIT TESTS, NOT A TERNARY WITH AN ELSE. The two-tab version
        fell through to the lecturers tab for any state that was not
        "programmes", which with a third key would have drawn the wrong body
        for the new one.
      */}
      {tab === "programmes" && (
        <ProgrammesTab tenantId={tenantId} shortName={shortName} />
      )}

      {tab === "structure" && (
        <StructureTab tenantId={tenantId} shortName={shortName} />
      )}

      {tab === "lecturers" && (
        <LecturersTab tenantId={tenantId} onOpenLecturers={onOpenLecturers} />
      )}
    </div>
  )
}
