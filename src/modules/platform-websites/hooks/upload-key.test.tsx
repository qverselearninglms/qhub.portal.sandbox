// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import {
  QueryClient,
  QueryClientProvider,
  useIsMutating,
  useMutation,
} from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uploadKey } from "./use-site-mutations"

/**
 * DOES THE PUBLISH GATE'S KEY ACTUALLY MATCH THE UPLOAD'S?
 *
 * B137 §2(c) disables Publish while an upload is pending — section photos,
 * and the logo too since B167 §2 widened it. The shell asks
 * `useIsMutating({ mutationKey: uploadKey })`; `useUploadPhoto` and
 * `useUploadLogo` each register `mutationKey: uploadKey`. They sit two
 * components apart and nothing else connects them.
 *
 * ===================================================================
 * WHY THE BUILDER'S OWN SUITE IS NOT ENOUGH
 * ===================================================================
 * `WebsiteBuilder.test.tsx` mocks `@tanstack/react-query` whole and feeds the
 * count from a `vi.fn()`. That proves the shell REACTS to a count. It cannot
 * prove the count is ever non-zero in the real app — if the two keys
 * disagreed in shape, or react-query matched them differently than assumed,
 * `useIsMutating` would answer 0 for ever, every case in that suite would
 * still pass, and the gate would read as protection while protecting
 * nothing.
 *
 * So this file stands up a REAL client. It deliberately does not render the
 * builder: the claim is about the key, and nothing else should be able to
 * break it.
 */
let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let client: QueryClient

/** Resolvers for the in-flight uploads, filled by their own `mutationFn`. */
let land: Array<() => void> = []

/**
 * `useIsMutating` beside `n` mutations registered the way the hook registers
 * them, each started by its own press.
 *
 * DRIVEN BY A PRESS, not by a callback invoked during render. A first version
 * of this file handed the trigger out through a render-phase prop and read 0
 * where the client itself reported 1 — the impure render, not the key. The
 * count is read off the DOM the component actually drew.
 */
function Gate({ n, keyed }: { n: number; keyed: boolean }) {
  const pending = useIsMutating({ mutationKey: uploadKey })
  const uploads = Array.from({ length: n }, (_, at) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks -- `n` is fixed per mount
    useMutation({
      ...(keyed ? { mutationKey: uploadKey } : {}),
      mutationFn: () =>
        new Promise<void>((resolve) => {
          land[at] = resolve
        }),
    })
  )

  return (
    <div>
      <span data-pending={pending}>{pending}</span>
      {uploads.map((upload, at) => (
        <button key={at} type="button" onClick={() => upload.mutate()}>
          start {at}
        </button>
      ))}
    </div>
  )
}

const count = () =>
  Number(host.querySelector("span")?.getAttribute("data-pending"))

const mount = async (n: number, keyed = true) => {
  land = []

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <Gate n={n} keyed={keyed} />
      </QueryClientProvider>
    )
  })
}

/** One macrotask, which is the grain react-query's notifier batches on. */
const tick = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0))
  })

/**
 * WAIT FOR THE COUNT, rather than for a fixed number of ticks.
 *
 * `notifyManager` batches cache notifications onto a macrotask, so an `act`
 * awaiting only microtasks returns before `useIsMutating` has been told
 * anything. A single `setTimeout(0)` inside the `act` fixed that — and left
 * the file FLAKY: re-running one equivalent mutation three times scored it
 * killed once and survived twice, which is the same test reading 0 where it
 * should read 1 about a third of the time. In CI that is a red build nobody
 * can reproduce.
 *
 * Converging on the value is deterministic in the way that matters: it cannot
 * pass early, and it fails with the count it actually reached.
 */
const until = async (want: number) => {
  for (let tries = 0; tries < 50; tries += 1) {
    if (count() === want) return

    await tick()
  }

  expect(count(), `the gate never reached ${want}`).toBe(want)
}

const press = async (at: number) => {
  await act(async () => {
    Array.from(host.querySelectorAll("button"))
      .find((b) => b.textContent === `start ${at}`)
      ?.click()
  })
}

const settle = async (at: number) => {
  await act(async () => {
    land[at]()
  })
}

beforeEach(() => {
  /*
   * REACT HAS TO KNOW IT IS UNDER `act`, and this is the one file in the
   * module that needs saying so.
   *
   * `useIsMutating` subscribes to the mutation cache through
   * `useSyncExternalStore`. Without this flag React does not flush that
   * subscription's re-render inside `act`, so the component keeps drawing the
   * previous count — and the first version of this file read 0 from the DOM
   * while `client.isMutating({ mutationKey })` reported 1 from the same
   * client. That looked exactly like the defect the file was written to find:
   * a gate whose predicate never fires.
   *
   * The other suites here get away without it because their state changes
   * come from DOM events React itself dispatched, which it flushes anyway.
   */
  ;(
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true

  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  client.clear()
})

describe("the key the publish gate counts", () => {
  it("rises while an upload is in flight and falls when it lands", async () => {
    await mount(1)

    expect(count()).toBe(0)

    await press(0)

    /*
     * THE WHOLE POINT OF THE FILE. If `useIsMutating`'s filter did not match
     * what the upload hooks register this never leaves 0 — and nothing else
     * in the estate would notice.
     */
    await until(1)

    await settle(0)
    await until(0)
  })

  /*
   * COUNTED, NOT A BOOLEAN — §2(c)'s "each upload is independent". Two fields
   * can be in flight together and the gate has to hold until BOTH land, which
   * is why the shell asks `uploads > 0` rather than `=== 1`.
   */
  it("counts two at once and holds until both land", async () => {
    await mount(2)

    await press(0)
    await press(1)

    await until(2)

    await settle(0)
    await until(1)

    await settle(1)
    await until(0)
  })

  /*
   * AND IT DOES NOT COUNT EVERY WRITE. The other site mutations go through
   * `useSiteWrite` without passing it a key, so a section save, a logo
   * REMOVAL or a publish must not hold the gate shut — that would make the
   * builder unusable rather than merely unprotected, and it is the failure a
   * too-broad filter causes. `useSiteWrite` now takes an optional key, which
   * is how the logo UPLOAD joins the count; the test below is what keeps the
   * optional half honest.
   */
  it("ignores a mutation that carries no key", async () => {
    await mount(1, false)

    await press(0)

    /*
      THE MUTATION IS PROVED TO BE IN FLIGHT FIRST. Asserting the filtered
      count is 0 says nothing on its own — it is 0 before the press too, so
      the case would pass just as well if the press had missed the button.
      The client's own unfiltered count is the discriminating half.
    */
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0))
    })

    expect(client.isMutating()).toBe(1)
    expect(count()).toBe(0)

    await settle(0)
  })
})
