import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Building2, MoreHorizontal, UserCog, Tag as TagIcon, Handshake, Archive } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { CompanyForm } from '@/components/forms/company-form'
import { companiesService, type CompanyFilters } from '@/services/companies.service'
import { tagsService } from '@/services/tags.service'
import { useToast } from '@/hooks/use-toast'
import type { Company, CompanyStatus } from '@/types'

const statusVariants: Record<CompanyStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  prospect: 'info',
  qualified: 'warning',
  client: 'success',
  onboarding: 'warning',
  active: 'success',
  paused: 'muted',
  partner: 'default',
  inactive: 'muted',
  churned: 'danger',
}

export function CompaniesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [filters, setFilters] = useState<CompanyFilters>({})
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [formOpen, setFormOpen] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['companies', filters, page],
    queryFn: () => companiesService.list(filters, page),
  })

  const { data: industries = [] } = useQuery({
    queryKey: ['company-industries'],
    queryFn: () => companiesService.getDistinctIndustries(),
  })

  const { data: cities = [] } = useQuery({
    queryKey: ['company-cities'],
    queryFn: () => companiesService.getDistinctCities(),
  })

  const companies = data?.data ?? []
  const total = data?.total ?? 0

  const columns: Column<Company>[] = useMemo(() => [
    {
      key: 'name',
      header: 'Company',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-xs font-medium text-secondary-foreground">
            {row.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">{row.name}</span>
            {row.website && <span className="text-xs text-muted-foreground">{row.website}</span>}
          </div>
        </div>
      ),
    },
    {
      key: 'industry',
      header: 'Industry',
      render: (row) => <span className="text-sm text-muted-foreground">{row.industry ?? '—'}</span>,
    },
    {
      key: 'city',
      header: 'City',
      render: (row) => <span className="text-sm text-muted-foreground">{row.city ?? '—'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge variant={statusVariants[row.status]}>{row.status}</StatusBadge>,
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
            <DropdownMenuItem onClick={() => navigate(`/sales/companies/${row.id}`)}>Open</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setEditingCompany(row); setFormOpen(true) }}>Edit</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => handleConvert(row.id)}>Convert to client</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleArchive(row.id)}>Archive</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ], [])

  const [editingCompany, setEditingCompany] = useState<Company | null>(null)

  const handleConvert = async (id: string) => {
    try {
      await companiesService.convertToClient(id)
      toast({ title: 'Company converted to client' })
      queryClient.invalidateQueries({ queryKey: ['companies'] })
    } catch {
      toast({ title: 'Failed to convert company', variant: 'destructive' })
    }
  }

  const handleArchive = async (id: string) => {
    try {
      await companiesService.archive(id)
      toast({ title: 'Company archived' })
      queryClient.invalidateQueries({ queryKey: ['companies'] })
    } catch {
      toast({ title: 'Failed to archive company', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Companies"
        description="Your company directory and account records"
        actions={
          <Button onClick={() => { setEditingCompany(null); setFormOpen(true) }}>
            <Plus className="mr-1.5 h-4 w-4" /> New company
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search companies..."
          className="w-64"
          value={filters.search ?? ''}
          onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1) }}
        />
        <Select value={filters.industry ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, industry: v === 'all' ? undefined : v })); setPage(1) }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Industry" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All industries</SelectItem>
            {industries.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.city ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, city: v === 'all' ? undefined : v })); setPage(1) }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="City" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All cities</SelectItem>
            {cities.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.status ?? 'all'} onValueChange={(v) => { setFilters((f) => ({ ...f, status: v as CompanyStatus | 'all' })); setPage(1) }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="prospect">Prospect</SelectItem>
            <SelectItem value="qualified">Qualified</SelectItem>
            <SelectItem value="client">Client</SelectItem>
            <SelectItem value="partner">Partner</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <LoadingState label="Loading companies..." />
      ) : (
        <DataTable
          columns={columns}
          data={companies}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/sales/companies/${row.id}`)}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          page={page}
          pageSize={20}
          total={total}
          onPageChange={setPage}
          emptyTitle="No companies yet"
          emptyDescription="Create your first company to start tracking deals."
        />
      )}

      <CompanyForm
        open={formOpen}
        onOpenChange={setFormOpen}
        company={editingCompany}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['companies'] })}
      />
    </div>
  )
}
