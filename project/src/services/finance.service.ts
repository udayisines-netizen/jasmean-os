import { supabase } from '@/lib/supabase'
import { get_user_org_id } from '@/services/rpc'
import type {
  Quote, QuoteItem, QuoteStatus,
  Invoice, InvoiceItem, InvoiceStatus,
  Payment, PaymentMethod,
  Expense, ExpenseCategory, ExpenseStatus,
  Subscription, BillingInterval, SubscriptionStatus,
  FinanceOverview,
} from '@/types'

export interface LineItemInput {
  description: string
  quantity: number
  unit_price_cents: number
  tax_rate: number
  position?: number
}

export interface QuoteInput {
  company_id: string
  project_id?: string | null
  deal_id?: string | null
  status?: QuoteStatus
  issue_date?: string
  expiry_date?: string | null
  currency?: string
  notes?: string | null
  terms?: string | null
  owner_id?: string | null
}

export interface InvoiceInput {
  company_id: string
  project_id?: string | null
  status?: InvoiceStatus
  issue_date?: string
  due_date?: string | null
  currency?: string
  notes?: string | null
  payment_terms?: string | null
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser()
  return data.user?.id ?? null
}

export const financeService = {
  async getOverview(): Promise<FinanceOverview | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    await supabase.rpc('refresh_overdue_invoices', { p_org_id: orgId })
    const { data, error } = await supabase.rpc('get_finance_overview', { p_org_id: orgId })
    if (error) throw error
    return Array.isArray(data) ? (data[0] as FinanceOverview) : (data as FinanceOverview)
  },

  // ---- Quotes ----
  async listQuotes(status?: QuoteStatus | 'all'): Promise<Quote[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    let query = supabase.from('quotes').select('*, company:companies(id, name)').eq('organization_id', orgId)
    if (status && status !== 'all') query = query.eq('status', status)
    const { data, error } = await query.order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Quote[]
  },

  async getQuote(id: string): Promise<Quote | null> {
    const { data, error } = await supabase
      .from('quotes')
      .select('*, company:companies(id, name), items:quote_items(*)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    if (data?.items) data.items.sort((a: QuoteItem, b: QuoteItem) => a.position - b.position)
    return data as Quote | null
  },

  async createQuote(input: QuoteInput): Promise<Quote> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data: quoteNumber, error: numError } = await supabase.rpc('next_document_number', { p_org_id: orgId, p_doc_type: 'quote' })
    if (numError) throw numError
    const { data, error } = await supabase
      .from('quotes')
      .insert({ ...input, organization_id: orgId, quote_number: quoteNumber, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as Quote
  },

  async updateQuote(id: string, input: Partial<QuoteInput>): Promise<Quote> {
    const { data, error } = await supabase.from('quotes').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as Quote
  },

  async deleteQuote(id: string): Promise<void> {
    const { error } = await supabase.from('quotes').delete().eq('id', id)
    if (error) throw error
  },

  async setQuoteItems(quoteId: string, orgId: string, items: LineItemInput[]): Promise<void> {
    const { error: delError } = await supabase.from('quote_items').delete().eq('quote_id', quoteId)
    if (delError) throw delError
    if (items.length === 0) return
    const { error } = await supabase.from('quote_items').insert(
      items.map((item, idx) => ({ ...item, quote_id: quoteId, organization_id: orgId, position: item.position ?? idx }))
    )
    if (error) throw error
  },

  async convertQuoteToInvoice(quoteId: string): Promise<string> {
    const { data, error } = await supabase.rpc('convert_quote_to_invoice', { p_quote_id: quoteId })
    if (error) throw error
    return data as string
  },

  // ---- Invoices ----
  async listInvoices(status?: InvoiceStatus | 'all'): Promise<Invoice[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    let query = supabase.from('invoices').select('*, company:companies(id, name)').eq('organization_id', orgId)
    if (status && status !== 'all') query = query.eq('status', status)
    const { data, error } = await query.order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Invoice[]
  },

  async getInvoice(id: string): Promise<Invoice | null> {
    const { data, error } = await supabase
      .from('invoices')
      .select('*, company:companies(id, name), items:invoice_items(*)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    if (data?.items) data.items.sort((a: InvoiceItem, b: InvoiceItem) => a.position - b.position)
    return data as Invoice | null
  },

  async createInvoice(input: InvoiceInput): Promise<Invoice> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data: invoiceNumber, error: numError } = await supabase.rpc('next_document_number', { p_org_id: orgId, p_doc_type: 'invoice' })
    if (numError) throw numError
    const { data, error } = await supabase
      .from('invoices')
      .insert({ ...input, organization_id: orgId, invoice_number: invoiceNumber, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as Invoice
  },

  async updateInvoice(id: string, input: Partial<InvoiceInput>): Promise<Invoice> {
    const { data, error } = await supabase.from('invoices').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as Invoice
  },

  async deleteInvoice(id: string): Promise<void> {
    const { error } = await supabase.from('invoices').delete().eq('id', id)
    if (error) throw error
  },

  async setInvoiceItems(invoiceId: string, orgId: string, items: LineItemInput[]): Promise<void> {
    const { error: delError } = await supabase.from('invoice_items').delete().eq('invoice_id', invoiceId)
    if (delError) throw delError
    if (items.length === 0) return
    const { error } = await supabase.from('invoice_items').insert(
      items.map((item, idx) => ({ ...item, invoice_id: invoiceId, organization_id: orgId, position: item.position ?? idx }))
    )
    if (error) throw error
  },

  // ---- Payments ----
  async listPayments(invoiceId?: string): Promise<Payment[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    let query = supabase
      .from('payments')
      .select('*, invoice:invoices(id, invoice_number, company_id, company:companies(id, name))')
      .eq('organization_id', orgId)
    if (invoiceId) query = query.eq('invoice_id', invoiceId)
    const { data, error } = await query.order('payment_date', { ascending: false })
    if (error) throw error
    return (data ?? []) as Payment[]
  },

  async recordPayment(input: { invoice_id: string; amount_cents: number; payment_date?: string; method?: PaymentMethod; reference?: string | null; notes?: string | null }): Promise<Payment> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('payments')
      .insert({ ...input, organization_id: orgId, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as Payment
  },

  async deletePayment(id: string): Promise<void> {
    const { error } = await supabase.from('payments').delete().eq('id', id)
    if (error) throw error
  },

  // ---- Expenses ----
  async listExpenses(): Promise<Expense[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('expenses')
      .select('*, company:companies(id, name)')
      .eq('organization_id', orgId)
      .order('expense_date', { ascending: false })
    if (error) throw error
    return (data ?? []) as Expense[]
  },

  async createExpense(input: { company_id?: string | null; project_id?: string | null; expense_date?: string; supplier?: string | null; category?: ExpenseCategory; description?: string | null; amount_cents: number; tax_cents?: number; currency?: string; status?: ExpenseStatus; notes?: string | null }): Promise<Expense> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('expenses')
      .insert({ ...input, organization_id: orgId, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as Expense
  },

  async updateExpense(id: string, input: Partial<Expense>): Promise<Expense> {
    const { data, error } = await supabase.from('expenses').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as Expense
  },

  async deleteExpense(id: string): Promise<void> {
    const { error } = await supabase.from('expenses').delete().eq('id', id)
    if (error) throw error
  },

  // ---- Subscriptions ----
  async listSubscriptions(): Promise<Subscription[]> {
    const orgId = await get_user_org_id()
    if (!orgId) return []
    const { data, error } = await supabase
      .from('subscriptions')
      .select('*, company:companies(id, name)')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as Subscription[]
  },

  async createSubscription(input: { company_id: string; project_id?: string | null; service_name: string; amount_cents: number; currency?: string; billing_interval?: BillingInterval; custom_interval_days?: number | null; start_date?: string; next_billing_date?: string | null; status?: SubscriptionStatus; notes?: string | null }): Promise<Subscription> {
    const orgId = await get_user_org_id()
    if (!orgId) throw new Error('No organization found')
    const { data, error } = await supabase
      .from('subscriptions')
      .insert({ ...input, organization_id: orgId, created_by: await currentUserId() })
      .select()
      .single()
    if (error) throw error
    return data as Subscription
  },

  async updateSubscription(id: string, input: Partial<Subscription>): Promise<Subscription> {
    const { data, error } = await supabase.from('subscriptions').update(input).eq('id', id).select().single()
    if (error) throw error
    return data as Subscription
  },

  async deleteSubscription(id: string): Promise<void> {
    const { error } = await supabase.from('subscriptions').delete().eq('id', id)
    if (error) throw error
  },

  async getRecurringRevenue(): Promise<{ mrr_cents: number; arr_cents: number } | null> {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    const { data, error } = await supabase.rpc('get_finance_recurring_revenue', { p_org_id: orgId })
    if (error) throw error
    return Array.isArray(data) ? data[0] : data
  },

  async getPreAccountingSummary(year: number, month: number) {
    const orgId = await get_user_org_id()
    if (!orgId) return null
    const { data, error } = await supabase.rpc('get_pre_accounting_summary', { p_org_id: orgId, p_year: year, p_month: month })
    if (error) throw error
    return Array.isArray(data) ? data[0] : data
  },
}
