"use client"

/**
 * Where an open composer leaves its text so an expiry can keep it.
 *
 * Design of record: bundle 46 README §"Bundle 72" — "On expiry: the current
 * view + any open draft (…Draft, nkTitle/nkBody, msgDraft, tDraft) are written
 * to localStorage 'qv-sx-{app}'" — and the warning's own sentence, which says
 * it outright: "Anything you'd saved stays saved; open drafts are kept on this
 * device."
 *
 * The canvas satisfies that with a regex over its one component state bag
 * (`/Draft$|^nkTitle$|^nkBody$|^msgDraft$|^tDraft$/`, MI:4995 · IP:2028 ·
 * SA:1354). Production has
 * no such bag: the console's composers hold their text inside dialogs mounted
 * three or four levels under the shell, and the shell is where the session
 * engine lives. So the direction is reversed — instead of the engine reaching
 * into state it cannot see, each composer NAMES its own draft here while it is
 * open, and the engine reads what is registered at the instant it expires.
 *
 * That keeps the property the regex only looked like it had. A field nobody
 * registers is a field that is genuinely not kept, visibly, at the composer
 * that owns it — rather than a field silently dropped because a name did not
 * match a pattern. The keys themselves are the drawn ones (`nkTitle`, `nkBody`,
 * `tDraft`), so a restored record reads the same as the canvas's.
 *
 * Module-level rather than a context, for the same reason the engine reads it
 * imperatively: a draft changes on every keystroke, and a context would
 * re-render the whole console shell — the sidebar, the nav counts, the top bar
 * — once per character. Nothing renders off this. It is read exactly twice:
 * when a session expires, and in tests.
 *
 * Per-tab by construction, which is what the ruling wants: this holds what is
 * open HERE, and the engine's record merge is what unions it with a sibling
 * tab's (see ./useSessionTimeout's `expire`).
 */

import { useEffect } from "react"

import { type SessionApp } from "./policy"

const open: Partial<Record<SessionApp, Map<string, string>>> = {}

const registry = (app: SessionApp): Map<string, string> => {
  const found = open[app]
  if (found) return found

  const made = new Map<string, string>()
  open[app] = made

  return made
}

/**
 * Register a composer's text, or drop it when it is empty — an empty draft is
 * nothing to keep, and `sessionDrafts` would filter it out a step later anyway.
 */
export const setSessionDraft = (
  app: SessionApp,
  key: string,
  value: string
): void => {
  if (value) registry(app).set(key, value)
  else registry(app).delete(key)
}

/** The composer closed: there is no longer an open draft under that name. */
export const clearSessionDraft = (app: SessionApp, key: string): void => {
  registry(app).delete(key)
}

/** Every draft open in this tab right now, as the record's shape wants it. */
export const readSessionDrafts = (app: SessionApp): Record<string, string> =>
  Object.fromEntries(registry(app))

/** Test hygiene: a registry that outlives one test would leak into the next. */
export const resetSessionDrafts = (app: SessionApp): void => {
  registry(app).clear()
}

/**
 * The composer's half, as one line at the top of a dialog:
 *
 *     useSessionDraft("console", "nkTitle", title)
 *
 * Registered while mounted and with the current value, forgotten on unmount —
 * so a composer that has been closed, cancelled or submitted no longer offers
 * a draft the banner would then promise was kept.
 *
 * The cleanup runs on every value change too, which makes each keystroke a
 * delete-then-set of one Map entry. That is deliberate: it is the same work as
 * a set, and it means the unmount path and the change path cannot diverge.
 */
export function useSessionDraft(
  app: SessionApp,
  key: string,
  value: string
): void {
  useEffect(() => {
    setSessionDraft(app, key, value)

    return () => clearSessionDraft(app, key)
  }, [app, key, value])
}

/* ------------------------------------------- what the last session kept -- */

