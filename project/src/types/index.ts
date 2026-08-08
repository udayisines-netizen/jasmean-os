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
  created_at: string
  updated_at: string
  owner?: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null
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
