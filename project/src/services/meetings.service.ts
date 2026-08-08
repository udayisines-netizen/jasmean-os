import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Meeting } from '@/types'

export const meetingsService = {
  async list(page = 1, pageSize = 20): Promise<{ data: Meeting[]; total: number }> {
    const orgId = await get_user_org_id()
    if (!orgId) return { data: [], total: 0 }

    const { data, error, count } = await supabase
      .from('meetings')
      .select('*, company:companies(id, name), contact:contacts(id, first_name, last_name), creator:profiles!meetings_created_by_fkey(id, full_name, email)', { count: 'exact' })
      .eq('organization_id', orgId)
      .order('scheduled_at', { ascending: true })
      .range((page - 1) * pageSize, page * pageSize - 1)

    if (error) throw error
    return { data: (data ?? []) as Meeting[], total: count ?? 0 }
  },

  async create(input: Partial<Meeting>): Promise<Meeting> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('meetings')
      .insert({ ...input, organization_id: orgId, created_by: (await supabase.auth.getUser()).data.user?.id })
      .select()
      .single()
    if (error) throw error
    return data as Meeting
  },

  async update(id: string, input: Partial<Meeting>): Promise<Meeting> {
    const { data, error } = await supabase
      .from('meetings')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Meeting
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('meetings').delete().eq('id', id)
    if (error) throw error
  },
}
