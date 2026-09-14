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

/** Bundle 60 D12 FALLBACK (README37:1186-1187), wrap collapsed, by script. */
export const STAFF_EMAIL_PLACEHOLDER_FALLBACK = "you@your school's domain"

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
   * The address links actually use (Q13): the served host until D5 is
   * switched on. "" when the institution has no primary domain.
   */
  host: string
  /** Q4 initials, computed by the API with the emails' own rule. */
  lettermark: string
  learningTitle: string
  staffEmailPlaceholder: string
}

/**
 * The chrome for a resolved institution, or null with none — then no identity
 * block is drawn at all, rather than a school that is not this one.
 */
export function chromeFor(tenant: TenantBranding | null): TenantChrome | null {
  if (tenant === null) return null

  return {
    school: tenant.name,
    host: tenant.linkHost ?? "",
    // Optional on the type: the branding fetch is cached, so a response from
    // before the field shipped may lack it.
    lettermark: tenant.lettermark ?? "",
    learningTitle: learningTitle(tenant),
    staffEmailPlaceholder: staffEmailPlaceholder(tenant.staffEmailDomain),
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

/** The current institution's chrome; null on a host with no institution. */
export function useTenantChrome(): TenantChrome | null {
  return chromeFor(useTenant())
}
