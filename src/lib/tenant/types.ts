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
}
