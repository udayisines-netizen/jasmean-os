import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ComingLaterProps {
  title: string
  description?: string
  icon?: LucideIcon
}

export function ComingLater({ title, description, icon: Icon }: ComingLaterProps) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      {Icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
          <Icon className="h-7 w-7" />
        </div>
      )}
      <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
        <span className={cn('h-1.5 w-1.5 rounded-full bg-warning')} />
        Coming later
      </div>
      <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  )
}
