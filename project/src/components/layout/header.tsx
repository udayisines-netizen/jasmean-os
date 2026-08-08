import { Breadcrumb } from '@/components/layout/breadcrumb'
import { NotificationsBell } from '@/components/layout/notifications-bell'
import { UserMenu } from '@/components/layout/user-menu'
import { ThemeSwitcher } from '@/components/layout/theme-switcher'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function Header({ onOpenCommand }: { onOpenCommand: () => void }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-6">
      <Breadcrumb />
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="h-8 w-56 justify-start gap-2 text-muted-foreground"
          onClick={onOpenCommand}
        >
          <Search className="h-3.5 w-3.5" />
          <span className="text-xs">Search...</span>
          <kbd className="ml-auto rounded bg-secondary px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
            ⌘K
          </kbd>
        </Button>
        <NotificationsBell />
        <ThemeSwitcher />
        <div className="mx-1 h-5 w-px bg-border" />
        <UserMenu />
      </div>
    </header>
  )
}
