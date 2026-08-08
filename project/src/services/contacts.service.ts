import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Contact } from '@/types'

export interface ContactFilters {
  search?: string
  companyId?: string | 'all'
  ownerId?: string | 'all'
}

export const contactsService = {
  async list(filters: ContactFilters, page = 1, pageSize = 20): Promise<{ data: Contact[]; total: number }> {
    const orgId = await get_user_org_id()
    if (!orgId) return { data: [], total: 0 }

    let query = supabase
      .from('contacts')
      .select('*, company:companies(id, name), owner:profiles!contacts_owner_id_fkey(id, full_name, email, avatar_url)', { count: 'exact' })
      .eq('organization_id', orgId)

    if (filters.search) {
      query = query.or(`first_name.ilike.%${filters.search}%,last_name.ilike.%${filters.search}%,email.ilike.%${filters.search}%,job_title.ilike.%${filters.search}%`)
    }
    if (filters.companyId && filters.companyId !== 'all') {
      query = query.eq('company_id', filters.companyId)
    }
    if (filters.ownerId && filters.ownerId !== 'all') {
      query = query.eq('owner_id', filters.ownerId)
    }

    query = query.order('created_at', { ascending: false })
    query = query.range((page - 1) * pageSize, page * pageSize - 1)

    const { data, error, count } = await query
    if (error) throw error
    return { data: (data ?? []) as Contact[], total: count ?? 0 }
  },

  async getByCompany(companyId: string): Promise<Contact[]> {
    const { data, error } = await supabase
      .from('contacts')
      .select('*, owner:profiles!contacts_owner_id_fkey(id, full_name, email, avatar_url)')
      .eq('company_id', companyId)
      .order('is_primary', { ascending: false })
    if (error) throw error
    return (data ?? []) as Contact[]
  },

  async get(id: string): Promise<Contact | null> {
    const { data, error } = await supabase
      .from('contacts')
      .select('*, company:companies(id, name), owner:profiles!contacts_owner_id_fkey(id, full_name, email, avatar_url)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data as Contact | null
  },

  async create(input: Partial<Contact>): Promise<Contact> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('contacts')
      .insert({ ...input, organization_id: orgId })
      .select()
      .single()
    if (error) throw error
    return data as Contact
  },

  async update(id: string, input: Partial<Contact>): Promise<Contact> {
    const { data, error } = await supabase
      .from('contacts')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Contact
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('contacts').delete().eq('id', id)
    if (error) throw error
  },
}
