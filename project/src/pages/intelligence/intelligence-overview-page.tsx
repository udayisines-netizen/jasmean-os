import { useQuery } from '@tanstack/react-query'
import { Users, Briefcase, AlertTriangle, Wallet, LifeBuoy, TrendingUp } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { LoadingState } from '@/components/shared/states'
import { intelligenceService } from '@/services/intelligence.service'
import { usePermissions } from '@/hooks/use-permissions'
import { formatCurrencyCents, formatPercent } from '@/lib/format'

export function IntelligenceOverviewPage() {
  const { can } = usePermissions()
  const canViewFinance = can('finance.view')

  const { data: sales, isLoading: l1 } = useQuery({ queryKey: ['intel-sales'], queryFn: () => intelligenceService.getSalesMetrics() })
  const { data: delivery, isLoading: l2 } = useQuery({ queryKey: ['intel-delivery'], queryFn: () => intelligenceService.getDeliveryMetrics() })
  const { data: support, isLoading: l3 } = useQuery({ queryKey: ['intel-support'], queryFn: () => intelligenceService.getSupportMetrics() })
  const { data: finance, isLoading: l4 } = useQuery({ queryKey: ['intel-finance'], queryFn: () => intelligenceService.getFinanceMetrics(), enabled: canViewFinance })

  if (l1 || l2 || l3 || (canViewFinance && l4)) return <LoadingState label="Loading intelligence..." />

  return (
    <div className="space-y-6">
      <PageHeader title="Intelligence" description="Cross-module KPIs, computed server-side from live data" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active clients" value={delivery?.active_client_count ?? 0} icon={Users} />
        <StatCard label="Open pipeline" value={formatCurrencyCents(sales?.open_pipeline_value_cents ?? 0)} icon={Briefcase} />
        <StatCard label="Overdue tasks" value={delivery?.overdue_task_count ?? 0} icon={AlertTriangle} />
        <StatCard label="Open tickets" value={support?.open_ticket_count ?? 0} icon={LifeBuoy} />
        {canViewFinance && <StatCard label="MRR" value={formatCurrencyCents(finance?.mrr_cents ?? 0)} icon={Wallet} />}
        {canViewFinance && <StatCard label="Outstanding" value={formatCurrencyCents(finance?.outstanding_cents ?? 0)} icon={Wallet} />}
        <StatCard label="Lead conversion" value={formatPercent(sales?.conversion_rate ?? 0)} icon={TrendingUp} />
        <StatCard label="Task completion" value={formatPercent(delivery?.completion_rate ?? 0)} icon={TrendingUp} />
      </div>
    </div>
  )
}
