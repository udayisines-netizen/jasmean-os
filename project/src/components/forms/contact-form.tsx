import { useState } from 'react'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { contactsService } from '@/services/contacts.service'
import { useToast } from '@/hooks/use-toast'
import type { Contact } from '@/types'

export interface ContactFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contact?: Contact | null
  companyId?: string
  onSaved?: (contact: Contact) => void
}

export function ContactForm({ open, onOpenChange, contact, companyId, onSaved }: ContactFormProps) {
  const [form, setForm] = useState<Partial<Contact>>(
    contact ?? { first_name: '', last_name: '', email: '', phone: '', job_title: '', company_id: companyId ?? null, is_primary: false, notes: '' }
  )
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  const set = (key: keyof Contact, value: string | boolean | null) => setForm((f) => ({ ...f, [key]: value }))

  const handleSubmit = async () => {
    if (!form.first_name?.trim()) {
      toast({ title: 'First name is required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      let saved: Contact
      if (contact) {
        saved = await contactsService.update(contact.id, form)
      } else {
        saved = await contactsService.create(form)
      }
      toast({ title: contact ? 'Contact updated' : 'Contact created' })
      onOpenChange(false)
      onSaved?.(saved)
    } catch {
      toast({ title: 'Failed to save contact', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'New contact'}
      description={contact ? 'Update contact information' : 'Create a new contact record'}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel={contact ? 'Update' : 'Create'}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>First name *</Label>
            <Input value={form.first_name ?? ''} onChange={(e) => set('first_name', e.target.value)} placeholder="Jane" />
          </div>
          <div className="space-y-1.5">
            <Label>Last name</Label>
            <Input value={form.last_name ?? ''} onChange={(e) => set('last_name', e.target.value)} placeholder="Doe" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Job title</Label>
          <Input value={form.job_title ?? ''} onChange={(e) => set('job_title', e.target.value)} placeholder="CEO" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} placeholder="jane@acme.com" />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} placeholder="+33 6 12 34 56 78" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>LinkedIn URL</Label>
          <Input value={form.linkedin_url ?? ''} onChange={(e) => set('linkedin_url', e.target.value)} placeholder="https://linkedin.com/in/janedoe" />
        </div>

        <div className="space-y-1.5">
          <Label>Notes</Label>
          <Textarea value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Internal notes..." className="min-h-[80px]" />
        </div>
      </div>
    </FormDrawer>
  )
}