/**
 * The other direction: what an ENDED session left, waiting for the composer it
 * belongs to.
 *
 * The record's drafts are read once, by the shell, at the moment it signs back
 * in — `useSessionTimeout`'s `onRestore`, which takes and clears the stored
 * record so it cannot be restored twice. But the composer that owns the text
 * is not mounted then: a reply belongs to a thread nobody has opened yet, and a
 * fee amount to a row nobody has pressed Edit on. So the shell hands the drafts
 * here, and each composer takes its own when it opens.
 *
 * Read-and-remove, for the same reason the record itself is: a draft restored
 * is a draft spent. Reopening the same thread afterwards should offer an empty
 * box, not yesterday's sentence a second time.
 *
 * KEYS ARE SCOPED. The canvas keeps one flat `msgDraft` because a canvas has
 * one component state bag and one open thread; production's composers are per
 * row, and text restored to the wrong thread — or a fee amount to the wrong
 * fee — is worse than text not restored at all. So the drawn key is the PREFIX
 * and the row it was typed against follows it: `msgDraft:<threadId>`,
 * `fsDraft:<feeId>`. A kept record still reads as the canvas's keys, and the
 * suffix is the only thing that makes "with any open draft restored" true of a
 * surface with more than one draft on it.
 */
const kept: Partial<Record<SessionApp, Map<string, string>>> = {}

const keptFor = (app: SessionApp): Map<string, string> => {
  const found = kept[app]
  if (found) return found

  const made = new Map<string, string>()
  kept[app] = made

  return made
}

/** The scoped key a per-row composer registers and restores under. */
export const scopedDraftKey = (key: string, scope: string | number): string =>
  key + ":" + scope

/** The shell's half: what the ended session kept, for the composers to claim. */
export const seedSessionDrafts = (
  app: SessionApp,
  drafts: Record<string, string>
): void => {
  const store = keptFor(app)
  for (const [key, value] of Object.entries(drafts)) {
    if (value) store.set(key, value)
  }
}

/**
 * The first kept draft whose key carries this prefix, with the scope it was
 * typed against — for a composer that has to REOPEN the row before it can show
 * the text. Consumed as it is read.
 *
 * One at a time, because only one thread or one fee row is open at a time: the
 * engine can only ever have kept the one that was open when the session went.
 */
export const takeScopedSessionDraft = (
  app: SessionApp,
  key: string
): { readonly scope: string; readonly value: string } | null => {
  const store = keptFor(app)
  const prefix = key + ":"

  for (const [found, value] of store) {
    if (!found.startsWith(prefix)) continue

    store.delete(found)

    return { scope: found.slice(prefix.length), value }
  }

  return null
}

/**
 * What the shell seeded and no composer has claimed yet.
 *
 * Read by the engine, not by a composer, and for one reason: the live autosave
 * (./store, `writeSessionLiveDrafts`) has to write down every draft this device
 * is keeping, and between a restore and the moment the owning card is opened
 * these are kept HERE and nowhere else. Left out, a reload in that window — and
 * it can be a long window, since the card may be a thread nobody has pressed yet
 * — would find the autosave holding nothing and drop the very words the banner
 * had just promised were restored.
 */
export const readKeptSessionDrafts = (
  app: SessionApp
): Record<string, string> => Object.fromEntries(keptFor(app))

/**
 * Empty it — and NOT only for test hygiene, which is what the open half's
 * `resetSessionDrafts` is for.
 *
 * The open half needs no such call in production: each composer registers its
 * text from an effect and drops it on unmount, so signing out, which unmounts
 * the whole shell, empties it by itself. This half has no owner to do that. What
 * a restore seeds waits here for a card that may never be opened, and this is
 * MODULE state — per page instance, not per session — while both shipped shells
 * sign out in place with no reload. So the words of a session that has ended
 * would still be here for the next one, which `openDrafts` would gather and the
 * autosave would then write down under the NEXT account's name.
 *
 * So the engine calls this at every session boundary it can see, and again on the
 * way in before it seeds anything (./useSessionTimeout). The unclaimed half is
 * kept exactly as long as the session that was handed it.
 */
export const resetKeptSessionDrafts = (app: SessionApp): void => {
  keptFor(app).clear()
}
