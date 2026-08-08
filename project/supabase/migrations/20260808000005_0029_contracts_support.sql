/*
# Contracts + Support (Jasmean OS — Phases 8-9)

Contracts: operational V1, integrated into client detail. Reference numbers use the
same next_document_number() sequence introduced for Finance ('contract' doc_type).

Support: support_tickets + support_ticket_messages, with per-message internal/client
visibility so client-portal users (Phase 10) can be safely joined onto the same table
without ever seeing internal notes.
*/

-- ============================================================
-- 1. Contracts
-- ============================================================

CREATE TABLE IF NOT EXISTS contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  quote_id uuid REFERENCES quotes(id) ON DELETE SET NULL,
  title text NOT NULL,
  reference_number text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','signed','active','expired','terminated','cancelled')),
  start_date date,
  end_date date,
  value_cents bigint CHECK (value_cents IS NULL OR value_cents >= 0),
  currency text NOT NULL DEFAULT 'USD',
  renewal_type text NOT NULL DEFAULT 'none' CHECK (renewal_type IN ('none','manual','auto')),
  notice_period_days int CHECK (notice_period_days IS NULL OR notice_period_days >= 0),
  notes text,
  document_url text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, reference_number)
);

ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_contracts_org_id ON contracts (organization_id);
CREATE INDEX IF NOT EXISTS idx_contracts_company_id ON contracts (company_id);
CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts (status);
CREATE INDEX IF NOT EXISTS idx_contracts_end_date ON contracts (end_date);

DROP TRIGGER IF EXISTS set_updated_at_contracts ON contracts;
CREATE TRIGGER set_updated_at_contracts BEFORE UPDATE ON contracts FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_contracts" ON contracts;
CREATE POLICY "select_org_contracts" ON contracts FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "insert_org_contracts" ON contracts;
CREATE POLICY "insert_org_contracts" ON contracts FOR INSERT TO authenticated WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "update_org_contracts" ON contracts;
CREATE POLICY "update_org_contracts" ON contracts FOR UPDATE TO authenticated USING (can_write_crm(organization_id)) WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "delete_org_contracts" ON contracts;
CREATE POLICY "delete_org_contracts" ON contracts FOR DELETE TO authenticated USING (can_write_crm(organization_id));

-- ============================================================
-- 2. Support tickets
-- ============================================================

CREATE TABLE IF NOT EXISTS support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  category text NOT NULL DEFAULT 'question' CHECK (category IN ('bug','change_request','question','maintenance','billing','other')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','open','in_progress','waiting_client','resolved','closed')),
  subject text NOT NULL,
  description text,
  resolved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_tickets_org_id ON support_tickets (organization_id);
CREATE INDEX IF NOT EXISTS idx_tickets_company_id ON support_tickets (company_id);
CREATE INDEX IF NOT EXISTS idx_tickets_project_id ON support_tickets (project_id);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned_to ON support_tickets (assigned_to);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets (status);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON support_tickets (priority);

DROP TRIGGER IF EXISTS set_updated_at_tickets ON support_tickets;
CREATE TRIGGER set_updated_at_tickets BEFORE UPDATE ON support_tickets FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE OR REPLACE FUNCTION stamp_ticket_lifecycle_dates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'resolved' AND OLD.status <> 'resolved' THEN
    NEW.resolved_at := now();
  END IF;
  IF NEW.status = 'closed' AND OLD.status <> 'closed' THEN
    NEW.closed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_lifecycle_dates_tickets ON support_tickets;
CREATE TRIGGER stamp_lifecycle_dates_tickets
  BEFORE UPDATE ON support_tickets
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION stamp_ticket_lifecycle_dates();

DROP POLICY IF EXISTS "select_org_tickets" ON support_tickets;
CREATE POLICY "select_org_tickets" ON support_tickets FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "insert_org_tickets" ON support_tickets;
CREATE POLICY "insert_org_tickets" ON support_tickets FOR INSERT TO authenticated WITH CHECK (is_org_member(organization_id));
DROP POLICY IF EXISTS "update_org_tickets" ON support_tickets;
CREATE POLICY "update_org_tickets"
  ON support_tickets FOR UPDATE
  TO authenticated
  USING (can_write_delivery(organization_id) OR created_by = auth.uid())
  WITH CHECK (can_write_delivery(organization_id) OR created_by = auth.uid());
DROP POLICY IF EXISTS "delete_org_tickets" ON support_tickets;
CREATE POLICY "delete_org_tickets" ON support_tickets FOR DELETE TO authenticated USING (can_write_delivery(organization_id));

-- ============================================================
-- 3. Support ticket messages (internal notes vs client-visible replies)
-- ============================================================

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  body text NOT NULL,
  visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','client')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE support_ticket_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_id ON support_ticket_messages (ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_messages_org_id ON support_ticket_messages (organization_id);

DROP POLICY IF EXISTS "select_org_ticket_messages" ON support_ticket_messages;
CREATE POLICY "select_org_ticket_messages" ON support_ticket_messages FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "insert_org_ticket_messages" ON support_ticket_messages;
CREATE POLICY "insert_org_ticket_messages" ON support_ticket_messages FOR INSERT TO authenticated WITH CHECK (is_org_member(organization_id));
DROP POLICY IF EXISTS "delete_org_ticket_messages" ON support_ticket_messages;
CREATE POLICY "delete_org_ticket_messages"
  ON support_ticket_messages FOR DELETE
  TO authenticated
  USING (can_write_delivery(organization_id) OR author_id = auth.uid());

NOTIFY pgrst, 'reload schema';
