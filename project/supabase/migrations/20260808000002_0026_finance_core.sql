/*
# Finance V1 (Jasmean OS — Phase 4)

## New Tables
- finance_number_sequences: per-org, per-doc-type, per-year counters backing safe
  organization-scoped numbering (DEV-2026-0001, FAC-2026-0001, CTR-2026-0001).
- quotes / quote_items
- invoices / invoice_items
- payments (supports partial payments against an invoice)
- expenses
- subscriptions (recurring revenue; drives MRR/ARR)

## Money
All money is stored as integer minor units (*_cents, bigint) — never numeric/float.
Line-level tax is per-line (tax_rate percentage), aggregated into quote/invoice totals
by trigger so the stored subtotal/tax/total always match the sum of their items.

## Numbering
next_document_number(org_id, doc_type) is a SECURITY DEFINER function that does a single
atomic UPSERT against finance_number_sequences (INSERT ... ON CONFLICT DO UPDATE ...
RETURNING), which Postgres serializes via row-level locking — safe under concurrent
invoice/quote creation, no client-side number generation.

## Quote -> Invoice snapshot
convert_quote_to_invoice(quote_id) copies the quote's items into a new invoicewith its
own invoice_items rows at call time. The invoice never references quote_items live, so
editing the original quote afterward cannot mutate an already-issued invoice.

## Security
- SELECT (finance.view): owner, admin, finance, viewer — via can_view_finance().
- INSERT/UPDATE/DELETE (finance.manage): owner, admin, finance — via can_write_finance()
  (defined in 0025_core_rbac_hardening.sql).
- finance_number_sequences has no client-facing write policy at all; the only way to
  advance a counter is through the SECURITY DEFINER next_document_number() function.
- Payment writes recompute the parent invoice's amount_paid/amount_remaining/status via
  trigger, so the server — not the client — is the source of truth for invoice state.
*/

-- ============================================================
-- 1. Finance-view helper (viewer can read finance, only finance/admin/owner can write)
-- ============================================================

CREATE OR REPLACE FUNCTION can_view_finance(org_uuid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT has_org_role(org_uuid, ARRAY['owner','admin','finance','viewer']);
$$;

REVOKE EXECUTE ON FUNCTION can_view_finance(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION can_view_finance(uuid) TO authenticated;

-- ============================================================
-- 2. Numbering
-- ============================================================

CREATE TABLE IF NOT EXISTS finance_number_sequences (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('quote','invoice','contract')),
  year int NOT NULL,
  last_number int NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, doc_type, year)
);

ALTER TABLE finance_number_sequences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_org_number_sequences" ON finance_number_sequences;
CREATE POLICY "select_org_number_sequences"
  ON finance_number_sequences FOR SELECT
  TO authenticated
  USING (is_org_member(organization_id));

-- No INSERT/UPDATE/DELETE policy: RLS default-denies direct client writes.
-- Only next_document_number() (SECURITY DEFINER) can advance a counter.

CREATE OR REPLACE FUNCTION next_document_number(p_org_id uuid, p_doc_type text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year int := extract(year from now())::int;
  v_next int;
  v_prefix text;
BEGIN
  IF NOT is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'Not a member of this organization';
  END IF;
  IF p_doc_type NOT IN ('quote','invoice','contract') THEN
    RAISE EXCEPTION 'Invalid document type: %', p_doc_type;
  END IF;

  v_prefix := CASE p_doc_type
    WHEN 'quote' THEN 'DEV'
    WHEN 'invoice' THEN 'FAC'
    WHEN 'contract' THEN 'CTR'
  END;

  INSERT INTO finance_number_sequences (organization_id, doc_type, year, last_number)
  VALUES (p_org_id, p_doc_type, v_year, 1)
  ON CONFLICT (organization_id, doc_type, year)
  DO UPDATE SET last_number = finance_number_sequences.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN v_prefix || '-' || v_year || '-' || lpad(v_next::text, 4, '0');
END;
$$;

REVOKE EXECUTE ON FUNCTION next_document_number(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION next_document_number(uuid, text) TO authenticated;

-- ============================================================
-- 3. Quotes
-- ============================================================

CREATE TABLE IF NOT EXISTS quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES deals(id) ON DELETE SET NULL,
  quote_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','expired','cancelled')),
  issue_date date NOT NULL DEFAULT current_date,
  expiry_date date,
  currency text NOT NULL DEFAULT 'USD',
  subtotal_cents bigint NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
  tax_cents bigint NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_cents bigint NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  notes text,
  terms text,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_at timestamptz,
  accepted_at timestamptz,
  rejected_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, quote_number)
);

ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_quotes_org_id ON quotes (organization_id);
CREATE INDEX IF NOT EXISTS idx_quotes_company_id ON quotes (company_id);
CREATE INDEX IF NOT EXISTS idx_quotes_project_id ON quotes (project_id);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes (status);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes (created_at DESC);

