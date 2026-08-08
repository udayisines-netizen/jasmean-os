import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState } from '@/components/shared/states'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { campaignsService } from '@/services/campaigns.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import type { Campaign, CampaignStatus } from '@/types'

const statusVariants: Record<CampaignStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  draft: 'muted', active: 'success', paused: 'warning', completed: 'info', archived: 'muted',
}

export function CampaignsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('sales.manage')

  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { data: campaigns = [], isLoading } = useQuery({ queryKey: ['campaigns'], queryFn: () => campaignsService.list() })

  const handleCreate = async () => {
    if (!name.trim()) {
      toast({ title: 'Name is required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const campaign = await campaignsService.create({ name, description })
      toast({ title: 'Campaign created' })
      queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      setFormOpen(false)
      setName(''); setDescription('')
      navigate(`/sales/campaigns/${campaign.id}`)
    } catch {
      toast({ title: 'Failed to create campaign', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const columns: Column<Campaign>[] = useMemo(() => [
    { key: 'name', header: 'Campaign', render: (r) => <span className="font-medium text-foreground">{r.name}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge variant={statusVariants[r.status]}>{r.status}</StatusBadge> },
    { key: 'steps', header: 'Steps', render: (r) => <span className="text-muted-foreground">{r.step_count ?? 0}</span> },
    { key: 'targets', header: 'Targets', render: (r) => <span className="text-muted-foreground">{r.target_count ?? 0}</span> },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campaigns"
        description="Outreach sequences and prospecting coordination"
        actions={canManage ? <Button onClick={() => setFormOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> New campaign</Button> : undefined}
      />

      {isLoading ? (
        <LoadingState label="Loading campaigns..." />
      ) : (
        <DataTable columns={columns} data={campaigns} rowKey={(r) => r.id} onRowClick={(r) => navigate(`/sales/campaigns/${r.id}`)} emptyTitle="No campaigns yet" emptyDescription="Create a sequence to coordinate outreach." />
      )}

      <FormDrawer open={formOpen} onOpenChange={setFormOpen} title="New campaign" onSubmit={handleCreate} submitting={submitting} submitLabel="Create">
        <div className="space-y-4">
          <div className="space-y-2"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-2"><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} /></div>
        </div>
      </FormDrawer>
    </div>
  )
}
