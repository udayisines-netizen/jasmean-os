import { useState, useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { StatusBadge } from '@/components/shared/status-badge'
import { StatCard } from '@/components/shared/stat-card'
import { LoadingState } from '@/components/shared/states'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { financeService } from '@/services/finance.service'
import { companiesService } from '@/services/companies.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { formatCurrencyCents, formatDate } from '@/lib/format'
import type { Subscription, BillingInterval, SubscriptionStatus, Company } from '@/types'

const INTERVALS: BillingInterval[] = ['monthly', 'quarterly', 'yearly', 'custom']

const statusVariants: Record<SubscriptionStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  trial: 'info',
  active: 'success',
  paused: 'warning',
  cancelled: 'muted',
  ended: 'muted',
}

export function SubscriptionsPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('finance.manage')

  const [formOpen, setFormOpen] = useState(false)
  const [companies, setCompanies] = useState<Company[]>([])
  const [companyId, setCompanyId] = useState('')
  const [serviceName, setServiceName] = useState('')
  const [amount, setAmount] = useState('')
  const [interval, setInterval] = useState<BillingInterval>('monthly')
  const [submitting, setSubmitting] = useState(false)

  const { data: subscriptions = [], isLoading } = useQuery({
    queryKey: ['subscriptions'],
    queryFn: () => financeService.listSubscriptions(),
  })

  const { data: recurring } = useQuery({
    queryKey: ['recurring-revenue'],
    queryFn: () => financeService.getRecurringRevenue(),
  })

  useEffect(() => {
    if (formOpen) companiesService.list({}, 1, 100).then((r) => setCompanies(r.data))
  }, [formOpen])

  const handleCreate = async () => {
    const amountCents = Math.round(Number(amount) * 100)
    if (!companyId || !serviceName.trim() || !amountCents) {
      toast({ title: 'Client, service name, and amount are required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      await financeService.createSubscription({ company_id: companyId, service_name: serviceName, amount_cents: amountCents, billing_interval: interval, status: 'active' })
      toast({ title: 'Subscription created' })
      queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
      queryClient.invalidateQueries({ queryKey: ['recurring-revenue'] })
      setFormOpen(false)
      setCompanyId(''); setServiceName(''); setAmount(''); setInterval('monthly')
    } catch {
      toast({ title: 'Failed to create subscription', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const columns: Column<Subscription>[] = useMemo(() => [
    { key: 'service', header: 'Service', render: (r) => <span className="font-medium text-foreground">{r.service_name}</span> },
    { key: 'company', header: 'Client', render: (r) => <span className="text-muted-foreground">{r.company?.name ?? '—'}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge variant={statusVariants[r.status]}>{r.status}</StatusBadge> },
    { key: 'interval', header: 'Interval', render: (r) => <span className="text-muted-foreground capitalize">{r.billing_interval}</span> },
    { key: 'amount', header: 'Amount', render: (r) => <span className="font-medium text-foreground">{formatCurrencyCents(r.amount_cents, r.currency)}</span> },
    { key: 'next_billing', header: 'Next billing', render: (r) => <span className="text-muted-foreground">{r.next_billing_date ? formatDate(r.next_billing_date) : '—'}</span> },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscriptions"
        description="Recurring revenue from active client subscriptions"
        actions={canManage ? <Button onClick={() => setFormOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New subscription</Button> : undefined}
      />

      <div className="grid grid-cols-2 gap-4 sm:w-96">
        <StatCard label="MRR" value={formatCurrencyCents(recurring?.mrr_cents ?? 0)} icon={RefreshCw} />
        <StatCard label="ARR" value={formatCurrencyCents(recurring?.arr_cents ?? 0)} icon={TrendingUp} />
      </div>

      {isLoading ? (
        <LoadingState label="Loading subscriptions..." />
      ) : (
        <DataTable columns={columns} data={subscriptions} rowKey={(r) => r.id} emptyTitle="No subscriptions yet" emptyDescription="Add a recurring service for a client." />
      )}

      <FormDrawer open={formOpen} onOpenChange={setFormOpen} title="New subscription" onSubmit={handleCreate} submitting={submitting} submitLabel="Create">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Client</Label>
            <Select value={companyId} onValueChange={setCompanyId}>
              <SelectTrigger><SelectValue placeholder="Select a client" /></SelectTrigger>
              <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Service name</Label><Input value={serviceName} onChange={(e) => setServiceName(e.target.value)} placeholder="e.g. Website maintenance" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label>Amount</Label><Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="space-y-2">
              <Label>Interval</Label>
              <Select value={interval} onValueChange={(v) => setInterval(v as BillingInterval)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{INTERVALS.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </FormDrawer>
    </div>
  )
}
