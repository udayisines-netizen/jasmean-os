import { useState, useEffect } from 'react'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { dealsService } from '@/services/deals.service'
import { pipelinesService } from '@/services/pipelines.service'
import { companiesService } from '@/services/companies.service'
import { contactsService } from '@/services/contacts.service'
import { useToast } from '@/hooks/use-toast'
import type { Deal, PipelineStage, Company, Contact } from '@/types'

export interface DealFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  deal?: Deal | null
  companyId?: string
  onSaved?: (deal: Deal) => void
}

export function DealForm({ open, onOpenChange, deal, companyId, onSaved }: DealFormProps) {
  const [form, setForm] = useState<Partial<Deal>>(
    deal ?? {
      title: '',
      value: 0,
      probability: 50,
      status: 'open',
      company_id: companyId ?? null,
      expected_close_date: '',
    }
  )
  const [stages, setStages] = useState<PipelineStage[]>([])
  const [companies, setCompanies] = useState<Company[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      pipelinesService.getDefault().then((p) => {
        if (p) {
          setStages(p.stages)
          if (!deal && !form.stage_id) {
            setForm((f) => ({ ...f, pipeline_id: p.id, stage_id: p.stages[0]?.id ?? null }))
          }
        }
      })
      companiesService.list({}, 1, 100).then((r) => setCompanies(r.data))
    }
  }, [open])

  useEffect(() => {
    if (form.company_id) {
      contactsService.getByCompany(form.company_id).then(setContacts)
    } else {
      setContacts([])
    }
  }, [form.company_id])

  const set = (key: keyof Deal, value: string | number | null) => setForm((f) => ({ ...f, [key]: value }))

  const handleSubmit = async () => {
    if (!form.title?.trim()) {
      toast({ title: 'Title is required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      let saved: Deal
      if (deal) {
        saved = await dealsService.update(deal.id, form)
      } else {
        saved = await dealsService.create(form)
      }
      toast({ title: deal ? 'Deal updated' : 'Deal created' })
      onOpenChange(false)
      onSaved?.(saved)
    } catch {
      toast({ title: 'Failed to save deal', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={deal ? 'Edit deal' : 'New deal'}
      description={deal ? 'Update deal information' : 'Create a new deal in the pipeline'}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={deal ? 'Update' : 'Create'}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Title *</Label>
          <Input value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder="Website redesign for Acme" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Value (€)</Label>
            <Input type="number" min={0} value={form.value ?? 0} onChange={(e) => set('value', parseFloat(e.target.value) || 0)} />
          </div>
          <div className="space-y-1.5">
            <Label>Probability (%)</Label>
            <Input type="number" min={0} max={100} value={form.probability ?? 0} onChange={(e) => set('probability', parseInt(e.target.value) || 0)} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Company</Label>
          <Select
            value={form.company_id ?? 'none'}
            onValueChange={(v) => set('company_id', v === 'none' ? null : v)}
          >
            <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No company</SelectItem>
              {companies.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {contacts.length > 0 && (
          <div className="space-y-1.5">
            <Label>Primary contact</Label>
            <Select
              value={form.primary_contact_id ?? 'none'}
              onValueChange={(v) => set('primary_contact_id', v === 'none' ? null : v)}
            >
              <SelectTrigger><SelectValue placeholder="Select contact" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No contact</SelectItem>
                {contacts.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.first_name} {c.last_name ?? ''}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label>Stage</Label>
          <Select
            value={form.stage_id ?? 'none'}
            onValueChange={(v) => set('stage_id', v === 'none' ? null : v)}
          >
            <SelectTrigger><SelectValue placeholder="Select stage" /></SelectTrigger>
            <SelectContent>
              {stages.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Expected close date</Label>
            <Input
              type="date"
              value={form.expected_close_date ?? ''}
              onChange={(e) => set('expected_close_date', e.target.value || null)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status ?? 'open'} onValueChange={(v) => set('status', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="won">Won</SelectItem>
                <SelectItem value="lost">Lost</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </FormDrawer>
  )
}
