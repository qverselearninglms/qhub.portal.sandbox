import { redirect } from "next/navigation"

import { legacyResetTarget } from "@/lib/auth/setPassword"

/**
 * The old reset-link path. Reset emails now link to /set-password; emails
 * queued before that change still carry this one, so it forwards the token
 * rather than 404ing a link someone is about to press.
 */
export default async function LegacyResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { token } = await searchParams

  redirect(legacyResetTarget(token))
}
