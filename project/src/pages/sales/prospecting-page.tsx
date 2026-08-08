import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { BarChart3, Building2, Globe2, Plus, Radar, Search, Target, TrendingUp, Users, X } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatCard } from '@/components/shared/stat-card'
import { DataTable, type Column } from '@/components/shared/data-table'
import { EmptyState } from '@/components/shared/empty-state'
import { ErrorState, LoadingState } from '@/components/shared/states'
import { StatusBadge } from '@/components/shared/status-badge'
import { SearchInput } from '@/components/shared/search-input'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { prospectingService, type ProspectFilters, type ProspectSearchInput } from '@/services/prospecting.service'
import type { Prospect, ProspectSearch } from '@/types'

const searchSchema = z.object({ name: z.string().trim().min(2), target_count: z.coerce.number().int().min(1).max(50000), minimum_rating: z.coerce.number().min(0).max(5).optional(), minimum_reviews: z.coerce.number().int().min(0).optional() })

function statusVariant(status: ProspectSearch['status']): 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted' {
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'danger'
  if (status === 'running' || status === 'queued') return 'info'
  if (status === 'cancelled') return 'muted'
  return 'warning'
}

function scoreVariant(score: number): 'success' | 'warning' | 'info' {
  return score >= 80 ? 'success' : score >= 50 ? 'warning' : 'info'
}

