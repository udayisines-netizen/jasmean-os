import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Send, Lock, Globe } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { UserAvatar } from '@/components/shared/user-avatar'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { supportService } from '@/services/support.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { formatDateTime } from '@/lib/format'
import type { TicketStatus } from '@/types'

const STATUSES: TicketStatus[] = ['new', 'open', 'in_progress', 'waiting_client', 'resolved', 'closed']

export function TicketDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can } = usePermissions()
  const canManage = can('delivery.manage')

  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState<'internal' | 'client'>('internal')
  const [sending, setSending] = useState(false)

  const { data: ticket, isLoading, isError } = useQuery({ queryKey: ['ticket', id], queryFn: () => supportService.get(id!), enabled: !!id })
  const { data: messages = [] } = useQuery({ queryKey: ['ticket-messages', id], queryFn: () => supportService.listMessages(id!), enabled: !!id })

  if (isLoading) return <LoadingState label="Loading ticket..." />
  if (isError || !ticket) return <ErrorState message="Failed to load ticket" />

  const changeStatus = async (status: TicketStatus) => {
    try {
      await supportService.update(ticket.id, { status })
      queryClient.invalidateQueries({ queryKey: ['ticket', id] })
    } catch {
      toast({ title: 'Failed to update status', variant: 'destructive' })
    }
  }

  const send = async () => {
    if (!body.trim()) return
    setSending(true)
    try {
      await supportService.addMessage(ticket.id, body, visibility)
      setBody('')
      queryClient.invalidateQueries({ queryKey: ['ticket-messages', id] })
    } catch {
      toast({ title: 'Failed to send message', variant: 'destructive' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/support" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to tickets
      </Link>

      <PageHeader
        title={ticket.subject}
        description={ticket.company?.name ?? 'No client linked'}
        actions={
          canManage ? (
            <Select value={ticket.status} onValueChange={(v) => changeStatus(v as TicketStatus)}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}</SelectContent>
            </Select>
          ) : <StatusBadge>{ticket.status}</StatusBadge>
        }
      />

      {ticket.description && (
        <Card className="border-border/60"><CardContent className="p-4"><p className="text-sm text-muted-foreground whitespace-pre-wrap">{ticket.description}</p></CardContent></Card>
      )}

      <div className="space-y-3">
        {messages.map((m) => (
          <Card key={m.id} className={m.visibility === 'internal' ? 'border-warning/30 bg-warning/5' : 'border-border/60'}>
            <CardContent className="p-3.5">
              <div className="flex items-center gap-2 mb-1.5">
                <UserAvatar name={m.author?.full_name ?? null} email={m.author?.email} avatarUrl={m.author?.avatar_url} className="h-6 w-6" />
                <span className="text-sm font-medium text-foreground">{m.author?.full_name ?? m.author?.email ?? '—'}</span>
                <span className="text-xs text-muted-foreground">{formatDateTime(m.created_at)}</span>
                {m.visibility === 'internal' ? (
                  <StatusBadge variant="warning" className="ml-auto"><Lock className="h-3 w-3" /> Internal</StatusBadge>
                ) : (
                  <StatusBadge variant="info" className="ml-auto"><Globe className="h-3 w-3" /> Client-visible</StatusBadge>
                )}
              </div>
              <p className="text-sm text-foreground whitespace-pre-wrap">{m.body}</p>
            </CardContent>
          </Card>
        ))}
        {messages.length === 0 && <p className="text-sm text-muted-foreground">No replies yet.</p>}
      </div>

      <Card className="border-border/60">
        <CardContent className="space-y-3 p-4">
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a reply..." />
          <div className="flex items-center justify-between">
            <Select value={visibility} onValueChange={(v) => setVisibility(v as 'internal' | 'client')}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="internal">Internal note</SelectItem>
                <SelectItem value="client">Client-visible reply</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={send} disabled={sending}><Send className="mr-1.5 h-4 w-4" /> Send</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
