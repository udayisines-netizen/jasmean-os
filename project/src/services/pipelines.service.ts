import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Company, Contact, Deal, Pipeline, PipelineStage, Profile } from '@/types'

interface DealRow extends Deal {
  company_id: string | null
  primary_contact_id: string | null
  owner_id: string | null
  stage_id: string | null
}

export const pipelinesService = {
  async getDefault(): Promise<(Pipeline & { stages: PipelineStage[] }) | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null

    const { data: pipeline, error: pipelineError } = await supabase
      .from('pipelines')
      .select('*')
      .eq('organization_id', orgId)
      .eq('is_default', true)
      .maybeSingle()

    if (pipelineError) throw pipelineError
    if (!pipeline) return null

    const { data: stages, error: stagesError } = await supabase
      .from('pipeline_stages')
      .select('*')
      .eq('organization_id', orgId)
      .eq('pipeline_id', pipeline.id)
      .order('position')

    if (stagesError) throw stagesError
    return { ...(pipeline as Pipeline), stages: (stages ?? []) as PipelineStage[] }
  },

  async getDealsByStage(pipelineId: string): Promise<Deal[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []

    const { data, error } = await supabase
      .from('deals')
      .select('*')
      .eq('organization_id', orgId)
      .eq('pipeline_id', pipelineId)
      .order('created_at', { ascending: false })

    if (error) throw error

    const rows = (data ?? []) as DealRow[]
    const companyIds = [...new Set(rows.map((deal) => deal.company_id).filter((id): id is string => !!id))]
    const contactIds = [...new Set(rows.map((deal) => deal.primary_contact_id).filter((id): id is string => !!id))]
    const ownerIds = [...new Set(rows.map((deal) => deal.owner_id).filter((id): id is string => !!id))]
    const stageIds = [...new Set(rows.map((deal) => deal.stage_id).filter((id): id is string => !!id))]

    const [companiesResult, contactsResult, ownersResult, stagesResult] = await Promise.allSettled([
      companyIds.length ? supabase.from('companies').select('id, name').in('id', companyIds) : Promise.resolve({ data: [], error: null }),
      contactIds.length ? supabase.from('contacts').select('id, first_name, last_name').in('id', contactIds) : Promise.resolve({ data: [], error: null }),
      ownerIds.length ? supabase.from('profiles').select('id, full_name, email, avatar_url').in('id', ownerIds) : Promise.resolve({ data: [], error: null }),
      stageIds.length ? supabase.from('pipeline_stages').select('*').in('id', stageIds) : Promise.resolve({ data: [], error: null }),
    ])

    const related = <T,>(result: PromiseSettledResult<{ data: T[] | null; error: unknown }>): T[] => result.status === 'fulfilled' && !result.value.error ? result.value.data ?? [] : []
    const companies = new Map(related<Pick<Company, 'id' | 'name'>>(companiesResult).map((company) => [company.id, company]))
    const contacts = new Map(related<Pick<Contact, 'id' | 'first_name' | 'last_name'>>(contactsResult).map((contact) => [contact.id, contact]))
    const owners = new Map(related<Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'>>(ownersResult).map((owner) => [owner.id, owner]))
    const stages = new Map(related<PipelineStage>(stagesResult).map((stage) => [stage.id, stage]))

    return rows.map((deal) => ({
      ...deal,
      company: deal.company_id ? companies.get(deal.company_id) ?? null : null,
      primary_contact: deal.primary_contact_id ? contacts.get(deal.primary_contact_id) ?? null : null,
      owner: deal.owner_id ? owners.get(deal.owner_id) ?? null : null,
      stage: deal.stage_id ? stages.get(deal.stage_id) ?? null : null,
    }))
  },
}
