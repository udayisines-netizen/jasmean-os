import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Calendar, Clock, MapPin, Video } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { meetingsService } from '@/services/meetings.service'
import { companiesService } from '@/services/companies.service'
import { useToast } from '@/hooks/use-toast'
import { formatDateTime } from '@/lib/format'
import type { Meeting, MeetingStatus } from '@/types'

const statusVariants: Record<MeetingStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  scheduled: 'info',
  completed: 'success',
  cancelled: 'muted',
}

export function MeetingsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState<Partial<Meeting>>({
    title: '',
    scheduled_at: new Date().toISOString().slice(0, 16),
    duration_minutes: 30,
    location: '',
    description: '',
    status: 'scheduled',
  })

  const { data, isLoading } = useQuery({
    queryKey: ['meetings', page],
    queryFn: () => meetingsService.list(page),
  })

  const { data: companiesData } = useQuery({
    queryKey: ['companies-all'],
    queryFn: () => companiesService.list({}, 1, 100),
  })

  const meetings = data?.data ?? []
  const total = data?.total ?? 0
  const companies = companiesData?.data ?? []

  const columns: Column<Meeting>[] = [
    {
      key: 'title',
      header: 'Meeting',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary">
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </div>
          <span className="text-sm font-medium text-foreground">{row.title}</span>
        </div>
      ),
    },
    {
      key: 'scheduled_at',
      header: 'When',
      render: (row) => (
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="h-3.5 w-3.5" /> {formatDateTime(row.scheduled_at)}
        </div>
      ),
    },
    {
      key: 'duration',
      header: 'Duration',
      render: (row) => <span className="text-sm text-muted-foreground">{row.duration_minutes} min</span>,
    },
    {
      key: 'company',
      header: 'Company',
      render: (row) => row.company ? <span className="text-sm text-foreground">{row.company.name}</span> : <span className="text-sm text-muted-foreground">—</span>,
    },
    {
      key: 'location',
      header: 'Location',
      render: (row) => row.location ? (
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" /> {row.location}
        </div>
      ) : <span className="text-sm text-muted-foreground">—</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge variant={statusVariants[row.status]}>{row.status}</StatusBadge>,
    },
  ]

  const set = (key: keyof Meeting, value: string | number | null) => setForm((f) => ({ ...f, [key]: value }))

  const handleSubmit = async () => {
    if (!form.title?.trim()) {
      toast({ title: 'Title is required', variant: 'destructive' })
      return
    }
    if (!form.scheduled_at) {
      toast({ title: 'Date and time are required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      await meetingsService.create({
        ...form,
        scheduled_at: new Date(form.scheduled_at).toISOString(),
      })
      toast({ title: 'Meeting created' })
      setFormOpen(false)
      queryClient.invalidateQueries({ queryKey: ['meetings'] })
      setForm({ title: '', scheduled_at: new Date().toISOString().slice(0, 16), duration_minutes: 30, location: '', description: '', status: 'scheduled' })
    } catch {
      toast({ title: 'Failed to create meeting', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Meetings"
        description="Scheduled meetings and calls"
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" /> New meeting
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState label="Loading meetings..." />
      ) : (
        <DataTable
          columns={columns}
          data={meetings}
          rowKey={(row) => row.id}
          page={page}
          pageSize={20}
          total={total}
          onPageChange={setPage}
          emptyTitle="No meetings yet"
          emptyDescription="Schedule your first meeting to get started."
        />
      )}

      <FormDrawer
        open={formOpen}
        onOpenChange={setFormOpen}
        title="New meeting"
        description="Schedule a meeting with a company or contact"
        onSubmit={handleSubmit}
        submitting={submitting}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Title *</Label>
            <Input value={form.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder="Initial discovery call" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Date & time *</Label>
              <Input
                type="datetime-local"
                value={form.scheduled_at ? new Date(form.scheduled_at).toISOString().slice(0, 16) : ''}
                onChange={(e) => set('scheduled_at', e.target.value ? new Date(e.target.value).toISOString() : null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Duration (min)</Label>
              <Input type="number" min={5} value={form.duration_minutes ?? 30} onChange={(e) => set('duration_minutes', parseInt(e.target.value) || 30)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Company</Label>
            <Select value={form.company_id ?? 'none'} onValueChange={(v) => set('company_id', v === 'none' ? null : v)}>
              <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No company</SelectItem>
                {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Location</Label>
            <Input value={form.location ?? ''} onChange={(e) => set('location', e.target.value)} placeholder="Zoom, Office, Paris..." />
          </div>

          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea value={form.description ?? ''} onChange={(e) => set('description', e.target.value)} placeholder="Meeting agenda..." className="min-h-[80px]" />
          </div>
        </div>
      </FormDrawer>
    </div>
  )
}
