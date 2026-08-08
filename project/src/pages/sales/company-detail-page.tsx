import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, Pencil, ExternalLink, Building2, Mail, Phone, MapPin, Globe, Calendar, TrendingUp, Clock } from 'lucide-react'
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
import { CompanyForm } from '@/components/forms/company-form'
import { ContactForm } from '@/components/forms/contact-form'
import { ComingLater } from '@/components/shared/coming-later'
import { companiesService } from '@/services/companies.service'
import { contactsService } from '@/services/contacts.service'
import { dealsService } from '@/services/deals.service'
import { activitiesService } from '@/services/activities.service'
import { tagsService } from '@/services/tags.service'
import { useToast } from '@/hooks/use-toast'
import { formatCurrency, formatDate, dealAge } from '@/lib/format'
import type { CompanyStatus, Tag } from '@/types'

const statusVariants: Record<CompanyStatus, 'default' | 'success' | 'warning' | 'info' | 'muted' | 'danger'> = {
  prospect: 'info',
  qualified: 'warning',
  client: 'success',
  onboarding: 'warning',
  active: 'success',
  paused: 'muted',
  partner: 'default',
  inactive: 'muted',
  churned: 'danger',
}

export function CompanyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [editOpen, setEditOpen] = useState(false)
  const [contactFormOpen, setContactFormOpen] = useState(false)

  const { data: company, isLoading, isError } = useQuery({
    queryKey: ['company', id],
    queryFn: () => companiesService.get(id!),
    enabled: !!id,
  })

  const { data: contacts = [] } = useQuery({
    queryKey: ['company-contacts', id],
    queryFn: () => contactsService.getByCompany(id!),
    enabled: !!id,
  })

  const { data: deals = [] } = useQuery({
    queryKey: ['company-deals', id],
    queryFn: () => dealsService.getByCompany(id!),
    enabled: !!id,
  })

  const { data: activities = [] } = useQuery({
    queryKey: ['company-activities', id],
    queryFn: () => activitiesService.listByEntity('company', id!),
    enabled: !!id,
  })

  const { data: allTags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: () => tagsService.list(),
  })

  const { data: companyTags = [] } = useQuery({
    queryKey: ['company-tags', id],
    queryFn: () => tagsService.getForEntity('company', id!),
    enabled: !!id,
  })

  if (isLoading) return <LoadingState label="Loading company..." />
  if (isError || !company) return <ErrorState message="Failed to load company" />

  const pipelineValue = deals
    .filter((d) => d.status === 'open')
    .reduce((sum, d) => sum + Number(d.value), 0)

  const lastActivity = activities[0]
  const nextAction = activities.find((a) => a.activity_type === 'task' && !a.completed && a.due_date)

  const handleAddTag = async (tag: Tag) => {
    try {
      await tagsService.attach('company', id!, tag.id)
      queryClient.invalidateQueries({ queryKey: ['company-tags', id] })
    } catch {
      toast({ title: 'Failed to add tag', variant: 'destructive' })
    }
  }

  const handleRemoveTag = async (tag: Tag) => {
    try {
      await tagsService.detach('company', id!, tag.id)
      queryClient.invalidateQueries({ queryKey: ['company-tags', id] })
    } catch {
      toast({ title: 'Failed to remove tag', variant: 'destructive' })
    }
  }

  const handleCreateTag = async (name: string): Promise<Tag> => {
    const tag = await tagsService.create(name)
    queryClient.invalidateQueries({ queryKey: ['tags'] })
    return tag
  }

  return (
    <div className="space-y-6">
      <Link to="/sales/companies" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to companies
      </Link>

      {/* Header */}
      <PageHeader
        title={company.name}
        description={company.industry ?? undefined}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-1.5 h-4 w-4" /> Edit
            </Button>
            <Button onClick={() => setContactFormOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> Add contact
            </Button>
          </div>
        }
      />

      {/* Info bar */}
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge variant={statusVariants[company.status]}>{company.status}</StatusBadge>
        {company.owner && (
          <div className="flex items-center gap-1.5">
            <UserAvatar name={company.owner.full_name} email={company.owner.email} avatarUrl={company.owner.avatar_url} className="h-5 w-5" />
            <span className="text-sm text-muted-foreground">{company.owner.full_name ?? company.owner.email}</span>
          </div>
        )}
        {company.website && (
          <a href={company.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
            <Globe className="h-3.5 w-3.5" /> {company.website.replace(/^https?:\/\//, '')}
          </a>
        )}
      </div>

      {/* Tags */}
      <TagInput
        tags={companyTags}
        allTags={allTags}
        onAdd={handleAddTag}
        onRemove={handleRemoveTag}
        onCreate={handleCreateTag}
        className="max-w-md"
      />

      {/* Tabs */}
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="contacts">Contacts</TabsTrigger>
          <TabsTrigger value="deals">Deals</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
          <TabsTrigger value="files">Files</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Contact info */}
            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Contact information</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {company.email && (
                  <div className="flex items-center gap-2 text-sm">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" /> {company.email}
                  </div>
                )}
                {company.phone && (
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" /> {company.phone}
                  </div>
                )}
                {company.address && (
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> {company.address}
                  </div>
                )}
                {(company.city || company.country) && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    {[company.city, company.postal_code, company.country].filter(Boolean).join(', ')}
                  </div>
                )}
                {company.source && (
                  <div className="flex items-center gap-2 text-sm">
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground" /> Source: {company.source}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Pipeline stats */}
            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Pipeline</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <span className="text-xs text-muted-foreground">Pipeline value</span>
                  <p className="text-lg font-semibold text-foreground">{formatCurrency(pipelineValue)}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Open deals</span>
                  <p className="text-lg font-semibold text-foreground">{deals.filter((d) => d.status === 'open').length}</p>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Won deals</span>
                  <p className="text-lg font-semibold text-foreground">{deals.filter((d) => d.status === 'won').length}</p>
                </div>
              </CardContent>
            </Card>

            {/* Activity summary */}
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
                    <p className="text-sm font-medium text-foreground">
                      {formatDate(nextAction.due_date!)}
                    </p>
                  </div>
                )}
                <div>
                  <span className="text-xs text-muted-foreground">Total activities</span>
                  <p className="text-sm font-medium text-foreground">{activities.length}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Notes */}
          {company.notes && (
            <Card className="border-border/60">
              <CardHeader><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{company.notes}</p>
              </CardContent>
            </Card>
          )}

          {/* Recent activity */}
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Recent activity</CardTitle></CardHeader>
            <CardContent>
              <ActivityQuickCreate entityType="company" entityId={id!} onCreated={() => queryClient.invalidateQueries({ queryKey: ['company-activities', id] })} />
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
                <EmptyState title="No contacts yet" description="Add a contact to this company." />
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

        {/* Deals */}
        <TabsContent value="deals">
          <Card className="border-border/60">
            <CardHeader><CardTitle className="text-sm">Deals</CardTitle></CardHeader>
            <CardContent>
              {deals.length === 0 ? (
                <EmptyState title="No deals yet" description="Create a deal for this company." />
              ) : (
                <div className="space-y-2">
                  {deals.map((d) => (
                    <div key={d.id} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2.5">
                      <div>
                        <p className="text-sm font-medium text-foreground">{d.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {d.stage?.name ?? 'No stage'} · {dealAge(d.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-foreground">{formatCurrency(Number(d.value))}</span>
                        <StatusBadge variant={d.status === 'won' ? 'success' : d.status === 'lost' ? 'danger' : 'info'}>
                          {d.status}
                        </StatusBadge>
                      </div>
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
              <ActivityQuickCreate entityType="company" entityId={id!} onCreated={() => queryClient.invalidateQueries({ queryKey: ['company-activities', id] })} />
              <div className="mt-4">
                <ActivityTimeline activities={activities} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Projects */}
        <TabsContent value="projects">
          <ComingLater title="Projects" description="Project management for this company will be available in a future update." icon={Building2} />
        </TabsContent>

        {/* Finance */}
        <TabsContent value="finance">
          <ComingLater title="Finance" description="Financial records for this company will be available in a future update." icon={TrendingUp} />
        </TabsContent>

        {/* Files */}
        <TabsContent value="files">
          <ComingLater title="Files" description="File management for this company will be available in a future update." icon={Building2} />
        </TabsContent>
      </Tabs>

      <CompanyForm
        open={editOpen}
        onOpenChange={setEditOpen}
        company={company}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['company', id] })}
      />
      <ContactForm
        open={contactFormOpen}
        onOpenChange={setContactFormOpen}
        companyId={id}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ['company-contacts', id] })
        }}
      />
    </div>
  )
}
