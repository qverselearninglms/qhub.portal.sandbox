import apiClient from "@/lib/clients/apiClient"
import {
  createDepartmentSchema,
  createFacultySchema,
  setDepartmentActiveSchema,
} from "@/modules/platform-structure/schemas"
import type {
  StructureDepartmentWritten,
  StructureFaculty,
} from "@/modules/platform-structure/types"

/**
 * The console's four faculties-and-departments calls — B139 §6b.
 *
 * ===================================================================
 * TWO GRANTS, AND NEITHER IS THE PROGRAMME TAB'S
 * ===================================================================
 * The read is `infrastructure.read` and all three writes are
 * `infrastructure.manage` (`routes/api/platform.php`) — the pair the drawer's
 * other per-school settings use, held by OWNER and Onboarding, which is who
 * provisions a school. The console has no `academics.*` family to put this
 * behind.
 *
 * That is NOT the grant on `GET …/departments`, which the programme dialog's
 * picker reads behind `programmes.read`. So an operator can be able to choose
 * a department and unable to open the tab that makes one, and the other way
 * round. The two reads stay in two modules for that reason.
 *
 * ===================================================================
 * THE ENVELOPES, WHICH ARE NOT ALL THE SAME
 * ===================================================================
 * The read and both creates answer `{ data: … }`; the toggle answers
 * `{ data: … }` too; the delete answers 204 with no body at all. Unwrapped
 * here, once, so nothing above this file knows a read's shape from a write's.
 *
 * ===================================================================
 * THE `code` BOTH CREATES SEND IS TYPED BY THE OPERATOR
 * ===================================================================
 * Both create requests declare `'code' => ['required', 'string', 'max:10',
 * 'unique:…,code']` (`CreateFacultyRequest`, `CreateDepartmentRequest`, read
 * by `TenantStructureService::validate()`), and the column is NOT NULL, so a
 * POST carrying only a name is a 422 on `code`. §6b draws no field for it —
 * `Programmes.dc.html:44/:53` is one text box and one select — so the surface
 * carries a Code input that the canvas does not: a DELIBERATE deviation the
 * user sanctioned, on the grounds that the school's OWN equivalent dialogs
 * collect the same value, with the examples "Faculty of Science (code: SCI)"
 * and "Department of Computer Science (code: CSC)", and that the school's own
 * screens display it (`FacultiesPanel.tsx:164` renders `{faculty.code}`).
 *
 * NOTHING HERE DERIVES OR NORMALISES IT. An earlier pass invented a code from
 * the name out of sight; measured against real names that rule produced
 * "Agriculture" → AGRICULTUR and "Computer Science" → CS, which disagrees with
 * the school's documented convention in both of the only two examples that
 * exist — and the value is permanent and on display. So the operator types it
 * and it goes up exactly as typed; the schema's `.trim()` is the only thing
 * that touches it, matching Laravel's own TrimStrings.
 *
 * A BLANK OR TAKEN CODE IS THE SERVER'S REFUSAL, not this client's. Neither
 * has a drawn sentence, and the 422's own words reach the add row's error slot
 * through `envelopeMessage`.
 *
 * ===================================================================
 * THE WRITES ARE `async` SO A SCHEMA REFUSAL IS A REJECTION
 * ===================================================================
 * The parse runs before the request, which is the point of it — but in a plain
 * arrow it throws SYNCHRONOUSLY, past any `.catch()` the caller attached to
 * the returned promise. The programmes service beside this one carries the
 * same note for the same reason.
 */

const AUTH = { access_token: true } as const

/** `/api/v1` is already in the client's base URL. */
const base = (tenantId: number) => `/platform/tenants/${tenantId}`

export const platformStructureService = {
  /**
   * Every faculty with its departments, each department with its programme
   * count. Needs `infrastructure.read`.
   */
  read: (tenantId: number): Promise<StructureFaculty[]> =>
    apiClient
      .get<{
        data: StructureFaculty[]
      }>(`${base(tenantId)}/structure`, AUTH)
      .then((answer) => answer.data),

  /**
   * Add a faculty — §6b, "add by name", plus the code the operator typed.
   * Needs `infrastructure.manage`.
   *
   * THE CODE IS COLLECTED AND SENT UNCHANGED — see the header for why the
   * field exists at all and why nothing derives it.
   *
   * THE NAME IS SENT WITHOUT THE "Faculty of" PREFIX, which §6b adds on
   * display only. `typedFacultyName` has already stripped one the operator
   * typed back in.
   */
  createFaculty: async (
    tenantId: number,
    name: string,
    code: string
  ): Promise<StructureFaculty> => {
    const body = createFacultySchema.parse({ name, code })

    return apiClient
      .post<{
        data: StructureFaculty
      }>(`${base(tenantId)}/faculties`, body, AUTH)
      .then((answer) => answer.data)
  },

  /**
   * Add a department — §6b, "add with name + faculty", plus the same typed
   * code. The two uniqueness namespaces are the server's and separate
   * (`unique:faculties,code` and `unique:departments,code`).
   */
  createDepartment: async (
    tenantId: number,
    facultyId: number,
    name: string,
    code: string
  ): Promise<StructureDepartmentWritten> => {
    const body = createDepartmentSchema.parse({ facultyId, name, code })

    return apiClient
      .post<{
        data: StructureDepartmentWritten
      }>(`${base(tenantId)}/departments`, body, AUTH)
      .then((answer) => answer.data)
  },

  /**
   * §6b's Active/Inactive toggle. A PATCH of one field.
   *
   * IT DETACHES NOTHING. The server writes `is_active` and `updated_at` and
   * no other column, which is what makes §6b's promise true: an inactive
   * department stays on its programmes and only stops being choosable for new
   * ones.
   */
  setDepartmentActive: async (
    tenantId: number,
    departmentId: number,
    isActive: boolean
  ): Promise<StructureDepartmentWritten> => {
    const body = setDepartmentActiveSchema.parse({ isActive })

    return apiClient
      .patch<{
        data: StructureDepartmentWritten
      }>(`${base(tenantId)}/departments/${departmentId}`, body, AUTH)
      .then((answer) => answer.data)
  },

  /**
   * Remove a faculty — §6b, "only while it has no departments".
   *
   * 204, OR A 409 CARRYING THE DRAWN SENTENCE. The refusal's words are the
   * server's and the surface renders them; nothing here composes a sentence
   * from the `FACULTY_HAS_DEPARTMENTS` code.
   */
  removeFaculty: (tenantId: number, facultyId: number): Promise<void> =>
    apiClient.delete<void>(`${base(tenantId)}/faculties/${facultyId}`, AUTH),
}
