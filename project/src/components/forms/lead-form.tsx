import { useState } from 'react'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { leadsService } from '@/services/leads.service'
import { useToast } from '@/hooks/use-toast'
import type { Lead, LeadStatus } from '@/types'

const statuses: LeadStatus[] = ['new', 'qualified', 'to_contact', 'contacted', 'replied', 'meeting', 'proposal', 'won', 'lost']

export interface LeadFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  lead?: Lead | null
  companyId?: string
  contactId?: string
  onSaved?: (lead: Lead) => void
}

export function LeadForm({ open, onOpenChange, lead, companyId, contactId, onSaved }: LeadFormProps) {
  const [form, setForm] = useState<Partial<Lead>>(
    lead ?? {
      status: 'new',
      score: 50,
      estimated_value: 0,
      source: '',
      company_id: companyId ?? null,
      contact_id: contactId ?? null,
      notes: '',
    }
  )
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  const set = (key: keyof Lead, value: string | number | null) => setForm((f) => ({ ...f, [key]: value }))

  const handleSubmit = async () => {
    setSubmitting(true)
    try {
      let saved: Lead
      if (lead) {
        saved = await leadsService.update(lead.id, form)
      } else {
        saved = await leadsService.create(form)
      }
      toast({ title: lead ? 'Lead updated' : 'Lead created' })
      onOpenChange(false)
      onSaved?.(saved)
    } catch {
      toast({ title: 'Failed to save lead', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={lead ? 'Edit lead' : 'New lead'}
      description={lead ? 'Update lead information' : 'Create a new lead for qualification'}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={lead ? 'Update' : 'Create'}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Source</Label>
            <Input value={form.source ?? ''} onChange={(e) => set('source', e.target.value)} placeholder="Website, Referral..." />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status ?? 'new'} onValueChange={(v) => set('status', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {statuses.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">{s.replace(/_/g, ' ')}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Score (0-100)</Label>
            <Input
              type="number"
              min={0}
              max={100}
              value={form.score ?? 0}
              onChange={(e) => set('score', parseInt(e.target.value) || 0)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Estimated value (€)</Label>
            <Input
              type="number"
              min={0}
              value={form.estimated_value ?? 0}
              onChange={(e) => set('estimated_value', parseFloat(e.target.value) || 0)}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Next action date</Label>
          <Input
            type="datetime-local"
            value={form.next_action_at ? new Date(form.next_action_at).toISOString().slice(0, 16) : ''}
            onChange={(e) => set('next_action_at', e.target.value ? new Date(e.target.value).toISOString() : null)}
          />
        </div>

        <div className="space-y-1.5">
          <Label>Notes</Label>
          <Textarea value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Lead notes..." className="min-h-[80px]" />
        </div>
      </div>
    </FormDrawer>
  )
}
