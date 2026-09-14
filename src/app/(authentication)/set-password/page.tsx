"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useRef, useState } from "react"

import {
  checkSetPasswordToken,
  resetPasswordWithToken,
  type SetPasswordAudience,
} from "@/lib/auth/backendAuth"
import {
  afterSubmit,
  freshLinkPath,
  fromCheck,
  fromCheckFailure,
  initialState,
  signInPath,
  type SetPasswordView,
  type SubmitSettled,
} from "@/lib/auth/setPassword"
import { useTenantChrome } from "@/lib/tenant/chrome"
import { SetPasswordCard } from "@/modules/portal/components/SetPasswordCard"

/**
 * Where a set-password link lands on the school's own host — one page for
 * staff and students (bundle 58 Q5).
 *
 * The token is checked once on load and nothing renders until the answer is
 * in; the answer picks the card (staff or student) and its state. A link with
 * no token is INVALID without asking (Q6), and a link that lapses between
 * load and submit shows EXPIRED at submit.
 */
export default function SetPasswordPage() {
  return (
    // useSearchParams needs a boundary. Nothing renders while it resolves,
    // as nothing renders while the check is in flight.
    <Suspense fallback={null}>
      <SetPassword />
    </Suspense>
  )
}

function SetPassword() {
  const router = useRouter()
  const token = useSearchParams().get("token")
  // The contract's one mapper of the tenant record (§9), as the sign-in cards
  // use it.
  const chrome = useTenantChrome()

  const [view, setView] = useState<SetPasswordView>(() => initialState(token))
  const [line, setLine] = useState<"FAILED" | "TOO_MANY" | null>(null)
  // Set once the password is: whose sign-in "Go to sign in" opens.
  const [done, setDone] = useState<{ audience: SetPasswordAudience } | null>(
    null
  )
  // Refs, not state: a second press in the same tick must see the first, and
  // a remounted effect must not ask twice.
  const checked = useRef(false)
  const pending = useRef(false)

  useEffect(() => {
    if (checked.current || token === null || view.state !== "CHECKING") return

    checked.current = true
    checkSetPasswordToken(token).then(
      (result) => setView(fromCheck(result)),
      () => setView(fromCheckFailure())
    )
  }, [token, view.state])

  const submit = async (password: string) => {
    if (pending.current || token === null) return

    pending.current = true
    let settled: SubmitSettled
    try {
      const result = await resetPasswordWithToken(token, password)
      settled = { ok: true, audience: result.audience }
    } catch (error) {
      settled = { ok: false, error }
    } finally {
      pending.current = false
    }

    const step = afterSubmit(view, settled)
    setView(step.view)
    setLine(step.line)
    setDone(step.done)
  }

  if (view.state === "CHECKING") return null

  return (
    <SetPasswordCard
      audience={view.audience === "STUDENT" ? "student" : "staff"}
      state={view.state}
      institution={chrome?.school ?? ""}
      chrome={chrome}
      line={line}
      done={done !== null}
      onSubmit={(password) => void submit(password)}
      onSignIn={() => router.push(signInPath(done?.audience ?? view.audience))}
      onFreshLink={() => router.push(freshLinkPath(view.audience))}
    />
  )
}
