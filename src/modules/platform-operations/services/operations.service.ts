import apiClient from "@/lib/clients/apiClient"
import type {
  CourseImportPreview,
  CourseImportResult,
  DirectoryResult,
} from "@/modules/platform-operations/types"

const AUTH = { access_token: true } as const

/** Operations that reach inside an institution's own database. */
export const operationsService = {
  previewCourseImport: async (
    tenantId: number,
    file: File
  ): Promise<CourseImportPreview> => {
    const form = new FormData()
    form.append("file", file)

    return (
      await apiClient.post<{ data: CourseImportPreview }, FormData>(
        `/platform/tenants/${tenantId}/courses/preview`,
        form,
        // Imports run over the network against another database; the client's
        // 10s default is not enough for a real catalogue.
        { ...AUTH, timeout: 120_000 }
      )
    ).data
  },

  importCourses: async (
    tenantId: number,
    file: File
  ): Promise<CourseImportResult> => {
    const form = new FormData()
    form.append("file", file)

    return (
      await apiClient.post<{ data: CourseImportResult }, FormData>(
        `/platform/tenants/${tenantId}/courses/import`,
        form,
        { ...AUTH, timeout: 120_000 }
      )
    ).data
  },

  /**
   * One page of an institution's people.
   *
   * The endpoint pages server-side and names the place in the list two ways:
   * `page` is the 1-based form the console's pager counts in, `offset` the
   * exact one. A caller that sends neither gets the first page.
   */
  directory: (
    tenantId: number,
    params: {
      kind: "lecturers" | "students"
      search?: string
      // The roll's other two narrowings, applied by the server before its
      // limit like `search` — never over the page that comes back. Meaning-
      // less for lecturers, who have neither, and ignored there.
      status?: string
      programme?: string
      limit?: number
      page?: number
      offset?: number
    }
  ): Promise<DirectoryResult> =>
    apiClient.get<DirectoryResult>(`/platform/tenants/${tenantId}/directory`, {
      ...AUTH,
      params,
    }),
}

export const operationsKeys = {
  all: ["platform-operations"] as const,
  directory: (tenantId: number, params: object) =>
    [...operationsKeys.all, "directory", tenantId, params] as const,
}
