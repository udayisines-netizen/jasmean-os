import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function LoadingState({ className, label }: { className?: string; label?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground', className)}>
      <Loader2 className="h-4 w-4 animate-spin" />
      {label && <span>{label}</span>}
    </div>
  )
}

export function ErrorState({ message, className }: { message: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center p-8 text-sm text-destructive', className)}>
      {message}
    </div>
  )
}
