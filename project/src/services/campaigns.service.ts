import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Campaign, CampaignStep, CampaignTarget, CampaignStatus, CampaignChannel, CampaignTargetStatus } from '@/types'

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

export const campaignsService = {
  async list(): Promise<Campaign[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('campaigns')
      .select('*, steps:campaign_steps(count), targets:campaign_targets(count)')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map((c) => ({
      ...c,
      step_count: Array.isArray(c.steps) ? (c.steps[0]?.count ?? 0) : 0,
      target_count: Array.isArray(c.targets) ? (c.targets[0]?.count ?? 0) : 0,
    })) as Campaign[]
  },

  async get(id: string): Promise<Campaign | null> {
    const { data, error } = await supabase.from('campaigns').select('*').eq('id', id).maybeSingle()
    if (error) throw error
    return data as Campaign | null
  },

  async create(input: { name: string; description?: string | null; status?: CampaignStatus }): Promise<Campaign> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('campaigns')
      .insert({ ...input, organization_id: orgId, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as Campaign
  },

  async update(id: string, input: Partial<{ name: string; description: string | null; status: CampaignStatus }>): Promise<Campaign> {
    const { data, error } = await supabase.from('campaigns').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as Campaign
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('campaigns').delete().eq('id', id)
    if (error) throw error
  },

  async listSteps(campaignId: string): Promise<CampaignStep[]> {
    const { data, error } = await supabase.from('campaign_steps').select('*').eq('campaign_id', campaignId).order('position')
    if (error) throw error
    return (data ?? []) as CampaignStep[]
  },

  async addStep(campaignId: string, input: { step_number: number; channel?: CampaignChannel; delay_days?: number; subject?: string | null; body?: string | null }): Promise<CampaignStep> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('campaign_steps')
      .insert({ ...input, campaign_id: campaignId, organization_id: orgId, position: input.step_number })
      .select()
      .single()
    if (error) throw error
    return data as CampaignStep
  },

  async deleteStep(id: string): Promise<void> {
    const { error } = await supabase.from('campaign_steps').delete().eq('id', id)
    if (error) throw error
  },

  async listTargets(campaignId: string): Promise<CampaignTarget[]> {
    const { data, error } = await supabase
      .from('campaign_targets')
      .select('*, lead:leads(id, company:companies(id, name)), contact:contacts(id, first_name, last_name, email), prospect:prospects(id, company_name, email)')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as CampaignTarget[]
  },

  async addTarget(campaignId: string, target: { lead_id?: string | null; contact_id?: string | null; prospect_id?: string | null }): Promise<CampaignTarget> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('campaign_targets')
      .insert({ ...target, campaign_id: campaignId, organization_id: orgId })
      .select()
      .single()
    if (error) throw error
    return data as CampaignTarget
  },

  async updateTarget(id: string, input: Partial<{ status: CampaignTargetStatus; current_step: number; outcome: string | null; notes: string | null; last_contacted_at: string | null; next_step_at: string | null }>): Promise<CampaignTarget> {
    const { data, error } = await supabase.from('campaign_targets').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as CampaignTarget
  },

  async removeTarget(id: string): Promise<void> {
    const { error } = await supabase.from('campaign_targets').delete().eq('id', id)
    if (error) throw error
  },
}
