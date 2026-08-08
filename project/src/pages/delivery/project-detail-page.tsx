import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Pencil, Briefcase, Calendar, Globe, Mail, Phone, TrendingUp, Clock, CheckCircle2, MoreHorizontal, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { UserAvatar } from '@/components/shared/user-avatar'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { EmptyState } from '@/components/shared/empty-state'
import { ActivityTimeline } from '@/components/shared/activity-timeline'
import { ActivityQuickCreate } from '@/components/shared/activity-quick-create'
import { KanbanBoard, type KanbanColumn } from '@/components/shared/kanban-board'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ProjectForm } from '@/components/forms/project-form'
import { TaskForm } from '@/components/forms/task-form'
import { ComingLater } from '@/components/shared/coming-later'
import { projectsService } from '@/services/projects.service'
import { projectTasksService } from '@/services/project-tasks.service'
import { activitiesService } from '@/services/activities.service'
import { useToast } from '@/hooks/use-toast'
import { usePermissions } from '@/hooks/use-permissions'
import { formatCurrency, formatDate } from '@/lib/format'
import type { Project, ProjectTask, TaskStatus } from '@/types'

const statusVariants: Record<string, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  planned: 'muted',
  active: 'info',
  blocked: 'danger',
  review: 'warning',
  completed: 'success',
  cancelled: 'muted',
}

const priorityVariants: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted'> = {
  low: 'muted',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
}

