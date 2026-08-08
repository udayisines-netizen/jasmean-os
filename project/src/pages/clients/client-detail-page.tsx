import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Pencil, Mail, Phone, MapPin, Globe, Building2, Briefcase } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { StatusBadge } from '@/components/shared/status-badge'
import { UserAvatar } from '@/components/shared/user-avatar'
import { LoadingState, ErrorState } from '@/components/shared/states'
import { EmptyState } from '@/components/shared/empty-state'
import { ActivityTimeline } from '@/components/shared/activity-timeline'
import { ActivityQuickCreate } from '@/components/shared/activity-quick-create'
import { TagInput } from '@/components/shared/tag-input'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CompanyForm } from '@/components/forms/company-form'
import { ContactForm } from '@/components/forms/contact-form'
import { ProjectForm } from '@/components/forms/project-form'
import { clientsService, type ClientStatus } from '@/services/clients.service'
import { contactsService } from '@/services/contacts.service'
import { projectsService } from '@/services/projects.service'
import { activitiesService } from '@/services/activities.service'
import { dealsService } from '@/services/deals.service'
import { tagsService } from '@/services/tags.service'
import { financeService } from '@/services/finance.service'
import { contractsService } from '@/services/contracts.service'
import { useToast } from '@/hooks/use-toast'
import { formatCurrency, formatCurrencyCents, formatDate } from '@/lib/format'
import type { Tag } from '@/types'

