import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Tag } from '@/types'

export const tagsService = {
  async list(): Promise<Tag[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('tags')
      .select('*')
      .eq('organization_id', orgId)
      .order('name')
    if (error) throw error
    return (data ?? []) as Tag[]
  },

  async create(name: string, color?: string): Promise<Tag> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('tags')
      .insert({ name, color, organization_id: orgId })
      .select()
      .single()
    if (error) throw error
    return data as Tag
  },

  async getForEntity(entityType: 'company' | 'contact' | 'lead' | 'deal', entityId: string): Promise<Tag[]> {
    const { data, error } = await supabase
      .from('entity_tags')
      .select('tag:tags(*)')
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
    if (error) return []
    return (data ?? []).flatMap((d) => Array.isArray(d.tag) ? d.tag : d.tag ? [d.tag] : []) as Tag[]
  },

  async attach(entityType: 'company' | 'contact' | 'lead' | 'deal', entityId: string, tagId: string): Promise<void> {
    const orgId = await get_user_org_id()
    if (!orgId) return
    const { error } = await supabase
      .from('entity_tags')
      .insert({ organization_id: orgId, tag_id: tagId, entity_type: entityType, entity_id: entityId })
    if (error && error.code !== '23505') throw error
  },

  async detach(entityType: 'company' | 'contact' | 'lead' | 'deal', entityId: string, tagId: string): Promise<void> {
    const { error } = await supabase
      .from('entity_tags')
      .delete()
      .eq('entity_type', entityType)
      .eq('entity_id', entityId)
      .eq('tag_id', tagId)
    if (error) throw error
  },
}
