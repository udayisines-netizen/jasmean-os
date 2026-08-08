import { useState, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/shared/page-header'
import { DataTable, type Column } from '@/components/shared/data-table'
import { SearchInput } from '@/components/shared/search-input'
import { LoadingState } from '@/components/shared/states'
import { UserAvatar } from '@/components/shared/user-avatar'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { ContactForm } from '@/components/forms/contact-form'
import { ActivityTimeline } from '@/components/shared/activity-timeline'
import { ActivityQuickCreate } from '@/components/shared/activity-quick-create'
import { contactsService, type ContactFilters } from '@/services/contacts.service'
import { activitiesService } from '@/services/activities.service'
import type { Contact } from '@/types'

export function ContactsPage() {
  const queryClient = useQueryClient()
  const [filters, setFilters] = useState<ContactFilters>({})
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['contacts', filters, page],
    queryFn: () => contactsService.list(filters, page),
  })

  const { data: activities = [] } = useQuery({
    queryKey: ['contact-activities', selectedContact?.id],
    queryFn: () => activitiesService.listByEntity('contact', selectedContact!.id),
    enabled: !!selectedContact,
  })

  const contacts = data?.data ?? []
  const total = data?.total ?? 0

  const columns: Column<Contact>[] = useMemo(() => [
    {
      key: 'name',
      header: 'Name',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <UserAvatar name={`${row.first_name} ${row.last_name ?? ''}`} email={row.email ?? undefined} className="h-8 w-8" />
          <div>
            <span className="text-sm font-medium text-foreground">{row.first_name} {row.last_name ?? ''}</span>
            {row.is_primary && <span className="ml-2 text-xs text-primary">Primary</span>}
          </div>
        </div>
      ),
    },
    {
      key: 'job_title',
      header: 'Job title',
      render: (row) => <span className="text-sm text-muted-foreground">{row.job_title ?? '—'}</span>,
    },
    {
      key: 'email',
      header: 'Email',
      render: (row) => <span className="text-sm text-muted-foreground">{row.email ?? '—'}</span>,
    },
    {
      key: 'phone',
      header: 'Phone',
      render: (row) => <span className="text-sm text-muted-foreground">{row.phone ?? '—'}</span>,
    },
    {
      key: 'company',
      header: 'Company',
      render: (row) => row.company ? <span className="text-sm text-foreground">{row.company.name}</span> : <span className="text-sm text-muted-foreground">—</span>,
    },
  ], [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contacts"
        description="Contact records and relationships"
        actions={
          <Button onClick={() => { setSelectedContact(null); setFormOpen(true) }}>
            <Plus className="mr-1.5 h-4 w-4" /> New contact
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          placeholder="Search contacts..."
          className="w-64"
          value={filters.search ?? ''}
          onChange={(e) => { setFilters((f) => ({ ...f, search: e.target.value })); setPage(1) }}
        />
      </div>

      {isLoading ? (
        <LoadingState label="Loading contacts..." />
      ) : (
        <DataTable
          columns={columns}
          data={contacts}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelectedContact(row)}
          page={page}
          pageSize={20}
          total={total}
          onPageChange={setPage}
          emptyTitle="No contacts yet"
          emptyDescription="Create your first contact to start building relationships."
        />
      )}

      {/* Contact detail drawer */}
      <Sheet open={!!selectedContact} onOpenChange={(open) => !open && setSelectedContact(null)}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          {selectedContact && (
            <>
              <SheetHeader>
                <SheetTitle className="text-base">{selectedContact.first_name} {selectedContact.last_name ?? ''}</SheetTitle>
                <SheetDescription>{selectedContact.job_title ?? 'No title'}</SheetDescription>
              </SheetHeader>

              <div className="space-y-4 px-4 pb-4">
                {selectedContact.company && (
                  <div className="text-sm">
                    <span className="text-muted-foreground">Company: </span>
                    <span className="font-medium text-foreground">{selectedContact.company.name}</span>
                  </div>
                )}
                {selectedContact.email && (
                  <div className="text-sm"><span className="text-muted-foreground">Email: </span>{selectedContact.email}</div>
                )}
                {selectedContact.phone && (
                  <div className="text-sm"><span className="text-muted-foreground">Phone: </span>{selectedContact.phone}</div>
                )}
                {selectedContact.notes && (
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-xs text-muted-foreground mb-1">Notes</p>
                    <p className="text-sm text-foreground whitespace-pre-wrap">{selectedContact.notes}</p>
                  </div>
                )}

                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-foreground">Activity</h3>
                  <ActivityQuickCreate
                    entityType="contact"
                    entityId={selectedContact.id}
                    onCreated={() => queryClient.invalidateQueries({ queryKey: ['contact-activities', selectedContact.id] })}
                  />
                  <div className="mt-2">
                    <ActivityTimeline activities={activities} />
                  </div>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <ContactForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['contacts'] })}
      />
    </div>
  )
}
