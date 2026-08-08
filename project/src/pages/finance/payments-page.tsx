import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { LoadingState } from '@/components/shared/states'
import { financeService } from '@/services/finance.service'
import { formatCurrencyCents, formatDate } from '@/lib/format'
import type { Payment } from '@/types'

export function PaymentsPage() {
  const { data: payments = [], isLoading } = useQuery({
    queryKey: ['all-payments'],
    queryFn: () => financeService.listPayments(),
  })

  const columns: Column<Payment>[] = [
    { key: 'invoice', header: 'Invoice', render: (r) => <span className="font-medium text-foreground">{r.invoice?.invoice_number ?? '—'}</span> },
    { key: 'company', header: 'Client', render: (r) => <span className="text-muted-foreground">{r.invoice?.company?.name ?? '—'}</span> },
    { key: 'amount', header: 'Amount', render: (r) => <span className="font-medium text-success">{formatCurrencyCents(r.amount_cents)}</span> },
    { key: 'method', header: 'Method', render: (r) => <span className="text-muted-foreground capitalize">{r.method.replace('_', ' ')}</span> },
    { key: 'date', header: 'Date', render: (r) => <span className="text-muted-foreground">{formatDate(r.payment_date)}</span> },
    { key: 'reference', header: 'Reference', render: (r) => <span className="text-muted-foreground">{r.reference ?? '—'}</span> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Payments" description="All payments received across invoices" />
      {isLoading ? (
        <LoadingState label="Loading payments..." />
      ) : (
        <DataTable columns={columns} data={payments} rowKey={(r) => r.id} emptyTitle="No payments yet" emptyDescription="Payments recorded against invoices will appear here." />
      )}
    </div>
  )
}
