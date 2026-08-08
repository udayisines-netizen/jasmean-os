import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Radar, Users, ArrowRight } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { LoadingState } from '@/components/shared/states'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { settingsService, type OrganizationSettings } from '@/services/settings.service'
import { useOrganization } from '@/contexts/org-context'
import { usePermissions } from '@/hooks/use-permissions'
import { useToast } from '@/hooks/use-toast'

export function SettingsPage() {
  const { organization } = useOrganization()
  const { can } = usePermissions()
  const { toast } = useToast()
  const canManage = can('settings.manage')

  const { data, isLoading } = useQuery({ queryKey: ['org-settings'], queryFn: () => settingsService.get() })
  const [form, setForm] = useState<Partial<OrganizationSettings>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => { if (data) setForm(data) }, [data])

  const save = async () => {
    setSaving(true)
    try {
      await settingsService.update(form)
      toast({ title: 'Settings saved' })
    } catch {
      toast({ title: 'Failed to save settings', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) return <LoadingState label="Loading settings..." />

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Workspace configuration" />

      <Tabs defaultValue="workspace">
        <TabsList>
          <TabsTrigger value="workspace">Workspace</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="modules">Modules</TabsTrigger>
        </TabsList>

        <TabsContent value="workspace" className="space-y-4">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Organization</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div><Label className="text-xs text-muted-foreground">Name</Label><p className="text-sm text-foreground">{organization?.name}</p></div>
              <div><Label className="text-xs text-muted-foreground">Slug</Label><p className="text-sm text-foreground">{organization?.slug}</p></div>
            </CardContent>
          </Card>
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Finance defaults</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Default currency (ISO code)</Label>
                <Input value={form.default_currency ?? ''} disabled={!canManage} onChange={(e) => setForm((f) => ({ ...f, default_currency: e.target.value.toUpperCase() }))} className="w-32" />
              </div>
              <div className="space-y-2">
                <Label>Default invoice payment terms (days)</Label>
                <Input type="number" value={form.default_payment_terms_days ?? 30} disabled={!canManage} onChange={(e) => setForm((f) => ({ ...f, default_payment_terms_days: Number(e.target.value) }))} className="w-32" />
              </div>
              {canManage && <Button size="sm" onClick={save} disabled={saving}>Save</Button>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Notification preferences</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Notify when an invoice becomes overdue</span>
                <Switch checked={form.notify_invoice_overdue ?? true} disabled={!canManage} onCheckedChange={(v) => setForm((f) => ({ ...f, notify_invoice_overdue: v }))} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Notify when a task becomes overdue</span>
                <Switch checked={form.notify_task_overdue ?? true} disabled={!canManage} onCheckedChange={(v) => setForm((f) => ({ ...f, notify_task_overdue: v }))} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-foreground">Notify when a support ticket is assigned</span>
                <Switch checked={form.notify_ticket_assigned ?? true} disabled={!canManage} onCheckedChange={(v) => setForm((f) => ({ ...f, notify_ticket_assigned: v }))} />
              </div>
              {canManage && <Button size="sm" onClick={save} disabled={saving}>Save</Button>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="modules" className="space-y-3">
          <Link to="/settings/prospecting">
            <Card className="border-border/60 hover:border-primary/40 transition-colors">
              <CardContent className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3"><Radar className="h-4 w-4 text-muted-foreground" /><div><p className="text-sm font-medium text-foreground">Prospecting</p><p className="text-xs text-muted-foreground">Scoring rules and worker infrastructure</p></div></div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          </Link>
          <Link to="/team">
            <Card className="border-border/60 hover:border-primary/40 transition-colors">
              <CardContent className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3"><Users className="h-4 w-4 text-muted-foreground" /><div><p className="text-sm font-medium text-foreground">Members & roles</p><p className="text-xs text-muted-foreground">Manage the team and invites</p></div></div>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </CardContent>
            </Card>
          </Link>
        </TabsContent>
      </Tabs>
    </div>
  )
}
