import { useState, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, LayoutGrid, Table as TableIcon, MoreHorizontal, Briefcase, Calendar, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import { UserAvatar } from '@/components/shared/user-avatar'
import { LoadingState } from '@/components/shared/states'
import { EmptyState } from '@/components/shared/empty-state'
import { KanbanBoard, type KanbanColumn } from '@/components/shared/kanban-board'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { ProjectForm } from '@/components/forms/project-form'
import { projectsService, type ProjectFilters } from '@/services/projects.service'
import { useToast } from '@/hooks/use-toast'
import { usePermissions } from '@/hooks/use-permissions'
import { formatCurrency, formatDate } from '@/lib/format'
import type { Project, ProjectStatus, ProjectType, ProjectPriority } from '@/types'

const statusVariants: Record<ProjectStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  planned: 'muted',
  active: 'info',
  blocked: 'danger',
  review: 'warning',
  completed: 'success',
  cancelled: 'muted',
}

const priorityVariants: Record<ProjectPriority, 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted'> = {
  low: 'muted',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
}

const KANBAN_STATUSES: ProjectStatus[] = ['planned', 'active', 'blocked', 'review', 'completed']

export function ProjectsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const [filters, setFilters] = useState<ProjectFilters>({
    companyId: searchParams.get('company') ?? 'all',
  })
  const [page, setPage] = useState(1)
  const [view, setView] = useState<'table' | 'board'>('table')
  const [formOpen, setFormOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)

  const canManage = can('delivery.manage')

  const { data, isLoading } = useQuery({
    queryKey: ['projects', filters, page, view],
    queryFn: () => projectsService.list(filters, page, view === 'board' ? 100 : 20),
  })

  const projects = data?.data ?? []
  const total = data?.total ?? 0

  const handleDelete = async (id: string) => {
    try {
      await projectsService.delete(id)
      toast({ title: 'Project deleted' })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    } catch {
      toast({ title: 'Failed to delete project', variant: 'destructive' })
    }
  }

  const columns: Column<Project>[] = useMemo(() => [
    {
      key: 'name',
      header: 'Project',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
            <Briefcase className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">{row.name}</span>
            {row.description && <span className="text-xs text-muted-foreground line-clamp-1">{row.description}</span>}
          </div>
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Client',
      render: (row) => row.company ? (
        <span className="text-sm text-muted-foreground">{row.company.name}</span>
      ) : <span className="text-sm text-muted-foreground">—</span>,
    },
    {
      key: 'project_type',
      header: 'Type',
      render: (row) => <span className="text-sm text-muted-foreground capitalize">{row.project_type.replace('_', ' ')}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge variant={statusVariants[row.status]}>{row.status}</StatusBadge>,
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <StatusBadge variant={priorityVariants[row.priority]}>{row.priority}</StatusBadge>,
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (row) => row.owner ? (
        <div className="flex items-center gap-1.5">
          <UserAvatar name={row.owner.full_name} email={row.owner.email} avatarUrl={row.owner.avatar_url} className="h-5 w-5" />
          <span className="text-sm text-muted-foreground">{row.owner.full_name ?? row.owner.email}</span>
        </div>
      ) : <span className="text-sm text-muted-foreground">Unassigned</span>,
    },
    {
      key: 'progress',
      header: 'Progress',
      render: (row) => (
        <div className="flex items-center gap-2 w-28">
          <Progress value={row.progress} className="h-1.5" />
          <span className="text-xs text-muted-foreground tabular-nums">{row.progress}%</span>
        </div>
      ),
    },
    {
      key: 'due_date',
      header: 'Due date',
      render: (row) => row.due_date ? (
        <span className="text-sm text-muted-foreground">{formatDate(row.due_date)}</span>
      ) : <span className="text-sm text-muted-foreground">—</span>,
    },
    {
      key: 'budget',
      header: 'Budget',
      render: (row) => row.budget ? (
        <span className="text-sm font-medium text-foreground">{formatCurrency(Number(row.budget))}</span>
      ) : <span className="text-sm text-muted-foreground">—</span>,
    },
    {
      key: 'actions',
      header: '',
      width: '40px',
      render: (row) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => e.stopPropagation()}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onClick={() => navigate(`/delivery/projects/${row.id}`)}>Open</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setEditingProject(row); setFormOpen(true) }}>Edit</DropdownMenuItem>
            {canManage && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(row.id)}>Delete</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ], [])

  // Kanban board columns
  const kanbanColumns: KanbanColumn<Project>[] = KANBAN_STATUSES.map((status) => ({
    id: status,
    title: status.charAt(0).toUpperCase() + status.slice(1),
    items: projects.filter((p) => p.status === status),
  }))

  const handleKanbanMove = async (projectId: string, _from: string, to: string) => {
    try {
      await projectsService.update(projectId, { status: to as ProjectStatus })
      queryClient.invalidateQueries({ queryKey: ['projects'] })
    } catch {
      toast({ title: 'Failed to update project status', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects"
        description="Manage delivery projects across all clients"
        actions={
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-border p-0.5">
              <Button
                variant={view === 'table' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7"
                onClick={() => setView('table')}
              >
                <TableIcon className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant={view === 'board' ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7"
                onClick={() => setView('board')}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </Button>
            </div>
            {canManage && (
              <Button onClick={() => { setEditingProject(null); setFormOpen(true) }}>
                <Plus className="mr-1.5 h-4 w-4" /> New project
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search projects..."
          className="w-64"
          value={filters.search ?? ''}
          onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1) }}
        />
        <Select value={filters.status ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, status: v === 'all' ? undefined : v as ProjectStatus })); setPage(1) }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="planned">Planned</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="blocked">Blocked</SelectItem>
            <SelectItem value="review">Review</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filters.projectType ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, projectType: v === 'all' ? undefined : v as ProjectType })); setPage(1) }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="website">Website</SelectItem>
            <SelectItem value="saas">SaaS</SelectItem>
            <SelectItem value="web_app">Web App</SelectItem>
            <SelectItem value="automation">Automation</SelectItem>
            <SelectItem value="motion">Motion</SelectItem>
            <SelectItem value="branding">Branding</SelectItem>
            <SelectItem value="maintenance">Maintenance</SelectItem>
            <SelectItem value="other">Other</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filters.priority ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, priority: v === 'all' ? undefined : v as ProjectPriority })); setPage(1) }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Priority" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            <SelectItem value="low">Low</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="urgent">Urgent</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading projects..." />
      ) : view === 'table' ? (
        <DataTable
          columns={columns}
          data={projects}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/delivery/projects/${row.id}`)}
          page={page}
          pageSize={20}
          total={total}
          onPageChange={setPage}
          emptyTitle="No projects yet"
          emptyDescription="Create your first project to start tracking delivery."
        />
      ) : projects.length === 0 ? (
        <EmptyState icon={Briefcase} title="No projects yet" description="Create your first project to start tracking delivery." />
      ) : (
        <KanbanBoard
          columns={kanbanColumns}
          getItemId={(item) => item.id}
          onMove={handleKanbanMove}
          renderItem={(project) => (
            <Card
              className="border-border/60 cursor-pointer hover:border-primary/40 transition-colors"
              onClick={() => navigate(`/delivery/projects/${project.id}`)}
            >
              <CardContent className="p-3">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground line-clamp-1">{project.name}</p>
                  {project.company && (
                    <p className="text-xs text-muted-foreground">{project.company.name}</p>
                  )}
                  <div className="flex items-center justify-between">
                    <StatusBadge variant={priorityVariants[project.priority]}>{project.priority}</StatusBadge>
                    <span className="text-xs text-muted-foreground tabular-nums">{project.progress}%</span>
                  </div>
                  {project.due_date && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Calendar className="h-3 w-3" /> {formatDate(project.due_date)}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        />
      )}

      <ProjectForm
        open={formOpen}
        onOpenChange={setFormOpen}
        project={editingProject}
        companyId={filters.companyId !== 'all' ? filters.companyId : null}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['projects'] })}
      />
    </div>
  )
}
