import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { Project, ProjectStatus, ProjectType, ProjectPriority } from '@/types'

export interface ProjectFilters {
  search?: string
  status?: ProjectStatus | 'all'
  companyId?: string | 'all'
  ownerId?: string | 'all'
  projectType?: ProjectType | 'all'
  priority?: ProjectPriority | 'all'
}

export interface ProjectInput {
  company_id?: string | null
  name: string
  description?: string | null
  project_type?: ProjectType
  status?: ProjectStatus
  priority?: ProjectPriority
  owner_id?: string | null
  start_date?: string | null
  due_date?: string | null
  budget?: number | null
  currency?: string
  progress?: number
}

export const projectsService = {
  async list(filters: ProjectFilters, page = 1, pageSize = 20): Promise<{ data: Project[]; total: number }> {
    const orgId = await get_user_org_id()
    if (!orgId) return { data: [], total: 0 }

    let query = supabase
      .from('projects')
      .select('*, company:companies(id, name), owner:profiles!projects_owner_id_fkey(id, full_name, email, avatar_url)', { count: 'exact' })
      .eq('organization_id', orgId)

    if (filters.search) {
      query = query.or(`name.ilike.%${filters.search}%,description.ilike.%${filters.search}%`)
    }
    if (filters.status && filters.status !== 'all') {
      query = query.eq('status', filters.status)
    }
    if (filters.companyId && filters.companyId !== 'all') {
      query = query.eq('company_id', filters.companyId)
    }
    if (filters.ownerId && filters.ownerId !== 'all') {
      query = query.eq('owner_id', filters.ownerId)
    }
    if (filters.projectType && filters.projectType !== 'all') {
      query = query.eq('project_type', filters.projectType)
    }
    if (filters.priority && filters.priority !== 'all') {
      query = query.eq('priority', filters.priority)
    }

    query = query.order('created_at', { ascending: false })
    query = query.range((page - 1) * pageSize, page * pageSize - 1)

    const { data, error, count } = await query
    if (error) throw error
    return { data: (data ?? []) as Project[], total: count ?? 0 }
  },

  async listByCompany(companyId: string): Promise<Project[]> {
    const { data, error } = await supabase
      .from('projects')
      .select('*, owner:profiles!projects_owner_id_fkey(id, full_name, email, avatar_url)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Project[]
  },

  async get(id: string): Promise<Project | null> {
    const { data, error } = await supabase
      .from('projects')
      .select('*, company:companies(id, name, industry, website, email, phone), owner:profiles!projects_owner_id_fkey(id, full_name, email, avatar_url)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data as Project | null
  },

  async create(input: ProjectInput): Promise<Project> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data: authData } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('projects')
      .insert({ ...input, organization_id: orgId, created_by: authData.user?.id ?? null })
      .select()
      .single()
    if (error) throw error
    return data as Project
  },

  async update(id: string, input: Partial<ProjectInput>): Promise<Project> {
    const { data, error } = await supabase
      .from('projects')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as Project
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('projects').delete().eq('id', id)
    if (error) throw error
  },

  async updateProgress(id: string, progress: number): Promise<void> {
    const updates: Partial<Project> = { progress }
    if (progress === 100) {
      updates.status = 'completed'
      updates.completed_at = new Date().toISOString()
    }
    const { error } = await supabase.from('projects').update(updates).eq('id', id)
    if (error) throw error
  },
}
