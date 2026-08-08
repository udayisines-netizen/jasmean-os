import { useState } from 'react'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { companiesService } from '@/services/companies.service'
import { useToast } from '@/hooks/use-toast'
import type { Company, CompanyStatus } from '@/types'

export interface CompanyFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  company?: Company | null
  onSaved?: (company: Company) => void
}

const statuses: CompanyStatus[] = ['prospect', 'qualified', 'client', 'partner', 'inactive']

export function CompanyForm({ open, onOpenChange, company, onSaved }: CompanyFormProps) {
  const [form, setForm] = useState<Partial<Company>>(
    company ?? { name: '', status: 'prospect', industry: '', website: '', email: '', phone: '', city: '', country: '', notes: '' }
  )
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  const set = (key: keyof Company, value: string) => setForm((f) => ({ ...f, [key]: value }))

  const handleSubmit = async () => {
    if (!form.name?.trim()) {
      toast({ title: 'Name is required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      let saved: Company
      if (company) {
        saved = await companiesService.update(company.id, form)
      } else {
        saved = await companiesService.create(form)
      }
      toast({ title: company ? 'Company updated' : 'Company created' })
      onOpenChange(false)
      onSaved?.(saved)
    } catch {
      toast({ title: 'Failed to save company', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={company ? 'Edit company' : 'New company'}
      description={company ? 'Update company information' : 'Create a new company record'}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={company ? 'Update' : 'Create'}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Name *</Label>
          <Input value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} placeholder="Acme Inc." />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Legal name</Label>
            <Input value={form.legal_name ?? ''} onChange={(e) => set('legal_name', e.target.value)} placeholder="Acme Inc. SAS" />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status ?? 'prospect'} onValueChange={(v) => set('status', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {statuses.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Website</Label>
            <Input value={form.website ?? ''} onChange={(e) => set('website', e.target.value)} placeholder="https://acme.com" />
          </div>
          <div className="space-y-1.5">
            <Label>Industry</Label>
            <Input value={form.industry ?? ''} onChange={(e) => set('industry', e.target.value)} placeholder="Technology" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} placeholder="contact@acme.com" />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} placeholder="+33 1 23 45 67 89" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>City</Label>
            <Input value={form.city ?? ''} onChange={(e) => set('city', e.target.value)} placeholder="Paris" />
          </div>
          <div className="space-y-1.5">
            <Label>Country</Label>
            <Input value={form.country ?? ''} onChange={(e) => set('country', e.target.value)} placeholder="France" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>LinkedIn URL</Label>
            <Input value={form.linkedin_url ?? ''} onChange={(e) => set('linkedin_url', e.target.value)} placeholder="https://linkedin.com/company/acme" />
          </div>
          <div className="space-y-1.5">
            <Label>Source</Label>
            <Input value={form.source ?? ''} onChange={(e) => set('source', e.target.value)} placeholder="Referral" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Notes</Label>
          <Textarea value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Internal notes..." className="min-h-[80px]" />
        </div>
      </div>
    </FormDrawer>
  )
}
