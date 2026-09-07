import apiClient from "@/lib/clients/apiClient"
import type { WireSittable } from "@/modules/learn/data/sittable"

/**
 * The papers a student may sit.
 *
 * The lecturer's authored index is scoped to what they TEACH, which is the
 * opposite scope — so this is its own endpoint rather than the same one with a
 * role branch in it. It carries no question and no option: the list is a list,
 * and the paper comes from the exam engine when an attempt starts.
 */

const AUTH = { access_token: true } as const

export const sittableApi = {
  mine: (kind?: "QUIZ" | "EXAM") =>
    apiClient
      .get<{
        data: WireSittable[]
      }>(
        kind === undefined
          ? "/assessments/authored/mine"
          : `/assessments/authored/mine?kind=${kind}`,
        AUTH
      )
      .then((r) => r.data ?? []),
}

export const sittableQueryOptions = {
  mine: (kind?: "QUIZ" | "EXAM") => ({
    queryKey: ["assessments", "sittable", kind ?? "all"] as const,
    queryFn: () => sittableApi.mine(kind),
  }),
}
