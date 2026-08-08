import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { TrendingUp, Target, Trophy, Percent, DollarSign, Calendar, UserPlus, Plus, Building2, Receipt, BarChart3, Users, Briefcase, AlertTriangle, Activity, Wallet, LifeBuoy } from 'lucide-react'
import { Bar, BarChart, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/shared/empty-state'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { salesDashboardService } from '@/services/sales-dashboard.service'
import { dashboardService } from '@/services/dashboard.service'
import { auditService } from '@/services/audit.service'
import { financeService } from '@/services/finance.service'
import { intelligenceService } from '@/services/intelligence.service'
import { usePermissions } from '@/hooks/use-permissions'
import { formatCurrency, formatCurrencyCents, formatPercent } from '@/lib/format'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'

export function OverviewPage() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canViewFinance = can('finance.view')
  const canViewDelivery = can('delivery.view')

  const { data: stats, isLoading: statsLoading, isError: statsError } = useQuery({
    queryKey: ['sales-dashboard'],
    queryFn: () => salesDashboardService.getStats(),
  })

  const { data: stageStats = [] } = useQuery({
    queryKey: ['pipeline-stage-stats'],
    queryFn: () => salesDashboardService.getPipelineByStage(),
  })

  const { data: activity = [], isLoading: activityLoading, isError: activityError } = useQuery({
    queryKey: ['recent-activity'],
    queryFn: () => auditService.list(8),
  })

  const { data: operational } = useQuery({
    queryKey: ['operational-dashboard', canViewFinance],
    queryFn: () => dashboardService.getStats(canViewFinance),
  })

  const { data: financeOverview } = useQuery({
    queryKey: ['overview-finance'],
    queryFn: () => financeService.getOverview(),
    enabled: canViewFinance,
  })

  const { data: supportMetrics } = useQuery({
    queryKey: ['overview-support'],
    queryFn: () => intelligenceService.getSupportMetrics(),
    enabled: canViewDelivery,
  })

  const quickActions = [
    { label: 'New lead', icon: UserPlus, to: '/sales/leads' },
    { label: 'New company', icon: Building2, to: '/sales/companies' },
    { label: 'New deal', icon: Plus, to: '/sales/pipeline' },
    { label: 'New meeting', icon: Receipt, to: '/sales/meetings' },
  ]

  const chartData = stageStats.map((s) => ({
    name: s.stage_name,
    value: s.total_value,
    count: s.deal_count,
  }))

  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description="Your sales workspace at a glance" />

      {/* Operational snapshot */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Active clients" value={operational?.activeClients ?? 0} icon={Users} />
        <StatCard label="Active projects" value={operational?.activeProjects ?? 0} icon={Briefcase} />
        <StatCard label="Projects due soon" value={operational?.projectsDueSoon ?? 0} icon={Calendar} />
        <StatCard label="Overdue tasks" value={operational?.overdueTasks ?? 0} icon={AlertTriangle} />
        <StatCard label="Recently active clients" value={operational?.recentlyActiveClients ?? 0} icon={Activity} />
      </div>

      {/* Finance + Support snapshot (permission-gated) */}
      {(canViewFinance || canViewDelivery) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {canViewFinance && <StatCard label="Revenue collected" value={formatCurrencyCents(financeOverview?.revenue_cents ?? 0)} icon={Wallet} />}
          {canViewFinance && <StatCard label="Outstanding invoices" value={formatCurrencyCents(financeOverview?.outstanding_cents ?? 0)} icon={Receipt} />}
          {canViewFinance && <StatCard label="MRR" value={formatCurrencyCents(financeOverview?.mrr_cents ?? 0)} icon={Wallet} />}
          {canViewDelivery && <StatCard label="Open support tickets" value={supportMetrics?.open_ticket_count ?? 0} icon={LifeBuoy} />}
        </div>
      )}

      {/* Sales stat cards */}
      {statsLoading ? (
        <LoadingState label="Loading metrics..." />
      ) : statsError ? (
        <ErrorState message="Failed to load metrics" />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Pipeline value" value={formatCurrency(stats?.pipelineValue ?? 0)} icon={TrendingUp} />
          <StatCard label="Weighted pipeline" value={formatCurrency(stats?.weightedPipeline ?? 0)} icon={Target} />
          <StatCard label="Deals won (month)" value={stats?.dealsWonThisMonth ?? 0} icon={Trophy} />
          <StatCard label="Conversion rate" value={formatPercent(stats?.conversionRate ?? 0)} icon={Percent} />
          <StatCard label="Avg. deal value" value={formatCurrency(stats?.averageDealValue ?? 0)} icon={DollarSign} />
          <StatCard label="Meetings booked" value={stats?.meetingsBooked ?? 0} icon={Calendar} />
          <StatCard label="New leads (month)" value={stats?.newLeads ?? 0} icon={UserPlus} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Pipeline analytics */}
        <Card className="lg:col-span-2 border-border/60">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
              Pipeline by stage
            </CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <EmptyState
                icon={TrendingUp}
                title="No pipeline data yet"
                description="Create deals and move them through stages to see analytics here."
              />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={{ stroke: 'hsl(var(--border))' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={{ stroke: 'hsl(var(--border))' }}
                    tickLine={false}
                    tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    formatter={(value: number) => [formatCurrency(value), 'Pipeline value']}
                  />
                  <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Quick actions */}
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base">Quick actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {quickActions.map((action) => (
              <Button
                key={action.label}
                variant="outline"
                className="w-full justify-start gap-2.5"
                onClick={() => navigate(action.to)}
              >
                <action.icon className="h-4 w-4 text-muted-foreground" />
                {action.label}
              </Button>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Recent activity */}
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base">Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          {activityLoading ? (
            <LoadingState label="Loading activity..." />
          ) : activityError ? (
            <ErrorState message="Failed to load activity" />
          ) : activity.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No activity yet"
              description="Actions performed across your workspace will appear here."
            />
          ) : (
            <div className="space-y-1">
              {activity.map((log) => (
                <div key={log.id} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-secondary/50">
                  <div className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/60" />
                  <div className="flex-1 space-y-0.5">
                    <p className="text-sm text-foreground">
                      <span className="font-medium">{log.actor?.full_name ?? log.actor?.email ?? 'System'}</span>
                      {' '}
                      <span className="text-muted-foreground">{log.action.replace(/_/g, ' ')}</span>
                    </p>
                    <p className="text-xs text-muted-foreground/70">
                      {formatDistanceToNow(new Date(log.created_at), { addSuffix: true, locale: fr })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
