import { useState, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { KanbanBoard, type KanbanColumn } from '@/components/shared/kanban-board'
import { UserAvatar } from '@/components/shared/user-avatar'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { DealForm } from '@/components/forms/deal-form'
import { pipelinesService } from '@/services/pipelines.service'
import { dealsService } from '@/services/deals.service'
import { useToast } from '@/hooks/use-toast'
import { formatCurrency, dealAge } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Deal, PipelineStage } from '@/types'

export function PipelinePage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [formOpen, setFormOpen] = useState(false)

  const { data: pipeline, isLoading, isError } = useQuery({
    queryKey: ['pipeline-default'],
    queryFn: () => pipelinesService.getDefault(),
  })

  const { data: deals = [], isLoading: dealsLoading } = useQuery({
    queryKey: ['pipeline-deals', pipeline?.id],
    queryFn: () => pipelinesService.getDealsByStage(pipeline!.id),
    enabled: !!pipeline?.id,
  })

  const handleMove = async (dealId: string, _fromColumnId: string, toColumnId: string) => {
    try {
      await dealsService.moveStage(dealId, toColumnId)
      toast({ title: 'Deal moved' })
      queryClient.invalidateQueries({ queryKey: ['pipeline-deals', pipeline?.id] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
      queryClient.invalidateQueries({ queryKey: ['sales-dashboard'] })
    } catch {
      toast({ title: 'Failed to move deal', variant: 'destructive' })
    }
  }

  const columns: KanbanColumn<Deal>[] = useMemo(() => {
    if (!pipeline) return []
    return pipeline.stages.map((stage) => ({
      id: stage.id,
      title: stage.name,
      color: stage.color,
      items: deals.filter((d) => d.stage_id === stage.id),
    }))
  }, [pipeline, deals])

  const stageTotals = useMemo(() => {
    const map = new Map<string, number>()
    for (const col of columns) {
      const total = col.items.reduce((sum, d) => sum + Number(d.value), 0)
      map.set(col.id, total)
    }
    return map
  }, [columns])

  if (isLoading || dealsLoading) return <LoadingState label="Loading pipeline..." />
  if (isError || !pipeline) return <ErrorState message="Failed to load pipeline" />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pipeline"
        description="Drag deals across stages to update their status"
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" /> New deal
          </Button>
        }
      />

      {columns.length === 0 ? (
        <LoadingState label="Setting up pipeline stages..." />
      ) : (
        <KanbanBoard
          columns={columns}
          getItemId={(deal) => deal.id}
          onMove={handleMove}
          renderItem={(deal) => <DealCard deal={deal} />}
          renderColumnFooter={(column) => (
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Total</span>
              <span className="font-medium text-foreground">{formatCurrency(stageTotals.get(column.id) ?? 0)}</span>
            </div>
          )}
        />
      )}

      <DealForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['pipeline-deals', pipeline?.id] })}
      />
    </div>
  )
}

function DealCard({ deal }: { deal: Deal }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3 shadow-sm transition-shadow hover:shadow-md">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-foreground leading-tight">{deal.title}</p>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {deal.company && <span>{deal.company.name}</span>}
          {deal.primary_contact && (
            <span>· {deal.primary_contact.first_name} {deal.primary_contact.last_name ?? ''}</span>
          )}
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-foreground">{formatCurrency(Number(deal.value))}</span>
          {deal.stage?.color && (
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: deal.stage.color }} />
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border/60 pt-2">
          <div className="flex items-center gap-1.5">
            {deal.owner ? (
              <UserAvatar name={deal.owner.full_name} email={deal.owner.email} avatarUrl={deal.owner.avatar_url} className="h-5 w-5" />
            ) : (
              <span className="text-xs text-muted-foreground">Unassigned</span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {deal.expected_close_date && <span>{deal.expected_close_date}</span>}
            <span>· {dealAge(deal.created_at)}</span>
          </div>
        </div>

        {deal.status !== 'open' && (
          <StatusBadge variant={deal.status === 'won' ? 'success' : 'danger'} className="mt-1">
            {deal.status}
          </StatusBadge>
        )}
      </div>
    </div>
  )
}
