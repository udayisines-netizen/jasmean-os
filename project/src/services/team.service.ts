import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { OrganizationMember, OrganizationInvite, Role, MemberStatus } from '@/types'

export const teamService = {
  async listMembers(): Promise<OrganizationMember[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('organization_members')
      .select('*, profile:profiles!organization_members_user_id_fkey(id, full_name, email, avatar_url)')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: true })
    if (error) throw error
    return (data ?? []) as OrganizationMember[]
  },

  async updateRole(memberId: string, role: Role): Promise<void> {
    const { error } = await supabase.from('organization_members').update({ role }).eq('id', memberId)
    if (error) throw error
  },

  async updateStatus(memberId: string, status: MemberStatus): Promise<void> {
    const { error } = await supabase.from('organization_members').update({ status }).eq('id', memberId)
    if (error) throw error
  },

  async listInvites(): Promise<OrganizationInvite[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('organization_invites')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as OrganizationInvite[]
  },

  async createInvite(email: string, role: Role): Promise<OrganizationInvite> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data: authData } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('organization_invites')
      .insert({ organization_id: orgId, email: email.toLowerCase().trim(), role, invited_by: authData.user?.id ?? null })
      .select()
      .single()
    if (error) throw error
    return data as OrganizationInvite
  },

  async revokeInvite(id: string): Promise<void> {
    const { error } = await supabase.from('organization_invites').update({ status: 'revoked', revoked_at: new Date().toISOString() }).eq('id', id)
    if (error) throw error
  },
}
