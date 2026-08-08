import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { SalesDashboardStats, PipelineStageStats } from '@/types'

export const salesDashboardService = {
  async getStats(): Promise<SalesDashboardStats> {
    const orgId = await get_user_org_id()
    if (!orgId) {
      return { pipelineValue: 0, weightedPipeline: 0, dealsWonThisMonth: 0, conversionRate: 0, averageDealValue: 0, meetingsBooked: 0, newLeads: 0 }
    }

    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()

    const [openDeals, wonDealsThisMonth, meetingsThisMonth, newLeadsThisMonth, totalLeads] = await Promise.all([
      supabase.from('deals').select('value, probability').eq('organization_id', orgId).eq('status', 'open'),
      supabase.from('deals').select('value').eq('organization_id', orgId).eq('status', 'won').gte('won_at', monthStart),
      supabase.from('meetings').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).gte('scheduled_at', monthStart),
      supabase.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', orgId).gte('created_at', monthStart),
      supabase.from('leads').select('id', { count: 'exact', head: true }).eq('organization_id', orgId),
    ])

    const pipelineValue = (openDeals.data ?? []).reduce((sum, d) => sum + Number(d.value), 0)
    const weightedPipeline = (openDeals.data ?? []).reduce((sum, d) => sum + Number(d.value) * (d.probability / 100), 0)
    const wonCount = wonDealsThisMonth.data?.length ?? 0
    const wonValue = (wonDealsThisMonth.data ?? []).reduce((sum, d) => sum + Number(d.value), 0)
    const meetingsBooked = meetingsThisMonth.count ?? 0
    const newLeads = newLeadsThisMonth.count ?? 0
    const totalLeadsCount = totalLeads.count ?? 0

    // Conversion rate: won leads / total leads
    const wonLeads = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', orgId)
      .eq('status', 'won')

    const conversionRate = totalLeadsCount > 0 ? ((wonLeads.count ?? 0) / totalLeadsCount) * 100 : 0
    const averageDealValue = wonCount > 0 ? wonValue / wonCount : 0

    return {
      pipelineValue,
      weightedPipeline,
      dealsWonThisMonth: wonCount,
      conversionRate,
      averageDealValue,
      meetingsBooked,
      newLeads,
    }
  },

  async getPipelineByStage(): Promise<PipelineStageStats[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []

    const { data, error } = await supabase
      .from('deals')
      .select('value, stage:pipeline_stages(id, name)')
      .eq('organization_id', orgId)
      .eq('status', 'open')

    if (error) throw error

    const stageMap = new Map<string, PipelineStageStats>()
    for (const deal of data ?? []) {
      const stageData = deal.stage
      const stage = Array.isArray(stageData) ? stageData[0] : stageData
      if (!stage || !stage.id || !stage.name) continue
      const existing = stageMap.get(stage.id)
      if (existing) {
        existing.deal_count += 1
        existing.total_value += Number(deal.value)
      } else {
        stageMap.set(stage.id, {
          stage_id: stage.id,
          stage_name: stage.name,
          deal_count: 1,
          total_value: Number(deal.value),
        })
      }
    }

    return Array.from(stageMap.values())
  },
}
