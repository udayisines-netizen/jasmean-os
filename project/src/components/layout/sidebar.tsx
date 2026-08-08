import { NavLink, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { navigationConfig, type NavEntry, type NavGroup, type NavItem } from '@/lib/navigation'
import { useOrganization } from '@/contexts/org-context'
import { usePermissions } from '@/hooks/use-permissions'

function isGroup(entry: NavEntry): entry is NavGroup {
  return 'group' in entry
}

function NavItemLink({ item }: { item: NavItem }) {
  const location = useLocation()
  const isActive = location.pathname === item.to || (item.to !== '/' && location.pathname.startsWith(item.to))

  return (
    <NavLink
      to={item.to}
      className={cn(
        'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
        isActive
          ? 'bg-secondary text-foreground'
          : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
      )}
    >
      <item.icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
      <span className="truncate">{item.label}</span>
    </NavLink>
  )
}

export function Sidebar() {
  const { organization } = useOrganization()
  const { can } = usePermissions()

  const visibleConfig = navigationConfig
    .map((entry) => {
      if (isGroup(entry)) {
        const items = entry.items.filter((item) => can(item.permission))
        return items.length > 0 ? { ...entry, items } : null
      }
      return can(entry.permission) ? entry : null
    })
    .filter((entry): entry is NavEntry => entry !== null)

  return (
    <aside className="flex h-full w-60 flex-col border-r border-border bg-card">
      {/* Logo / Org name */}
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
          J
        </div>
        <div className="flex flex-col leading-tight">
          <span className="text-sm font-semibold text-foreground">Jasmean OS</span>
          {organization && (
            <span className="text-xs text-muted-foreground">{organization.name}</span>
          )}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto scrollbar-thin p-3">
        {visibleConfig.map((entry, idx) => {
          if (isGroup(entry)) {
            return (
              <div key={entry.group} className="pt-3 first:pt-0">
                <p className="mb-1 px-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
                  {entry.group}
                </p>
                <div className="space-y-0.5">
                  {entry.items.map((item) => (
                    <NavItemLink key={item.to} item={item} />
                  ))}
                </div>
              </div>
            )
          }
          return <div key={entry.to ?? idx} className="space-y-0.5">{<NavItemLink item={entry} />}</div>
        })}
      </nav>
    </aside>
  )
}
