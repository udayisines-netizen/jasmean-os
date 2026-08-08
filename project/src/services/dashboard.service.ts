import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import { financeService } from '@/services/finance.service'
import type { DashboardStats } from '@/types'

export const dashboardService = {
  async getStats(canViewFinance = false): Promise<DashboardStats> {
    const orgId = await get_user_org_id()
    if (!orgId) {
      return {
        revenue: 0,
        pipeline: 0,
        activeClients: 0,
        activeProjects: 0,
        openInvoices: 0,
        mrr: 0,
        projectsDueSoon: 0,
        overdueTasks: 0,
        recentlyActiveClients: 0,
      }
    }

    const today = new Date()
    const soon = new Date(today)
    soon.setDate(today.getDate() + 14)
    const thirtyDaysAgo = new Date(today)
    thirtyDaysAgo.setDate(today.getDate() - 30)

    const [clients, projects, dueProjects, overdueTasks, recentActivities, finance] = await Promise.all([
      supabase.from('companies').select('*', { count: 'exact', head: true }).eq('organization_id', orgId).in('status', ['client', 'onboarding', 'active', 'paused']),
      supabase.from('projects').select('*', { count: 'exact', head: true }).eq('organization_id', orgId).in('status', ['planned', 'active', 'blocked', 'review']),
      supabase.from('projects').select('*', { count: 'exact', head: true }).eq('organization_id', orgId).in('status', ['planned', 'active', 'blocked', 'review']).gte('due_date', today.toISOString().slice(0, 10)).lte('due_date', soon.toISOString().slice(0, 10)),
      supabase.from('project_tasks').select('*', { count: 'exact', head: true }).eq('organization_id', orgId).neq('status', 'done').neq('status', 'cancelled').lt('due_date', today.toISOString().slice(0, 10)),
      supabase.from('activities').select('company_id').eq('organization_id', orgId).not('company_id', 'is', null).gte('created_at', thirtyDaysAgo.toISOString()),
      canViewFinance ? financeService.getOverview() : Promise.resolve(null),
    ])

    const recentClientIds = new Set((recentActivities.data ?? []).map((activity) => activity.company_id).filter(Boolean))

    return {
      revenue: (finance?.revenue_cents ?? 0) / 100,
      pipeline: 0,
      activeClients: clients.count ?? 0,
      activeProjects: projects.count ?? 0,
      openInvoices: finance?.overdue_invoice_count ?? 0,
      mrr: (finance?.mrr_cents ?? 0) / 100,
      projectsDueSoon: dueProjects.count ?? 0,
      overdueTasks: overdueTasks.count ?? 0,
      recentlyActiveClients: recentClientIds.size,
    }
  },
}
