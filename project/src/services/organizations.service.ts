import { supabase } from '@/lib/supabase'

export const organizationsService = {
  async isSetupComplete(): Promise<boolean> {
    const { data, error } = await supabase.rpc('is_setup_complete')
    if (error) return false
    return data as boolean
  },

  async createOrganizationWithOwner(name: string, slug: string): Promise<string | null> {
    const { data, error } = await supabase.rpc('create_organization_with_owner', {
      org_name: name,
      org_slug: slug,
    })
    if (error) throw error
    return data as string
  },

  async getMembership(userId: string) {
    const { data, error } = await supabase
      .from('organization_members')
      .select('*, organization:organizations(*)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle()
    if (error) throw error
    return data
  },
}
