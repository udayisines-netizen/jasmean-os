import {
  LayoutDashboard,
  UserPlus,
  Building2,
  Contact,
  KanbanSquare,
  Radar,
  Megaphone,
  CalendarDays,
  Handshake,
  ScrollText,
  FolderKanban,
  LifeBuoy,
  Receipt,
  FileText,
  CreditCard,
  Wallet,
  RefreshCw,
  Users,
  BarChart3,
  Settings,
  type LucideIcon,
} from 'lucide-react'
import type { Permission } from '@/lib/permissions'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  description: string
  permission: Permission
}

export interface NavGroup {
  group: string
  items: NavItem[]
}

export type NavEntry = NavItem | NavGroup

function isGroup(entry: NavEntry): entry is NavGroup {
  return 'group' in entry
}

export const navigationConfig: NavEntry[] = [
  {
    label: 'Overview',
    to: '/',
    icon: LayoutDashboard,
    description: 'Dashboard and key metrics',
    permission: 'overview.view',
  },
  {
    group: 'Sales',
    items: [
      { label: 'Leads', to: '/sales/leads', icon: UserPlus, description: 'Manage incoming leads', permission: 'sales.view' },
      { label: 'Companies', to: '/sales/companies', icon: Building2, description: 'Company directory', permission: 'sales.view' },
      { label: 'Contacts', to: '/sales/contacts', icon: Contact, description: 'Contact records', permission: 'sales.view' },
      { label: 'Pipeline', to: '/sales/pipeline', icon: KanbanSquare, description: 'Sales pipeline and deals', permission: 'sales.view' },
      { label: 'Prospecting', to: '/sales/prospecting', icon: Radar, description: 'Find and qualify new prospects', permission: 'sales.view' },
      { label: 'Campaigns', to: '/sales/campaigns', icon: Megaphone, description: 'Outreach campaigns and sequences', permission: 'sales.view' },
      { label: 'Meetings', to: '/sales/meetings', icon: CalendarDays, description: 'Scheduled meetings', permission: 'sales.view' },
    ],
  },
  {
    group: 'Clients',
    items: [
      { label: 'Clients', to: '/clients', icon: Handshake, description: 'Active client accounts', permission: 'clients.view' },
      { label: 'Contracts', to: '/clients/contracts', icon: ScrollText, description: 'Client contracts and agreements', permission: 'clients.view' },
    ],
  },
  {
    group: 'Delivery',
    items: [
      { label: 'Projects', to: '/delivery/projects', icon: FolderKanban, description: 'Project management', permission: 'delivery.view' },
      { label: 'Support', to: '/delivery/support', icon: LifeBuoy, description: 'Client support tickets', permission: 'delivery.view' },
    ],
  },
  {
    group: 'Finance',
    items: [
      { label: 'Overview', to: '/finance', icon: Wallet, description: 'Revenue, MRR, outstanding balances', permission: 'finance.view' },
      { label: 'Quotes', to: '/finance/quotes', icon: Receipt, description: 'Quotes and proposals', permission: 'finance.view' },
      { label: 'Invoices', to: '/finance/invoices', icon: FileText, description: 'Invoice management', permission: 'finance.view' },
      { label: 'Payments', to: '/finance/payments', icon: CreditCard, description: 'Payment tracking', permission: 'finance.view' },
      { label: 'Expenses', to: '/finance/expenses', icon: Wallet, description: 'Expense management', permission: 'finance.view' },
      { label: 'Subscriptions', to: '/finance/subscriptions', icon: RefreshCw, description: 'Recurring subscriptions', permission: 'finance.view' },
      { label: 'Pre-accounting', to: '/finance/pre-accounting', icon: ScrollText, description: 'Monthly summaries and VAT estimate', permission: 'finance.view' },
    ],
  },
  {
    group: 'Team',
    items: [
      { label: 'Members', to: '/team', icon: Users, description: 'Team members, roles, and invites', permission: 'team.view' },
    ],
  },
  {
    group: 'Intelligence',
    items: [
      { label: 'Overview', to: '/intelligence', icon: BarChart3, description: 'Cross-module KPIs', permission: 'intelligence.view' },
      { label: 'Sales', to: '/intelligence/sales', icon: BarChart3, description: 'Pipeline and prospecting performance', permission: 'intelligence.view' },
      { label: 'Delivery', to: '/intelligence/delivery', icon: BarChart3, description: 'Project and task throughput', permission: 'intelligence.view' },
      { label: 'Finance', to: '/intelligence/finance', icon: BarChart3, description: 'Revenue and margin trends', permission: 'intelligence.view' },
    ],
  },
  {
    label: 'Settings',
    to: '/settings',
    icon: Settings,
    description: 'Workspace settings',
    permission: 'settings.view',
  },
]

export const allNavItems: NavItem[] = navigationConfig.flatMap((entry) =>
  isGroup(entry) ? entry.items : [entry]
)
