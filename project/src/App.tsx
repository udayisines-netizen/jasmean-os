import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import { queryClient } from '@/lib/query-client'
import { AuthProvider } from '@/contexts/auth-context'
import { OrgProvider } from '@/contexts/org-context'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { AppShell } from '@/components/layout/app-shell'
import { LoginPage } from '@/pages/auth/login-page'
import { SetupPage } from '@/pages/auth/setup-page'
import { OverviewPage } from '@/pages/overview-page'
import { ComingLaterPage } from '@/pages/coming-later-page'
import { CompaniesPage } from '@/pages/sales/companies-page'
import { CompanyDetailPage } from '@/pages/sales/company-detail-page'
import { ContactsPage } from '@/pages/sales/contacts-page'
import { LeadsPage } from '@/pages/sales/leads-page'
import { PipelinePage } from '@/pages/sales/pipeline-page'
import { MeetingsPage } from '@/pages/sales/meetings-page'
import { ProspectingPage } from '@/pages/sales/prospecting-page'
import { ProspectingSearchDetailPage } from '@/pages/sales/prospecting-search-detail-page'
import { ProspectDetailPage } from '@/pages/sales/prospect-detail-page'
import { ProspectingSettingsPage } from '@/pages/settings/prospecting-settings-page'
import { ClientsPage } from '@/pages/clients/clients-page'
import { ClientDetailPage } from '@/pages/clients/client-detail-page'
import { ProjectsPage } from '@/pages/delivery/projects-page'
import { ProjectDetailPage } from '@/pages/delivery/project-detail-page'
import {
  Megaphone,
  Handshake, ScrollText,
  FolderKanban, ListTodo, LifeBuoy,
  Receipt, FileText, CreditCard, Wallet, RefreshCw,
  Users, Gauge, BarChart3, TrendingUp, Sparkles, Settings,
} from 'lucide-react'

function comingLaterProps(title: string, description: string, icon: typeof Megaphone) {
  return { title, description, icon }
}

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/setup" element={<SetupPage />} />

              <Route
                element={
                  <ProtectedRoute>
                    <OrgProvider>
                      <AppShell />
                    </OrgProvider>
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<OverviewPage />} />

                {/* Sales */}
                <Route path="/sales/leads" element={<LeadsPage />} />
                <Route path="/sales/companies" element={<CompaniesPage />} />
                <Route path="/sales/companies/:id" element={<CompanyDetailPage />} />
                <Route path="/sales/contacts" element={<ContactsPage />} />
                <Route path="/sales/pipeline" element={<PipelinePage />} />
                <Route path="/sales/prospecting" element={<ProspectingPage />} />
                <Route path="/sales/prospecting/searches/:id" element={<ProspectingSearchDetailPage />} />
                <Route path="/sales/prospecting/prospects/:id" element={<ProspectDetailPage />} />
                <Route path="/sales/meetings" element={<MeetingsPage />} />
                <Route path="/sales/campaigns" element={<ComingLaterPage {...comingLaterProps('Campaigns', 'Marketing campaigns and outreach tracking.', Megaphone)} />} />

                {/* Clients */}
                <Route path="/clients" element={<ClientsPage />} />
                <Route path="/clients/:id" element={<ClientDetailPage />} />
                <Route path="/clients/clients" element={<Navigate to="/clients" replace />} />
                <Route path="/clients/contracts" element={<ComingLaterPage {...comingLaterProps('Contracts', 'Client contracts and agreements.', ScrollText)} />} />

                {/* Delivery */}
                <Route path="/delivery/projects" element={<ProjectsPage />} />
                <Route path="/delivery/projects/:id" element={<ProjectDetailPage />} />
                <Route path="/delivery/tasks" element={<Navigate to="/delivery/projects" replace />} />
                <Route path="/delivery/support" element={<ComingLaterPage {...comingLaterProps('Support', 'Client support tickets and requests.', LifeBuoy)} />} />

                {/* Finance */}
                <Route path="/finance/quotes" element={<ComingLaterPage {...comingLaterProps('Quotes', 'Quotes and proposals.', Receipt)} />} />
                <Route path="/finance/invoices" element={<ComingLaterPage {...comingLaterProps('Invoices', 'Invoice management and tracking.', FileText)} />} />
                <Route path="/finance/payments" element={<ComingLaterPage {...comingLaterProps('Payments', 'Payment tracking and reconciliation.', CreditCard)} />} />
                <Route path="/finance/expenses" element={<ComingLaterPage {...comingLaterProps('Expenses', 'Expense management and categories.', Wallet)} />} />
                <Route path="/finance/subscriptions" element={<ComingLaterPage {...comingLaterProps('Subscriptions', 'Recurring subscriptions and billing.', RefreshCw)} />} />

                {/* Team */}
                <Route path="/team/members" element={<ComingLaterPage {...comingLaterProps('Members', 'Team members, roles, and permissions.', Users)} />} />
                <Route path="/team/workload" element={<ComingLaterPage {...comingLaterProps('Workload', 'Team capacity and workload management.', Gauge)} />} />

                {/* Intelligence */}
                <Route path="/intelligence/reports" element={<ComingLaterPage {...comingLaterProps('Reports', 'Business reports and analytics.', BarChart3)} />} />
                <Route path="/intelligence/forecasts" element={<ComingLaterPage {...comingLaterProps('Forecasts', 'Revenue forecasts and projections.', TrendingUp)} />} />
                <Route path="/intelligence/ai-insights" element={<ComingLaterPage {...comingLaterProps('AI Insights', 'AI-powered business insights and recommendations.', Sparkles)} />} />

                {/* Settings */}
                <Route path="/settings" element={<ComingLaterPage {...comingLaterProps('Settings', 'Workspace settings and configuration.', Settings)} />} />
                <Route path="/settings/prospecting" element={<ProspectingSettingsPage />} />
                <Route path="/settings/infrastructure/workers" element={<ProspectingSettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
