import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, X } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { StatusBadge } from '@/components/shared/status-badge'
import { UserAvatar } from '@/components/shared/user-avatar'
import { LoadingState } from '@/components/shared/states'
import { FormDrawer } from '@/components/shared/form-drawer'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { teamService } from '@/services/team.service'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'
import { getRoleLabel } from '@/lib/permissions'
import { formatDate } from '@/lib/format'
import type { OrganizationMember, Role, MemberStatus } from '@/types'

const ROLES: Role[] = ['owner', 'admin', 'sales', 'project_manager', 'finance', 'member', 'viewer']

export function TeamPage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const { can, role: myRole } = usePermissions()
  const canManage = can('team.manage')

  const [inviteOpen, setInviteOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<Role>('member')
  const [submitting, setSubmitting] = useState(false)

  const { data: members = [], isLoading } = useQuery({ queryKey: ['team-members'], queryFn: () => teamService.listMembers() })
  const { data: invites = [] } = useQuery({ queryKey: ['team-invites'], queryFn: () => teamService.listInvites(), enabled: canManage })

  const handleInvite = async () => {
    if (!email.trim()) {
      toast({ title: 'Enter an email address', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      await teamService.createInvite(email, inviteRole)
      toast({ title: 'Invite created', description: 'Share the sign-up link with them directly — no email provider is configured yet, so nothing is sent automatically.' })
      queryClient.invalidateQueries({ queryKey: ['team-invites'] })
      setInviteOpen(false)
      setEmail('')
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Failed to create invite', variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const changeRole = async (member: OrganizationMember, role: Role) => {
    try {
      await teamService.updateRole(member.id, role)
      queryClient.invalidateQueries({ queryKey: ['team-members'] })
    } catch {
      toast({ title: 'Failed to update role', variant: 'destructive' })
    }
  }

  const changeStatus = async (member: OrganizationMember, status: MemberStatus) => {
    try {
      await teamService.updateStatus(member.id, status)
      queryClient.invalidateQueries({ queryKey: ['team-members'] })
    } catch {
      toast({ title: 'Failed to update status', variant: 'destructive' })
    }
  }

  const columns: Column<OrganizationMember>[] = [
    {
      key: 'member', header: 'Member',
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <UserAvatar name={r.profile?.full_name ?? null} email={r.profile?.email} avatarUrl={r.profile?.avatar_url} className="h-8 w-8" />
          <div>
            <p className="text-sm font-medium text-foreground">{r.profile?.full_name ?? r.profile?.email ?? '—'}</p>
            <p className="text-xs text-muted-foreground">{r.profile?.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role', header: 'Role',
      render: (r) => canManage ? (
        <Select value={r.role} onValueChange={(v) => changeRole(r, v as Role)} disabled={r.role === 'owner' && myRole !== 'owner'}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>{ROLES.map((role) => <SelectItem key={role} value={role}>{getRoleLabel(role)}</SelectItem>)}</SelectContent>
        </Select>
      ) : <StatusBadge>{getRoleLabel(r.role)}</StatusBadge>,
    },
    {
      key: 'status', header: 'Status',
      render: (r) => canManage && r.role !== 'owner' ? (
        <Select value={r.status} onValueChange={(v) => changeStatus(r, v as MemberStatus)}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="disabled">Disabled</SelectItem>
          </SelectContent>
        </Select>
      ) : <StatusBadge variant={r.status === 'active' ? 'success' : 'muted'}>{r.status}</StatusBadge>,
    },
    { key: 'joined', header: 'Joined', render: (r) => <span className="text-muted-foreground">{formatDate(r.created_at)}</span> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description="Members, roles, and workspace invites"
        actions={canManage ? <Button onClick={() => setInviteOpen(true)}><Plus className="mr-1.5 h-4 w-4" /> Invite member</Button> : undefined}
      />

      {isLoading ? (
        <LoadingState label="Loading team..." />
      ) : (
        <DataTable columns={columns} data={members} rowKey={(r) => r.id} emptyTitle="No members yet" />
      )}

      {canManage && invites.length > 0 && (
        <Card className="border-border/60">
          <CardHeader><CardTitle className="text-sm">Pending invites</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {invites.filter((i) => i.status === 'pending').map((inv) => (
              <div key={inv.id} className="flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium text-foreground">{inv.email}</p>
                  <p className="text-xs text-muted-foreground">{getRoleLabel(inv.role)} · expires {formatDate(inv.expires_at)}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={async () => { await teamService.revokeInvite(inv.id); queryClient.invalidateQueries({ queryKey: ['team-invites'] }) }}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <FormDrawer open={inviteOpen} onOpenChange={setInviteOpen} title="Invite a member" onSubmit={handleInvite} submitting={submitting} submitLabel="Create invite">
        <div className="space-y-4">
          <div className="space-y-2"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" /></div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as Role)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{ROLES.filter((r) => r !== 'owner').map((role) => <SelectItem key={role} value={role}>{getRoleLabel(role)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            No email provider is configured in this environment. The invite is created in the database; you'll need to
            share the sign-up link with this person yourself until an email provider is wired up.
          </p>
        </div>
      </FormDrawer>
    </div>
  )
}
