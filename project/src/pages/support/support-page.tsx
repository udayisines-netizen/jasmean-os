import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { supportService } from '@/services/support.service'
import { companiesService } from '@/services/companies.service'
import { useToast } from '@/hooks/use-toast'
import { formatDate } from '@/lib/format'
import type { SupportTicket, TicketStatus, TicketPriority, TicketCategory, Company } from '@/types'

const statusVariants: Record<TicketStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  new: 'info', open: 'info', in_progress: 'warning', waiting_client: 'muted', resolved: 'success', closed: 'muted',
}
const priorityVariants: Record<TicketPriority, 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted'> = {
  low: 'muted', normal: 'info', high: 'warning', urgent: 'danger',
}
const CATEGORIES: TicketCategory[] = ['bug', 'change_request', 'question', 'maintenance', 'billing', 'other']

export function SupportPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [status, setStatus] = useState<TicketStatus | 'all'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [companies, setCompanies] = useState<Company[]>([])
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<TicketCategory>('question')
  const [priority, setPriority] = useState<TicketPriority>('normal')
  const [companyId, setCompanyId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { data: tickets = [], isLoading } = useQuery({ queryKey: ['tickets', status], queryFn: () => supportService.list({ status }) })

  useEffect(() => {
    if (formOpen) companiesService.list({}, 1, 100).then((r) => setCompanies(r.data))
  }, [formOpen])

  const handleCreate = async () => {
    if (!subject.trim()) {
      toast({ title: 'Subject is required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const ticket = await supportService.create({ subject, description, category, priority, company_id: companyId || null })
      toast({ title: 'Ticket created' })
      queryClient.invalidateQueries({ queryKey: ['tickets'] })
      setFormOpen(false)
      setSubject(''); setDescription(''); setCompanyId('')
      navigate(`/support/tickets/${ticket.id}`)
    } catch {
      toast({ title: 'Failed to create ticket', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const columns: Column<SupportTicket>[] = useMemo(() => [
    { key: 'subject', header: 'Subject', render: (r) => <span className="font-medium text-foreground">{r.subject}</span> },
    { key: 'company', header: 'Client', render: (r) => <span className="text-muted-foreground">{r.company?.name ?? '—'}</span> },
    { key: 'category', header: 'Category', render: (r) => <StatusBadge variant="muted">{r.category.replace('_', ' ')}</StatusBadge> },
    { key: 'priority', header: 'Priority', render: (r) => <StatusBadge variant={priorityVariants[r.priority]}>{r.priority}</StatusBadge> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge variant={statusVariants[r.status]}>{r.status.replace('_', ' ')}</StatusBadge> },
    { key: 'created', header: 'Opened', render: (r) => <span className="text-muted-foreground">{formatDate(r.created_at)}</span> },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support"
        description="Client support tickets and requests"
        actions={<Button onClick={() => setFormOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New ticket</Button>}
      />

      <Select value={status} onValueChange={(v) => setStatus(v as TicketStatus | 'all')}>
        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="new">New</SelectItem>
          <SelectItem value="open">Open</SelectItem>
          <SelectItem value="in_progress">In progress</SelectItem>
          <SelectItem value="waiting_client">Waiting on client</SelectItem>
          <SelectItem value="resolved">Resolved</SelectItem>
          <SelectItem value="closed">Closed</SelectItem>
        </SelectContent>
      </Select>

      {isLoading ? (
        <LoadingState label="Loading tickets..." />
      ) : (
        <DataTable columns={columns} data={tickets} rowKey={(r) => r.id} onRowClick={(r) => navigate(`/support/tickets/${r.id}`)} emptyTitle="No tickets yet" emptyDescription="Open a ticket to track a client request." />
      )}

      <FormDrawer open={formOpen} onOpenChange={setFormOpen} title="New ticket" onSubmit={handleCreate} submitting={submitting} submitLabel="Create">
        <div className="space-y-4">
          <div className="space-y-2"><Label>Subject</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
          <div className="space-y-2"><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as TicketCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c.replace('_', ' ')}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as TicketPriority)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Client (optional)</Label>
            <Select value={companyId} onValueChange={setCompanyId}>
              <SelectTrigger><SelectValue placeholder="No client" /></SelectTrigger>
              <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
      </FormDrawer>
    </div>
  )
}
