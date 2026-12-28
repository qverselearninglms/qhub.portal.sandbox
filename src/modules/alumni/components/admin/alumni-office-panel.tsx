"use client"

import {
  useAlumniSettings,
  useOfficeEvents,
  useRequestQueue,
} from "../../hooks/use-alumni-office"
import { useAlumniUi, type AlumniOfficeTab } from "../../store/alumni-ui.store"
import { AlumniEventsTab } from "./alumni-events-tab"
import { AlumniRequestsTab } from "./alumni-requests-tab"
import { AlumniSettingsTab } from "./alumni-settings-tab"

/**
 * The alumni office console — B219 §23.
 *
 * ===================================================================
 * FOUR TABS, AND THE OTHER SIX ARE OUT OF RELEASE 1
 * ===================================================================
 * B218 §2.9 settles it: Members, Events, Requests, Settings. Overview, Giving,
 * Chapters, Careers and News are not in this release, and Membership's own
 * switches moved into Settings rather than keeping a tab of their own.
 *
 * MEMBERS IS DRAWN BUT NOT BUILT HERE. Its read is `GET /alumni/members`, which
 * this clause does not touch — it is the roll-review surface that B219 §23's
 * sibling clauses own. The tab is present with its count so the console's shape
 * matches the drawing; what it holds is another clause's work, and a stub that
 * invented a table would be exactly the improvisation this module must not do.
 *
 * ===================================================================
 * EACH TAB'S COUNT IS A REAL NUMBER, NOT A BADGE FOR ITS OWN SAKE
 * ===================================================================
 * Requests counts the papers the registry still has to act on — rows with a
 * next step. Events counts refunds still owed across every cancelled event,
 * which is the one piece of office work that money depends on. Settings has no
 * count because nothing there is outstanding.
 */
export function AlumniOfficePanel() {
  const { tab, setTab } = useAlumniUi()

  const queue = useRequestQueue()
  const events = useOfficeEvents()
  const settings = useAlumniSettings()

  /*
   * THE COUNTS ARE DERIVED FROM THE SAME DATA THE TABS DRAW, not fetched
   * separately. A second read for a badge would be a second answer to one
   * question, and the two would disagree for as long as either was stale.
   */
  const requestsOpen = (queue.data ?? []).filter(
    (r) => r.nextStep !== null
  ).length

  const refundsOwed = (events.data?.cancelled ?? []).reduce(
    (total, event) => total + event.refundsToMake,
    0
  )

  const tabs: ReadonlyArray<{
    key: AlumniOfficeTab
    label: string
    count: number
  }> = [
    { key: "mem", label: "Members", count: 0 },
    { key: "evt", label: "Events", count: refundsOwed },
    { key: "req", label: "Requests", count: requestsOpen },
    { key: "set", label: "Settings", count: 0 },
  ]

  return (
    <div className="space-y-6">
      <div className="flex gap-1 rounded-xl bg-muted p-1">
        {tabs.map((entry) => {
          const on = tab === entry.key

          return (
            <button
              key={entry.key}
              type="button"
              aria-selected={on}
              onClick={() => setTab(entry.key)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                on
                  ? "bg-card font-semibold text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {entry.label}
              {entry.count > 0 ? (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                  {entry.count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {tab === "req" ? <AlumniRequestsTab query={queue} /> : null}
      {tab === "evt" ? <AlumniEventsTab query={events} /> : null}
      {tab === "set" ? <AlumniSettingsTab query={settings} /> : null}

      {tab === "mem" ? (
        <p className="py-16 text-center text-sm text-muted-foreground">
          {/*
            NOT A STUB OF A TABLE. The members read belongs to another clause;
            inventing rows here would be the console deciding what a roll
            review looks like.
          */}
          Member review is not part of this release.
        </p>
      ) : null}
    </div>
  )
}
