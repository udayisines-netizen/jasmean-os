import { useState, useEffect } from 'react'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { projectsService, type ProjectInput } from '@/services/projects.service'
import { companiesService } from '@/services/companies.service'
import { useToast } from '@/hooks/use-toast'
import type { Project, ProjectType, ProjectStatus, ProjectPriority, Company } from '@/types'

export interface ProjectFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: Project | null
  companyId?: string | null
  onSaved?: (project: Project) => void
}

const PROJECT_TYPES: { value: ProjectType; label: string }[] = [
  { value: 'website', label: 'Website' },
  { value: 'saas', label: 'SaaS' },
  { value: 'web_app', label: 'Web App' },
  { value: 'automation', label: 'Automation' },
  { value: 'motion', label: 'Motion' },
  { value: 'branding', label: 'Branding' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'other', label: 'Other' },
]

const PROJECT_STATUSES: { value: ProjectStatus; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'active', label: 'Active' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'review', label: 'Review' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

const PRIORITIES: { value: ProjectPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

export function ProjectForm({ open, onOpenChange, project, companyId, onSaved }: ProjectFormProps) {
  const [form, setForm] = useState<ProjectInput>(
    project ?? {
      name: '',
      description: '',
      project_type: 'website',
      status: 'planned',
      priority: 'medium',
      company_id: companyId ?? null,
      start_date: '',
      due_date: '',
      budget: null,
      currency: 'EUR',
      progress: 0,
    }
  )
  const [companies, setCompanies] = useState<Company[]>([])
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      companiesService.list({}, 1, 100).then((r) => setCompanies(r.data))
    }
  }, [open])

  useEffect(() => {
    if (project) {
      setForm({
        name: project.name,
        description: project.description,
        project_type: project.project_type,
        status: project.status,
        priority: project.priority,
        company_id: project.company_id,
        owner_id: project.owner_id,
        start_date: project.start_date,
        due_date: project.due_date,
        budget: project.budget,
        currency: project.currency,
        progress: project.progress,
      })
    } else {
      setForm({
        name: '',
        description: '',
        project_type: 'website',
        status: 'planned',
        priority: 'medium',
        company_id: companyId ?? null,
        start_date: '',
        due_date: '',
        budget: null,
        currency: 'EUR',
        progress: 0,
      })
    }
  }, [project, companyId, open])

  const set = (key: keyof ProjectInput, value: string | number | null) =>
    setForm((f) => ({ ...f, [key]: value }))

  const handleSubmit = async () => {
    if (!form.name?.trim()) {
      toast({ title: 'Project name is required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      let saved: Project
      if (project) {
        saved = await projectsService.update(project.id, form)
      } else {
        saved = await projectsService.create(form)
      }
      toast({ title: project ? 'Project updated' : 'Project created' })
      onOpenChange(false)
      onSaved?.(saved)
    } catch {
      toast({ title: 'Failed to save project', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={project ? 'Edit project' : 'New project'}
      description={project ? 'Update project information' : 'Create a new project'}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={project ? 'Update' : 'Create'}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Name *</Label>
          <Input value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} placeholder="Website redesign for Acme" />
        </div>

        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea value={form.description ?? ''} onChange={(e) => set('description', e.target.value || null)} placeholder="Brief project description..." rows={3} />
        </div>

        <div className="space-y-1.5">
          <Label>Client</Label>
          <Select
            value={form.company_id ?? 'none'}
            onValueChange={(v) => set('company_id', v === 'none' ? null : v)}
          >
            <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No client</SelectItem>
              {companies.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={form.project_type ?? 'other'} onValueChange={(v) => set('project_type', v as ProjectType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROJECT_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Priority</Label>
            <Select value={form.priority ?? 'medium'} onValueChange={(v) => set('priority', v as ProjectPriority)}>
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
          <Label>Status</Label>
          <Select value={form.status ?? 'planned'} onValueChange={(v) => set('status', v as ProjectStatus)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {PROJECT_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Start date</Label>
            <Input type="date" value={form.start_date ?? ''} onChange={(e) => set('start_date', e.target.value || null)} />
          </div>
          <div className="space-y-1.5">
            <Label>Due date</Label>
            <Input type="date" value={form.due_date ?? ''} onChange={(e) => set('due_date', e.target.value || null)} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Budget (€)</Label>
            <Input type="number" min={0} value={form.budget ?? ''} onChange={(e) => set('budget', e.target.value ? parseFloat(e.target.value) : null)} />
          </div>
          <div className="space-y-1.5">
            <Label>Progress (%)</Label>
            <Input type="number" min={0} max={100} value={form.progress ?? 0} onChange={(e) => set('progress', parseInt(e.target.value) || 0)} />
          </div>
        </div>
      </div>
    </FormDrawer>
  )
}
