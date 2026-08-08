import { useState, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Flame, Sun, Snowflake, UserX, CalendarClock, Activity as ActivityIcon, LayoutGrid } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { SearchInput } from '@/components/shared/search-input'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { LeadForm } from '@/components/forms/lead-form'
import { leadsService, type LeadFilters, type QuickFilter } from '@/services/leads.service'
import { formatCurrency, formatDate } from '@/lib/format'
import type { Lead, LeadStatus } from '@/types'

const statusVariants: Record<LeadStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  new: 'info',
  qualified: 'warning',
  to_contact: 'muted',
  contacted: 'default',
  replied: 'info',
  meeting: 'warning',
  proposal: 'info',
  won: 'success',
  lost: 'danger',
}

const quickFilters: { key: QuickFilter; label: string; icon: typeof Flame }[] = [
  { key: 'hot', label: 'Hot', icon: Flame },
  { key: 'warm', label: 'Warm', icon: Sun },
  { key: 'cold', label: 'Cold', icon: Snowflake },
  { key: 'unassigned', label: 'Unassigned', icon: UserX },
  { key: 'no_activity', label: 'No activity', icon: ActivityIcon },
  { key: 'follow_up_today', label: 'Follow-up today', icon: CalendarClock },
]

function scoreVariant(score: number): 'danger' | 'warning' | 'info' {
  if (score >= 70) return 'danger'
  if (score >= 40) return 'warning'
  return 'info'
}

function scoreLabel(score: number): string {
  if (score >= 70) return 'Hot'
  if (score >= 40) return 'Warm'
  return 'Cold'
}

export function LeadsPage() {
  const queryClient = useQueryClient()
  const [filters, setFilters] = useState<LeadFilters>({ quickFilter: 'all' })
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['leads', filters, page],
    queryFn: () => leadsService.list(filters, page),
  })

  const leads = data?.data ?? []
  const total = data?.total ?? 0

  const columns: Column<Lead>[] = useMemo(() => [
    {
      key: 'company',
      header: 'Company',
      render: (row) => (
        <span className="text-sm font-medium text-foreground">{row.company?.name ?? '—'}</span>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (row) => row.contact ? (
        <span className="text-sm text-muted-foreground">
          {row.contact.first_name} {row.contact.last_name ?? ''}
        </span>
      ) : <span className="text-sm text-muted-foreground">—</span>,
    },
    {
      key: 'source',
      header: 'Source',
      render: (row) => <span className="text-sm text-muted-foreground">{row.source ?? '—'}</span>,
    },
    {
      key: 'score',
      header: 'Score',
      render: (row) => (
        <div className="flex items-center gap-2">
          <StatusBadge variant={scoreVariant(row.score)}>{row.score}</StatusBadge>
          <span className="text-xs text-muted-foreground">{scoreLabel(row.score)}</span>
        </div>
      ),
    },
    {
      key: 'value',
      header: 'Est. value',
      render: (row) => <span className="text-sm font-medium text-foreground">{formatCurrency(Number(row.estimated_value))}</span>,
    },
    {
      key: 'assigned',
      header: 'Assigned to',
      render: (row) => row.assignee ? (
        <div className="flex items-center gap-1.5">
          <UserAvatar name={row.assignee.full_name} email={row.assignee.email} avatarUrl={row.assignee.avatar_url} className="h-5 w-5" />
          <span className="text-sm text-muted-foreground">{row.assignee.full_name ?? row.assignee.email}</span>
        </div>
      ) : <span className="text-sm text-muted-foreground">Unassigned</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge variant={statusVariants[row.status]}>{row.status.replace(/_/g, ' ')}</StatusBadge>,
    },
    {
      key: 'next_action',
      header: 'Next action',
      render: (row) => row.next_action_at ? (
        <span className="text-sm text-muted-foreground">{formatDate(row.next_action_at)}</span>
      ) : <span className="text-sm text-muted-foreground">—</span>,
    },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        description="Qualify and track prospects through your sales funnel"
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" /> New lead
          </Button>
        }
      />

      {/* Quick filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={filters.quickFilter === 'all' || !filters.quickFilter ? 'secondary' : 'outline'}
          size="sm"
          className="h-8 gap-1.5"
          onClick={() => { setFilters((f) => ({ ...f, quickFilter: 'all' })); setPage(1) }}
        >
          <LayoutGrid className="h-3.5 w-3.5" /> All
        </Button>
        {quickFilters.map(({ key, label, icon: Icon }) => (
          <Button
            key={key}
            variant={filters.quickFilter === key ? 'secondary' : 'outline'}
            size="sm"
            className={cn('h-8 gap-1.5')}
            onClick={() => { setFilters((f) => ({ ...f, quickFilter: key })); setPage(1) }}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </Button>
        ))}
      </div>

      {/* Search */}
      <SearchInput
        placeholder="Search leads..."
        className="w-64"
        value={filters.search ?? ''}
        onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1) }}
      />

      {isLoading ? (
        <LoadingState label="Loading leads..." />
      ) : (
        <DataTable
          columns={columns}
          data={leads}
          rowKey={(row) => row.id}
          page={page}
          pageSize={20}
          total={total}
          onPageChange={setPage}
          emptyTitle="No leads yet"
          emptyDescription="Create your first lead to start the qualification process."
        />
      )}

      <LeadForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['leads'] })}
      />
    </div>
  )
}
