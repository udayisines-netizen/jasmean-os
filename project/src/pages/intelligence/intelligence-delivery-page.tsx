import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { LoadingState } from '@/components/shared/states'
import { intelligenceService } from '@/services/intelligence.service'
import { formatPercent } from '@/lib/format'

export function IntelligenceDeliveryPage() {
  const { data, isLoading } = useQuery({ queryKey: ['intel-delivery-page'], queryFn: () => intelligenceService.getDeliveryMetrics() })

  if (isLoading) return <LoadingState label="Loading delivery intelligence..." />

  return (
    <div className="space-y-6">
      <PageHeader title="Delivery intelligence" description="Project and task throughput" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active clients" value={data?.active_client_count ?? 0} />
        <StatCard label="Onboarding clients" value={data?.onboarding_client_count ?? 0} />
        <StatCard label="Churned clients" value={data?.churned_client_count ?? 0} />
        <StatCard label="Active projects" value={data?.active_project_count ?? 0} />
        <StatCard label="Overdue projects" value={data?.overdue_project_count ?? 0} />
        <StatCard label="Tasks due this week" value={data?.tasks_due_this_week ?? 0} />
        <StatCard label="Overdue tasks" value={data?.overdue_task_count ?? 0} />
        <StatCard label="Task completion rate" value={formatPercent(data?.completion_rate ?? 0)} />
      </div>
    </div>
  )
}