DROP TRIGGER IF EXISTS set_updated_at_quotes ON quotes;
CREATE TRIGGER set_updated_at_quotes BEFORE UPDATE ON quotes FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_quotes" ON quotes;
CREATE POLICY "select_org_quotes" ON quotes FOR SELECT TO authenticated USING (can_view_finance(organization_id));
DROP POLICY IF EXISTS "insert_org_quotes" ON quotes;
CREATE POLICY "insert_org_quotes" ON quotes FOR INSERT TO authenticated WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "update_org_quotes" ON quotes;
CREATE POLICY "update_org_quotes" ON quotes FOR UPDATE TO authenticated USING (can_write_finance(organization_id)) WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "delete_org_quotes" ON quotes;
CREATE POLICY "delete_org_quotes" ON quotes FOR DELETE TO authenticated USING (can_write_finance(organization_id));

CREATE TABLE IF NOT EXISTS quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  quote_id uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric(12,2) NOT NULL DEFAULT 1,
  unit_price_cents bigint NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0,
  subtotal_cents bigint NOT NULL DEFAULT 0,
  tax_cents bigint NOT NULL DEFAULT 0,
  total_cents bigint NOT NULL DEFAULT 0,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quote_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_quote_items_quote_id ON quote_items (quote_id);
CREATE INDEX IF NOT EXISTS idx_quote_items_org_id ON quote_items (organization_id);

DROP TRIGGER IF EXISTS set_updated_at_quote_items ON quote_items;
CREATE TRIGGER set_updated_at_quote_items BEFORE UPDATE ON quote_items FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_quote_items" ON quote_items;
CREATE POLICY "select_org_quote_items" ON quote_items FOR SELECT TO authenticated USING (can_view_finance(organization_id));
DROP POLICY IF EXISTS "insert_org_quote_items" ON quote_items;
CREATE POLICY "insert_org_quote_items" ON quote_items FOR INSERT TO authenticated WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "update_org_quote_items" ON quote_items;
CREATE POLICY "update_org_quote_items" ON quote_items FOR UPDATE TO authenticated USING (can_write_finance(organization_id)) WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "delete_org_quote_items" ON quote_items;
CREATE POLICY "delete_org_quote_items" ON quote_items FOR DELETE TO authenticated USING (can_write_finance(organization_id));

-- Compute line amounts before they land, and roll totals up to the parent quote.
CREATE OR REPLACE FUNCTION set_line_item_amounts()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.subtotal_cents := round(NEW.quantity * NEW.unit_price_cents);
  NEW.tax_cents := round(NEW.subtotal_cents * NEW.tax_rate / 100.0);
  NEW.total_cents := NEW.subtotal_cents + NEW.tax_cents;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_amounts_quote_items ON quote_items;
CREATE TRIGGER set_amounts_quote_items BEFORE INSERT OR UPDATE ON quote_items FOR EACH ROW EXECUTE FUNCTION set_line_item_amounts();

CREATE OR REPLACE FUNCTION recalc_quote_totals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_quote_id uuid := COALESCE(NEW.quote_id, OLD.quote_id);
BEGIN
  UPDATE quotes
  SET subtotal_cents = COALESCE((SELECT SUM(subtotal_cents) FROM quote_items WHERE quote_id = v_quote_id), 0),
      tax_cents = COALESCE((SELECT SUM(tax_cents) FROM quote_items WHERE quote_id = v_quote_id), 0),
      total_cents = COALESCE((SELECT SUM(total_cents) FROM quote_items WHERE quote_id = v_quote_id), 0)
  WHERE id = v_quote_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS recalc_totals_quote_items ON quote_items;
