import apiClient, {
  createApiMutationOptions,
  createApiQueryOptions,
} from "@/lib/clients/apiClient"
import type {
  Role,
  Permission,
  CreateRolePayload,
  UpdateRolePayload,
  CreatePermissionPayload,
  UpdatePermissionPayload,
  AssignRolesPayload,
  RevokeRolePayload,
  UserRoleSummary,
} from "@/types/roles"
import type { ApiListResponse, ApiSingleResponse } from "@/types/school"

const AUTH = { access_token: true } as const

/**
 * Four calls in this module named routes the API does not have, at any path:
 * `POST /auth/roles/{id}/duplicate`, `GET /auth/roles/{id}/users`,
 * `GET /auth/permissions/{id}` and `DELETE /auth/permissions/{id}`. The
 * router registers index/store/show/update/destroy for roles, index/store/
 * update for permissions, and assign/detach for the pair
 * (qhub_backend_api routes/api/auth.php:53-75) — nothing else. They are gone
 * here, together with the controls that only they served: the role card's
 * Duplicate item, the permission drawer's Delete, and the role detail's Users
 * tab. `GET /users` cannot stand in for that tab: it returns each user's role
 * NAMES rather than ids and is paginated at 100, so populating it would mean
 * walking the whole user table.
 */

// ── Roles ───────────────────────────────────

export const rolesApi = {
  list: async (): Promise<ApiListResponse<Role>> => {
    return apiClient.get<ApiListResponse<Role>>("/auth/roles", AUTH)
  },

  getById: async (id: number): Promise<ApiSingleResponse<Role>> => {
    return apiClient.get<ApiSingleResponse<Role>>(`/auth/roles/${id}`, AUTH)
  },

  create: async (
    payload: CreateRolePayload
  ): Promise<ApiSingleResponse<Role>> => {
    return apiClient.post<ApiSingleResponse<Role>>("/auth/roles", payload, AUTH)
  },

  update: async (
    id: number,
    payload: UpdateRolePayload
  ): Promise<ApiSingleResponse<Role>> => {
    const { permission_ids: _permission_ids, ...rolePayload } = payload
    return apiClient.patch<ApiSingleResponse<Role>>(
      `/auth/roles/${id}`,
      rolePayload,
      AUTH
    )
  },

  delete: async (id: number): Promise<{ message: string }> => {
    return apiClient.delete<{ message: string }>(`/auth/roles/${id}`, AUTH)
  },
}

// ── Permissions ─────────────────────────────

export const permissionsApi = {
  // GET /auth/permissions is paginated server-side (default page size well
  // below the real permission count — confirmed 89 permissions vs. a
  // hardcoded limit=15 here, which silently truncated the admin UI to
  // whatever the first page happened to contain). Page through every
  // result so callers get the full catalog; DataTable already handles
  // client-side pagination/search on top of the full array, matching every
  // other admin list in this app.
  list: async (): Promise<ApiListResponse<Permission>> => {
    const limit = 100
    let page = 1
    let all: Permission[] = []
    for (;;) {
      const res = await apiClient.get<{
        data: Permission[]
        meta: { total: number; page: number; limit: number }
      }>(`/auth/permissions?page=${page}&limit=${limit}`, AUTH)
      all = all.concat(res.data)
      const total = res.meta?.total ?? all.length
      if (all.length >= total || res.data.length === 0) break
      page += 1
    }
    return { data: all, total: all.length }
  },

  create: async (
    payload: CreatePermissionPayload
  ): Promise<ApiSingleResponse<Permission>> => {
    return apiClient.post<ApiSingleResponse<Permission>>(
      "/auth/permissions",
      payload,
      AUTH
    )
  },

  update: async (
    id: number,
    payload: UpdatePermissionPayload
  ): Promise<ApiSingleResponse<Permission>> => {
    return apiClient.patch<ApiSingleResponse<Permission>>(
      `/auth/permissions/${id}`,
      payload,
      AUTH
    )
  },
}

// ── Role-Permission Assignment ──────────────

export const rolePermissionsApi = {
  getForRole: async (roleId: number): Promise<ApiListResponse<Permission>> => {
    const response = await rolesApi.getById(roleId)
    const perms = response.data.permissions ?? []
    return { data: perms, total: perms.length }
  },

  sync: async (
    roleId: number,
    permissionIds: number[]
  ): Promise<ApiSingleResponse<Role>> => {
    return apiClient.post<ApiSingleResponse<Role>>(
      `/auth/roles/${roleId}/permissions`,
      { permissionIds },
      AUTH
    )
  },
}

// ── User-Role Assignment ────────────────────
// listForUser/assign/revoke are real, bruno-documented endpoints
// (Users - {List Roles, Assign Roles, Remove Role}.bru).

