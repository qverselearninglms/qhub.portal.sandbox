/**
 * The institution's own chrome — the identity block on the sign-in cards, the
 * student app's rail header, the staff email placeholder — from the tenant
 * record (GET /tenant/public), never from hard-coded seed strings.
 *
 * The canvas's unilag strings are seed data (bundle 60 D12 FALLBACK): the
 * lift reads the tenant's own name, link host, lettermark, short name and
 * email-domain rule.
 */

import { useTenant } from "@/lib/tenant/tenant-context"
import type { TenantBranding } from "@/lib/tenant/types"

/**
 * Bundle 60 D12 FALLBACK (README37:1186-1187), wrap collapsed, by script.
 * Bundle 62 ruling 10 (README38:1348-1349) puts the portal sign-in placeholder
 * on the same rule, and IP38:2217 draws it: "you@" + (domain || "your school's
 * domain").
 */
export const STAFF_EMAIL_PLACEHOLDER_FALLBACK = "you@your school's domain"

/**
 * Bundle 62 ruling 6c (README38:1335-1337), wrap collapsed, by script: the
 * sign-in cards on a host that belongs to no school.
 *
 * B219 §34 REWRITES ITS SECOND SENTENCE, from "the address your institution
 * gave you" to "your school". §34 is a total rule on this surface — "in the
 * institution portal the word is 'school', everywhere a school reads it" —
 * and this string is read by somebody trying to reach a school's portal, so
 * it is inside that scope and not an exception to it.
 *
 * NOTED BECAUSE IT OVERWRITES A PREVIOUSLY RULED STRING rather than filling a
 * gap. B62 6c is quoted verbatim in the bundle it shipped with, so anyone
 * diffing this line against that bundle will find it changed; §34, dated
 * later, is what changed it. The first sentence already said "school" and is
 * untouched, which is itself the argument: the two halves of one sentence
 * pair were naming the same thing two ways.
 */
export const SCHOOL_NOT_FOUND =
  "That address doesn't belong to a school on Qverse. Check the address your school gave you."

/**
 * The initials on the white sign-in tiles: the accent, SA38:54. Bundle 62
 * ruling 7 — the tile stays white and the mark carries the colour — so the
 * portal's tile takes it too, though IP38:55 still draws #0E2A55.
 */
export const SIGN_IN_TILE_INK = "#1D5FBF"

/**
 * A staff email placeholder on the institution's own domain rule (D12).
 *
 * With no rule set the placeholder names no school at all: the hard-coded
 * unilag strings on the canvas are seed data, not a default.
 */
export function staffEmailPlaceholder(domain?: string | null): string {
  const rule = domain?.trim() ?? ""

  return rule === "" ? STAFF_EMAIL_PLACEHOLDER_FALLBACK : `you@${rule}`
}

/**
 * The student app's rail title (bundle 60 STUDENT HEADER): "UNILAG Learning"
 * on the canvas (SA37:152) is "{shortName} Learning" from the tenant record.
 * With no short name set, the institution's full name stands in.
 */
export function learningTitle(
  tenant: Pick<TenantBranding, "name" | "shortName">
): string {
  return `${tenant.shortName ?? tenant.name} Learning`
}

/** What the signed-out cards and the student rail draw of the institution. */
export type TenantChrome = {
  /** The institution's name, as the sign-in cards show it. */
  school: string
  /**
   * The SHORT name — "UNILAG" where `school` is "University of Lagos".
   *
   * Some drawn copy is written with the short form and some with the full
   * one, and the canvases are explicit about which: the Payments and
   * Accommodation not-enabled cards write the full name, while the Messaging
   * card uses `{{ subSchool }}`, which the canvas maps "University of Lagos"
   * -> "UNILAG". A sentence that has to read naturally mid-clause ("Not on
   * UNILAG's plan") wants the short one; a sentence identifying the
   * institution wants the full one.
   *
   * Falls back to the full name when the tenant has no short name set, which
   * is the rule `learningTitle` already applies to the same field — so a
   * school that never set one reads correctly rather than reading "'s plan".
   */
  short: string
  /**
   * The address links actually use (Q13): the served host until D5 is
   * switched on. "" when the institution has no primary domain, and then no
   * address line is drawn (drawsHost).
   */
  host: string
  /** Q4 initials, computed by the API with the emails' own rule. */
  lettermark: string
  learningTitle: string
  staffEmailPlaceholder: string

  /**
   * The school's own mark, or null.
   *
   * B219 §25 ask 4 — THE APPLICANT'S CHROME WAS SHOWING QVERSE'S LOGO. The
   * admission form keeps the portal chrome, which is right, but its NavBar
   * carried a hard-coded `/logo/logo-mark.png`: an applicant filling in a
   * school's form was looking at the platform's mark where the school's
   * belongs.
   *
   * NULL IS DRAWN AS NO LOGO, NOT AS A PLACEHOLDER. A school that has not
   * uploaded one gets its name, on the same rule the identity block already
   * follows — draw no identity rather than one that is not this one.
   */
  logoUrl: string | null

  /**
   * The institution's accent, or null.
   *
   * Taken from the tenant record rather than from a form's Branding tab: the
   * admission form is not a builder form and has no brand of its own, which is
   * §25 ask 3's open question. The tenant's colour is the same school's colour
   * either way, and reading it here does not depend on that answer.
   */
  accent: string | null
}

/**
 * The chrome for a resolved institution, or null with none — then no identity
 * block is drawn at all, rather than a school that is not this one.
 */
export function chromeFor(tenant: TenantBranding | null): TenantChrome | null {
  if (tenant === null) return null

  return {
    school: tenant.name,
    short: tenant.shortName ?? tenant.name,
    host: tenant.linkHost ?? "",
    // Optional on the type: the branding fetch is cached, so a response from
    // before the field shipped may lack it.
    lettermark: tenant.lettermark ?? "",
    learningTitle: learningTitle(tenant),
    staffEmailPlaceholder: staffEmailPlaceholder(tenant.staffEmailDomain),
    logoUrl: tenant.logoUrl,

    /*
     * `primary` IS THE ONE THE CHROME USES. The record carries a small set of
     * brand colours and `sidebar` is a different surface's; picking it here
     * would tint the applicant's nav with the staff rail's colour.
     */
    accent: tenant.branding?.colors?.primary ?? null,
  }
}

/**
 * Whether the identity block draws its lettermark tile: one rule for every
 * card that draws the block. A name with no significant word has no initials,
 * and an empty tile is not drawn.
 */
export function drawsLettermark(
  chrome: Pick<TenantChrome, "lettermark">
): boolean {
  return chrome.lettermark !== ""
}

/**
 * Whether the identity block draws its address line. An institution with no
 * primary domain has no address, and the line collapses — never an empty line
 * under the name (bundle 62 ruling 6e).
 */
export function drawsHost(chrome: Pick<TenantChrome, "host">): boolean {
  return chrome.host !== ""
}

/**
 * What a sign-in card's error slot shows.
 *
 * The card's own line — a check it failed, or the API's refusal — when it has
 * one. Otherwise, on a host where no school resolved, the school-not-found
 * line (bundle 62 ruling 6c): there is nobody here to sign in to.
 */
export function signInErrorLine(
  error: string,
  chrome: Pick<TenantChrome, "school"> | null
): string {
  if (error !== "") return error

  return chrome === null ? SCHOOL_NOT_FOUND : ""
}

/** The current institution's chrome; null on a host with no institution. */
export function useTenantChrome(): TenantChrome | null {
  return chromeFor(useTenant())
}
