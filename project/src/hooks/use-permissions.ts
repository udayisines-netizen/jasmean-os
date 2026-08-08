import { useOrganization } from '@/contexts/org-context'
import { hasPermission, getRoleLabel, type Permission } from '@/lib/permissions'

export function usePermissions() {
  const { role } = useOrganization()

  return {
    can: (permission: Permission) => hasPermission(role, permission),
    role,
    roleLabel: role ? getRoleLabel(role) : null,
  }
}
