/** Colour roles the portal knows how to theme with. */
export type TenantBrandColors = {
  primary?: string
  accent?: string
  sidebar?: string
}

export type TenantBrandingConfig = {
  colors?: TenantBrandColors
  fontFamily?: string | null
}

/**
 * An open platform incident this institution is caught in (B67-16).
 *
 * Served on /tenant/public beside maintenance, and for the same reason: the
 * portal has to be able to say what is wrong on a page that renders before any
 * session exists. Carries the reference, the severity and the status — never
 * the internal detail, which is written for the platform team.
 */
export type TenantIncident = {
  reference: string
  title: string
  severity: string
  status: string
  startedAt: string | null
}

/** Public branding for an institution — safe to show a signed-out visitor. */
export type TenantBranding = {
  name: string
  slug: string
  logoUrl: string | null
  supportEmail: string | null
  supportPhone: string | null
  tagline?: string | null
  websiteUrl?: string | null
  branding?: TenantBrandingConfig | null
  /**
   * The institution's staff email domain rule (D12), or null when unset.
   * Optional: the server fetch is cached, so an older response may lack it.
   */
  staffEmailDomain?: string | null
  /**
   * What the student app's header calls the institution ("{shortName}
   * Learning"), or null when unset.
   */
  shortName?: string | null
  /**
   * The institution's initials by the Q4 rule, computed by the API so the
   * page and the emails agree. "" when the name has no significant word.
   */
  lettermark?: string
  /**
   * The host emailed links open on (Q13), or null with no primary domain.
   */
  linkHost?: string | null
  /**
   * Open platform incidents this institution is caught in, severest first
   * (B67-16). The API has served these since the platform-operations work
   * landed; this type is the only thing between that payload and the shell,
   * and until now the cast below dropped them on the floor.
   *
   * Optional for the same reason staffEmailDomain is: the server fetch is
   * cached, so an older response may lack the field entirely.
   */
  incidents?: TenantIncident[]
}
