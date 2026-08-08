/*
# Client Portal foundation (Jasmean OS — Phase 10)

## Absolute requirement
A portal user from Company A must never access Company B, and no portal user may ever
see internal-only staff data (internal notes, other clients' finance/projects).

## Design
client_portal_members is a SEPARATE authorization surface from organization_members —
external client users are never added to organization_members, so none of the
owner/admin/sales/... RBAC logic applies to them. Every policy below checks company_id
match explicitly; there is no "all portal members of this org" shortcut, so cross-company
leakage would require a bug in every single policy simultaneously, not a single flag.

projects/project_tasks gain a `visibility` column ('internal'|'client'); portal members
only ever see rows explicitly marked 'client'. support_ticket_messages already has this
column (0029) — portal members only ever see visibility='client' messages, never
'internal'. Finance documents (quotes/invoices/contracts) don't need a visibility flag:
a portal member sees all of their own company's documents, none of anyone else's.

This migration adds the DATABASE foundation and RLS only. A separate portal-facing
frontend (its own route tree / session handling for external users, distinct from the
internal AppShell) is scoped as future work — see the final report.
*/

-- ============================================================
-- 1. client_portal_members
-- ============================================================

CREATE TABLE IF NOT EXISTS client_portal_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'client_member' CHECK (role IN ('client_admin','client_member','client_viewer')),
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id)
);

ALTER TABLE client_portal_members ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_portal_members_org_id ON client_portal_members (organization_id);
CREATE INDEX IF NOT EXISTS idx_portal_members_company_id ON client_portal_members (company_id);
CREATE INDEX IF NOT EXISTS idx_portal_members_user_id ON client_portal_members (user_id);

DROP TRIGGER IF EXISTS set_updated_at_portal_members ON client_portal_members;
CREATE TRIGGER set_updated_at_portal_members BEFORE UPDATE ON client_portal_members FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE OR REPLACE FUNCTION is_portal_member(p_company_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM client_portal_members
    WHERE company_id = p_company_id
      AND user_id = auth.uid()
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION can_portal_write(p_company_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM client_portal_members
    WHERE company_id = p_company_id
      AND user_id = auth.uid()
      AND status = 'active'
      AND role IN ('client_admin','client_member')
  );
$$;

REVOKE EXECUTE ON FUNCTION is_portal_member(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION can_portal_write(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION is_portal_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION can_portal_write(uuid) TO authenticated;

-- Staff (owner/admin only — granting external access is a sensitive action) manage
-- portal memberships. Portal users can see their own membership row(s), never anyone
-- else's, so the portal UI can render "who else at my company has access" only for
-- their own company via the company_id match, and their own role/status generally.
DROP POLICY IF EXISTS "staff_select_portal_members" ON client_portal_members;
CREATE POLICY "staff_select_portal_members" ON client_portal_members FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "staff_insert_portal_members" ON client_portal_members;
CREATE POLICY "staff_insert_portal_members" ON client_portal_members FOR INSERT TO authenticated WITH CHECK (is_org_admin(organization_id));
DROP POLICY IF EXISTS "staff_update_portal_members" ON client_portal_members;
CREATE POLICY "staff_update_portal_members" ON client_portal_members FOR UPDATE TO authenticated USING (is_org_admin(organization_id)) WITH CHECK (is_org_admin(organization_id));
DROP POLICY IF EXISTS "staff_delete_portal_members" ON client_portal_members;
CREATE POLICY "staff_delete_portal_members" ON client_portal_members FOR DELETE TO authenticated USING (is_org_admin(organization_id));
DROP POLICY IF EXISTS "portal_select_own_membership" ON client_portal_members;
CREATE POLICY "portal_select_own_membership" ON client_portal_members FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ============================================================
-- 2. Visibility flags for delivery data
-- ============================================================

ALTER TABLE projects ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','client'));
ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','client'));

-- ============================================================
-- 3. Portal read access — one policy per table, always company-scoped
-- ============================================================

DROP POLICY IF EXISTS "portal_select_own_company" ON companies;
CREATE POLICY "portal_select_own_company" ON companies FOR SELECT TO authenticated USING (is_portal_member(id));

DROP POLICY IF EXISTS "portal_select_own_projects" ON projects;
CREATE POLICY "portal_select_own_projects"
  ON projects FOR SELECT TO authenticated
  USING (visibility = 'client' AND company_id IS NOT NULL AND is_portal_member(company_id));

DROP POLICY IF EXISTS "portal_select_own_tasks" ON project_tasks;
CREATE POLICY "portal_select_own_tasks"
  ON project_tasks FOR SELECT TO authenticated
  USING (
    visibility = 'client'
    AND EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = project_tasks.project_id
        AND p.visibility = 'client'
        AND p.company_id IS NOT NULL
        AND is_portal_member(p.company_id)
    )
  );

DROP POLICY IF EXISTS "portal_select_own_quotes" ON quotes;
CREATE POLICY "portal_select_own_quotes" ON quotes FOR SELECT TO authenticated USING (is_portal_member(company_id));

DROP POLICY IF EXISTS "portal_select_own_quote_items" ON quote_items;
CREATE POLICY "portal_select_own_quote_items"
  ON quote_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM quotes q WHERE q.id = quote_items.quote_id AND is_portal_member(q.company_id)));

DROP POLICY IF EXISTS "portal_select_own_invoices" ON invoices;
CREATE POLICY "portal_select_own_invoices" ON invoices FOR SELECT TO authenticated USING (is_portal_member(company_id));

DROP POLICY IF EXISTS "portal_select_own_invoice_items" ON invoice_items;
CREATE POLICY "portal_select_own_invoice_items"
  ON invoice_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM invoices i WHERE i.id = invoice_items.invoice_id AND is_portal_member(i.company_id)));

DROP POLICY IF EXISTS "portal_select_own_contracts" ON contracts;
CREATE POLICY "portal_select_own_contracts" ON contracts FOR SELECT TO authenticated USING (is_portal_member(company_id));

DROP POLICY IF EXISTS "portal_select_own_tickets" ON support_tickets;
CREATE POLICY "portal_select_own_tickets"
  ON support_tickets FOR SELECT TO authenticated
  USING (company_id IS NOT NULL AND is_portal_member(company_id));

DROP POLICY IF EXISTS "portal_insert_own_tickets" ON support_tickets;
CREATE POLICY "portal_insert_own_tickets"
  ON support_tickets FOR INSERT TO authenticated
  WITH CHECK (
    company_id IS NOT NULL
    AND is_portal_member(company_id)
    AND EXISTS (SELECT 1 FROM companies c WHERE c.id = company_id AND c.organization_id = support_tickets.organization_id)
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS "portal_select_own_ticket_messages" ON support_ticket_messages;
CREATE POLICY "portal_select_own_ticket_messages"
  ON support_ticket_messages FOR SELECT TO authenticated
  USING (
    visibility = 'client'
    AND EXISTS (
      SELECT 1 FROM support_tickets t
      WHERE t.id = support_ticket_messages.ticket_id
        AND t.company_id IS NOT NULL
        AND is_portal_member(t.company_id)
    )
  );

DROP POLICY IF EXISTS "portal_insert_own_ticket_messages" ON support_ticket_messages;
CREATE POLICY "portal_insert_own_ticket_messages"
  ON support_ticket_messages FOR INSERT TO authenticated
  WITH CHECK (
    visibility = 'client'
    AND author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM support_tickets t
      WHERE t.id = support_ticket_messages.ticket_id
        AND t.company_id IS NOT NULL
        AND is_portal_member(t.company_id)
    )
  );

NOTIFY pgrst, 'reload schema';
