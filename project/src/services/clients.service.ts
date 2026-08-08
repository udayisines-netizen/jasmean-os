import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Company, CompanyStatus, Tag } from '@/types'

export type ClientStatus = 'prospect' | 'onboarding' | 'active' | 'paused' | 'inactive' | 'churned'

export interface ClientFilters {
  search?: string
  status?: ClientStatus | 'all'
  ownerId?: string | 'all'
  industry?: string | 'all'
  tagIds?: string[]
}

export interface ClientListResult {
  data: Company[]
  total: number
}

const CLIENT_STATUSES: ClientStatus[] = ['prospect', 'onboarding', 'active', 'paused', 'inactive', 'churned']

function isClientStatus(s: string): s is ClientStatus {
  return CLIENT_STATUSES.includes(s as ClientStatus)
}

export const clientsService = {
  async list(filters: ClientFilters, page = 1, pageSize = 20): Promise<ClientListResult> {
    const orgId = await get_user_org_id()
    if (!orgId) return { data: [], total: 0 }

    let query = supabase
      .from('companies')
      .select('*, owner:profiles!companies_owner_id_fkey(id, full_name, email, avatar_url)', { count: 'exact' })
      .eq('organization_id', orgId)
      .in('status', ['client', 'active', 'paused', 'inactive', 'churned', 'onboarding'])

    if (filters.search) {
      query = query.or(`name.ilike.%${filters.search}%,website.ilike.%${filters.search}%,email.ilike.%${filters.search}%`)
    }
    if (filters.industry && filters.industry !== 'all') {
      query = query.eq('industry', filters.industry)
    }
    if (filters.ownerId && filters.ownerId !== 'all') {
      query = query.eq('owner_id', filters.ownerId)
    }

    query = query.order('created_at', { ascending: false })
    query = query.range((page - 1) * pageSize, page * pageSize - 1)

    const { data, error, count } = await query
    if (error) throw error

    let companies = (data ?? []) as Company[]

    if (filters.tagIds && filters.tagIds.length > 0) {
      const { data: tagged } = await supabase
        .from('entity_tags')
        .select('entity_id')
        .eq('entity_type', 'company')
        .in('tag_id', filters.tagIds)
      if (tagged) {
        const taggedIds = new Set(tagged.map((t) => t.entity_id))
        companies = companies.filter((c) => taggedIds.has(c.id))
      }
    }

    return { data: companies, total: count ?? 0 }
  },

  async get(id: string): Promise<Company | null> {
    const { data, error } = await supabase
      .from('companies')
      .select('*, owner:profiles!companies_owner_id_fkey(id, full_name, email, avatar_url)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data as Company | null
  },

  async updateStatus(id: string, status: string): Promise<void> {
    const { error } = await supabase
      .from('companies')
      .update({ status: status as CompanyStatus })
      .eq('id', id)
    if (error) throw error
  },

  async convertToClient(id: string, status: ClientStatus = 'onboarding'): Promise<void> {
    if (!isClientStatus(status)) throw new Error('Invalid client status')
    const { error } = await supabase
      .from('companies')
      .update({ status: status as CompanyStatus })
      .eq('id', id)
    if (error) throw error
  },

  async getDistinctIndustries(): Promise<string[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('companies')
      .select('industry')
      .eq('organization_id', orgId)
      .not('industry', 'is', null)
    if (error) return []
    const set = new Set(data?.map((d) => d.industry).filter(Boolean) as string[])
    return Array.from(set).sort()
  },

  async getTags(companyId: string): Promise<Tag[]> {
    const { data, error } = await supabase
      .from('entity_tags')
      .select('tag:tags(*)')
      .eq('entity_type', 'company')
      .eq('entity_id', companyId)
    if (error) return []
    return (data ?? []).flatMap((d) => Array.isArray(d.tag) ? d.tag : d.tag ? [d.tag] : []) as Tag[]
  },
}
