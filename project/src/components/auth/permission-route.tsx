import { Navigate } from 'react-router-dom'
import { usePermissions } from '@/hooks/use-permissions'
import type { Permission } from '@/lib/permissions'

export function PermissionRoute({ permission, children }: { permission: Permission; children: React.ReactNode }) {
  const { can, role } = usePermissions()

  if (!role) return <>{children}</>
  if (!can(permission)) return <Navigate to="/" replace />

  return <>{children}</>
}
