/*
# Pre-accounting + Intelligence RPCs (Jasmean OS — Phases 5, 11)

Deliberately NOT full statutory accounting: no general ledger, no FEC export, no
payroll, no tax filing. This is an estimate/export layer over the existing
payments/expenses tables for accountant handoff.

Intelligence RPCs aggregate server-side (COUNT/SUM in SQL) rather than downloading
full tables into React, per Phase 22 performance guidance.
*/

-- ============================================================
-- 1. Pre-accounting: monthly VAT estimate
-- ============================================================

CREATE OR REPLACE FUNCTION get_pre_accounting_summary(p_org_id uuid, p_year int, p_month int)
RETURNS TABLE (
  income_cents bigint,
  expense_cents bigint,
  collected_vat_cents bigint,
  deductible_vat_cents bigint,
  net_vat_cents bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_start date := make_date(p_year, p_month, 1);
  v_end date := (make_date(p_year, p_month, 1) + interval '1 month')::date;
BEGIN
  IF NOT can_view_finance(p_org_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE((SELECT SUM(amount_cents) FROM payments WHERE organization_id = p_org_id AND payment_date >= v_start AND payment_date < v_end), 0)::bigint,
    COALESCE((SELECT SUM(total_cents) FROM expenses WHERE organization_id = p_org_id AND expense_date >= v_start AND expense_date < v_end), 0)::bigint,
    COALESCE((SELECT SUM(ii.tax_cents) FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE i.organization_id = p_org_id AND i.issue_date >= v_start AND i.issue_date < v_end), 0)::bigint,
    COALESCE((SELECT SUM(tax_cents) FROM expenses WHERE organization_id = p_org_id AND expense_date >= v_start AND expense_date < v_end), 0)::bigint,
    COALESCE((SELECT SUM(ii.tax_cents) FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE i.organization_id = p_org_id AND i.issue_date >= v_start AND i.issue_date < v_end), 0)::bigint
    - COALESCE((SELECT SUM(tax_cents) FROM expenses WHERE organization_id = p_org_id AND expense_date >= v_start AND expense_date < v_end), 0)::bigint;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_pre_accounting_summary(uuid, int, int) FROM anon;
GRANT EXECUTE ON FUNCTION get_pre_accounting_summary(uuid, int, int) TO authenticated;

-- ============================================================
-- 2. Intelligence: Sales
-- ============================================================

CREATE OR REPLACE FUNCTION get_sales_metrics(p_org_id uuid)
RETURNS TABLE (
  lead_count bigint,
  qualified_lead_count bigint,
  conversion_rate numeric,
  open_pipeline_value_cents bigint,
  weighted_pipeline_value_cents bigint,
  won_deal_count bigint,
  lost_deal_count bigint,
  average_deal_value_cents numeric,
  prospect_count bigint,
  prospect_qualified_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF NOT is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM leads WHERE organization_id = p_org_id)::bigint,
    (SELECT COUNT(*) FROM leads WHERE organization_id = p_org_id AND status = 'qualified')::bigint,
    CASE WHEN (SELECT COUNT(*) FROM deals WHERE organization_id = p_org_id) = 0 THEN 0
      ELSE round(100.0 * (SELECT COUNT(*) FROM deals WHERE organization_id = p_org_id AND status = 'won') / (SELECT COUNT(*) FROM deals WHERE organization_id = p_org_id), 1)
    END,
    (SELECT COALESCE(SUM(value), 0) FROM deals WHERE organization_id = p_org_id AND status = 'open')::bigint * 100,
    (SELECT COALESCE(SUM(value * probability / 100.0), 0) FROM deals WHERE organization_id = p_org_id AND status = 'open')::bigint * 100,
    (SELECT COUNT(*) FROM deals WHERE organization_id = p_org_id AND status = 'won')::bigint,
    (SELECT COUNT(*) FROM deals WHERE organization_id = p_org_id AND status = 'lost')::bigint,
    (SELECT COALESCE(AVG(value), 0) FROM deals WHERE organization_id = p_org_id AND status = 'won') * 100,
    (SELECT COUNT(*) FROM prospects WHERE organization_id = p_org_id)::bigint,
    (SELECT COUNT(*) FROM prospects WHERE organization_id = p_org_id AND crm_status = 'added')::bigint;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_sales_metrics(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION get_sales_metrics(uuid) TO authenticated;

-- ============================================================
-- 3. Intelligence: Clients + Delivery
-- ============================================================

CREATE OR REPLACE FUNCTION get_delivery_metrics(p_org_id uuid)
RETURNS TABLE (
  active_client_count bigint,
  onboarding_client_count bigint,
  churned_client_count bigint,
  active_project_count bigint,
  overdue_project_count bigint,
  tasks_due_this_week bigint,
  overdue_task_count bigint,
  completion_rate numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF NOT is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM companies WHERE organization_id = p_org_id AND status = 'active')::bigint,
    (SELECT COUNT(*) FROM companies WHERE organization_id = p_org_id AND status = 'onboarding')::bigint,
    (SELECT COUNT(*) FROM companies WHERE organization_id = p_org_id AND status = 'churned')::bigint,
    (SELECT COUNT(*) FROM projects WHERE organization_id = p_org_id AND status IN ('planned','active','blocked','review'))::bigint,
    (SELECT COUNT(*) FROM projects WHERE organization_id = p_org_id AND status IN ('planned','active','blocked','review') AND due_date < current_date)::bigint,
    (SELECT COUNT(*) FROM project_tasks WHERE organization_id = p_org_id AND status NOT IN ('done','cancelled') AND due_date BETWEEN current_date AND current_date + 7)::bigint,
    (SELECT COUNT(*) FROM project_tasks WHERE organization_id = p_org_id AND status NOT IN ('done','cancelled') AND due_date < current_date)::bigint,
    CASE WHEN (SELECT COUNT(*) FROM project_tasks WHERE organization_id = p_org_id) = 0 THEN 0
      ELSE round(100.0 * (SELECT COUNT(*) FROM project_tasks WHERE organization_id = p_org_id AND status = 'done') / (SELECT COUNT(*) FROM project_tasks WHERE organization_id = p_org_id), 1)
    END;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_delivery_metrics(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION get_delivery_metrics(uuid) TO authenticated;

-- ============================================================
-- 4. Intelligence: Support
-- ============================================================

CREATE OR REPLACE FUNCTION get_support_metrics(p_org_id uuid)
RETURNS TABLE (
  open_ticket_count bigint,
  urgent_ticket_count bigint,
  resolved_this_month bigint,
  avg_resolution_hours numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF NOT is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM support_tickets WHERE organization_id = p_org_id AND status NOT IN ('resolved','closed'))::bigint,
    (SELECT COUNT(*) FROM support_tickets WHERE organization_id = p_org_id AND status NOT IN ('resolved','closed') AND priority = 'urgent')::bigint,
    (SELECT COUNT(*) FROM support_tickets WHERE organization_id = p_org_id AND resolved_at >= date_trunc('month', current_date))::bigint,
    (SELECT COALESCE(AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600), 0) FROM support_tickets WHERE organization_id = p_org_id AND resolved_at IS NOT NULL);
END;
$$;

REVOKE EXECUTE ON FUNCTION get_support_metrics(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION get_support_metrics(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
