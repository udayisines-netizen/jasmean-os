import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Deal } from '@/types'

export const dealsService = {
  async list(page = 1, pageSize = 20): Promise<{ data: Deal[]; total: number }> {
    const orgId = await get_user_org_id()
    if (!orgId) return { data: [], total: 0 }

    const { data, error, count } = await supabase
      .from('deals')
      .select('*, company:companies(id, name), primary_contact:contacts(id, first_name, last_name), owner:profiles!deals_owner_id_fkey(id, full_name, email, avatar_url), stage:pipeline_stages(*)', { count: 'exact' })
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1)

    if (error) throw error
    return { data: (data ?? []) as Deal[], total: count ?? 0 }
  },

  async getByCompany(companyId: string): Promise<Deal[]> {
    const { data, error } = await supabase
      .from('deals')
      .select('*, stage:pipeline_stages(*), owner:profiles!deals_owner_id_fkey(id, full_name, email, avatar_url)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Deal[]
  },

  async get(id: string): Promise<Deal | null> {
    const { data, error } = await supabase
      .from('deals')
      .select('*, company:companies(id, name), primary_contact:contacts(id, first_name, last_name), owner:profiles!deals_owner_id_fkey(id, full_name, email, avatar_url), stage:pipeline_stages(*)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data as Deal | null
  },

  async create(input: Partial<Deal>): Promise<Deal> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('deals')
      .insert({ ...input, organization_id: orgId })
      .select()
      .single()
    if (error) throw error
    return data as Deal
  },

  async update(id: string, input: Partial<Deal>): Promise<Deal> {
    const { data, error } = await supabase
      .from('deals')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Deal
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('deals').delete().eq('id', id)
    if (error) throw error
  },

  async moveStage(dealId: string, newStageId: string): Promise<void> {
    const { error } = await supabase.rpc('move_deal_stage', {
      p_deal_id: dealId,
      p_new_stage_id: newStageId,
    })
    if (error) throw error
  },
}
