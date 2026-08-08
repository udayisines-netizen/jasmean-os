import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import { queryClient } from '@/lib/query-client'
import { AuthProvider } from '@/contexts/auth-context'
import { OrgProvider } from '@/contexts/org-context'
import { ProtectedRoute } from '@/components/auth/protected-route'
import { PermissionRoute } from '@/components/auth/permission-route'
import { AppShell } from '@/components/layout/app-shell'
import { LoadingState } from '@/components/shared/states'
import { LoginPage } from '@/pages/auth/login-page'
import { SetupPage } from '@/pages/auth/setup-page'
import { OverviewPage } from '@/pages/overview-page'

// Route-level code splitting: everything below the initial shell/overview is
// lazy-loaded so the first paint doesn't pull in Finance, Support, Campaigns, etc.
const CompaniesPage = lazy(() => import('@/pages/sales/companies-page').then((m) => ({ default: m.CompaniesPage })))
const CompanyDetailPage = lazy(() => import('@/pages/sales/company-detail-page').then((m) => ({ default: m.CompanyDetailPage })))
const ContactsPage = lazy(() => import('@/pages/sales/contacts-page').then((m) => ({ default: m.ContactsPage })))
const LeadsPage = lazy(() => import('@/pages/sales/leads-page').then((m) => ({ default: m.LeadsPage })))
const PipelinePage = lazy(() => import('@/pages/sales/pipeline-page').then((m) => ({ default: m.PipelinePage })))
const MeetingsPage = lazy(() => import('@/pages/sales/meetings-page').then((m) => ({ default: m.MeetingsPage })))
const ProspectingPage = lazy(() => import('@/pages/sales/prospecting-page').then((m) => ({ default: m.ProspectingPage })))
const ProspectingSearchDetailPage = lazy(() => import('@/pages/sales/prospecting-search-detail-page').then((m) => ({ default: m.ProspectingSearchDetailPage })))
const ProspectDetailPage = lazy(() => import('@/pages/sales/prospect-detail-page').then((m) => ({ default: m.ProspectDetailPage })))
const CampaignsPage = lazy(() => import('@/pages/sales/campaigns-page').then((m) => ({ default: m.CampaignsPage })))
const CampaignDetailPage = lazy(() => import('@/pages/sales/campaign-detail-page').then((m) => ({ default: m.CampaignDetailPage })))
const ProspectingSettingsPage = lazy(() => import('@/pages/settings/prospecting-settings-page').then((m) => ({ default: m.ProspectingSettingsPage })))
const SettingsPage = lazy(() => import('@/pages/settings-page').then((m) => ({ default: m.SettingsPage })))
const ClientsPage = lazy(() => import('@/pages/clients/clients-page').then((m) => ({ default: m.ClientsPage })))
const ClientDetailPage = lazy(() => import('@/pages/clients/client-detail-page').then((m) => ({ default: m.ClientDetailPage })))
const ContractsPage = lazy(() => import('@/pages/contracts/contracts-page').then((m) => ({ default: m.ContractsPage })))
const ProjectsPage = lazy(() => import('@/pages/delivery/projects-page').then((m) => ({ default: m.ProjectsPage })))
const ProjectDetailPage = lazy(() => import('@/pages/delivery/project-detail-page').then((m) => ({ default: m.ProjectDetailPage })))
const SupportPage = lazy(() => import('@/pages/support/support-page').then((m) => ({ default: m.SupportPage })))
const TicketDetailPage = lazy(() => import('@/pages/support/ticket-detail-page').then((m) => ({ default: m.TicketDetailPage })))
const FinanceOverviewPage = lazy(() => import('@/pages/finance/finance-overview-page').then((m) => ({ default: m.FinanceOverviewPage })))
const QuotesPage = lazy(() => import('@/pages/finance/quotes-page').then((m) => ({ default: m.QuotesPage })))
const QuoteDetailPage = lazy(() => import('@/pages/finance/quote-detail-page').then((m) => ({ default: m.QuoteDetailPage })))
const InvoicesPage = lazy(() => import('@/pages/finance/invoices-page').then((m) => ({ default: m.InvoicesPage })))
const InvoiceDetailPage = lazy(() => import('@/pages/finance/invoice-detail-page').then((m) => ({ default: m.InvoiceDetailPage })))
const PaymentsPage = lazy(() => import('@/pages/finance/payments-page').then((m) => ({ default: m.PaymentsPage })))
const ExpensesPage = lazy(() => import('@/pages/finance/expenses-page').then((m) => ({ default: m.ExpensesPage })))
const SubscriptionsPage = lazy(() => import('@/pages/finance/subscriptions-page').then((m) => ({ default: m.SubscriptionsPage })))
const PreAccountingPage = lazy(() => import('@/pages/finance/pre-accounting-page').then((m) => ({ default: m.PreAccountingPage })))
const TeamPage = lazy(() => import('@/pages/team/team-page').then((m) => ({ default: m.TeamPage })))
const IntelligenceOverviewPage = lazy(() => import('@/pages/intelligence/intelligence-overview-page').then((m) => ({ default: m.IntelligenceOverviewPage })))
const IntelligenceSalesPage = lazy(() => import('@/pages/intelligence/intelligence-sales-page').then((m) => ({ default: m.IntelligenceSalesPage })))
const IntelligenceDeliveryPage = lazy(() => import('@/pages/intelligence/intelligence-delivery-page').then((m) => ({ default: m.IntelligenceDeliveryPage })))
const IntelligenceFinancePage = lazy(() => import('@/pages/intelligence/intelligence-finance-page').then((m) => ({ default: m.IntelligenceFinancePage })))

