import type { Role } from '@/types'

export type Permission =
  | 'overview.view'
  | 'sales.view'
  | 'sales.manage'
  | 'clients.view'
  | 'clients.manage'
  | 'delivery.view'
  | 'delivery.manage'
  | 'finance.view'
  | 'finance.manage'
  | 'team.view'
  | 'team.manage'
  | 'intelligence.view'
  | 'settings.view'
  | 'settings.manage'

const ALL_PERMISSIONS: Permission[] = [
  'overview.view',
  'sales.view', 'sales.manage',
  'clients.view', 'clients.manage',
  'delivery.view', 'delivery.manage',
  'finance.view', 'finance.manage',
  'team.view', 'team.manage',
  'intelligence.view',
  'settings.view', 'settings.manage',
]

const rolePermissions: Record<Role, Permission[]> = {
  owner: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS.filter((p) => p !== 'settings.manage'),
  sales: ['overview.view', 'sales.view', 'sales.manage', 'intelligence.view'],
  project_manager: ['overview.view', 'clients.view', 'clients.manage', 'delivery.view', 'delivery.manage', 'intelligence.view'],
  finance: ['overview.view', 'finance.view', 'finance.manage', 'intelligence.view'],
  member: ['overview.view', 'delivery.view'],
  viewer: ['overview.view', 'sales.view', 'clients.view', 'delivery.view', 'finance.view', 'team.view', 'intelligence.view', 'settings.view'],
}

export function getPermissions(role: Role): Set<Permission> {
  return new Set(rolePermissions[role] ?? [])
}

export function hasPermission(role: Role | null, permission: Permission): boolean {
  if (!role) return false
  return getPermissions(role).has(permission)
}

export function getRoleLabel(role: Role): string {
  const labels: Record<Role, string> = {
    owner: 'Owner',
    admin: 'Admin',
    sales: 'Sales',
    project_manager: 'Project Manager',
    finance: 'Finance',
    member: 'Member',
    viewer: 'Viewer',
  }
  return labels[role]
}
