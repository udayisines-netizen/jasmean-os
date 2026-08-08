import { supabase } from '@/lib/supabase'

export async function get_user_org_id(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_user_org_id')
  if (error) return null
  return data as string | null
}
