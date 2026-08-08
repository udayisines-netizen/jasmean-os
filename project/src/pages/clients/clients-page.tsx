import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Building2, MoreHorizontal, Handshake, Briefcase } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { clientsService, type ClientFilters, type ClientStatus } from '@/services/clients.service'
import { projectsService } from '@/services/projects.service'
import { activitiesService } from '@/services/activities.service'
import { useToast } from '@/hooks/use-toast'
import type { Company } from '@/types'

const statusVariants: Record<string, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  prospect: 'info',
  onboarding: 'warning',
  active: 'success',
  paused: 'muted',
  inactive: 'muted',
  churned: 'danger',
}

export function ClientsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [filters, setFilters] = useState<ClientFilters>({})
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['clients', filters, page],
    queryFn: () => clientsService.list(filters, page),
  })

  const { data: industries = [] } = useQuery({
    queryKey: ['client-industries'],
    queryFn: () => clientsService.getDistinctIndustries(),
  })

  const clients = data?.data ?? []
  const total = data?.total ?? 0

  const columns: Column<Company>[] = useMemo(() => [
    {
      key: 'name',
      header: 'Client',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-xs font-medium text-secondary-foreground">
            {row.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">{row.name}</span>
            {row.website && <span className="text-xs text-muted-foreground">{row.website.replace(/^https?:\/\//, '')}</span>}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge variant={statusVariants[row.status] ?? 'default'}>{row.status}</StatusBadge>,
    },
    {
      key: 'industry',
      header: 'Industry',
      render: (row) => <span className="text-sm text-muted-foreground">{row.industry ?? '—'}</span>,
    },
    {
      key: 'email',
      header: 'Main contact',
      render: (row) => <span className="text-sm text-muted-foreground">{row.email ?? '—'}</span>,
    },
    {
      key: 'owner',
      header: 'Account owner',
      render: (row) => row.owner ? (
        <div className="flex items-center gap-1.5">
          <UserAvatar name={row.owner.full_name} email={row.owner.email} avatarUrl={row.owner.avatar_url} className="h-5 w-5" />
          <span className="text-sm text-muted-foreground">{row.owner.full_name ?? row.owner.email}</span>
        </div>
      ) : <span className="text-sm text-muted-foreground">Unassigned</span>,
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
            <DropdownMenuItem onClick={() => navigate(`/clients/${row.id}`)}>Open</DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate(`/delivery/projects?company=${row.id}`)}>View projects</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={async () => {
                try {
                  await clientsService.updateStatus(row.id, 'active')
                  toast({ title: 'Client activated' })
                  queryClient.invalidateQueries({ queryKey: ['clients'] })
                } catch {
                  toast({ title: 'Failed to update status', variant: 'destructive' })
                }
              }}
            >
              Activate
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={async () => {
                try {
                  await clientsService.updateStatus(row.id, 'paused')
                  toast({ title: 'Client paused' })
                  queryClient.invalidateQueries({ queryKey: ['clients'] })
                } catch {
                  toast({ title: 'Failed to update status', variant: 'destructive' })
                }
              }}
            >
              Pause
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients"
        description="Manage your active client accounts and relationships"
        actions={
          <Button onClick={() => navigate('/sales/companies')}>
            <Plus className="mr-1.5 h-4 w-4" /> New client
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search clients..."
          className="w-64"
          value={filters.search ?? ''}
          onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1) }}
        />
        <Select value={filters.status ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, status: v === 'all' ? undefined : v as ClientStatus })); setPage(1) }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="onboarding">Onboarding</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="paused">Paused</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="churned">Churned</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filters.industry ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, industry: v === 'all' ? undefined : v })); setPage(1) }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Industry" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All industries</SelectItem>
            {industries.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading clients..." />
      ) : (
        <DataTable
          columns={columns}
          data={clients}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/clients/${row.id}`)}
          page={page}
          pageSize={20}
          total={total}
          onPageChange={setPage}
          emptyTitle="No clients yet"
          emptyDescription="Convert a company to a client from the Companies page, or create a new company."
        />
      )}
    </div>
  )
}
