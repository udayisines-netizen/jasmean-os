import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { LoadingState } from '@/components/shared/states'
import { intelligenceService } from '@/services/intelligence.service'
import { formatCurrencyCents, formatPercent } from '@/lib/format'

export function IntelligenceSalesPage() {
  const { data, isLoading } = useQuery({ queryKey: ['intel-sales-page'], queryFn: () => intelligenceService.getSalesMetrics() })

  if (isLoading) return <LoadingState label="Loading sales intelligence..." />

  return (
    <div className="space-y-6">
      <PageHeader title="Sales intelligence" description="Pipeline and prospecting performance" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Leads" value={data?.lead_count ?? 0} />
        <StatCard label="Qualified leads" value={data?.qualified_lead_count ?? 0} />
        <StatCard label="Conversion rate" value={formatPercent(data?.conversion_rate ?? 0)} />
        <StatCard label="Average deal size" value={formatCurrencyCents(data?.average_deal_value_cents ?? 0)} />
        <StatCard label="Open pipeline" value={formatCurrencyCents(data?.open_pipeline_value_cents ?? 0)} />
        <StatCard label="Weighted pipeline" value={formatCurrencyCents(data?.weighted_pipeline_value_cents ?? 0)} />
        <StatCard label="Won deals" value={data?.won_deal_count ?? 0} />
        <StatCard label="Lost deals" value={data?.lost_deal_count ?? 0} />
        <StatCard label="Prospects found" value={data?.prospect_count ?? 0} />
        <StatCard label="Prospects added to CRM" value={data?.prospect_qualified_count ?? 0} />
      </div>
    </div>
  )
}
