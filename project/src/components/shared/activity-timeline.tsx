import { useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'
import { FileText, Phone, Mail, Calendar, CheckSquare, RefreshCw, Briefcase } from 'lucide-react'
import type { Activity, ActivityType } from '@/types'
import { UserAvatar } from '@/components/shared/user-avatar'
import { formatDistanceToNow, format } from 'date-fns'
import { fr } from 'date-fns/locale'

const activityIcons: Record<ActivityType, LucideIcon> = {
  note: FileText,
  call: Phone,
  email: Mail,
  meeting: Calendar,
  task: CheckSquare,
  status_change: RefreshCw,
  project_event: Briefcase,
}

const activityColors: Record<ActivityType, string> = {
  note: 'bg-primary/10 text-primary',
  call: 'bg-success/10 text-success',
  email: 'bg-accent/10 text-accent',
  meeting: 'bg-warning/10 text-warning',
  task: 'bg-secondary text-secondary-foreground',
  status_change: 'bg-muted text-muted-foreground',
  project_event: 'bg-primary/10 text-primary',
}

const activityLabels: Record<ActivityType, string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  meeting: 'Meeting',
  task: 'Task',
  status_change: 'Status change',
  project_event: 'Project event',
}

export function ActivityTimeline({ activities }: { activities: Activity[] }) {
  if (activities.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <p className="text-sm text-muted-foreground">No activity yet</p>
      </div>
    )
  }

  return (
    <div className="space-y-0">
      {activities.map((activity, idx) => {
        const Icon = activityIcons[activity.activity_type] ?? FileText
        const colorClass = activityColors[activity.activity_type] ?? 'bg-secondary text-secondary-foreground'
        return (
          <div key={activity.id} className="relative flex gap-3 pb-4">
            {idx < activities.length - 1 && (
              <div className="absolute left-[15px] top-8 h-full w-px bg-border" />
            )}
            <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', colorClass)}>
              <Icon className="h-3.5 w-3.5" />
            </div>
            <div className="flex-1 space-y-0.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">
                  {activity.title ?? activityLabels[activity.activity_type]}
                </span>
                <span className="text-xs text-muted-foreground/70">
                  {formatDistanceToNow(new Date(activity.created_at), { addSuffix: true, locale: fr })}
                </span>
              </div>
              {activity.description && (
                <p className="text-sm text-muted-foreground">{activity.description}</p>
              )}
              <div className="flex items-center gap-1.5 pt-0.5">
                <UserAvatar
                  name={activity.creator?.full_name}
                  email={activity.creator?.email}
                  className="h-4 w-4"
                />
                <span className="text-xs text-muted-foreground">
                  {activity.creator?.full_name ?? activity.creator?.email ?? 'System'}
                </span>
                {activity.activity_type === 'task' && activity.due_date && (
                  <span className="text-xs text-muted-foreground">
                    · Due {format(new Date(activity.due_date), 'dd MMM', { locale: fr })}
                  </span>
                )}
                {activity.activity_type === 'task' && (
                  <span className={cn('text-xs', activity.completed ? 'text-success' : 'text-warning')}>
                    · {activity.completed ? 'Done' : 'Pending'}
                  </span>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export { activityIcons, activityColors, activityLabels }
