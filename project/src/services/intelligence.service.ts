import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { SalesMetrics, DeliveryMetrics, SupportMetrics, FinanceOverview } from '@/types'

async function single<T>(rpc: string, orgId: string): Promise<T | null> {
  const { data, error } = await supabase.rpc(rpc, { p_org_id: orgId })
  if (error) throw error
  return Array.isArray(data) ? (data[0] as T) : (data as T)
}

export const intelligenceService = {
  async getSalesMetrics(): Promise<SalesMetrics | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    return single<SalesMetrics>('get_sales_metrics', orgId)
  },

  async getDeliveryMetrics(): Promise<DeliveryMetrics | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    return single<DeliveryMetrics>('get_delivery_metrics', orgId)
  },

  async getSupportMetrics(): Promise<SupportMetrics | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    return single<SupportMetrics>('get_support_metrics', orgId)
  },

  async getFinanceMetrics(): Promise<FinanceOverview | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    return single<FinanceOverview>('get_finance_overview', orgId)
  },
}
