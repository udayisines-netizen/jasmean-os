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
  ListTodo,
  LifeBuoy,
  Receipt,
  FileText,
  CreditCard,
  Wallet,
  RefreshCw,
  Users,
  Gauge,
  BarChart3,
  TrendingUp,
  Sparkles,
  Settings,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
  description: string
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
  },
  {
    group: 'Sales',
    items: [
      { label: 'Leads', to: '/sales/leads', icon: UserPlus, description: 'Manage incoming leads' },
      { label: 'Companies', to: '/sales/companies', icon: Building2, description: 'Company directory' },
      { label: 'Contacts', to: '/sales/contacts', icon: Contact, description: 'Contact records' },
      { label: 'Pipeline', to: '/sales/pipeline', icon: KanbanSquare, description: 'Sales pipeline and deals' },
      { label: 'Prospecting', to: '/sales/prospecting', icon: Radar, description: 'Find and qualify new prospects' },
      { label: 'Campaigns', to: '/sales/campaigns', icon: Megaphone, description: 'Marketing campaigns' },
      { label: 'Meetings', to: '/sales/meetings', icon: CalendarDays, description: 'Scheduled meetings' },
    ],
  },
  {
    group: 'Clients',
    items: [
      { label: 'Clients', to: '/clients', icon: Handshake, description: 'Active client accounts' },
      { label: 'Contracts', to: '/clients/contracts', icon: ScrollText, description: 'Client contracts and agreements' },
    ],
  },
  {
    group: 'Delivery',
    items: [
      { label: 'Projects', to: '/delivery/projects', icon: FolderKanban, description: 'Project management' },
      { label: 'Tasks', to: '/delivery/tasks', icon: ListTodo, description: 'Task tracking' },
      { label: 'Support', to: '/delivery/support', icon: LifeBuoy, description: 'Client support tickets' },
    ],
  },
  {
    group: 'Finance',
    items: [
      { label: 'Quotes', to: '/finance/quotes', icon: Receipt, description: 'Quotes and proposals' },
      { label: 'Invoices', to: '/finance/invoices', icon: FileText, description: 'Invoice management' },
      { label: 'Payments', to: '/finance/payments', icon: CreditCard, description: 'Payment tracking' },
      { label: 'Expenses', to: '/finance/expenses', icon: Wallet, description: 'Expense management' },
      { label: 'Subscriptions', to: '/finance/subscriptions', icon: RefreshCw, description: 'Recurring subscriptions' },
    ],
  },
  {
    group: 'Team',
    items: [
      { label: 'Members', to: '/team/members', icon: Users, description: 'Team members and roles' },
      { label: 'Workload', to: '/team/workload', icon: Gauge, description: 'Capacity and workload' },
    ],
  },
  {
    group: 'Intelligence',
    items: [
      { label: 'Reports', to: '/intelligence/reports', icon: BarChart3, description: 'Business reports' },
      { label: 'Forecasts', to: '/intelligence/forecasts', icon: TrendingUp, description: 'Revenue forecasts' },
      { label: 'AI Insights', to: '/intelligence/ai-insights', icon: Sparkles, description: 'AI-powered insights' },
    ],
  },
  {
    label: 'Settings',
    to: '/settings',
    icon: Settings,
    description: 'Workspace settings',
  },
]

export const allNavItems: NavItem[] = navigationConfig.flatMap((entry) =>
  isGroup(entry) ? entry.items : [entry]
)