const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'review', 'done']
const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'Review',
  done: 'Done',
  cancelled: 'Cancelled',
}

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('delivery.manage')

  const [editOpen, setEditOpen] = useState(false)
  const [taskFormOpen, setTaskFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<ProjectTask | null>(null)

  const { data: project, isLoading, isError } = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsService.get(id!),
    enabled: !!id,
  })

  const { data: tasks = [] } = useQuery({
    queryKey: ['project-tasks', id],
    queryFn: () => projectTasksService.listByProject(id!),
    enabled: !!id,
  })

  const { data: activities = [] } = useQuery({
    queryKey: ['project-activities', id],
    queryFn: () => activitiesService.listByEntity('project', id!),
    enabled: !!id,
  })

  if (isLoading) return <LoadingState label="Loading project..." />
  if (isError || !project) return <ErrorState message="Failed to load project" />

  const handleTaskMove = async (taskId: string, _from: string, to: string) => {
    try {
      await projectTasksService.updateStatus(taskId, to as TaskStatus)
      queryClient.invalidateQueries({ queryKey: ['project-tasks', id] })
    } catch {
      toast({ title: 'Failed to update task status', variant: 'destructive' })
    }
  }

  const handleTaskDelete = async (taskId: string) => {
    try {
      await projectTasksService.delete(taskId)
      toast({ title: 'Task deleted' })
      queryClient.invalidateQueries({ queryKey: ['project-tasks', id] })
    } catch {
      toast({ title: 'Failed to delete task', variant: 'destructive' })
    }
  }

  const handleProgressChange = async (progress: number) => {
    try {
      await projectsService.updateProgress(id!, progress)
      queryClient.invalidateQueries({ queryKey: ['project', id] })
    } catch {
      toast({ title: 'Failed to update progress', variant: 'destructive' })
    }
  }

  const kanbanColumns: KanbanColumn<ProjectTask>[] = TASK_STATUSES.map((status) => ({
    id: status,
    title: TASK_STATUS_LABELS[status],
    items: tasks.filter((t) => t.status === status),
  }))

  return (
    <div className="space-y-6">
      <Link to="/delivery/projects" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to projects
      </Link>

      <PageHeader
        title={project.name}
        description={project.description ?? undefined}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-1.5 h-4 w-4" /> Edit
            </Button>
            {canManage && (
              <Button onClick={() => { setEditingTask(null); setTaskFormOpen(true) }}>
                <Plus className="mr-1.5 h-4 w-4" /> New task
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge variant={statusVariants[project.status]}>{project.status}</StatusBadge>
        <StatusBadge variant={priorityVariants[project.priority]}>{project.priority} priority</StatusBadge>
        {project.company && (
          <Link to={`/clients/${project.company.id}`} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            <Briefcase className="h-3.5 w-3.5" /> {project.company.name}
          </Link>
        )}
        {project.owner && (
          <div className="flex items-center gap-1.5">
            <UserAvatar name={project.owner.full_name} email={project.owner.email} avatarUrl={project.owner.avatar_url} className="h-5 w-5" />
            <span className="text-sm text-muted-foreground">{project.owner.full_name ?? project.owner.email}</span>
          </div>
        )}
        {project.due_date && (
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" /> Due {formatDate(project.due_date)}
          </div>
        )}
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="tasks">Tasks ({tasks.length})</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="files">Files</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Project details</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Type</span>
                  <span className="capitalize">{project.project_type.replace('_', ' ')}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Priority</span>
                  <span className="capitalize">{project.priority}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Start date</span>
                  <span>{project.start_date ? formatDate(project.start_date) : '—'}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Due date</span>
                  <span>{project.due_date ? formatDate(project.due_date) : '—'}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Budget</span>
                  <span>{project.budget ? formatCurrency(Number(project.budget)) : '—'}</span>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Progress</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-3">
                  <Progress value={project.progress} className="h-2" />
                  <span className="text-sm font-medium tabular-nums">{project.progress}%</span>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    {[0, 25, 50, 75, 100].map((v) => (
                      <Button
                        key={v}
                        variant={project.progress === v ? 'secondary' : 'ghost'}
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => handleProgressChange(v)}
                      >
                        {v}%
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {tasks.filter((t) => t.status === 'done').length} of {tasks.length} tasks done
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Client</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {project.company ? (
                  <>
                    <Link to={`/clients/${project.company.id}`} className="text-sm font-medium text-primary hover:underline">
                      {project.company.name}
                    </Link>
                    {project.company.website && (
                      <a href={project.company.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                        <Globe className="h-3.5 w-3.5" /> {project.company.website.replace(/^https?:\/\//, '')}
                      </a>
                    )}
                    {project.company.email && (
                      <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Mail className="h-3.5 w-3.5" /> {project.company.email}
                      </div>
                    )}
                    {project.company.phone && (
                      <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Phone className="h-3.5 w-3.5" /> {project.company.phone}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">No client linked</span>
                )}
              </CardContent>
            </Card>
          </div>

          {project.description && (
            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Description</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{project.description}</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tasks */}
        <TabsContent value="tasks" className="space-y-4">
          {tasks.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No tasks yet"
              description="Create tasks to track work on this project."
              action={canManage ? (
                <Button onClick={() => { setEditingTask(null); setTaskFormOpen(true) }}>
                  <Plus className="mr-1.5 h-4 w-4" /> New task
                </Button>
              ) : undefined}
            />
          ) : (
            <>
              <KanbanBoard
                columns={kanbanColumns}
                getItemId={(item) => item.id}
                onMove={handleTaskMove}
                renderItem={(task) => (
                  <Card className="border-border/60 cursor-pointer hover:border-primary/40 transition-colors">
                    <CardContent className="p-3">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-foreground line-clamp-2">{task.title}</p>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={(e) => e.stopPropagation()}>
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                              <DropdownMenuItem onClick={() => { setEditingTask(task); setTaskFormOpen(true) }}>Edit</DropdownMenuItem>
                              {canManage && (
                                <DropdownMenuItem className="text-destructive" onClick={() => handleTaskDelete(task.id)}>Delete</DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        <div className="flex items-center justify-between">
                          <StatusBadge variant={priorityVariants[task.priority]}>{task.priority}</StatusBadge>
                          {task.due_date && (
                            <span className="text-xs text-muted-foreground">{formatDate(task.due_date)}</span>
                          )}
                        </div>
                        {task.assignee && (
                          <div className="flex items-center gap-1.5">
                            <UserAvatar name={task.assignee.full_name} email={task.assignee.email} avatarUrl={task.assignee.avatar_url} className="h-4 w-4" />
                            <span className="text-xs text-muted-foreground">{task.assignee.full_name ?? task.assignee.email}</span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}
              />
            </>
          )}
        </TabsContent>

        {/* Activity */}
        <TabsContent value="activity">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Activity timeline</CardTitle></CardHeader>
            <CardContent>
              <ActivityQuickCreate entityType="project" entityId={id!} onCreated={() => queryClient.invalidateQueries({ queryKey: ['project-activities', id] })} />
              <div className="mt-4">
                {activities.length > 0 ? (
                  <ActivityTimeline activities={activities} />
                ) : (
                  <EmptyState title="No activity yet" description="Actions on this project will appear here." />
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Files */}
        <TabsContent value="files">
          <ComingLater title="Files & Links" description="File and link management for projects will be available in a future update." icon={Briefcase} />
        </TabsContent>

        {/* Finance */}
        <TabsContent value="finance">
          <ComingLater title="Finance" description="Project financial tracking will be available in the Finance module." icon={TrendingUp} />
        </TabsContent>
      </Tabs>

      <ProjectForm
        open={editOpen}
        onOpenChange={setEditOpen}
        project={project}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['project', id] })}
      />
      <TaskForm
        open={taskFormOpen}
        onOpenChange={setTaskFormOpen}
        projectId={id!}
        task={editingTask}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['project-tasks', id] })}
      />
    </div>
  )
}
