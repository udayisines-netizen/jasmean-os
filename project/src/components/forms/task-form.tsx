import { useState, useEffect } from 'react'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { projectTasksService, type TaskInput } from '@/services/project-tasks.service'
import { useToast } from '@/hooks/use-toast'
import type { ProjectTask, TaskStatus, TaskPriority } from '@/types'

export interface TaskFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  task?: ProjectTask | null
  onSaved?: (task: ProjectTask) => void
}

const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
]

const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

export function TaskForm({ open, onOpenChange, projectId, task, onSaved }: TaskFormProps) {
  const [form, setForm] = useState<TaskInput>({
    project_id: projectId,
    title: '',
    description: '',
    status: 'todo',
    priority: 'medium',
    due_date: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (task) {
      setForm({
        project_id: projectId,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        assignee_id: task.assignee_id,
        due_date: task.due_date,
      })
    } else {
      setForm({
        project_id: projectId,
        title: '',
        description: '',
        status: 'todo',
        priority: 'medium',
        due_date: '',
      })
    }
  }, [task, projectId, open])

  const set = (key: keyof TaskInput, value: string | null) =>
    setForm((f) => ({ ...f, [key]: value }))

  const handleSubmit = async () => {
    if (!form.title?.trim()) {
      toast({ title: 'Task title is required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      let saved: ProjectTask
      if (task) {
        saved = await projectTasksService.update(task.id, form)
      } else {
        saved = await projectTasksService.create(form)
      }
      toast({ title: task ? 'Task updated' : 'Task created' })
      onOpenChange(false)
      onSaved?.(saved)
    } catch {
      toast({ title: 'Failed to save task', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={task ? 'Edit task' : 'New task'}
      description={task ? 'Update task information' : 'Create a new task for this project'}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={task ? 'Update' : 'Create'}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Title *</Label>
          <Input value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder="Design homepage mockup" />
        </div>

        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea value={form.description ?? ''} onChange={(e) => set('description', e.target.value || null)} placeholder="Task details..." rows={3} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status ?? 'todo'} onValueChange={(v) => set('status', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {TASK_STATUSES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Priority</Label>
            <Select value={form.priority ?? 'medium'} onValueChange={(v) => set('priority', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Due date</Label>
          <Input type="date" value={form.due_date ?? ''} onChange={(e) => set('due_date', e.target.value || null)} />
        </div>
      </div>
    </FormDrawer>
  )
}
