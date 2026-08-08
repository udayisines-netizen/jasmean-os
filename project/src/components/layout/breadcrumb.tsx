import { useLocation, Link } from 'react-router-dom'
import { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { allNavItems } from '@/lib/navigation'

export function Breadcrumb() {
  const location = useLocation()

  const crumbs = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean)
    if (segments.length === 0) return [{ label: 'Overview', to: '/' }]

    const result: { label: string; to: string }[] = []
    let path = ''
    for (const seg of segments) {
      path += '/' + seg
      const navItem = allNavItems.find((item) => item.to === path)
      result.push({ label: navItem?.label ?? seg.charAt(0).toUpperCase() + seg.slice(1), to: path })
    }
    return result
  }, [location.pathname])

  return (
    <nav className="flex items-center gap-1.5 text-sm">
      {crumbs.map((crumb, idx) => (
        <span key={crumb.to} className="flex items-center gap-1.5">
          {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />}
          {idx === crumbs.length - 1 ? (
            <span className="font-medium text-foreground">{crumb.label}</span>
          ) : (
            <Link to={crumb.to} className="text-muted-foreground hover:text-foreground">
              {crumb.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  )
}
