import { useState, useEffect, useMemo } from 'react'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { contractsService } from '@/services/contracts.service'
import { companiesService } from '@/services/companies.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { formatCurrencyCents, formatDate } from '@/lib/format'
import type { Contract, ContractStatus, Company } from '@/types'

const statusVariants: Record<ContractStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  draft: 'muted', sent: 'info', signed: 'success', active: 'success', expired: 'warning', terminated: 'danger', cancelled: 'muted',
}

export function ContractsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('clients.manage')

  const [formOpen, setFormOpen] = useState(false)
  const [companies, setCompanies] = useState<Company[]>([])
  const [title, setTitle] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { data: contracts = [], isLoading } = useQuery({ queryKey: ['contracts'], queryFn: () => contractsService.list() })

  useEffect(() => {
    if (formOpen) companiesService.list({}, 1, 100).then((r) => setCompanies(r.data))
  }, [formOpen])

  const handleCreate = async () => {
    if (!title.trim() || !companyId) {
      toast({ title: 'Title and client are required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      await contractsService.create({ title, company_id: companyId })
      toast({ title: 'Contract created' })
      queryClient.invalidateQueries({ queryKey: ['contracts'] })
      setFormOpen(false)
      setTitle(''); setCompanyId('')
    } catch {
      toast({ title: 'Failed to create contract', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const columns: Column<Contract>[] = useMemo(() => [
    { key: 'reference', header: 'Reference', render: (r) => <span className="font-medium text-foreground">{r.reference_number}</span> },
    { key: 'title', header: 'Title', render: (r) => <span className="text-foreground">{r.title}</span> },
    { key: 'company', header: 'Client', render: (r) => <span className="text-muted-foreground">{r.company?.name ?? '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge variant={statusVariants[r.status]}>{r.status}</StatusBadge> },
    { key: 'end_date', header: 'End date', render: (r) => <span className="text-muted-foreground">{r.end_date ? formatDate(r.end_date) : '—'}</span> },
    { key: 'value', header: 'Value', render: (r) => <span className="font-medium text-foreground">{r.value_cents != null ? formatCurrencyCents(r.value_cents, r.currency) : '—'}</span> },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contracts"
        description="Client contracts and agreements"
        actions={canManage ? <Button onClick={() => setFormOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New contract</Button> : undefined}
      />

      {isLoading ? (
        <LoadingState label="Loading contracts..." />
      ) : (
        <DataTable columns={columns} data={contracts} rowKey={(r) => r.id} emptyTitle="No contracts yet" emptyDescription="Create a contract for a client." />
      )}

      <FormDrawer open={formOpen} onOpenChange={setFormOpen} title="New contract" onSubmit={handleCreate} submitting={submitting} submitLabel="Create">
        <div className="space-y-4">
          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="space-y-2">
            <Label>Client</Label>
            <Select value={companyId} onValueChange={setCompanyId}>
              <SelectTrigger><SelectValue placeholder="Select a client" /></SelectTrigger>
              <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
      </FormDrawer>
    </div>
  )
}
