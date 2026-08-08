import { supabase } from '@/lib/supabase'
import type { AuditLog } from '@/types'

export const auditService = {
  async list(limit = 10): Promise<AuditLog[]> {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*, actor:profiles!audit_logs_user_id_fkey(full_name, email)')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw error
    return (data ?? []) as AuditLog[]
  },
}
