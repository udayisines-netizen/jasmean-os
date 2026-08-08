import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

export interface UserAvatarProps {
  name?: string | null
  email?: string | null
  avatarUrl?: string | null
  className?: string
}

function getInitials(name: string | null | undefined, email: string | null | undefined): string {
  if (name) {
    const parts = name.trim().split(/\s+/)
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    return name.slice(0, 2).toUpperCase()
  }
  if (email) return email.slice(0, 2).toUpperCase()
  return '?'
}

export function UserAvatar({ name, email, avatarUrl, className }: UserAvatarProps) {
  return (
    <Avatar className={cn('h-8 w-8', className)}>
      {avatarUrl && <AvatarImage src={avatarUrl} alt={name ?? email ?? ''} />}
      <AvatarFallback className="bg-secondary text-xs font-medium text-secondary-foreground">
        {getInitials(name, email)}
      </AvatarFallback>
    </Avatar>
  )
}
