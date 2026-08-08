import { useQuery } from '@tanstack/react-query'
import { Wallet, Receipt, AlertTriangle, RefreshCw, TrendingUp, CreditCard } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { financeService } from '@/services/finance.service'
import { formatCurrencyCents } from '@/lib/format'

export function FinanceOverviewPage() {
  const { data: overview, isLoading, isError } = useQuery({
    queryKey: ['finance-overview'],
    queryFn: () => financeService.getOverview(),
  })

  const { data: invoices } = useQuery({
    queryKey: ['finance-recent-invoices'],
    queryFn: () => financeService.listInvoices(),
  })

  const { data: payments } = useQuery({
    queryKey: ['finance-recent-payments'],
    queryFn: () => financeService.listPayments(),
  })

  if (isLoading) return <LoadingState label="Loading finance overview..." />
  if (isError) return <ErrorState message="Failed to load finance overview" />

  return (
    <div className="space-y-6">
      <PageHeader title="Finance" description="Revenue, outstanding balances, and recurring revenue" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue collected" value={formatCurrencyCents(overview?.revenue_cents ?? 0)} icon={Wallet} />
        <StatCard label="Outstanding" value={formatCurrencyCents(overview?.outstanding_cents ?? 0)} icon={Receipt} />
        <StatCard label="Overdue" value={formatCurrencyCents(overview?.overdue_cents ?? 0)} icon={AlertTriangle} />
        <StatCard label="Expenses (this month)" value={formatCurrencyCents(overview?.expenses_cents ?? 0)} icon={CreditCard} />
        <StatCard label="MRR" value={formatCurrencyCents(overview?.mrr_cents ?? 0)} icon={RefreshCw} />
        <StatCard label="ARR" value={formatCurrencyCents(overview?.arr_cents ?? 0)} icon={TrendingUp} />
        <StatCard label="Paid invoices" value={overview?.paid_invoice_count ?? 0} icon={Receipt} />
        <StatCard label="Overdue invoices" value={overview?.overdue_invoice_count ?? 0} icon={AlertTriangle} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-border/60">
          <CardHeader><CardTitle className="text-sm">Recent invoices</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(invoices ?? []).slice(0, 6).map((inv) => (
              <div key={inv.id} className="flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium text-foreground">{inv.invoice_number}</p>
                  <p className="text-xs text-muted-foreground">{inv.company?.name ?? '—'}</p>
                </div>
                <span className="text-muted-foreground">{formatCurrencyCents(inv.total_cents, inv.currency)}</span>
              </div>
            ))}
            {(invoices ?? []).length === 0 && <p className="text-sm text-muted-foreground">No invoices yet.</p>}
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader><CardTitle className="text-sm">Recent payments</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {(payments ?? []).slice(0, 6).map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium text-foreground">{p.invoice?.invoice_number ?? '—'}</p>
                  <p className="text-xs text-muted-foreground">{p.invoice?.company?.name ?? '—'}</p>
                </div>
                <span className="text-success">{formatCurrencyCents(p.amount_cents)}</span>
              </div>
            ))}
            {(payments ?? []).length === 0 && <p className="text-sm text-muted-foreground">No payments recorded yet.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
