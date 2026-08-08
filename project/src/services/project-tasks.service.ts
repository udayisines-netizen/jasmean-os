import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type { ProjectTask, TaskStatus, TaskPriority } from '@/types'

export interface TaskInput {
  project_id: string
  title: string
  description?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  assignee_id?: string | null
  due_date?: string | null
  position?: number
}

export const projectTasksService = {
  async listByProject(projectId: string): Promise<ProjectTask[]> {
    const { data, error } = await supabase
      .from('project_tasks')
      .select('*, assignee:profiles!project_tasks_assignee_id_fkey(id, full_name, email, avatar_url)')
      .eq('project_id', projectId)
      .order('position', { ascending: true })
    if (error) throw error
    return (data ?? []) as ProjectTask[]
  },

  async create(input: TaskInput): Promise<ProjectTask> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data: authData } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('project_tasks')
      .insert({ ...input, organization_id: orgId, created_by: authData.user?.id ?? null })
      .select()
      .single()
    if (error) throw error
    return data as ProjectTask
  },

  async update(id: string, input: Partial<TaskInput>): Promise<ProjectTask> {
    const { data, error } = await supabase
      .from('project_tasks')
      .update(input)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data as ProjectTask
  },

  async updateStatus(id: string, status: TaskStatus): Promise<void> {
    const updates: Partial<ProjectTask> = { status }
    if (status === 'done') {
      updates.completed_at = new Date().toISOString()
    } else {
      updates.completed_at = null
    }
    const { error } = await supabase.from('project_tasks').update(updates).eq('id', id)
    if (error) throw error
  },

  async updatePosition(id: string, position: number): Promise<void> {
    const { error } = await supabase.from('project_tasks').update({ position }).eq('id', id)
    if (error) throw error
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('project_tasks').delete().eq('id', id)
    if (error) throw error
  },
}
