export type Role =
  | 'owner'
  | 'admin'
  | 'sales'
  | 'project_manager'
  | 'finance'
  | 'member'
  | 'viewer'

export type MemberStatus = 'invited' | 'active' | 'disabled'

export interface Organization {
  id: string
  name: string
  slug: string
  created_at: string
  updated_at: string
}

export interface Profile {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  created_at: string
  updated_at: string
}

export interface OrganizationMember {
  id: string
  organization_id: string
  user_id: string
  role: Role
  status: MemberStatus
  created_at: string
  updated_at: string
  organization?: Organization
  profile?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

export interface Notification {
  id: string
  organization_id: string
  user_id: string
  title: string
  body: string | null
  read_at: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  organization_id: string
  user_id: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  metadata: Record<string, unknown> | null
  created_at: string
  actor?: {
    full_name: string | null
    email: string
  } | null
}

export type CompanyStatus = 'prospect' | 'qualified' | 'client' | 'partner' | 'onboarding' | 'active' | 'paused' | 'inactive' | 'churned'

export interface Company {
  id: string
  organization_id: string
  name: string
  legal_name: string | null
  website: string | null
  industry: string | null
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  postal_code: string | null
  country: string | null
  linkedin_url: string | null
  source: string | null
  employee_range: string | null
  notes: string | null
  status: CompanyStatus
  owner_id: string | null
  account_manager_id: string | null
  service_relationship: string | null
  onboarding_date: string | null
  contract_start_date: string | null
  contract_end_date: string | null
  became_client_at: string | null
  churned_at: string | null
  billing_email: string | null
  payment_terms_days: number | null
  created_at: string
  updated_at: string
  owner?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
  account_manager?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
  tags?: Tag[]
}

export interface Contact {
  id: string
  organization_id: string
  company_id: string | null
  first_name: string
  last_name: string | null
  job_title: string | null
  email: string | null
  phone: string | null
  linkedin_url: string | null
  is_primary: boolean
  owner_id: string | null
  notes: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
  owner?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

export type LeadStatus = 'new' | 'qualified' | 'to_contact' | 'contacted' | 'replied' | 'meeting' | 'proposal' | 'won' | 'lost'

export interface Lead {
  id: string
  organization_id: string
  company_id: string | null
  contact_id: string | null
  source: string | null
  status: LeadStatus
  score: number
  estimated_value: number
  assigned_to: string | null
  next_action_at: string | null
  notes: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
  contact?: Pick<Contact, 'id' | 'first_name' | 'last_name' | 'email'> | null
  assignee?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

export interface Pipeline {
  id: string
  organization_id: string
  name: string
  is_default: boolean
  created_at: string
  updated_at: string
}

export interface PipelineStage {
  id: string
  pipeline_id: string
  organization_id: string
  name: string
  position: number
  color: string | null
  is_won_stage: boolean
  is_lost_stage: boolean
  created_at: string
  updated_at: string
}

export type DealStatus = 'open' | 'won' | 'lost'

export interface Deal {
  id: string
  organization_id: string
  company_id: string | null
  primary_contact_id: string | null
  pipeline_id: string | null
  stage_id: string | null
  title: string
  value: number
  probability: number
  expected_close_date: string | null
  owner_id: string | null
  status: DealStatus
  lost_reason: string | null
  won_at: string | null
  lost_at: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
  primary_contact?: Pick<Contact, 'id' | 'first_name' | 'last_name'> | null
  owner?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
  stage?: PipelineStage | null
}

export type ActivityType = 'note' | 'call' | 'email' | 'meeting' | 'task' | 'status_change' | 'project_event'

export interface Activity {
  id: string
  organization_id: string
  company_id: string | null
  contact_id: string | null
  lead_id: string | null
  deal_id: string | null
  project_id: string | null
  activity_type: ActivityType
  title: string | null
  description: string | null
  due_date: string | null
  completed: boolean
  created_by: string | null
  created_at: string
  updated_at: string
  creator?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

export interface Tag {
  id: string
  organization_id: string
  name: string
  color: string | null
  created_at: string
}

export interface EntityTag {
  id: string
  organization_id: string
  tag_id: string
  entity_type: 'company' | 'contact' | 'lead' | 'deal' | 'project'
  entity_id: string
  created_at: string
  tag?: Tag
}

export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled'

export interface Meeting {
  id: string
  organization_id: string
  company_id: string | null
  contact_id: string | null
  deal_id: string | null
  lead_id: string | null
  title: string
  description: string | null
  scheduled_at: string
  duration_minutes: number
  location: string | null
  status: MeetingStatus
  created_by: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
  contact?: Pick<Contact, 'id' | 'first_name' | 'last_name'> | null
  creator?: Pick<Profile, 'id' | 'full_name' | 'email'> | null
}

export interface DashboardStats {
  revenue: number
  pipeline: number
  activeClients: number
  activeProjects: number
  openInvoices: number
  mrr: number
  projectsDueSoon: number
  overdueTasks: number
  recentlyActiveClients: number
}

export interface SalesDashboardStats {
  pipelineValue: number
  weightedPipeline: number
  dealsWonThisMonth: number
  conversionRate: number
  averageDealValue: number
  meetingsBooked: number
  newLeads: number
}

export interface PipelineStageStats {
  stage_id: string
  stage_name: string
  deal_count: number
  total_value: number
}

export type ProjectType = 'website' | 'saas' | 'web_app' | 'automation' | 'motion' | 'branding' | 'maintenance' | 'other'
export type ProjectStatus = 'planned' | 'active' | 'blocked' | 'review' | 'completed' | 'cancelled'
export type ProjectPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface Project {
  id: string
  organization_id: string
  company_id: string | null
  name: string
  description: string | null
  project_type: ProjectType
  status: ProjectStatus
  priority: ProjectPriority
  owner_id: string | null
  start_date: string | null
  due_date: string | null
  completed_at: string | null
  budget: number | null
  currency: string
  progress: number
  visibility: 'internal' | 'client'
  created_by: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name' | 'website' | 'email' | 'phone'> | null
  owner?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done' | 'cancelled'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface ProjectTask {
  id: string
  organization_id: string
  project_id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  assignee_id: string | null
  due_date: string | null
  completed_at: string | null
  position: number
  visibility: 'internal' | 'client'
  created_by: string | null
  created_at: string
  updated_at: string
  assignee?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

export type ProspectSearchStatus = 'draft' | 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancel_requested' | 'cancelled'
export type WebsiteStatus = 'unknown' | 'none' | 'found' | 'unreachable'
export type AnalysisStatus = 'pending' | 'running' | 'completed' | 'failed' | 'not_applicable'
export type ProspectPriority = 'high' | 'medium' | 'low'
export type ProspectCrmStatus = 'not_added' | 'added' | 'duplicate' | 'ignored'
export type WebsiteFilter = 'any' | 'has_website' | 'no_website'

export interface ProspectSearch {
  id: string
  organization_id: string
  created_by: string
  name: string
  industry: string | null
  keywords: string[]
  city: string | null
  region: string | null
  country: string | null
  minimum_rating: number | null
  minimum_reviews: number | null
  website_filter: WebsiteFilter
  target_count: number
  status: ProspectSearchStatus
  processed_count: number
  results_count: number
  qualified_count: number
  failed_count: number
  progress: number
  started_at: string | null
  completed_at: string | null
  error_message: string | null
  worker_id: string | null
  retried_from: string | null
  created_at: string
  updated_at: string
}

export interface Prospect {
  id: string
  organization_id: string
  search_id: string
  company_name: string
  industry: string | null
  website: string | null
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  postal_code: string | null
  country: string | null
  source: string
  source_url: string | null
  rating: number | null
  reviews_count: number | null
  latitude: number | null
  longitude: number | null
  website_status: WebsiteStatus
  analysis_status: AnalysisStatus
  score: number
  priority: ProspectPriority
  crm_status: ProspectCrmStatus
  existing_company_id: string | null
  ignored: boolean
  created_at: string
  updated_at: string
  search?: Pick<ProspectSearch, 'id' | 'name' | 'status'> | null
}

export interface WebsiteAnalysis {
  id: string
  organization_id: string
  prospect_id: string
  url: string
  http_status: number | null
  https_enabled: boolean | null
  responsive: boolean | null
  performance_score: number | null
  seo_score: number | null
  accessibility_score: number | null
  best_practices_score: number | null
  has_contact_form: boolean | null
  has_booking: boolean | null
  has_ecommerce: boolean | null
  has_clear_cta: boolean | null
  has_phone: boolean | null
  has_email: boolean | null
  has_social_links: boolean | null
  title: string | null
  meta_description: string | null
  h1: string | null
  technology: unknown
  pages_detected: unknown
  load_time_ms: number | null
  analysis_version: string | null
  status: 'pending' | 'running' | 'completed' | 'failed'
  error_message: string | null
  analyzed_at: string | null
  created_at: string
  updated_at: string
}

export interface ScoringRule {
  id: string
  organization_id: string
  name: string
  key: string
  description: string
  category: 'website' | 'business' | 'visibility' | 'conversion' | 'contact'
  condition_config: Record<string, unknown>
  points: number
  enabled: boolean
  position: number
  created_at: string
  updated_at: string
}

export interface ProspectScoreDetail {
  id: string
  organization_id: string
  prospect_id: string
  rule_id: string | null
  rule_key: string
  explanation: string
  points: number
  matched: boolean
  created_at: string
}

// ============================================================
// Finance
// ============================================================

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired' | 'cancelled'
export type InvoiceStatus = 'draft' | 'sent' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled' | 'void'
export type PaymentMethod = 'bank_transfer' | 'card' | 'cash' | 'check' | 'other'
export type ExpenseCategory = 'software' | 'hosting' | 'contractor' | 'office' | 'travel' | 'marketing' | 'other'
export type ExpenseStatus = 'pending' | 'approved' | 'reimbursed' | 'rejected'
export type BillingInterval = 'monthly' | 'quarterly' | 'yearly' | 'custom'
export type SubscriptionStatus = 'trial' | 'active' | 'paused' | 'cancelled' | 'ended'

export interface LineItem {
  id: string
  organization_id: string
  description: string
  quantity: number
  unit_price_cents: number
  tax_rate: number
  subtotal_cents: number
  tax_cents: number
  total_cents: number
  position: number
  created_at: string
  updated_at: string
}

export interface QuoteItem extends LineItem {
  quote_id: string
}

export interface InvoiceItem extends LineItem {
  invoice_id: string
}

export interface Quote {
  id: string
  organization_id: string
  company_id: string
  project_id: string | null
  deal_id: string | null
  quote_number: string
  status: QuoteStatus
  issue_date: string
  expiry_date: string | null
  currency: string
  subtotal_cents: number
  tax_cents: number
  total_cents: number
  notes: string | null
  terms: string | null
  owner_id: string | null
  sent_at: string | null
  accepted_at: string | null
  rejected_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
  items?: QuoteItem[]
}

export interface Invoice {
  id: string
  organization_id: string
  company_id: string
  project_id: string | null
  quote_id: string | null
  invoice_number: string
  status: InvoiceStatus
  issue_date: string
  due_date: string | null
  currency: string
  subtotal_cents: number
  tax_cents: number
  total_cents: number
  amount_paid_cents: number
  amount_remaining_cents: number
  notes: string | null
  payment_terms: string | null
  sent_at: string | null
  paid_at: string | null
  voided_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
  items?: InvoiceItem[]
}

export interface Payment {
  id: string
  organization_id: string
  invoice_id: string
  amount_cents: number
  payment_date: string
  method: PaymentMethod
  reference: string | null
  notes: string | null
  reconciled: boolean
  created_by: string | null
  created_at: string
  updated_at: string
  invoice?: Pick<Invoice, 'id' | 'invoice_number' | 'company_id'> & { company?: Pick<Company, 'id' | 'name'> | null } | null
}

export interface Expense {
  id: string
  organization_id: string
  company_id: string | null
  project_id: string | null
  expense_date: string
  supplier: string | null
  category: ExpenseCategory
  description: string | null
  amount_cents: number
  tax_cents: number
  total_cents: number
  currency: string
  receipt_url: string | null
  status: ExpenseStatus
  reconciled: boolean
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
}

export interface Subscription {
  id: string
  organization_id: string
  company_id: string
  project_id: string | null
  service_name: string
  amount_cents: number
  currency: string
  billing_interval: BillingInterval
  custom_interval_days: number | null
  start_date: string
  next_billing_date: string | null
  status: SubscriptionStatus
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
}

export interface FinanceOverview {
  revenue_cents: number
  outstanding_cents: number
  overdue_cents: number
  expenses_cents: number
  mrr_cents: number
  arr_cents: number
  paid_invoice_count: number
  overdue_invoice_count: number
}

// ============================================================
// Contracts
// ============================================================

export type ContractStatus = 'draft' | 'sent' | 'signed' | 'active' | 'expired' | 'terminated' | 'cancelled'
export type RenewalType = 'none' | 'manual' | 'auto'

export interface Contract {
  id: string
  organization_id: string
  company_id: string
  project_id: string | null
  quote_id: string | null
  title: string
  reference_number: string
  status: ContractStatus
  start_date: string | null
  end_date: string | null
  value_cents: number | null
  currency: string
  renewal_type: RenewalType
  notice_period_days: number | null
  notes: string | null
  document_url: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
}

// ============================================================
// Support
// ============================================================

export type TicketCategory = 'bug' | 'change_request' | 'question' | 'maintenance' | 'billing' | 'other'
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent'
export type TicketStatus = 'new' | 'open' | 'in_progress' | 'waiting_client' | 'resolved' | 'closed'

export interface SupportTicket {
  id: string
  organization_id: string
  company_id: string | null
  project_id: string | null
  created_by: string | null
  assigned_to: string | null
  category: TicketCategory
  priority: TicketPriority
  status: TicketStatus
  subject: string
  description: string | null
  resolved_at: string | null
  closed_at: string | null
  created_at: string
  updated_at: string
  company?: Pick<Company, 'id' | 'name'> | null
  assignee?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

export interface SupportTicketMessage {
  id: string
  organization_id: string
  ticket_id: string
  author_id: string | null
  body: string
  visibility: 'internal' | 'client'
  created_at: string
  author?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

// ============================================================
// Campaigns
// ============================================================

export type CampaignStatus = 'draft' | 'active' | 'paused' | 'completed' | 'archived'
export type CampaignChannel = 'email' | 'call' | 'linkedin' | 'other'
export type CampaignTargetStatus = 'active' | 'paused' | 'replied' | 'converted' | 'unsubscribed' | 'bounced'

export interface Campaign {
  id: string
  organization_id: string
  name: string
  description: string | null
  status: CampaignStatus
  created_by: string | null
  created_at: string
  updated_at: string
  step_count?: number
  target_count?: number
}

export interface CampaignStep {
  id: string
  organization_id: string
  campaign_id: string
  step_number: number
  channel: CampaignChannel
  delay_days: number
  subject: string | null
  body: string | null
  position: number
  created_at: string
  updated_at: string
}

export interface CampaignTarget {
  id: string
  organization_id: string
  campaign_id: string
  lead_id: string | null
  contact_id: string | null
  prospect_id: string | null
  current_step: number
  status: CampaignTargetStatus
  last_contacted_at: string | null
  next_step_at: string | null
  outcome: string | null
  notes: string | null
  created_at: string
  updated_at: string
  lead?: Pick<Lead, 'id' | 'company' | 'contact'> | null
  contact?: Pick<Contact, 'id' | 'first_name' | 'last_name' | 'email'> | null
  prospect?: Pick<Prospect, 'id' | 'company_name' | 'email'> | null
}

// ============================================================
// Team
// ============================================================

export type InviteStatus = 'pending' | 'accepted' | 'revoked' | 'expired'

export interface OrganizationInvite {
  id: string
  organization_id: string
  email: string
  role: Role
  status: InviteStatus
  invited_by: string | null
  created_at: string
  accepted_at: string | null
  revoked_at: string | null
  expires_at: string
}

export interface TeamMember extends OrganizationMember {
  profile?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
  active_project_count?: number
}

// ============================================================
// Client Portal
// ============================================================

export type PortalRole = 'client_admin' | 'client_member' | 'client_viewer'
export type PortalMemberStatus = 'invited' | 'active' | 'disabled'

export interface ClientPortalMember {
  id: string
  organization_id: string
  company_id: string
  user_id: string
  role: PortalRole
  status: PortalMemberStatus
  created_at: string
  updated_at: string
  profile?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
}

// ============================================================
// Intelligence
// ============================================================

export interface SalesMetrics {
  lead_count: number
  qualified_lead_count: number
  conversion_rate: number
  open_pipeline_value_cents: number
  weighted_pipeline_value_cents: number
  won_deal_count: number
  lost_deal_count: number
  average_deal_value_cents: number
  prospect_count: number
  prospect_qualified_count: number
}

export interface DeliveryMetrics {
  active_client_count: number
  onboarding_client_count: number
  churned_client_count: number
  active_project_count: number
  overdue_project_count: number
  tasks_due_this_week: number
  overdue_task_count: number
  completion_rate: number
}

export interface SupportMetrics {
  open_ticket_count: number
  urgent_ticket_count: number
  resolved_this_month: number
  avg_resolution_hours: number
}

export interface PreAccountingSummary {
  income_cents: number
  expense_cents: number
  collected_vat_cents: number
  deductible_vat_cents: number
  net_vat_cents: number
}

export interface Worker {
  id: string
  organization_id: string
  worker_key: string
  name: string
  status: 'online' | 'busy' | 'offline' | 'error'
  version: string | null
  last_seen_at: string | null
  current_job_id: string | null
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}
