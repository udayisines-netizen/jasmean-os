import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Copy, RefreshCw, Square, Timer, Users } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { prospectingService } from '@/services/prospecting.service'
import type { Prospect, ProspectSearch } from '@/types'

function variant(status: ProspectSearch['status']): 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted' {
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'danger'
  if (status === 'running' || status === 'queued') return 'info'
  if (status === 'cancelled') return 'muted'
  return 'warning'
}

export function ProspectingSearchDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [liveSearch, setLiveSearch] = useState<ProspectSearch | null>(null)
  const [liveProspects, setLiveProspects] = useState<Prospect[]>([])
  const query = useQuery({ queryKey: ['prospect-search', id], queryFn: () => prospectingService.getSearch(id!), enabled: !!id })
  const search = liveSearch ?? query.data

  useEffect(() => {
    if (!id) return
    return prospectingService.subscribeToSearch(id, (next) => { setLiveSearch(next); queryClient.invalidateQueries({ queryKey: ['prospect-searches'] }) }, (prospect) => setLiveProspects((current) => [prospect, ...current]))
  }, [id, queryClient])

  if (query.isLoading) return <LoadingState label="Loading search..." />
  if (query.isError || !search) return <ErrorState message="This search could not be loaded." />
  const canCancel = search.status === 'queued' || search.status === 'running'
  const canRetry = search.status === 'failed' || search.status === 'cancelled'
  const act = async (action: 'cancel' | 'retry') => { if (action === 'cancel') await prospectingService.updateSearchStatus(search.id, search.status === 'queued' ? 'cancel_requested' : 'cancel_requested'); else await prospectingService.retrySearch(search); await queryClient.invalidateQueries({ queryKey: ['prospect-search', id] }); await queryClient.invalidateQueries({ queryKey: ['prospect-searches'] }) }

  return <div className="space-y-6"><PageHeader title={search.name} description={[search.industry, search.city, search.country].filter(Boolean).join(' · ') || 'Broad market search'} actions={<div className="flex gap-2"><Button variant="outline" onClick={() => navigate('/sales/prospecting')}><ArrowLeft className="mr-2 h-4 w-4" /> Back</Button>{canCancel && <Button variant="outline" onClick={() => void act('cancel')}><Square className="mr-2 h-4 w-4" /> Request cancellation</Button>}{canRetry && <Button onClick={() => void act('retry')}><RefreshCw className="mr-2 h-4 w-4" /> Retry</Button>}{search.status === 'completed' && <Button variant="outline" onClick={() => void act('retry')}><Copy className="mr-2 h-4 w-4" /> Duplicate</Button>}</div>} />
    <div className="grid gap-4 md:grid-cols-4"><Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Status</p><div className="mt-2"><StatusBadge variant={variant(search.status)}>{search.status.replace('_', ' ')}</StatusBadge></div></CardContent></Card><Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Target</p><p className="mt-2 text-2xl font-semibold">{search.target_count}</p></CardContent></Card><Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Results</p><p className="mt-2 text-2xl font-semibold">{search.results_count}</p></CardContent></Card><Card><CardContent className="p-5"><p className="text-sm text-muted-foreground">Qualified</p><p className="mt-2 text-2xl font-semibold">{search.qualified_count}</p></CardContent></Card></div>
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Timer className="h-4 w-4 text-primary" /> Worker progress</CardTitle></CardHeader><CardContent className="space-y-4"><Progress value={search.progress} className="h-3" /><div className="flex flex-wrap justify-between gap-3 text-sm text-muted-foreground"><span>{search.processed_count} / {search.target_count} processed</span><span>{search.progress}% complete</span><span>{search.failed_count} failures</span></div>{search.error_message && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">This search stopped with an error. Retry to create a fresh queued search.</p>}</CardContent></Card>
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> Live results {liveProspects.length > 0 && `· ${liveProspects.length} new`}</CardTitle></CardHeader><CardContent>{liveProspects.length ? <div className="space-y-2">{liveProspects.slice(0, 8).map((prospect) => <Link key={prospect.id} to={`/sales/prospecting/prospects/${prospect.id}`} className="flex items-center justify-between rounded-lg border border-border p-3 hover:bg-muted/50"><span className="font-medium">{prospect.company_name}</span><span className="text-sm text-muted-foreground">{prospect.city ?? 'Unknown'} · {prospect.score}/100</span></Link>)}</div> : <p className="text-sm text-muted-foreground">New prospects will appear here as the worker writes them to Supabase.</p>}</CardContent></Card>
  </div>
}
