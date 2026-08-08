import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { campaignsService } from '@/services/campaigns.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import type { CampaignStatus, CampaignChannel, CampaignTargetStatus } from '@/types'

const STATUSES: CampaignStatus[] = ['draft', 'active', 'paused', 'completed', 'archived']
const CHANNELS: CampaignChannel[] = ['email', 'call', 'linkedin', 'other']
const TARGET_STATUSES: CampaignTargetStatus[] = ['active', 'paused', 'replied', 'converted', 'unsubscribed', 'bounced']

export function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('sales.manage')

  const [stepChannel, setStepChannel] = useState<CampaignChannel>('email')
  const [stepDelay, setStepDelay] = useState('0')
  const [stepSubject, setStepSubject] = useState('')

  const { data: campaign, isLoading, isError } = useQuery({ queryKey: ['campaign', id], queryFn: () => campaignsService.get(id!), enabled: !!id })
  const { data: steps = [] } = useQuery({ queryKey: ['campaign-steps', id], queryFn: () => campaignsService.listSteps(id!), enabled: !!id })
  const { data: targets = [] } = useQuery({ queryKey: ['campaign-targets', id], queryFn: () => campaignsService.listTargets(id!), enabled: !!id })

  if (isLoading) return <LoadingState label="Loading campaign..." />
  if (isError || !campaign) return <ErrorState message="Failed to load campaign" />

  const changeStatus = async (status: CampaignStatus) => {
    await campaignsService.update(campaign.id, { status })
    queryClient.invalidateQueries({ queryKey: ['campaign', id] })
  }

  const addStep = async () => {
    try {
      await campaignsService.addStep(campaign.id, { step_number: steps.length + 1, channel: stepChannel, delay_days: Number(stepDelay), subject: stepSubject || null })
      setStepSubject(''); setStepDelay('0')
      queryClient.invalidateQueries({ queryKey: ['campaign-steps', id] })
    } catch {
      toast({ title: 'Failed to add step', variant: 'destructive' })
    }
  }

  const updateTargetStatus = async (targetId: string, status: CampaignTargetStatus) => {
    await campaignsService.updateTarget(targetId, { status })
    queryClient.invalidateQueries({ queryKey: ['campaign-targets', id] })
  }

  return (
    <div className="space-y-6">
      <Link to="/sales/campaigns" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to campaigns
      </Link>

      <PageHeader
        title={campaign.name}
        description={campaign.description ?? undefined}
        actions={
          canManage ? (
            <Select value={campaign.status} onValueChange={(v) => changeStatus(v as CampaignStatus)}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          ) : <StatusBadge>{campaign.status}</StatusBadge>
        }
      />

      <Card className="border-border/60">
        <CardHeader><CardTitle className="text-sm">Sequence</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {steps.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm">
              <span className="font-medium text-foreground">Step {s.step_number} · Day +{s.delay_days}</span>
              <span className="text-muted-foreground capitalize">{s.channel}</span>
              <span className="text-muted-foreground line-clamp-1">{s.subject ?? '—'}</span>
              {canManage && (
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={async () => { await campaignsService.deleteStep(s.id); queryClient.invalidateQueries({ queryKey: ['campaign-steps', id] }) }}>
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              )}
            </div>
          ))}
          {steps.length === 0 && <p className="text-sm text-muted-foreground">No steps yet — e.g. Day 0, Day +3, Day +7.</p>}
          {canManage && (
            <div className="grid grid-cols-12 gap-2 pt-2">
              <Select value={stepChannel} onValueChange={(v) => setStepChannel(v as CampaignChannel)}>
                <SelectTrigger className="col-span-3"><SelectValue /></SelectTrigger>
                <SelectContent>{CHANNELS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
              <Input className="col-span-2" type="number" placeholder="Delay (days)" value={stepDelay} onChange={(e) => setStepDelay(e.target.value)} />
              <Input className="col-span-5" placeholder="Subject / talking point" value={stepSubject} onChange={(e) => setStepSubject(e.target.value)} />
              <Button className="col-span-2" size="sm" onClick={addStep}><Plus className="mr-1 h-3.5 w-3.5" /> Add</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardHeader><CardTitle className="text-sm">Targets</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {targets.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm">
              <span className="font-medium text-foreground">
                {t.contact ? `${t.contact.first_name} ${t.contact.last_name ?? ''}` : t.prospect?.company_name ?? t.lead?.company?.name ?? 'Unknown'}
              </span>
              <span className="text-muted-foreground">Step {t.current_step}</span>
              {canManage ? (
                <Select value={t.status} onValueChange={(v) => updateTargetStatus(t.id, v as CampaignTargetStatus)}>
                  <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>{TARGET_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              ) : <StatusBadge>{t.status}</StatusBadge>}
            </div>
          ))}
          {targets.length === 0 && <p className="text-sm text-muted-foreground">Add leads, contacts, or prospects to this campaign from their respective pages.</p>}
        </CardContent>
      </Card>
    </div>
  )
}