CREATE TRIGGER recalc_totals_quote_items AFTER INSERT OR UPDATE OR DELETE ON quote_items FOR EACH ROW EXECUTE FUNCTION recalc_quote_totals();

-- ============================================================
-- 4. Invoices
-- ============================================================

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  quote_id uuid REFERENCES quotes(id) ON DELETE SET NULL,
  invoice_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','partially_paid','paid','overdue','cancelled','void')),
  issue_date date NOT NULL DEFAULT current_date,
  due_date date,
  currency text NOT NULL DEFAULT 'USD',
  subtotal_cents bigint NOT NULL DEFAULT 0 CHECK (subtotal_cents >= 0),
  tax_cents bigint NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_cents bigint NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  amount_paid_cents bigint NOT NULL DEFAULT 0 CHECK (amount_paid_cents >= 0),
  amount_remaining_cents bigint NOT NULL DEFAULT 0 CHECK (amount_remaining_cents >= 0),
  notes text,
  payment_terms text,
  sent_at timestamptz,
  paid_at timestamptz,
  voided_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, invoice_number)
);

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_invoices_org_id ON invoices (organization_id);
CREATE INDEX IF NOT EXISTS idx_invoices_company_id ON invoices (company_id);
CREATE INDEX IF NOT EXISTS idx_invoices_project_id ON invoices (project_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices (status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices (due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices (created_at DESC);

DROP TRIGGER IF EXISTS set_updated_at_invoices ON invoices;
CREATE TRIGGER set_updated_at_invoices BEFORE UPDATE ON invoices FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_invoices" ON invoices;
CREATE POLICY "select_org_invoices" ON invoices FOR SELECT TO authenticated USING (can_view_finance(organization_id));
DROP POLICY IF EXISTS "insert_org_invoices" ON invoices;
CREATE POLICY "insert_org_invoices" ON invoices FOR INSERT TO authenticated WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "update_org_invoices" ON invoices;
CREATE POLICY "update_org_invoices" ON invoices FOR UPDATE TO authenticated USING (can_write_finance(organization_id)) WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "delete_org_invoices" ON invoices;
CREATE POLICY "delete_org_invoices" ON invoices FOR DELETE TO authenticated USING (can_write_finance(organization_id));

CREATE TABLE IF NOT EXISTS invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric(12,2) NOT NULL DEFAULT 1,
  unit_price_cents bigint NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0,
  subtotal_cents bigint NOT NULL DEFAULT 0,
  tax_cents bigint NOT NULL DEFAULT 0,
  total_cents bigint NOT NULL DEFAULT 0,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice_id ON invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_org_id ON invoice_items (organization_id);

DROP TRIGGER IF EXISTS set_updated_at_invoice_items ON invoice_items;
CREATE TRIGGER set_updated_at_invoice_items BEFORE UPDATE ON invoice_items FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_invoice_items" ON invoice_items;
CREATE POLICY "select_org_invoice_items" ON invoice_items FOR SELECT TO authenticated USING (can_view_finance(organization_id));
DROP POLICY IF EXISTS "insert_org_invoice_items" ON invoice_items;
CREATE POLICY "insert_org_invoice_items" ON invoice_items FOR INSERT TO authenticated WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "update_org_invoice_items" ON invoice_items;
CREATE POLICY "update_org_invoice_items" ON invoice_items FOR UPDATE TO authenticated USING (can_write_finance(organization_id)) WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "delete_org_invoice_items" ON invoice_items;
CREATE POLICY "delete_org_invoice_items" ON invoice_items FOR DELETE TO authenticated USING (can_write_finance(organization_id));

DROP TRIGGER IF EXISTS set_amounts_invoice_items ON invoice_items;
CREATE TRIGGER set_amounts_invoice_items BEFORE INSERT OR UPDATE ON invoice_items FOR EACH ROW EXECUTE FUNCTION set_line_item_amounts();

CREATE OR REPLACE FUNCTION recalc_invoice_totals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_invoice_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
BEGIN
  UPDATE invoices
  SET subtotal_cents = COALESCE((SELECT SUM(subtotal_cents) FROM invoice_items WHERE invoice_id = v_invoice_id), 0),
      tax_cents = COALESCE((SELECT SUM(tax_cents) FROM invoice_items WHERE invoice_id = v_invoice_id), 0),
      total_cents = COALESCE((SELECT SUM(total_cents) FROM invoice_items WHERE invoice_id = v_invoice_id), 0),
      amount_remaining_cents = GREATEST(COALESCE((SELECT SUM(total_cents) FROM invoice_items WHERE invoice_id = v_invoice_id), 0) - amount_paid_cents, 0)
  WHERE id = v_invoice_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS recalc_totals_invoice_items ON invoice_items;
CREATE TRIGGER recalc_totals_invoice_items AFTER INSERT OR UPDATE OR DELETE ON invoice_items FOR EACH ROW EXECUTE FUNCTION recalc_invoice_totals();

-- ============================================================
-- 5. Payments (partial payments, safe recompute of invoice state)
-- ============================================================

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  payment_date date NOT NULL DEFAULT current_date,
  method text NOT NULL DEFAULT 'bank_transfer' CHECK (method IN ('bank_transfer','card','cash','check','other')),
  reference text,
  notes text,
  reconciled boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_payments_org_id ON payments (organization_id);
CREATE INDEX IF NOT EXISTS idx_payments_invoice_id ON payments (invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_payment_date ON payments (payment_date);

DROP TRIGGER IF EXISTS set_updated_at_payments ON payments;
CREATE TRIGGER set_updated_at_payments BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_payments" ON payments;
CREATE POLICY "select_org_payments" ON payments FOR SELECT TO authenticated USING (can_view_finance(organization_id));
DROP POLICY IF EXISTS "insert_org_payments" ON payments;
CREATE POLICY "insert_org_payments" ON payments FOR INSERT TO authenticated WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "update_org_payments" ON payments;
CREATE POLICY "update_org_payments" ON payments FOR UPDATE TO authenticated USING (can_write_finance(organization_id)) WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "delete_org_payments" ON payments;
CREATE POLICY "delete_org_payments" ON payments FOR DELETE TO authenticated USING (can_write_finance(organization_id));

CREATE OR REPLACE FUNCTION recalc_invoice_payment_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_invoice_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  v_paid bigint;
  v_total bigint;
  v_due date;
  v_status text;
BEGIN
  SELECT COALESCE(SUM(amount_cents), 0) INTO v_paid FROM payments WHERE invoice_id = v_invoice_id;
  SELECT total_cents, due_date, status INTO v_total, v_due, v_status FROM invoices WHERE id = v_invoice_id;

  UPDATE invoices
  SET amount_paid_cents = v_paid,
      amount_remaining_cents = GREATEST(v_total - v_paid, 0),
      status = CASE
        WHEN v_status IN ('cancelled', 'void') THEN v_status
        WHEN v_total > 0 AND v_paid >= v_total THEN 'paid'
        WHEN v_paid > 0 AND v_paid < v_total THEN 'partially_paid'
        WHEN v_due IS NOT NULL AND v_due < current_date AND v_status NOT IN ('draft') THEN 'overdue'
        ELSE v_status
      END,
      paid_at = CASE WHEN v_total > 0 AND v_paid >= v_total THEN now() ELSE paid_at END
  WHERE id = v_invoice_id;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS recalc_payment_state_payments ON payments;
CREATE TRIGGER recalc_payment_state_payments AFTER INSERT OR UPDATE OR DELETE ON payments FOR EACH ROW EXECUTE FUNCTION recalc_invoice_payment_state();

-- Opportunistic overdue sweep: no cron extension is assumed available, so this is
-- called from the frontend when the Invoices/Finance Overview page loads (cheap,
-- idempotent, org-scoped) rather than relying on a background scheduler.
CREATE OR REPLACE FUNCTION refresh_overdue_invoices(p_org_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_org_member(p_org_id) THEN
    RAISE EXCEPTION 'Not a member of this organization';
  END IF;

  UPDATE invoices
  SET status = 'overdue'
  WHERE organization_id = p_org_id
    AND status IN ('sent','partially_paid')
    AND due_date IS NOT NULL
    AND due_date < current_date
    AND amount_remaining_cents > 0;
END;
$$;

REVOKE EXECUTE ON FUNCTION refresh_overdue_invoices(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION refresh_overdue_invoices(uuid) TO authenticated;

-- ============================================================
-- 6. Quote -> Invoice snapshot conversion
-- ============================================================

CREATE OR REPLACE FUNCTION convert_quote_to_invoice(p_quote_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_quote quotes;
  v_invoice_id uuid;
  v_number text;
BEGIN
  SELECT * INTO v_quote FROM quotes WHERE id = p_quote_id;
  IF v_quote.id IS NULL THEN
    RAISE EXCEPTION 'Quote not found';
  END IF;
  IF NOT can_write_finance(v_quote.organization_id) THEN
    RAISE EXCEPTION 'Not authorized to convert this quote';
  END IF;

  v_number := next_document_number(v_quote.organization_id, 'invoice');

  INSERT INTO invoices (
    organization_id, company_id, project_id, quote_id, invoice_number,
    status, issue_date, due_date, currency, notes, payment_terms, created_by
  ) VALUES (
    v_quote.organization_id, v_quote.company_id, v_quote.project_id, v_quote.id, v_number,
    'draft', current_date, current_date + interval '30 days', v_quote.currency, v_quote.notes, v_quote.terms, auth.uid()
  ) RETURNING id INTO v_invoice_id;

  INSERT INTO invoice_items (organization_id, invoice_id, description, quantity, unit_price_cents, tax_rate, position)
  SELECT v_quote.organization_id, v_invoice_id, description, quantity, unit_price_cents, tax_rate, position
  FROM quote_items
  WHERE quote_id = p_quote_id;

  RETURN v_invoice_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION convert_quote_to_invoice(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION convert_quote_to_invoice(uuid) TO authenticated;

-- ============================================================
-- 7. Expenses
-- ============================================================

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  expense_date date NOT NULL DEFAULT current_date,
  supplier text,
  category text NOT NULL DEFAULT 'other' CHECK (category IN ('software','hosting','contractor','office','travel','marketing','other')),
  description text,
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  tax_cents bigint NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_cents bigint NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  receipt_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','reimbursed','rejected')),
  reconciled boolean NOT NULL DEFAULT false,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_expenses_org_id ON expenses (organization_id);
CREATE INDEX IF NOT EXISTS idx_expenses_company_id ON expenses (company_id);
CREATE INDEX IF NOT EXISTS idx_expenses_project_id ON expenses (project_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses (category);

DROP TRIGGER IF EXISTS set_updated_at_expenses ON expenses;
CREATE TRIGGER set_updated_at_expenses BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE OR REPLACE FUNCTION set_expense_total()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.total_cents := NEW.amount_cents + NEW.tax_cents;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_total_expenses ON expenses;
CREATE TRIGGER set_total_expenses BEFORE INSERT OR UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION set_expense_total();

DROP POLICY IF EXISTS "select_org_expenses" ON expenses;
CREATE POLICY "select_org_expenses" ON expenses FOR SELECT TO authenticated USING (can_view_finance(organization_id));
DROP POLICY IF EXISTS "insert_org_expenses" ON expenses;
CREATE POLICY "insert_org_expenses" ON expenses FOR INSERT TO authenticated WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "update_org_expenses" ON expenses;
CREATE POLICY "update_org_expenses" ON expenses FOR UPDATE TO authenticated USING (can_write_finance(organization_id)) WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "delete_org_expenses" ON expenses;
CREATE POLICY "delete_org_expenses" ON expenses FOR DELETE TO authenticated USING (can_write_finance(organization_id));

-- ============================================================
-- 8. Subscriptions (recurring revenue)
-- ============================================================

CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  service_name text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  billing_interval text NOT NULL DEFAULT 'monthly' CHECK (billing_interval IN ('monthly','quarterly','yearly','custom')),
  custom_interval_days int CHECK (custom_interval_days > 0),
  start_date date NOT NULL DEFAULT current_date,
  next_billing_date date,
  status text NOT NULL DEFAULT 'trial' CHECK (status IN ('trial','active','paused','cancelled','ended')),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (billing_interval <> 'custom' OR custom_interval_days IS NOT NULL)
);

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_subscriptions_org_id ON subscriptions (organization_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_company_id ON subscriptions (company_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions (status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_next_billing ON subscriptions (next_billing_date);

DROP TRIGGER IF EXISTS set_updated_at_subscriptions ON subscriptions;
CREATE TRIGGER set_updated_at_subscriptions BEFORE UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_subscriptions" ON subscriptions;
CREATE POLICY "select_org_subscriptions" ON subscriptions FOR SELECT TO authenticated USING (can_view_finance(organization_id));
DROP POLICY IF EXISTS "insert_org_subscriptions" ON subscriptions;
CREATE POLICY "insert_org_subscriptions" ON subscriptions FOR INSERT TO authenticated WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "update_org_subscriptions" ON subscriptions;
CREATE POLICY "update_org_subscriptions" ON subscriptions FOR UPDATE TO authenticated USING (can_write_finance(organization_id)) WITH CHECK (can_write_finance(organization_id));
DROP POLICY IF EXISTS "delete_org_subscriptions" ON subscriptions;
CREATE POLICY "delete_org_subscriptions" ON subscriptions FOR DELETE TO authenticated USING (can_write_finance(organization_id));

-- ============================================================
-- 9. Finance aggregation RPCs (server-side, avoids downloading rows to count in React)
-- ============================================================

CREATE OR REPLACE FUNCTION get_finance_recurring_revenue(p_org_id uuid)
RETURNS TABLE (mrr_cents bigint, arr_cents bigint)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    COALESCE(SUM(
      CASE billing_interval
        WHEN 'monthly' THEN amount_cents
        WHEN 'quarterly' THEN round(amount_cents / 3.0)
        WHEN 'yearly' THEN round(amount_cents / 12.0)
        WHEN 'custom' THEN round(amount_cents * 30.0 / NULLIF(custom_interval_days, 0))
      END
    ), 0)::bigint AS mrr_cents,
    (COALESCE(SUM(
      CASE billing_interval
        WHEN 'monthly' THEN amount_cents
        WHEN 'quarterly' THEN round(amount_cents / 3.0)
        WHEN 'yearly' THEN round(amount_cents / 12.0)
        WHEN 'custom' THEN round(amount_cents * 30.0 / NULLIF(custom_interval_days, 0))
      END
    ), 0) * 12)::bigint AS arr_cents
  FROM subscriptions
  WHERE organization_id = p_org_id
    AND status = 'active';
$$;

REVOKE EXECUTE ON FUNCTION get_finance_recurring_revenue(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION get_finance_recurring_revenue(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION get_finance_overview(p_org_id uuid)
RETURNS TABLE (
  revenue_cents bigint,
  outstanding_cents bigint,
  overdue_cents bigint,
  expenses_cents bigint,
  mrr_cents bigint,
  arr_cents bigint,
  paid_invoice_count bigint,
  overdue_invoice_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF NOT can_view_finance(p_org_id) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE((SELECT SUM(amount_cents) FROM payments WHERE organization_id = p_org_id), 0)::bigint,
    COALESCE((SELECT SUM(amount_remaining_cents) FROM invoices WHERE organization_id = p_org_id AND status NOT IN ('cancelled','void','draft')), 0)::bigint,
    COALESCE((SELECT SUM(amount_remaining_cents) FROM invoices WHERE organization_id = p_org_id AND status = 'overdue'), 0)::bigint,
    COALESCE((SELECT SUM(total_cents) FROM expenses WHERE organization_id = p_org_id AND expense_date >= date_trunc('month', current_date)), 0)::bigint,
    (SELECT mrr_cents FROM get_finance_recurring_revenue(p_org_id)),
    (SELECT arr_cents FROM get_finance_recurring_revenue(p_org_id)),
    COALESCE((SELECT COUNT(*) FROM invoices WHERE organization_id = p_org_id AND status = 'paid'), 0)::bigint,
    COALESCE((SELECT COUNT(*) FROM invoices WHERE organization_id = p_org_id AND status = 'overdue'), 0)::bigint;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_finance_overview(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION get_finance_overview(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