export const userRolesApi = {
  listForUser: async (
    userId: number
  ): Promise<ApiListResponse<UserRoleSummary>> => {
    return apiClient.get<ApiListResponse<UserRoleSummary>>(
      `/auth/users/${userId}/roles`,
      AUTH
    )
  },

  assign: async (payload: AssignRolesPayload): Promise<{ message: string }> => {
    return apiClient.post<{ message: string }>(
      `/auth/users/${payload.user_id}/roles`,
      { roleIds: payload.role_ids },
      AUTH
    )
  },

  revoke: async (payload: RevokeRolePayload): Promise<void> => {
    return apiClient.delete<void>(
      `/auth/users/${payload.user_id}/roles/${payload.role_id}`,
      AUTH
    )
  },
}

export const rolesKeys = {
  all: ["roles"] as const,
  list: () => [...rolesKeys.all, "list"] as const,
  detail: (roleId: number) => [...rolesKeys.all, "detail", roleId] as const,
  permissions: (roleId: number) =>
    [...rolesKeys.all, "permissions", roleId] as const,
}

export const permissionsKeys = {
  all: ["permissions"] as const,
  list: () => [...permissionsKeys.all, "list"] as const,
}

export const userRolesKeys = {
  all: ["user-roles"] as const,
  forUser: (userId: number) =>
    [...userRolesKeys.all, "for-user", userId] as const,
}

export const rolesQueryOptions = {
  list: () =>
    createApiQueryOptions({
      queryKey: rolesKeys.list(),
      queryFn: async () => {
        const response = await rolesApi.list()
        return response.data
      },
    }),

  detail: (roleId: number) =>
    createApiQueryOptions({
      queryKey: rolesKeys.detail(roleId),
      queryFn: async () => {
        const response = await rolesApi.getById(roleId)
        return response.data
      },
    }),

  permissions: (roleId: number) =>
    createApiQueryOptions({
      queryKey: rolesKeys.permissions(roleId),
      queryFn: async () => {
        const response = await rolePermissionsApi.getForRole(roleId)
        return response.data
      },
    }),
}

export const permissionsQueryOptions = {
  list: () =>
    createApiQueryOptions({
      queryKey: permissionsKeys.list(),
      queryFn: async () => {
        const response = await permissionsApi.list()
        return response.data
      },
    }),
}

export const userRolesQueryOptions = {
  forUser: (userId: number) =>
    createApiQueryOptions({
      queryKey: userRolesKeys.forUser(userId),
      queryFn: async () => {
        const response = await userRolesApi.listForUser(userId)
        return response.data
      },
    }),
}

export const rolesMutationOptions = {
  create: () =>
    createApiMutationOptions<ApiSingleResponse<Role>, CreateRolePayload>({
      mutationKey: [...rolesKeys.all, "create"],
      mutationFn: rolesApi.create,
    }),

  update: () =>
    createApiMutationOptions<
      ApiSingleResponse<Role>,
      { id: number; payload: UpdateRolePayload }
    >({
      mutationKey: [...rolesKeys.all, "update"],
      mutationFn: ({ id, payload }) => rolesApi.update(id, payload),
    }),

  delete: () =>
    createApiMutationOptions<{ message: string }, number>({
      mutationKey: [...rolesKeys.all, "delete"],
      mutationFn: rolesApi.delete,
    }),

  syncPermissions: () =>
    createApiMutationOptions<
      ApiSingleResponse<Role>,
      { roleId: number; permissionIds: number[] }
    >({
      mutationKey: [...rolesKeys.all, "sync-permissions"],
      mutationFn: ({ roleId, permissionIds }) =>
        rolePermissionsApi.sync(roleId, permissionIds),
    }),
}

export const permissionsMutationOptions = {
  create: () =>
    createApiMutationOptions<
      ApiSingleResponse<Permission>,
      CreatePermissionPayload
    >({
      mutationKey: [...permissionsKeys.all, "create"],
      mutationFn: permissionsApi.create,
    }),

  update: () =>
    createApiMutationOptions<
      ApiSingleResponse<Permission>,
      { id: number; payload: UpdatePermissionPayload }
    >({
      mutationKey: [...permissionsKeys.all, "update"],
      mutationFn: ({ id, payload }) => permissionsApi.update(id, payload),
    }),
}

export const userRolesMutationOptions = {
  assign: () =>
    createApiMutationOptions<{ message: string }, AssignRolesPayload>({
      mutationKey: [...userRolesKeys.all, "assign"],
      mutationFn: userRolesApi.assign,
    }),

  revoke: () =>
    createApiMutationOptions<void, RevokeRolePayload>({
      mutationKey: [...userRolesKeys.all, "revoke"],
      mutationFn: userRolesApi.revoke,
    }),
}