export function ProspectingPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'overview'
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState<ProspectSearchInput>({ name: '', industry: '', keywords: [], city: '', region: '', country: '', website_filter: 'any', target_count: 100 })
  const [filters, setFilters] = useState<ProspectFilters>({})
  const [page, setPage] = useState(1)

  const searchesQuery = useQuery({ queryKey: ['prospect-searches', page], queryFn: () => prospectingService.listSearches(page) })
  const prospectsQuery = useQuery({ queryKey: ['prospects', filters, page], queryFn: () => prospectingService.listProspects(filters, page), enabled: tab === 'prospects' })
  const workersQuery = useQuery({ queryKey: ['workers'], queryFn: prospectingService.listWorkers })
  const searches = searchesQuery.data?.data ?? []
  const prospects = prospectsQuery.data?.data ?? []
  const runningCount = searches.filter((search) => search.status === 'running' || search.status === 'queued').length
  const totalResults = searches.reduce((sum, search) => sum + search.results_count, 0)
  const qualified = searches.reduce((sum, search) => sum + search.qualified_count, 0)

  useEffect(() => {
    if (tab !== 'searches' && tab !== 'prospects') return
    const unsubscribe = tab === 'searches' ? undefined : undefined
    return unsubscribe
  }, [tab])

  const searchColumns: Column<ProspectSearch>[] = useMemo(() => [
    { key: 'name', header: 'Search', render: (row) => <Link className="font-medium text-foreground hover:text-primary" to={`/sales/prospecting/searches/${row.id}`}>{row.name}</Link> },
    { key: 'criteria', header: 'Criteria', render: (row) => <span className="text-sm text-muted-foreground">{[row.industry, row.city, row.country].filter(Boolean).join(' · ') || 'Broad search'}</span> },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge variant={statusVariant(row.status)}>{row.status.replace('_', ' ')}</StatusBadge> },
    { key: 'progress', header: 'Progress', render: (row) => <div className="w-36 space-y-1"><Progress value={row.progress} /><span className="text-xs text-muted-foreground">{row.processed_count} / {row.target_count}</span></div> },
    { key: 'results', header: 'Results', render: (row) => <span className="text-sm text-foreground">{row.results_count}</span> },
    { key: 'qualified', header: 'Qualified', render: (row) => <span className="text-sm text-foreground">{row.qualified_count}</span> },
    { key: 'actions', header: '', render: (row) => <Button variant="ghost" size="sm" onClick={() => navigate(`/sales/prospecting/searches/${row.id}`)}>Open</Button> },
  ], [navigate])

  const prospectColumns: Column<Prospect>[] = useMemo(() => [
    { key: 'company', header: 'Company', render: (row) => <Link to={`/sales/prospecting/prospects/${row.id}`} className="font-medium hover:text-primary">{row.company_name}</Link> },
    { key: 'industry', header: 'Industry', render: (row) => <span className="text-sm text-muted-foreground">{row.industry ?? 'Unknown'}</span> },
    { key: 'location', header: 'Location', render: (row) => <span className="text-sm text-muted-foreground">{[row.city, row.country].filter(Boolean).join(', ') || 'Unknown'}</span> },
    { key: 'website', header: 'Website', render: (row) => row.website ? <a href={row.website} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">Visit</a> : <span className="text-sm text-muted-foreground">None</span> },
    { key: 'rating', header: 'Rating', render: (row) => <span className="text-sm">{row.rating ?? 'Unknown'}</span> },
    { key: 'score', header: 'Score', render: (row) => <StatusBadge variant={scoreVariant(row.score)}>{row.score} / 100</StatusBadge> },
    { key: 'priority', header: 'Priority', render: (row) => <StatusBadge variant={row.priority === 'high' ? 'warning' : 'muted'}>{row.priority}</StatusBadge> },
    { key: 'analysis', header: 'Analysis', render: (row) => <span className="text-sm text-muted-foreground">{row.analysis_status.replace('_', ' ')}</span> },
    { key: 'crm', header: 'CRM', render: (row) => <span className="text-sm text-muted-foreground">{row.crm_status.replace('_', ' ')}</span> },
  ], [])

  const submitSearch = async () => {
    setFormError('')
    const result = searchSchema.safeParse(form)
    if (!result.success) { setFormError('Enter a search name and a target count between 1 and 50,000.'); return }
    try {
      const created = await prospectingService.createSearch({ ...form, target_count: result.data.target_count, minimum_rating: result.data.minimum_rating, minimum_reviews: result.data.minimum_reviews })
      setDrawerOpen(false)
      queryClient.invalidateQueries({ queryKey: ['prospect-searches'] })
      navigate(`/sales/prospecting/searches/${created.id}`)
    } catch { setFormError('The search could not be created. Please try again.') }
  }

  return <div className="space-y-6">
    <PageHeader title="Prospecting" description="Turn focused market searches into qualified CRM opportunities." actions={<Button onClick={() => setDrawerOpen(true)}><Plus className="mr-2 h-4 w-4" /> New search</Button>} />
    <Tabs value={tab} onValueChange={(value) => { setParams({ tab: value }); setPage(1) }}>
      <TabsList><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="searches">Searches</TabsTrigger><TabsTrigger value="prospects">Prospects</TabsTrigger><TabsTrigger value="analysis">Website analysis</TabsTrigger></TabsList>
      <TabsContent value="overview" className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Prospects found" value={totalResults} icon={Users} />
          <StatCard label="Qualified" value={qualified} icon={Target} />
          <StatCard label="Searches active" value={runningCount} icon={Radar} />
          <StatCard label="Added to CRM" value="—" icon={Building2} />
          <StatCard label="Workers" value={workersQuery.data?.length ?? 0} icon={TrendingUp} />
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="rounded-xl border border-border bg-card p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold">Recent searches</h2><p className="text-sm text-muted-foreground">Live queue activity from Supabase.</p></div><Button variant="ghost" size="sm" onClick={() => setParams({ tab: 'searches' })}>View all</Button></div>{searches.length ? <DataTable columns={searchColumns.slice(0, 5)} data={searches.slice(0, 5)} rowKey={(row) => row.id} total={searches.length} emptyTitle="No searches" /> : <EmptyState icon={Search} title="No searches yet" description="Run your first prospect search to start building your pipeline." action={<Button onClick={() => setDrawerOpen(true)}>New search</Button>} />}</div>
          <div className="rounded-xl border border-border bg-card p-5"><div className="mb-5 flex items-center gap-3"><div className="rounded-lg bg-primary/10 p-2 text-primary"><BarChart3 className="h-4 w-4" /></div><div><h2 className="font-semibold">Deterministic scoring</h2><p className="text-sm text-muted-foreground">Every opportunity has an explainable score from 0 to 100.</p></div></div><div className="space-y-4 text-sm text-muted-foreground"><div className="flex justify-between"><span>High priority</span><span className="font-medium text-foreground">80–100</span></div><div className="flex justify-between"><span>Medium priority</span><span className="font-medium text-foreground">50–79</span></div><div className="flex justify-between"><span>Low priority</span><span className="font-medium text-foreground">0–49</span></div></div></div>
        </div>
      </TabsContent>
      <TabsContent value="searches"><div className="rounded-xl border border-border bg-card p-5"><DataTable columns={searchColumns} data={searches} loading={searchesQuery.isLoading} rowKey={(row) => row.id} page={page} total={searchesQuery.data?.total ?? 0} onPageChange={setPage} emptyTitle="No searches yet" emptyDescription="Run your first search to queue prospects for the worker." /></div></TabsContent>
      <TabsContent value="prospects" className="space-y-4"><div className="flex flex-wrap items-center gap-2"><SearchInput className="w-64" placeholder="Search companies..." value={filters.search ?? ''} onChange={(event) => { setFilters({ ...filters, search: event.target.value }); setPage(1) }} /><Input className="w-32" placeholder="Min score" type="number" value={filters.min_score ?? ''} onChange={(event) => setFilters({ ...filters, min_score: event.target.value ? Number(event.target.value) : undefined })} /><Select value={filters.priority ?? 'all'} onValueChange={(value) => setFilters({ ...filters, priority: value === 'all' ? undefined : value })}><SelectTrigger className="w-36"><SelectValue placeholder="Priority" /></SelectTrigger><SelectContent><SelectItem value="all">All priorities</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="low">Low</SelectItem></SelectContent></Select>{Object.keys(filters).length > 0 && <Button variant="ghost" size="sm" onClick={() => setFilters({})}><X className="mr-1 h-3.5 w-3.5" /> Clear</Button>}</div><div className="rounded-xl border border-border bg-card p-5"><DataTable columns={prospectColumns} data={prospects} loading={prospectsQuery.isLoading} rowKey={(row) => row.id} page={page} total={prospectsQuery.data?.total ?? 0} onPageChange={setPage} emptyTitle="No prospects yet" emptyDescription="Results will appear here as the worker processes a queued search." /></div></TabsContent>
      <TabsContent value="analysis"><div className="rounded-xl border border-border bg-card p-10 text-center"><Globe2 className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><h2 className="font-semibold">Website analysis</h2><p className="mt-1 text-sm text-muted-foreground">Technical results will appear here as the worker writes analyses to Supabase.</p></div></TabsContent>
    </Tabs>
    <FormDrawer open={drawerOpen} onOpenChange={setDrawerOpen} title="New prospect search" description="Queue a deterministic market search for the VPS worker." onSubmit={submitSearch} submitLabel="Launch search">
      <div className="space-y-4"><div className="space-y-2"><Label htmlFor="search-name">Search name</Label><Input id="search-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Restaurants Paris" /></div><div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label>Industry</Label><Input value={form.industry} onChange={(event) => setForm({ ...form, industry: event.target.value })} placeholder="Restaurant" /></div><div className="space-y-2"><Label>City</Label><Input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} placeholder="Paris" /></div><div className="space-y-2"><Label>Country</Label><Input value={form.country} onChange={(event) => setForm({ ...form, country: event.target.value })} placeholder="France" /></div><div className="space-y-2"><Label>Target count</Label><Input type="number" min="1" value={form.target_count} onChange={(event) => setForm({ ...form, target_count: Number(event.target.value) })} /></div><div className="space-y-2"><Label>Minimum rating</Label><Input type="number" min="0" max="5" step="0.1" value={form.minimum_rating ?? ''} onChange={(event) => setForm({ ...form, minimum_rating: event.target.value ? Number(event.target.value) : undefined })} placeholder="4.0" /></div><div className="space-y-2"><Label>Minimum reviews</Label><Input type="number" min="0" value={form.minimum_reviews ?? ''} onChange={(event) => setForm({ ...form, minimum_reviews: event.target.value ? Number(event.target.value) : undefined })} placeholder="50" /></div></div><div className="space-y-2"><Label>Website</Label><Select value={form.website_filter} onValueChange={(value: ProspectSearchInput['website_filter']) => setForm({ ...form, website_filter: value })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="any">Any</SelectItem><SelectItem value="has_website">Has website</SelectItem><SelectItem value="no_website">No website</SelectItem></SelectContent></Select></div>{formError && <p className="text-sm text-destructive">{formError}</p>}</div>
    </FormDrawer>
  </div>
}
