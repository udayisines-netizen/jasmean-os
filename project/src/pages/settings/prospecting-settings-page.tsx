import { useQuery } from '@tanstack/react-query'
import { Settings2, Server } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { LoadingState } from '@/components/shared/states'
import { StatusBadge } from '@/components/shared/status-badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { prospectingService } from '@/services/prospecting.service'

export function ProspectingSettingsPage() {
  const rulesQuery = useQuery({ queryKey: ['scoring-rules'], queryFn: prospectingService.listRules })
  const workersQuery = useQuery({ queryKey: ['workers'], queryFn: prospectingService.listWorkers })
  return <div className="space-y-8"><PageHeader title="Prospecting settings" description="Review deterministic scoring and worker connectivity." /><section className="space-y-4"><div className="flex items-center gap-2"><Settings2 className="h-4 w-4 text-primary" /><h2 className="font-semibold">Scoring rules</h2></div>{rulesQuery.isLoading ? <LoadingState label="Loading scoring rules..." /> : rulesQuery.data?.length ? <div className="grid gap-3 md:grid-cols-2">{rulesQuery.data.map((rule) => <Card key={rule.id}><CardContent className="flex items-center justify-between gap-4 p-4"><div><p className="font-medium">{rule.name}</p><p className="text-sm text-muted-foreground">{rule.description}</p></div><div className="text-right"><p className="font-semibold text-primary">+{rule.points}</p><p className="text-xs text-muted-foreground">{rule.enabled ? 'Enabled' : 'Disabled'}</p></div></CardContent></Card>)}</div> : <EmptyState title="No scoring rules yet" description="Default rules will appear when the organization starts prospecting." />}</section><section className="space-y-4"><div className="flex items-center gap-2"><Server className="h-4 w-4 text-primary" /><h2 className="font-semibold">Workers</h2></div>{workersQuery.isLoading ? <LoadingState label="Loading workers..." /> : workersQuery.data?.length ? <div className="grid gap-3 md:grid-cols-2">{workersQuery.data.map((worker) => <Card key={worker.id}><CardHeader className="pb-3"><CardTitle className="flex items-center justify-between text-base">{worker.name}<StatusBadge variant={worker.status === 'online' ? 'success' : worker.status === 'busy' ? 'info' : worker.status === 'error' ? 'danger' : 'muted'}>{worker.status}</StatusBadge></CardTitle></CardHeader><CardContent className="text-sm text-muted-foreground">{worker.worker_key}{worker.version ? ` · ${worker.version}` : ''}</CardContent></Card>)}</div> : <EmptyState title="No workers registered yet" description="Workers will appear here when they connect to Supabase." />}</section></div>
}
