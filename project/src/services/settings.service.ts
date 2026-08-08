import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'

export interface OrganizationSettings {
  organization_id: string
  default_currency: string
  default_payment_terms_days: number
  notify_invoice_overdue: boolean
  notify_task_overdue: boolean
  notify_ticket_assigned: boolean
  updated_at: string
}

export const settingsService = {
  async get(): Promise<OrganizationSettings | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    const { data, error } = await supabase.from('organization_settings').select('*').eq('organization_id', orgId).maybeSingle()
    if (error) throw error
    return data as OrganizationSettings | null
  },

  async update(input: Partial<Omit<OrganizationSettings, 'organization_id' | 'updated_at'>>): Promise<void> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { error } = await supabase.from('organization_settings').update(input).eq('organization_id', orgId)
    if (error) throw error
  },
}
