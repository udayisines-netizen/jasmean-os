import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Activity, ActivityType } from '@/types'

export interface ActivityInput {
  activity_type: ActivityType
  title?: string
  description?: string
  company_id?: string | null
  contact_id?: string | null
  lead_id?: string | null
  deal_id?: string | null
  project_id?: string | null
  due_date?: string | null
}

export const activitiesService = {
  async listByEntity(entityType: 'company' | 'contact' | 'lead' | 'deal' | 'project', entityId: string): Promise<Activity[]> {
    const { data, error } = await supabase
      .from('activities')
      .select('*, creator:profiles!activities_created_by_fkey(id, full_name, email, avatar_url)')
      .eq(`${entityType}_id`, entityId)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) throw error
    return (data ?? []) as Activity[]
  },

  async create(input: ActivityInput): Promise<Activity> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('activities')
      .insert({ ...input, organization_id: orgId, created_by: (await supabase.auth.getUser()).data.user?.id })
      .select()
      .single()
    if (error) throw error
    return data as Activity
  },

  async update(id: string, input: Partial<Activity>): Promise<Activity> {
    const { data, error } = await supabase
      .from('activities')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Activity
  },

  async toggleComplete(id: string, completed: boolean): Promise<void> {
    const { error } = await supabase
      .from('activities')
      .update({ completed })
      .eq('id', id)
    if (error) throw error
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('activities').delete().eq('id', id)
    if (error) throw error
  },
}
