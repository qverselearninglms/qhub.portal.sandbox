"use client"

import { PermissionGate } from "@/lib/permissions/PermissionGate"
import { usePermissions } from "@/lib/permissions/usePermissions"
import AcademicSessionPage from "./_components/academic-year/AcademinYearPageContainer"
import AdmissionsPage from "./_components/admissions/AdmissionPageContainer"
import CourseStructurePage from "./_components/course-structure/CourseStructure"
import CourseManagementPage from "./_components/courses-management/CourseManagement"
import AcademicStructurePage from "./_components/academic-structure/AcademicStructure"
import { RegistrationFormScreen } from "@/modules/registration-form/components/RegistrationFormScreen"

// ========== ACADEMIC SESSION SHELL ==========
// Requires: departments:manage (permission 10) or a dedicated academics:configure permission
export function AcademicSessionShell() {
  const { can } = usePermissions()

  // For dedicated permission, you would add "academics:configure" to allPermissions
  const canManage = can({ resource: "academics", action: "configure" })

  return (
    <div className="space-y-8">
      <PermissionGate require={{ resource: "academics", action: "configure" }}>
        <AcademicSessionPage canManage={canManage} />
      </PermissionGate>
    </div>
  )
}

// ========== ADMISSIONS SHELL ==========
// Requires: admissions:manage (permission 28) or students:admit (ID 13)
export function AdmissionsShell() {
  const { can } = usePermissions()

  // Use dedicated admissions permission (or fallback to students:admit)
  const canManage =
    can({ resource: "admissions", action: "manage" }) ||
    can({ resource: "students", action: "admit" })

  return (
    <div className="space-y-8">
      <PermissionGate
        require={[
          { resource: "admissions", action: "manage" },
          { resource: "students", action: "admit" },
        ]}
        mode="any"
      >
        <AdmissionsPage canManage={canManage} />
      </PermissionGate>
    </div>
  )
}

// ========== REGISTRATION FORM SHELL ==========
// Requires: admissions:manage — the same gate the builder's own API enforces.
//
// NOT a console screen, though BUILD_ORDER heads Phase 9A "builder console
// screen" and the canvas draws a console breadcrumb. Every one of the twenty-one
// shipped builder routes is tenant-host under `auth:api`, gated in-controller on
// `admissions.manage` (GuardsTheRegistry::PERMISSION), and the console cannot
// reach them: ResolveTenant unbinds the tenant connection on the platform host
// by design, so RegistrationFormDefaults::forInstitution() cannot run there, and
// routes/api/platform.php carries no registration-form route at all.
//
// The console's own admission-list route states the principle: "the registrar
// owns that list, and the two writing verbs stay on the tenant host where the
// registrar is." The form is the same registrar's tool, so it sits here, beside
// AdmissionsShell and on the same permission.
export function RegistrationFormShell() {
  return (
    <div className="space-y-8">
      <PermissionGate
        require={[
          { resource: "admissions", action: "manage" },
          { resource: "students", action: "admit" },
        ]}
        mode="any"
      >
        <RegistrationFormScreen />
      </PermissionGate>
    </div>
  )
}

// ========== COURSE STRUCTURE SHELL ==========
// Requires: course_structure:manage (permission 29)
export function CourseStructureShell() {
  const { can } = usePermissions()

  // Use course_structure:manage (ID 29) or dedicated permission if added
  const canManage = can({ resource: "course_structure", action: "manage" })

  return (
    <div className="space-y-8">
      <PermissionGate
        require={{ resource: "course_structure", action: "manage" }}
      >
        <CourseStructurePage canManage={canManage} />
      </PermissionGate>
    </div>
  )
}

// ========== ACADEMIC STRUCTURE SHELL ==========
// Requires: course_structure:manage (permission 29) — reused rather than a
// new permission since this is a direct extension of the same admin domain.
export function AcademicStructureShell() {
  const { can } = usePermissions()

  const canManage = can({ resource: "course_structure", action: "manage" })

  return (
    <div className="space-y-8">
      <PermissionGate
        require={{ resource: "course_structure", action: "manage" }}
      >
        <AcademicStructurePage canManage={canManage} />
      </PermissionGate>
    </div>
  )
}

// ========== COURSE MANAGEMENT SHELL ==========
// Requires: course_structure:manage (permission 29) or a dedicated course_management:manage permission
export function CourseManagementShell() {
  const { can } = usePermissions()

  // Use departments:manage permission (ID 10) or a dedicated course management permission
  const canManage = can({ resource: "departments", action: "manage" })

  return (
    <div className="space-y-8">
      <PermissionGate require={{ resource: "departments", action: "manage" }}>
        <CourseManagementPage canManage={canManage} />
      </PermissionGate>
    </div>
  )
}
