import { useState } from 'react'
import { FileText, Phone, Mail, Calendar, CheckSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { ActivityType } from '@/types'
import { activitiesService } from '@/services/activities.service'
import { useToast } from '@/hooks/use-toast'

interface ActivityQuickCreateProps {
  entityType: 'company' | 'contact' | 'lead' | 'deal' | 'project'
  entityId: string
  onCreated?: () => void
}

const typeConfig: { type: ActivityType; label: string; icon: typeof FileText }[] = [
  { type: 'note', label: 'Note', icon: FileText },
  { type: 'call', label: 'Call', icon: Phone },
  { type: 'email', label: 'Email', icon: Mail },
  { type: 'meeting', label: 'Meeting', icon: Calendar },
  { type: 'task', label: 'Task', icon: CheckSquare },
]

export function ActivityQuickCreate({ entityType, entityId, onCreated }: ActivityQuickCreateProps) {
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<ActivityType>('note')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  const handleSubmit = async () => {
    setSubmitting(true)
    try {
      await activitiesService.create({
        activity_type: type,
        title: title || undefined,
        description: description || undefined,
        [`${entityType}_id`]: entityId,
        due_date: type === 'task' && dueDate ? new Date(dueDate).toISOString() : undefined,
      })
      toast({ title: 'Activity added' })
      setTitle('')
      setDescription('')
      setDueDate('')
      setOpen(false)
      onCreated?.()
    } catch {
      toast({ title: 'Failed to add activity', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {typeConfig.map(({ type: t, label, icon: Icon }) => (
          <Button
            key={t}
            variant="outline"
            size="sm"
            className={cn('h-7 gap-1.5 text-xs', type === t && 'border-primary bg-primary/5')}
            onClick={() => { setType(t); setOpen(true) }}
          >
            <Icon className="h-3 w-3" />
            {label}
          </Button>
        ))}
      </div>

      {open && (
        <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">
              {typeConfig.find((t) => t.type === type)?.label}
            </span>
            <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Title</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`${type === 'note' ? 'Note' : type.charAt(0).toUpperCase() + type.slice(1)} title...`}
              className="h-8 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Description</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add details..."
              className="min-h-[60px] text-sm"
            />
          </div>

          {type === 'task' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Due date</Label>
              <Input
                type="datetime-local"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
          )}

          <Button size="sm" className="w-full" onClick={handleSubmit} disabled={submitting}>
            Add {typeConfig.find((t) => t.type === type)?.label}
          </Button>
        </div>
      )}
    </div>
  )
}
