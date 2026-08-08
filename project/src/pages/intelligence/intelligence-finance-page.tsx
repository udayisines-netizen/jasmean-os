import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { LoadingState } from '@/components/shared/states'
import { financeService } from '@/services/finance.service'
import { formatCurrencyCents } from '@/lib/format'

export function IntelligenceFinancePage() {
  const { data, isLoading } = useQuery({ queryKey: ['intel-finance-page'], queryFn: () => financeService.getOverview() })

  if (isLoading) return <LoadingState label="Loading finance intelligence..." />

  const margin = (data?.revenue_cents ?? 0) - (data?.expenses_cents ?? 0)

  return (
    <div className="space-y-6">
      <PageHeader title="Finance intelligence" description="Revenue, margin, and recurring revenue trends" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Revenue collected" value={formatCurrencyCents(data?.revenue_cents ?? 0)} />
        <StatCard label="Outstanding" value={formatCurrencyCents(data?.outstanding_cents ?? 0)} />
        <StatCard label="Overdue" value={formatCurrencyCents(data?.overdue_cents ?? 0)} />
        <StatCard label="Expenses (this month)" value={formatCurrencyCents(data?.expenses_cents ?? 0)} />
        <StatCard label="MRR" value={formatCurrencyCents(data?.mrr_cents ?? 0)} />
        <StatCard label="ARR" value={formatCurrencyCents(data?.arr_cents ?? 0)} />
        <StatCard label="Operational margin (this month)" value={formatCurrencyCents(margin)} />
      </div>
    </div>
  )
}
