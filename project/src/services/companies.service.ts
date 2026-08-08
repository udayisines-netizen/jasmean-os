import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Company, CompanyStatus } from '@/types'

export interface CompanyFilters {
  search?: string
  industry?: string
  city?: string
  status?: CompanyStatus | 'all'
  ownerId?: string | 'all'
  tagIds?: string[]
}

export interface CompanyListResult {
  data: Company[]
  total: number
}

export const companiesService = {
  async list(filters: CompanyFilters, page = 1, pageSize = 20): Promise<CompanyListResult> {
    const orgId = await get_user_org_id()
    if (!orgId) return { data: [], total: 0 }

    let query = supabase
      .from('companies')
      .select('*, owner:profiles!companies_owner_id_fkey(id, full_name, email, avatar_url)', { count: 'exact' })
      .eq('organization_id', orgId)

    if (filters.search) {
      query = query.or(`name.ilike.%${filters.search}%,website.ilike.%${filters.search}%,email.ilike.%${filters.search}%`)
    }
    if (filters.industry && filters.industry !== 'all') {
      query = query.eq('industry', filters.industry)
    }
    if (filters.city && filters.city !== 'all') {
      query = query.eq('city', filters.city)
    }
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status)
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

  async create(input: Partial<Company>): Promise<Company> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('companies')
      .insert({ ...input, organization_id: orgId })
      .select()
      .single()
    if (error) throw error
    return data as Company
  },

  async update(id: string, input: Partial<Company>): Promise<Company> {
    const { data, error } = await supabase
      .from('companies')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Company
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('companies').delete().eq('id', id)
    if (error) throw error
  },

  async assign(id: string, ownerId: string | null): Promise<void> {
    const { error } = await supabase
      .from('companies')
      .update({ owner_id: ownerId })
      .eq('id', id)
    if (error) throw error
  },

  async convertToClient(id: string): Promise<void> {
    const { error } = await supabase
      .from('companies')
      .update({ status: 'client' })
      .eq('id', id)
    if (error) throw error
  },

  async archive(id: string): Promise<void> {
    const { error } = await supabase
      .from('companies')
      .update({ status: 'inactive' })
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

  async getDistinctCities(): Promise<string[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('companies')
      .select('city')
      .eq('organization_id', orgId)
      .not('city', 'is', null)
    if (error) return []
    const set = new Set(data?.map((d) => d.city).filter(Boolean) as string[])
    return Array.from(set).sort()
  },
}
