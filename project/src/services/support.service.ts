import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { SupportTicket, SupportTicketMessage, TicketCategory, TicketPriority, TicketStatus } from '@/types'

export interface TicketInput {
  company_id?: string | null
  project_id?: string | null
  assigned_to?: string | null
  category?: TicketCategory
  priority?: TicketPriority
  status?: TicketStatus
  subject: string
  description?: string | null
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

export const supportService = {
  async list(filters?: { status?: TicketStatus | 'all'; priority?: TicketPriority | 'all' }): Promise<SupportTicket[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    let query = supabase
      .from('support_tickets')
      .select('*, company:companies(id, name), assignee:profiles!support_tickets_assigned_to_fkey(id, full_name, email, avatar_url)')
      .eq('organization_id', orgId)
    if (filters?.status && filters.status !== 'all') query = query.eq('status', filters.status)
    if (filters?.priority && filters.priority !== 'all') query = query.eq('priority', filters.priority)
    const { data, error } = await query.order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as SupportTicket[]
  },

  async get(id: string): Promise<SupportTicket | null> {
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*, company:companies(id, name), assignee:profiles!support_tickets_assigned_to_fkey(id, full_name, email, avatar_url)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data as SupportTicket | null
  },

  async create(input: TicketInput): Promise<SupportTicket> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('support_tickets')
      .insert({ ...input, organization_id: orgId, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as SupportTicket
  },

  async update(id: string, input: Partial<TicketInput>): Promise<SupportTicket> {
    const { data, error } = await supabase.from('support_tickets').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as SupportTicket
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('support_tickets').delete().eq('id', id)
    if (error) throw error
  },

  async listMessages(ticketId: string): Promise<SupportTicketMessage[]> {
    const { data, error } = await supabase
      .from('support_ticket_messages')
      .select('*, author:profiles!support_ticket_messages_author_id_fkey(id, full_name, email, avatar_url)')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true })
    if (error) throw error
    return (data ?? []) as SupportTicketMessage[]
  },

  async addMessage(ticketId: string, body: string, visibility: 'internal' | 'client' = 'internal'): Promise<SupportTicketMessage> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('support_ticket_messages')
      .insert({ ticket_id: ticketId, organization_id: orgId, body, visibility, author_id: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as SupportTicketMessage
  },
}
