import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Prospect, ProspectScoreDetail, ProspectSearch, ScoringRule, WebsiteAnalysis, Worker } from '@/types'

export interface ProspectSearchInput {
  name: string
  industry?: string
  keywords?: string[]
  city?: string
  region?: string
  country?: string
  minimum_rating?: number
  minimum_reviews?: number
  website_filter: 'any' | 'has_website' | 'no_website'
  target_count: number
}

export interface ProspectFilters {
  search?: string
  industry?: string
  city?: string
  country?: string
  search_id?: string
  website_status?: string
  analysis_status?: string
  priority?: string
  crm_status?: string
  min_score?: number
  min_rating?: number
  min_reviews?: number
}

function safeMessage(error: unknown): string {
  return error instanceof Error && error.message ? 'The requested action could not be completed.' : 'The requested action could not be completed.'
}

export const prospectingService = {
  async listSearches(page = 1, pageSize = 20): Promise<{ data: ProspectSearch[]; total: number }> {
    const { data, error, count } = await supabase.from('prospect_searches').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1)
    if (error) throw new Error(safeMessage(error))
    return { data: (data ?? []) as ProspectSearch[], total: count ?? 0 }
  },

  async getSearch(id: string): Promise<ProspectSearch | null> {
    const { data, error } = await supabase.from('prospect_searches').select('*').eq('id', id).maybeSingle()
    if (error) throw new Error(safeMessage(error))
    return data as ProspectSearch | null
  },

  async createSearch(input: ProspectSearchInput): Promise<ProspectSearch> {
    const orgId = await get_user_org_id()
    const { data: auth } = await supabase.auth.getUser()
    if (!orgId || !auth.user) throw new Error('Your organization is not available.')
    const { data, error } = await supabase.from('prospect_searches').insert({ ...input, organization_id: orgId, created_by: auth.user.id, status: 'queued' }).select().single()
    if (error) throw new Error(safeMessage(error))
    await supabase.rpc('log_prospecting_audit', { p_action: 'prospect_search.created', p_entity_type: 'prospect_search', p_entity_id: data.id, p_metadata: { status: 'queued' } })
    return data as ProspectSearch
  },

  async updateSearchStatus(id: string, status: 'queued' | 'cancel_requested'): Promise<void> {
    const { error } = await supabase.from('prospect_searches').update({ status }).eq('id', id)
    if (error) throw new Error(safeMessage(error))
    await supabase.rpc('log_prospecting_audit', { p_action: status === 'cancel_requested' ? 'prospect_search.cancelled' : 'prospect_search.updated', p_entity_type: 'prospect_search', p_entity_id: id, p_metadata: { status } })
  },

  async retrySearch(search: ProspectSearch): Promise<ProspectSearch> {
    const { data, error } = await supabase.from('prospect_searches').insert({ organization_id: search.organization_id, created_by: search.created_by, name: `${search.name} · retry`, industry: search.industry, keywords: search.keywords, city: search.city, region: search.region, country: search.country, minimum_rating: search.minimum_rating, minimum_reviews: search.minimum_reviews, website_filter: search.website_filter, target_count: search.target_count, status: 'queued', retried_from: search.id }).select().single()
    if (error) throw new Error(safeMessage(error))
    await supabase.rpc('log_prospecting_audit', { p_action: 'prospect_search.retried', p_entity_type: 'prospect_search', p_entity_id: data.id, p_metadata: { retried_from: search.id } })
    return data as ProspectSearch
  },

  async listProspects(filters: ProspectFilters, page = 1, pageSize = 20): Promise<{ data: Prospect[]; total: number }> {
    let query = supabase.from('prospects').select('*, search:prospect_searches(id, name, status)', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1)
    if (filters.search) query = query.ilike('company_name', `%${filters.search}%`)
    if (filters.industry) query = query.eq('industry', filters.industry)
    if (filters.city) query = query.eq('city', filters.city)
    if (filters.country) query = query.eq('country', filters.country)
    if (filters.search_id) query = query.eq('search_id', filters.search_id)
    if (filters.website_status) query = query.eq('website_status', filters.website_status)
    if (filters.analysis_status) query = query.eq('analysis_status', filters.analysis_status)
    if (filters.priority) query = query.eq('priority', filters.priority)
    if (filters.crm_status) query = query.eq('crm_status', filters.crm_status)
    if (filters.min_score !== undefined) query = query.gte('score', filters.min_score)
    if (filters.min_rating !== undefined) query = query.gte('rating', filters.min_rating)
    if (filters.min_reviews !== undefined) query = query.gte('reviews_count', filters.min_reviews)
    const { data, error, count } = await query
    if (error) throw new Error(safeMessage(error))
    return { data: (data ?? []) as Prospect[], total: count ?? 0 }
  },

  async getProspect(id: string): Promise<Prospect | null> {
    const { data, error } = await supabase.from('prospects').select('*, search:prospect_searches(id, name, status)').eq('id', id).maybeSingle()
    if (error) throw new Error(safeMessage(error))
    return data as Prospect | null
  },

  async getAnalysis(prospectId: string): Promise<WebsiteAnalysis | null> {
    const { data, error } = await supabase.from('website_analyses').select('*').eq('prospect_id', prospectId).order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (error) throw new Error(safeMessage(error))
    return data as WebsiteAnalysis | null
  },

  async getScoreDetails(prospectId: string): Promise<ProspectScoreDetail[]> {
    const { data, error } = await supabase.from('prospect_score_details').select('*').eq('prospect_id', prospectId).order('created_at')
    if (error) throw new Error(safeMessage(error))
    return (data ?? []) as ProspectScoreDetail[]
  },

  async listRules(): Promise<ScoringRule[]> {
    const { data: orgId } = await supabase.rpc('get_user_org_id')
    if (!orgId) return []
    const { data, error } = await supabase.from('scoring_rules').select('*').eq('organization_id', orgId).order('position')
    if (error) throw new Error(safeMessage(error))
    return (data ?? []) as ScoringRule[]
  },

  async listWorkers(): Promise<Worker[]> {
    const { data, error } = await supabase.from('workers').select('*').order('last_seen_at', { ascending: false, nullsFirst: false })
    if (error) throw new Error(safeMessage(error))
    return (data ?? []) as Worker[]
  },

  subscribeToSearch(id: string, onChange: (search: ProspectSearch) => void, onProspect: (prospect: Prospect) => void): () => void {
    const channel = supabase.channel(`prospecting-search-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'prospect_searches', filter: `id=eq.${id}` }, (payload) => onChange(payload.new as ProspectSearch))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'prospects', filter: `search_id=eq.${id}` }, (payload) => onProspect(payload.new as Prospect))
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  },
}
