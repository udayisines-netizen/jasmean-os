import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Contract, ContractStatus, RenewalType } from '@/types'

export interface ContractInput {
  company_id: string
  project_id?: string | null
  quote_id?: string | null
  title: string
  status?: ContractStatus
  start_date?: string | null
  end_date?: string | null
  value_cents?: number | null
  currency?: string
  renewal_type?: RenewalType
  notice_period_days?: number | null
  notes?: string | null
  document_url?: string | null
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

export const contractsService = {
  async list(): Promise<Contract[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('contracts')
      .select('*, company:companies(id, name)')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Contract[]
  },

  async listByCompany(companyId: string): Promise<Contract[]> {
    const { data, error } = await supabase
      .from('contracts')
      .select('*, company:companies(id, name)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Contract[]
  },

  async get(id: string): Promise<Contract | null> {
    const { data, error } = await supabase.from('contracts').select('*, company:companies(id, name)').eq('id', id).maybeSingle()
    if (error) throw error
    return data as Contract | null
  },

  async create(input: ContractInput): Promise<Contract> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data: refNumber, error: numError } = await supabase.rpc('next_document_number', { p_org_id: orgId, p_doc_type: 'contract' })
    if (numError) throw numError
    const { data, error } = await supabase
      .from('contracts')
      .insert({ ...input, organization_id: orgId, reference_number: refNumber, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as Contract
  },

  async update(id: string, input: Partial<ContractInput>): Promise<Contract> {
    const { data, error } = await supabase.from('contracts').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as Contract
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('contracts').delete().eq('id', id)
    if (error) throw error
  },
}
