import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { allNavItems } from '@/lib/navigation'
import { LayoutDashboard, Building2, Contact, UserPlus, KanbanSquare, CalendarDays, Briefcase, Users, Receipt, FileText, LifeBuoy } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'

interface SearchResult {
  id: string
  type: 'company' | 'contact' | 'deal' | 'client' | 'project' | 'quote' | 'invoice' | 'ticket'
  label: string
  subtitle: string
  to: string
}

async function searchEntities(query: string): Promise<SearchResult[]> {
  if (!query || query.length < 2) return []
  const orgId = await get_user_org_id()
  if (!orgId) return []

  const [companies, contacts, deals, projects, quotes, invoices, tickets] = await Promise.all([
    supabase
      .from('companies')
      .select('id, name, industry')
      .eq('organization_id', orgId)
      .ilike('name', `%${query}%`)
      .limit(5),
    supabase
      .from('contacts')
      .select('id, first_name, last_name, email')
      .eq('organization_id', orgId)
      .or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%,email.ilike.%${query}%`)
      .limit(5),
    supabase
      .from('deals')
      .select('id, title, value')
      .eq('organization_id', orgId)
      .ilike('title', `%${query}%`)
      .limit(5),
    supabase
      .from('projects')
      .select('id, name, status')
      .eq('organization_id', orgId)
      .ilike('name', `%${query}%`)
      .limit(5),
    supabase
      .from('quotes')
      .select('id, quote_number, status')
      .eq('organization_id', orgId)
      .ilike('quote_number', `%${query}%`)
      .limit(5),
    supabase
      .from('invoices')
      .select('id, invoice_number, status')
      .eq('organization_id', orgId)
      .ilike('invoice_number', `%${query}%`)
      .limit(5),
    supabase
      .from('support_tickets')
      .select('id, subject, status')
      .eq('organization_id', orgId)
      .ilike('subject', `%${query}%`)
      .limit(5),
  ])

  const results: SearchResult[] = []

  for (const c of companies.data ?? []) {
    results.push({
      id: c.id,
      type: 'company',
      label: c.name,
      subtitle: c.industry ?? 'Company',
      to: `/sales/companies/${c.id}`,
    })
    results.push({
      id: c.id,
      type: 'client',
      label: c.name,
      subtitle: c.industry ?? 'Client',
      to: `/clients/${c.id}`,
    })
  }

  for (const c of contacts.data ?? []) {
    results.push({
      id: c.id,
      type: 'contact',
      label: `${c.first_name} ${c.last_name ?? ''}`,
      subtitle: c.email ?? 'Contact',
      to: '/sales/contacts',
    })
  }

  for (const p of projects.data ?? []) {
    results.push({
      id: p.id,
      type: 'project',
      label: p.name,
      subtitle: `Project · ${p.status}`,
      to: `/delivery/projects/${p.id}`,
    })
  }

  for (const d of deals.data ?? []) {
    results.push({
      id: d.id,
      type: 'deal',
      label: d.title,
      subtitle: `Deal · ${d.value}€`,
      to: '/sales/pipeline',
    })
  }

  for (const q of quotes.data ?? []) {
    results.push({ id: q.id, type: 'quote', label: q.quote_number, subtitle: `Quote · ${q.status}`, to: `/finance/quotes/${q.id}` })
  }

  for (const i of invoices.data ?? []) {
    results.push({ id: i.id, type: 'invoice', label: i.invoice_number, subtitle: `Invoice · ${i.status}`, to: `/finance/invoices/${i.id}` })
  }

  for (const t of tickets.data ?? []) {
    results.push({ id: t.id, type: 'ticket', label: t.subject, subtitle: `Ticket · ${t.status}`, to: `/support/tickets/${t.id}` })
  }

  return results
}

const typeIcons = {
  company: Building2,
  contact: Contact,
  deal: KanbanSquare,
  client: Users,
  project: Briefcase,
  quote: Receipt,
  invoice: FileText,
  ticket: LifeBuoy,
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])

  const go = (path: string) => {
    navigate(path)
    onOpenChange(false)
  }

  useEffect(() => {
    if (!open) {
      setSearch('')
      setResults([])
    }
  }, [open])

  useEffect(() => {
    let cancelled = false
    if (search.length >= 2) {
      searchEntities(search).then((r) => {
        if (!cancelled) setResults(r)
      })
    } else {
      setResults([])
    }
    return () => { cancelled = true }
  }, [search])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 shadow-lg max-w-xl">
        <Command className="rounded-lg" shouldFilter={false}>
          <CommandInput placeholder="Search companies, clients, contacts, projects..." value={search} onValueChange={setSearch} />
          <CommandList className="max-h-[400px]">
            <CommandEmpty>No results found.</CommandEmpty>

            {results.length > 0 && (
              <CommandGroup heading="Search results">
                {results.map((r) => {
                  const Icon = typeIcons[r.type]
                  return (
                    <CommandItem key={`${r.type}-${r.id}`} onSelect={() => go(r.to)} className="gap-2">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <div className="flex flex-col">
                        <span>{r.label}</span>
                        <span className="text-xs text-muted-foreground">{r.subtitle}</span>
                      </div>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )}

            <CommandSeparator />

            <CommandGroup heading="Navigation">
              <CommandItem onSelect={() => go('/')} className="gap-2">
                <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
                <span>Overview</span>
              </CommandItem>
              {allNavItems.filter((item) => item.to !== '/').map((item) => (
                <CommandItem key={item.to} onSelect={() => go(item.to)} className="gap-2">
                  <item.icon className="h-4 w-4 text-muted-foreground" />
                  <span>{item.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Quick Actions">
              <CommandItem onSelect={() => go('/sales/leads')} className="gap-2">
                <UserPlus className="h-4 w-4 text-muted-foreground" />
                <span>New lead</span>
              </CommandItem>
              <CommandItem onSelect={() => go('/sales/companies')} className="gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                <span>New company</span>
              </CommandItem>
              <CommandItem onSelect={() => go('/sales/pipeline')} className="gap-2">
                <KanbanSquare className="h-4 w-4 text-muted-foreground" />
                <span>New deal</span>
              </CommandItem>
              <CommandItem onSelect={() => go('/sales/meetings')} className="gap-2">
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
                <span>New meeting</span>
              </CommandItem>
              <CommandItem onSelect={() => go('/delivery/projects')} className="gap-2">
                <Briefcase className="h-4 w-4 text-muted-foreground" />
                <span>New project</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

export function useCommandPalette() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  return { open, setOpen }
}