const statusVariants: Record<string, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  prospect: 'info',
  onboarding: 'warning',
  active: 'success',
  paused: 'muted',
  inactive: 'muted',
  churned: 'danger',
}

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [editOpen, setEditOpen] = useState(false)
  const [contactFormOpen, setContactFormOpen] = useState(false)
  const [projectFormOpen, setProjectFormOpen] = useState(false)

  const { data: client, isLoading, isError } = useQuery({
    queryKey: ['client', id],
    queryFn: () => clientsService.get(id!),
    enabled: !!id,
  })

  const { data: contacts = [] } = useQuery({
    queryKey: ['client-contacts', id],
    queryFn: () => contactsService.getByCompany(id!),
    enabled: !!id,
  })

  const { data: projects = [] } = useQuery({
    queryKey: ['client-projects', id],
    queryFn: () => projectsService.listByCompany(id!),
    enabled: !!id,
  })

  const { data: deals = [] } = useQuery({
    queryKey: ['client-deals', id],
    queryFn: () => dealsService.getByCompany(id!),
    enabled: !!id,
  })

  const { data: activities = [] } = useQuery({
    queryKey: ['client-activities', id],
    queryFn: () => activitiesService.listByEntity('company', id!),
    enabled: !!id,
  })

  const { data: allTags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: () => tagsService.list(),
  })

  const { data: clientTags = [] } = useQuery({
    queryKey: ['client-tags', id],
    queryFn: () => tagsService.getForEntity('company', id!),
    enabled: !!id,
  })

  const { data: quotes = [] } = useQuery({
    queryKey: ['client-quotes', id],
    queryFn: async () => (await financeService.listQuotes()).filter((q) => q.company_id === id),
    enabled: !!id,
  })

  const { data: invoices = [] } = useQuery({
    queryKey: ['client-invoices', id],
    queryFn: async () => (await financeService.listInvoices()).filter((inv) => inv.company_id === id),
    enabled: !!id,
  })

  const { data: contracts = [] } = useQuery({
    queryKey: ['client-contracts', id],
    queryFn: () => contractsService.listByCompany(id!),
    enabled: !!id,
  })

  if (isLoading) return <LoadingState label="Loading client..." />
  if (isError || !client) return <ErrorState message="Failed to load client" />

  const activeProjects = projects.filter((p) => p.status === 'active' || p.status === 'planned')
  const lastActivity = activities[0]
  const nextAction = activities.find((a) => a.activity_type === 'task' && !a.completed && a.due_date)
  const lifetimeValue = deals
    .filter((d) => d.status === 'won')
    .reduce((sum, d) => sum + Number(d.value), 0)

  const handleAddTag = async (tag: Tag) => {
    try {
      await tagsService.attach('company', id!, tag.id)
      queryClient.invalidateQueries({ queryKey: ['client-tags', id] })
    } catch {
      toast({ title: 'Failed to add tag', variant: 'destructive' })
    }
  }

  const handleRemoveTag = async (tag: Tag) => {
    try {
      await tagsService.detach('company', id!, tag.id)
      queryClient.invalidateQueries({ queryKey: ['client-tags', id] })
    } catch {
      toast({ title: 'Failed to remove tag', variant: 'destructive' })
    }
  }

  const handleCreateTag = async (name: string): Promise<Tag> => {
    const tag = await tagsService.create(name)
    queryClient.invalidateQueries({ queryKey: ['tags'] })
    return tag
  }

  const handleStatusChange = async (status: ClientStatus) => {
    try {
      await clientsService.updateStatus(id!, status)
      toast({ title: 'Client status updated' })
      queryClient.invalidateQueries({ queryKey: ['client', id] })
    } catch {
      toast({ title: 'Failed to update status', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-6">
      <Link to="/clients" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to clients
      </Link>

      <PageHeader
        title={client.name}
        description={client.industry ?? undefined}
        actions={
          <div className="flex items-center gap-2">
            <Select value={client.status} onValueChange={(v) => handleStatusChange(v as ClientStatus)}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="onboarding">Onboarding</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="paused">Paused</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="churned">Churned</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-1.5 h-4 w-4" /> Edit
            </Button>
            <Button onClick={() => setProjectFormOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> New project
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge variant={statusVariants[client.status] ?? 'default'}>{client.status}</StatusBadge>
        {client.owner && (
          <div className="flex items-center gap-1.5">
            <UserAvatar name={client.owner.full_name} email={client.owner.email} avatarUrl={client.owner.avatar_url} className="h-5 w-5" />
            <span className="text-sm text-muted-foreground">{client.owner.full_name ?? client.owner.email}</span>
          </div>
        )}
        {client.website && (
          <a href={client.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            <Globe className="h-3.5 w-3.5" /> {client.website.replace(/^https?:\/\//, '')}
          </a>
        )}
      </div>

      <TagInput
        tags={clientTags}
        allTags={allTags}
        onAdd={handleAddTag}
        onRemove={handleRemoveTag}
        onCreate={handleCreateTag}
        className="max-w-md"
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="contacts">Contacts</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
          <TabsTrigger value="contracts">Contracts</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="notes">Notes</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Business details</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {client.email && (
                  <div className="flex items-center gap-2 text-sm"><Mail className="h-3.5 w-3.5 text-muted-foreground" /> {client.email}</div>
                )}
                {client.phone && (
                  <div className="flex items-center gap-2 text-sm"><Phone className="h-3.5 w-3.5 text-muted-foreground" /> {client.phone}</div>
                )}
                {client.address && (
                  <div className="flex items-center gap-2 text-sm"><MapPin className="h-3.5 w-3.5 text-muted-foreground" /> {client.address}</div>
                )}
                {(client.city || client.country) && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    {[client.city, client.postal_code, client.country].filter(Boolean).join(', ')}
                  </div>
                )}
                {client.source && (
                  <div className="flex items-center gap-2 text-sm"><Building2 className="h-3.5 w-3.5 text-muted-foreground" /> Source: {client.source}</div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Account health</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="text-xs text-muted-foreground">Active projects</span>
                  <p className="text-lg font-semibold text-foreground">{activeProjects.length}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Lifetime value</span>
                  <p className="text-lg font-semibold text-foreground">{formatCurrency(lifetimeValue)}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Won deals</span>
                  <p className="text-lg font-semibold text-foreground">{deals.filter((d) => d.status === 'won').length}</p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Activity</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="text-xs text-muted-foreground">Last contact</span>
                  <p className="text-sm font-medium text-foreground">
                    {lastActivity ? formatDate(lastActivity.created_at) : 'No activity yet'}
                  </p>
                </div>
                {nextAction && (
                  <div>
                    <span className="text-xs text-muted-foreground">Next action</span>
                    <p className="text-sm font-medium text-foreground">{formatDate(nextAction.due_date!)}</p>
                  </div>
                )}
                <div>
                  <span className="text-xs text-muted-foreground">Total activities</span>
                  <p className="text-sm font-medium text-foreground">{activities.length}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {client.notes && (
            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{client.notes}</p>
              </CardContent>
            </Card>
          )}

          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Recent activity</CardTitle></CardHeader>
            <CardContent>
              <ActivityQuickCreate entityType="company" entityId={id!} onCreated={() => queryClient.invalidateQueries({ queryKey: ['client-activities', id] })} />
              <div className="mt-4">
                <ActivityTimeline activities={activities.slice(0, 5)} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Contacts */}
        <TabsContent value="contacts">
          <Card className="border-border/60">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">Contacts</CardTitle>
              <Button size="sm" variant="outline" onClick={() => setContactFormOpen(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" /> Add
              </Button>
            </CardHeader>
            <CardContent>
              {contacts.length === 0 ? (
                <EmptyState title="No contacts yet" description="Add a contact to this client." />
              ) : (
                <div className="space-y-2">
                  {contacts.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2.5">
                      <div className="flex items-center gap-3">
                        <UserAvatar name={`${c.first_name} ${c.last_name ?? ''}`} email={c.email ?? undefined} className="h-8 w-8" />
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            {c.first_name} {c.last_name ?? ''}
                            {c.is_primary && <span className="ml-2 text-xs text-primary">Primary</span>}
                          </p>
                          <p className="text-xs text-muted-foreground">{c.job_title ?? '—'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        {c.email && <span>{c.email}</span>}
                        {c.phone && <span>{c.phone}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Projects */}
        <TabsContent value="projects">
          <Card className="border-border/60">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">Projects</CardTitle>
              <Button size="sm" variant="outline" onClick={() => setProjectFormOpen(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" /> New project
              </Button>
            </CardHeader>
            <CardContent>
              {projects.length === 0 ? (
                <EmptyState title="No projects yet" description="Create a project for this client." />
              ) : (
                <div className="space-y-2">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2.5 cursor-pointer hover:bg-secondary/40"
                      onClick={() => navigate(`/delivery/projects/${p.id}`)}
                    >
                      <div className="flex items-center gap-3">
                        <Briefcase className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium text-foreground">{p.name}</p>
                          <p className="text-xs text-muted-foreground">{p.project_type} · {p.priority} priority</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-muted-foreground">{p.progress}%</span>
                        <StatusBadge variant={p.status === 'completed' ? 'success' : p.status === 'active' ? 'info' : p.status === 'blocked' ? 'danger' : 'muted'}>
                          {p.status}
                        </StatusBadge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Finance */}
        <TabsContent value="finance" className="space-y-4">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Quotes</CardTitle></CardHeader>
            <CardContent>
              {quotes.length === 0 ? (
                <EmptyState title="No quotes yet" description="Create a quote for this client from the Finance module." />
              ) : (
                <div className="space-y-2">
                  {quotes.map((q) => (
                    <div key={q.id} className="flex cursor-pointer items-center justify-between rounded-lg border border-border/60 px-3 py-2.5 hover:bg-secondary/40" onClick={() => navigate(`/finance/quotes/${q.id}`)}>
                      <span className="text-sm font-medium text-foreground">{q.quote_number}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-muted-foreground">{formatCurrencyCents(q.total_cents, q.currency)}</span>
                        <StatusBadge>{q.status}</StatusBadge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Invoices</CardTitle></CardHeader>
            <CardContent>
              {invoices.length === 0 ? (
                <EmptyState title="No invoices yet" description="Invoices for this client will appear here." />
              ) : (
                <div className="space-y-2">
                  {invoices.map((inv) => (
                    <div key={inv.id} className="flex cursor-pointer items-center justify-between rounded-lg border border-border/60 px-3 py-2.5 hover:bg-secondary/40" onClick={() => navigate(`/finance/invoices/${inv.id}`)}>
                      <span className="text-sm font-medium text-foreground">{inv.invoice_number}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-muted-foreground">{formatCurrencyCents(inv.total_cents, inv.currency)}</span>
                        <StatusBadge>{inv.status.replace('_', ' ')}</StatusBadge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Contracts */}
        <TabsContent value="contracts">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Contracts</CardTitle></CardHeader>
            <CardContent>
              {contracts.length === 0 ? (
                <EmptyState title="No contracts yet" description="Create a contract for this client from the Contracts page." />
              ) : (
                <div className="space-y-2">
                  {contracts.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2.5">
                      <div>
                        <p className="text-sm font-medium text-foreground">{c.title}</p>
                        <p className="text-xs text-muted-foreground">{c.reference_number}</p>
                      </div>
                      <StatusBadge>{c.status}</StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity */}
        <TabsContent value="activity">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Activity timeline</CardTitle></CardHeader>
            <CardContent>
              <ActivityQuickCreate entityType="company" entityId={id!} onCreated={() => queryClient.invalidateQueries({ queryKey: ['client-activities', id] })} />
              <div className="mt-4">
                <ActivityTimeline activities={activities} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Notes */}
        <TabsContent value="notes">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Internal notes</CardTitle></CardHeader>
            <CardContent>
              {client.notes ? (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{client.notes}</p>
                  <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                    <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit notes
                  </Button>
                </div>
              ) : (
                <EmptyState title="No notes yet" description="Edit this client to add internal notes." action={
                  <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Add notes
                  </Button>
                } />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <CompanyForm
        open={editOpen}
        onOpenChange={setEditOpen}
        company={client}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['client', id] })}
      />
      <ContactForm
        open={contactFormOpen}
        onOpenChange={setContactFormOpen}
        companyId={id}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['client-contacts', id] })}
      />
      <ProjectForm
        open={projectFormOpen}
        onOpenChange={setProjectFormOpen}
        companyId={id ?? null}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['client-projects', id] })}
      />
    </div>
  )
}
