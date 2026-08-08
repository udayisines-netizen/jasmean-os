import { ComingLater } from '@/components/shared/coming-later'
import type { LucideIcon } from 'lucide-react'

export function ComingLaterPage({ title, description, icon }: { title: string; description?: string; icon?: LucideIcon }) {
  return <ComingLater title={title} description={description} icon={icon} />
}
