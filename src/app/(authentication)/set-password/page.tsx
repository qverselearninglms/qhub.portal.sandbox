"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useReducer, useRef, type Dispatch } from "react"

import {
  checkSetPasswordToken,
  resetPasswordWithToken,
} from "@/lib/auth/backendAuth"
import {
  freshLinkPath,
  initialPage,
  setPasswordPage,
  signInPath,
  type SetPasswordEvent,
  type SubmitSettled,
} from "@/lib/auth/setPassword"
import { useTenantChrome } from "@/lib/tenant/chrome"
import { SetPasswordCard } from "@/modules/portal/components/SetPasswordCard"

/**
 * Where a set-password link lands on the school's own host — one page for
 * staff and students (bundle 58 Q5).
 *
 * The token is checked once on load and nothing renders until the answer is
 * in; the answer picks the card (staff or student), its state, and — since
 * phase 4's API — whether the link is an invitation or a reset, which picks
 * the words over the form. A link with no token is INVALID without asking
 * (Q6), and a link that lapses between load and submit shows EXPIRED at
 * submit. A check that cannot be made shows the can't-check line with Retry
 * (bundle 62 ruling 6a).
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

/** Asks the API about the token and hands the answer, or its absence, on. */
async function check(token: string, dispatch: Dispatch<SetPasswordEvent>) {
  try {
    dispatch({ type: "CHECKED", result: await checkSetPasswordToken(token) })
  } catch {
    dispatch({ type: "CHECK_FAILED" })
  }
}

function SetPassword() {
  const router = useRouter()
  const token = useSearchParams().get("token")
  // The contract's one mapper of the tenant record (§9), as the sign-in cards
  // use it.
  const chrome = useTenantChrome()

  const [page, dispatch] = useReducer(setPasswordPage, token, initialPage)
  const { view, line, done } = page
  // Refs as well as page.pending: a second press in the same tick must see the
  // first, and a remounted effect must not ask twice.
  const checked = useRef(false)
  const pending = useRef(false)

  useEffect(() => {
    if (checked.current || token === null || view.state !== "CHECKING") return

    checked.current = true
    void check(token, dispatch)
  }, [token, view.state])

  const retry = async () => {
    if (pending.current || token === null) return

    pending.current = true
    dispatch({ type: "PRESSED" })
    try {
      await check(token, dispatch)
    } finally {
      pending.current = false
    }
  }

  const submit = async (password: string) => {
    if (pending.current || token === null) return

    pending.current = true
    dispatch({ type: "PRESSED" })
    let settled: SubmitSettled
    try {
      const result = await resetPasswordWithToken(token, password)
      settled = { ok: true, audience: result.audience }
    } catch (error) {
      settled = { ok: false, error }
    } finally {
      pending.current = false
    }

    dispatch({ type: "SUBMITTED", settled })
  }

  if (view.state === "CHECKING") return null

  return (
    <SetPasswordCard
      audience={view.audience === "STUDENT" ? "student" : "staff"}
      state={view.state}
      purpose={view.purpose}
      institution={chrome?.school ?? ""}
      chrome={chrome}
      line={line}
      done={done !== null}
      pending={page.pending}
      onSubmit={(password) => void submit(password)}
      onRetry={() => void retry()}
      onSignIn={() => router.push(signInPath(done?.audience ?? view.audience))}
      onFreshLink={() => router.push(freshLinkPath(view.audience))}
    />
  )
}
