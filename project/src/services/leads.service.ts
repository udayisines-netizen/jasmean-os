import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Lead, LeadStatus } from '@/types'

export type QuickFilter = 'hot' | 'warm' | 'cold' | 'unassigned' | 'no_activity' | 'follow_up_today' | 'all'

export interface LeadFilters {
  search?: string
  status?: LeadStatus | 'all'
  quickFilter?: QuickFilter
}

export const leadsService = {
  async list(filters: LeadFilters, page = 1, pageSize = 20): Promise<{ data: Lead[]; total: number }> {
    const orgId = await get_user_org_id()
    if (!orgId) return { data: [], total: 0 }

    let query = supabase
      .from('leads')
      .select('*, company:companies(id, name), contact:contacts(id, first_name, last_name, email), assignee:profiles!leads_assigned_to_fkey(id, full_name, email, avatar_url)', { count: 'exact' })
      .eq('organization_id', orgId)

    if (filters.search) {
      query = query.or(`notes.ilike.%${filters.search}%`)
    }
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status)
    }

    switch (filters.quickFilter) {
      case 'hot':
        query = query.gte('score', 70)
        break
      case 'warm':
        query = query.gte('score', 40).lt('score', 70)
        break
      case 'cold':
        query = query.lt('score', 40)
        break
      case 'unassigned':
        query = query.is('assigned_to', null)
        break
      case 'follow_up_today':
        query = query.lte('next_action_at', new Date(new Date().setHours(23, 59, 59, 999)).toISOString()).gte('next_action_at', new Date(new Date().setHours(0, 0, 0, 0)).toISOString())
        break
      case 'no_activity':
        // Filter leads with no activities — handled post-query
        break
    }

    query = query.order('created_at', { ascending: false })
    query = query.range((page - 1) * pageSize, page * pageSize - 1)

    const { data, error, count } = await query
    if (error) throw error

    let leads = (data ?? []) as Lead[]

    if (filters.quickFilter === 'no_activity') {
      const leadIds = leads.map((l) => l.id)
      if (leadIds.length > 0) {
        const { data: activeLeadIds } = await supabase
          .from('activities')
          .select('lead_id')
          .in('lead_id', leadIds)
          .not('lead_id', 'is', null)
        if (activeLeadIds) {
          const withActivity = new Set(activeLeadIds.map((a) => a.lead_id))
          leads = leads.filter((l) => !withActivity.has(l.id))
        }
      }
    }

    return { data: leads, total: count ?? 0 }
  },

  async get(id: string): Promise<Lead | null> {
    const { data, error } = await supabase
      .from('leads')
      .select('*, company:companies(id, name), contact:contacts(id, first_name, last_name, email), assignee:profiles!leads_assigned_to_fkey(id, full_name, email, avatar_url)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data as Lead | null
  },

  async create(input: Partial<Lead>): Promise<Lead> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('leads')
      .insert({ ...input, organization_id: orgId })
      .select()
      .single()
    if (error) throw error
    return data as Lead
  },

  async update(id: string, input: Partial<Lead>): Promise<Lead> {
    const { data, error } = await supabase
      .from('leads')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Lead
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('leads').delete().eq('id', id)
    if (error) throw error
  },
}