function Suspended({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingState label="Loading..." />}>{children}</Suspense>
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
                <Route path="/sales/leads" element={<PermissionRoute permission="sales.view"><Suspended><LeadsPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/companies" element={<PermissionRoute permission="sales.view"><Suspended><CompaniesPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/companies/:id" element={<PermissionRoute permission="sales.view"><Suspended><CompanyDetailPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/contacts" element={<PermissionRoute permission="sales.view"><Suspended><ContactsPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/pipeline" element={<PermissionRoute permission="sales.view"><Suspended><PipelinePage /></Suspended></PermissionRoute>} />
                <Route path="/sales/prospecting" element={<PermissionRoute permission="sales.view"><Suspended><ProspectingPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/prospecting/searches/:id" element={<PermissionRoute permission="sales.view"><Suspended><ProspectingSearchDetailPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/prospecting/prospects/:id" element={<PermissionRoute permission="sales.view"><Suspended><ProspectDetailPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/meetings" element={<PermissionRoute permission="sales.view"><Suspended><MeetingsPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/campaigns" element={<PermissionRoute permission="sales.view"><Suspended><CampaignsPage /></Suspended></PermissionRoute>} />
                <Route path="/sales/campaigns/:id" element={<PermissionRoute permission="sales.view"><Suspended><CampaignDetailPage /></Suspended></PermissionRoute>} />

                {/* Clients */}
                <Route path="/clients" element={<PermissionRoute permission="clients.view"><Suspended><ClientsPage /></Suspended></PermissionRoute>} />
                <Route path="/clients/:id" element={<PermissionRoute permission="clients.view"><Suspended><ClientDetailPage /></Suspended></PermissionRoute>} />
                <Route path="/clients/clients" element={<Navigate to="/clients" replace />} />
                <Route path="/clients/contracts" element={<PermissionRoute permission="clients.view"><Suspended><ContractsPage /></Suspended></PermissionRoute>} />

                {/* Delivery */}
                <Route path="/delivery/projects" element={<PermissionRoute permission="delivery.view"><Suspended><ProjectsPage /></Suspended></PermissionRoute>} />
                <Route path="/delivery/projects/:id" element={<PermissionRoute permission="delivery.view"><Suspended><ProjectDetailPage /></Suspended></PermissionRoute>} />
                <Route path="/delivery/tasks" element={<Navigate to="/delivery/projects" replace />} />
                <Route path="/delivery/support" element={<PermissionRoute permission="delivery.view"><Suspended><SupportPage /></Suspended></PermissionRoute>} />
                <Route path="/support" element={<Navigate to="/delivery/support" replace />} />
                <Route path="/support/tickets/:id" element={<PermissionRoute permission="delivery.view"><Suspended><TicketDetailPage /></Suspended></PermissionRoute>} />

                {/* Finance */}
                <Route path="/finance" element={<PermissionRoute permission="finance.view"><Suspended><FinanceOverviewPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/quotes" element={<PermissionRoute permission="finance.view"><Suspended><QuotesPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/quotes/:id" element={<PermissionRoute permission="finance.view"><Suspended><QuoteDetailPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/invoices" element={<PermissionRoute permission="finance.view"><Suspended><InvoicesPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/invoices/:id" element={<PermissionRoute permission="finance.view"><Suspended><InvoiceDetailPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/payments" element={<PermissionRoute permission="finance.view"><Suspended><PaymentsPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/expenses" element={<PermissionRoute permission="finance.view"><Suspended><ExpensesPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/subscriptions" element={<PermissionRoute permission="finance.view"><Suspended><SubscriptionsPage /></Suspended></PermissionRoute>} />
                <Route path="/finance/pre-accounting" element={<PermissionRoute permission="finance.view"><Suspended><PreAccountingPage /></Suspended></PermissionRoute>} />

                {/* Team */}
                <Route path="/team" element={<PermissionRoute permission="team.view"><Suspended><TeamPage /></Suspended></PermissionRoute>} />
                <Route path="/team/members" element={<Navigate to="/team" replace />} />

                {/* Intelligence */}
                <Route path="/intelligence" element={<PermissionRoute permission="intelligence.view"><Suspended><IntelligenceOverviewPage /></Suspended></PermissionRoute>} />
                <Route path="/intelligence/sales" element={<PermissionRoute permission="intelligence.view"><Suspended><IntelligenceSalesPage /></Suspended></PermissionRoute>} />
                <Route path="/intelligence/delivery" element={<PermissionRoute permission="intelligence.view"><Suspended><IntelligenceDeliveryPage /></Suspended></PermissionRoute>} />
                <Route path="/intelligence/finance" element={<PermissionRoute permission="intelligence.view"><Suspended><IntelligenceFinancePage /></Suspended></PermissionRoute>} />

                {/* Settings */}
                <Route path="/settings" element={<PermissionRoute permission="settings.view"><Suspended><SettingsPage /></Suspended></PermissionRoute>} />
                <Route path="/settings/prospecting" element={<PermissionRoute permission="settings.view"><Suspended><ProspectingSettingsPage /></Suspended></PermissionRoute>} />
                <Route path="/settings/infrastructure/workers" element={<PermissionRoute permission="settings.view"><Suspended><ProspectingSettingsPage /></Suspended></PermissionRoute>} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
