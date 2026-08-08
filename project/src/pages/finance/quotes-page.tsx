import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, MoreHorizontal } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { financeService } from '@/services/finance.service'
import { companiesService } from '@/services/companies.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { formatCurrencyCents, formatDate } from '@/lib/format'
import type { Quote, QuoteStatus, Company } from '@/types'

const statusVariants: Record<QuoteStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  draft: 'muted',
  sent: 'info',
  accepted: 'success',
  rejected: 'danger',
  expired: 'muted',
  cancelled: 'muted',
}

export function QuotesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('finance.manage')

  const [status, setStatus] = useState<QuoteStatus | 'all'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [companyId, setCompanyId] = useState('')
  const [companies, setCompanies] = useState<Company[]>([])
  const [submitting, setSubmitting] = useState(false)

  const { data: quotes = [], isLoading } = useQuery({
    queryKey: ['quotes', status],
    queryFn: () => financeService.listQuotes(status),
  })

  useEffect(() => {
    if (formOpen) companiesService.list({}, 1, 100).then((r) => setCompanies(r.data))
  }, [formOpen])

  const handleCreate = async () => {
    if (!companyId) {
      toast({ title: 'Select a client', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const quote = await financeService.createQuote({ company_id: companyId })
      toast({ title: 'Quote created' })
      queryClient.invalidateQueries({ queryKey: ['quotes'] })
      setFormOpen(false)
      setCompanyId('')
      navigate(`/finance/quotes/${quote.id}`)
    } catch {
      toast({ title: 'Failed to create quote', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const columns: Column<Quote>[] = useMemo(() => [
    { key: 'quote_number', header: 'Number', render: (r) => <span className="font-medium text-foreground">{r.quote_number}</span> },
    { key: 'company', header: 'Client', render: (r) => <span className="text-muted-foreground">{r.company?.name ?? '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge variant={statusVariants[r.status]}>{r.status}</StatusBadge> },
    { key: 'issue_date', header: 'Issued', render: (r) => <span className="text-muted-foreground">{formatDate(r.issue_date)}</span> },
    { key: 'total', header: 'Total', render: (r) => <span className="font-medium text-foreground">{formatCurrencyCents(r.total_cents, r.currency)}</span> },
    {
      key: 'actions', header: '', width: '40px',
      render: (r) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => e.stopPropagation()}><MoreHorizontal className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onClick={() => navigate(`/finance/quotes/${r.id}`)}>Open</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ], [navigate])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quotes"
        description="Quotes and proposals sent to clients"
        actions={canManage ? <Button onClick={() => setFormOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New quote</Button> : undefined}
      />

      <Select value={status} onValueChange={(v) => setStatus(v as QuoteStatus | 'all')}>
        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All statuses</SelectItem>
          <SelectItem value="draft">Draft</SelectItem>
          <SelectItem value="sent">Sent</SelectItem>
          <SelectItem value="accepted">Accepted</SelectItem>
          <SelectItem value="rejected">Rejected</SelectItem>
          <SelectItem value="expired">Expired</SelectItem>
          <SelectItem value="cancelled">Cancelled</SelectItem>
        </SelectContent>
      </Select>

      {isLoading ? (
        <LoadingState label="Loading quotes..." />
      ) : (
        <DataTable
          columns={columns}
          data={quotes}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/finance/quotes/${r.id}`)}
          emptyTitle="No quotes yet"
          emptyDescription="Create a quote to send to a client."
        />
      )}

      <FormDrawer open={formOpen} onOpenChange={setFormOpen} title="New quote" onSubmit={handleCreate} submitting={submitting} submitLabel="Create">
        <div className="space-y-2">
          <Label>Client</Label>
          <Select value={companyId} onValueChange={setCompanyId}>
            <SelectTrigger><SelectValue placeholder="Select a client" /></SelectTrigger>
            <SelectContent>
              {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Add line items after creating the quote.</p>
        </div>
      </FormDrawer>
    </div>
  )
}
