/*
# Core RBAC hardening (Jasmean OS V1 — Phase 1)

## Problem
Migration 0023 introduced policies on organization_members/projects/project_tasks that
call is_org_member(uuid), but that function was never defined in any migration file.
The migration's own header comment claims it "already exists" — meaning it was created
directly against the live database (SQL editor / dashboard) and never captured in
version control. This is schema drift: replaying these 24 migrations against a fresh
database fails at 0023 with "function is_org_member(uuid) does not exist".

Separately, RBAC today is almost entirely a frontend illusion: outside of
organization_members (admin/owner gated) and scoring_rules (admin gated), every
CRM/Delivery table's INSERT/UPDATE/DELETE policy only checks "is an active member of
the org" with no role predicate at all. A `viewer` (or any role) can mutate companies,
contacts, leads, deals, pipelines, tags, meetings, projects and tasks directly through
the Supabase client, regardless of what src/lib/permissions.ts says the UI should allow.

## Fix
1. Define is_org_member(uuid) canonically (CREATE OR REPLACE — safe even if it already
   exists live; this makes the migration history reproducible again).
2. Add has_org_role(uuid, text[]) — generic active-member-with-role-in(...) helper.
3. Add module-scoped write helpers that mirror src/lib/permissions.ts's *.manage grants
   exactly, so the DB and frontend agree on who can write what:
   - can_write_crm: owner, admin, sales, project_manager (sales.manage / clients.manage)
   - can_write_delivery: owner, admin, project_manager (delivery.manage)
   - can_write_finance: owner, admin, finance (finance.manage) — used by Phase 4 migrations
4. Re-point every CRM/Delivery INSERT/UPDATE/DELETE policy that currently only checks
   "active member" onto the matching can_write_* helper. viewer, member and (for
   CRM tables) finance can no longer write these tables via a direct Supabase call.
5. Fix the project_manager delete mismatch: projects/project_tasks DELETE was
   is_org_admin-only (owner/admin), while the frontend already grants project_manager
   delivery.manage (which includes delete in the UI). RLS now matches the frontend.

## Security
All new functions are SECURITY DEFINER, STABLE, SET search_path = public, callable by
authenticated only (no anon execute) — same pattern as the existing is_org_admin/is_org_owner.

## Notes
- No rows are deleted, truncated, or altered. Only function definitions and policy
  definitions change (DROP POLICY IF EXISTS + CREATE POLICY, which is atomic and safe).
- Does not touch prospect_searches/prospects/website_analyses INSERT/UPDATE performed by
  the VPS worker — the worker authenticates with the service_role key, which bypasses
  RLS entirely regardless of these policy changes.
- scoring_rules/workers policies (already admin-gated / write-blocked) are untouched.
*/

-- ============================================================
-- 1. Canonical membership + role helpers
-- ============================================================

CREATE OR REPLACE FUNCTION is_org_member(org_uuid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE organization_id = org_uuid
      AND user_id = auth.uid()
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION has_org_role(org_uuid uuid, allowed_roles text[])
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE organization_id = org_uuid
      AND user_id = auth.uid()
      AND status = 'active'
      AND role = ANY(allowed_roles)
  );
$$;

-- Mirrors src/lib/permissions.ts sales.manage / clients.manage grants
CREATE OR REPLACE FUNCTION can_write_crm(org_uuid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT has_org_role(org_uuid, ARRAY['owner','admin','sales','project_manager']);
$$;

-- Mirrors src/lib/permissions.ts delivery.manage grant
CREATE OR REPLACE FUNCTION can_write_delivery(org_uuid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT has_org_role(org_uuid, ARRAY['owner','admin','project_manager']);
$$;

-- Mirrors src/lib/permissions.ts finance.manage grant (used starting Phase 4)
CREATE OR REPLACE FUNCTION can_write_finance(org_uuid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT has_org_role(org_uuid, ARRAY['owner','admin','finance']);
$$;

REVOKE EXECUTE ON FUNCTION is_org_member(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION has_org_role(uuid, text[]) FROM anon;
REVOKE EXECUTE ON FUNCTION can_write_crm(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION can_write_delivery(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION can_write_finance(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION is_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION has_org_role(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION can_write_crm(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION can_write_delivery(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION can_write_finance(uuid) TO authenticated;

-- Re-affirm the organization_members SELECT policy now that is_org_member is real
-- (idempotent — this is the same policy 0023 intended to install)
DROP POLICY IF EXISTS "select_own_org_members" ON organization_members;
CREATE POLICY "select_own_org_members"
  ON organization_members FOR SELECT
  TO authenticated
  USING (is_org_member(organization_id));

-- ============================================================
-- 2. Companies (CRM + Clients share this table)
-- ============================================================

DROP POLICY IF EXISTS "insert_org_companies" ON companies;
CREATE POLICY "insert_org_companies"
  ON companies FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_companies" ON companies;
CREATE POLICY "update_org_companies"
  ON companies FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_companies" ON companies;
CREATE POLICY "delete_org_companies"
  ON companies FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

-- ============================================================
-- 3. Contacts
-- ============================================================

DROP POLICY IF EXISTS "insert_org_contacts" ON contacts;
CREATE POLICY "insert_org_contacts"
  ON contacts FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_contacts" ON contacts;
CREATE POLICY "update_org_contacts"
  ON contacts FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_contacts" ON contacts;
CREATE POLICY "delete_org_contacts"
  ON contacts FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

-- ============================================================
-- 4. Leads
-- ============================================================

DROP POLICY IF EXISTS "insert_org_leads" ON leads;
CREATE POLICY "insert_org_leads"
  ON leads FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_leads" ON leads;
CREATE POLICY "update_org_leads"
  ON leads FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_leads" ON leads;
CREATE POLICY "delete_org_leads"
  ON leads FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

-- ============================================================
-- 5. Pipelines / pipeline_stages
-- ============================================================

DROP POLICY IF EXISTS "insert_org_pipelines" ON pipelines;
CREATE POLICY "insert_org_pipelines"
  ON pipelines FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_pipelines" ON pipelines;
CREATE POLICY "update_org_pipelines"
  ON pipelines FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_pipelines" ON pipelines;
CREATE POLICY "delete_org_pipelines"
  ON pipelines FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

DROP POLICY IF EXISTS "insert_org_pipeline_stages" ON pipeline_stages;
CREATE POLICY "insert_org_pipeline_stages"
  ON pipeline_stages FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_pipeline_stages" ON pipeline_stages;
CREATE POLICY "update_org_pipeline_stages"
  ON pipeline_stages FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_pipeline_stages" ON pipeline_stages;
CREATE POLICY "delete_org_pipeline_stages"
  ON pipeline_stages FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

-- ============================================================
-- 6. Deals
-- ============================================================

DROP POLICY IF EXISTS "insert_org_deals" ON deals;
CREATE POLICY "insert_org_deals"
  ON deals FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_deals" ON deals;
CREATE POLICY "update_org_deals"
  ON deals FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_deals" ON deals;
CREATE POLICY "delete_org_deals"
  ON deals FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

-- ============================================================
-- 7. Tags / entity_tags
-- ============================================================

DROP POLICY IF EXISTS "insert_org_tags" ON tags;
CREATE POLICY "insert_org_tags"
  ON tags FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_tags" ON tags;
CREATE POLICY "update_org_tags"
  ON tags FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_tags" ON tags;
CREATE POLICY "delete_org_tags"
  ON tags FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

DROP POLICY IF EXISTS "insert_org_entity_tags" ON entity_tags;
CREATE POLICY "insert_org_entity_tags"
  ON entity_tags FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_entity_tags" ON entity_tags;
CREATE POLICY "delete_org_entity_tags"
  ON entity_tags FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

-- ============================================================
-- 8. Meetings
-- ============================================================

DROP POLICY IF EXISTS "insert_org_meetings" ON meetings;
CREATE POLICY "insert_org_meetings"
  ON meetings FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_meetings" ON meetings;
CREATE POLICY "update_org_meetings"
  ON meetings FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "delete_org_meetings" ON meetings;
CREATE POLICY "delete_org_meetings"
  ON meetings FOR DELETE
  TO authenticated
  USING (can_write_crm(organization_id));

-- ============================================================
-- 9. Activities (insert/update only — delete stays admin/owner-only)
-- ============================================================

DROP POLICY IF EXISTS "insert_org_activities" ON activities;
CREATE POLICY "insert_org_activities"
  ON activities FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_activities" ON activities;
CREATE POLICY "update_org_activities"
  ON activities FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

-- ============================================================
-- 10. Prospecting (client-writable rows only — worker uses service_role
--     and is unaffected by RLS regardless of these policies)
-- ============================================================

DROP POLICY IF EXISTS "insert_org_prospect_searches" ON prospect_searches;
CREATE POLICY "insert_org_prospect_searches"
  ON prospect_searches FOR INSERT
  TO authenticated
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_prospect_searches" ON prospect_searches;
CREATE POLICY "update_org_prospect_searches"
  ON prospect_searches FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

DROP POLICY IF EXISTS "update_org_prospects" ON prospects;
CREATE POLICY "update_org_prospects"
  ON prospects FOR UPDATE
  TO authenticated
  USING (can_write_crm(organization_id))
  WITH CHECK (can_write_crm(organization_id));

-- ============================================================
-- 11. Projects / project_tasks — fix project_manager delete mismatch
--     and close the "any member can write" gap (was is_org_member())
-- ============================================================

DROP POLICY IF EXISTS "insert_org_projects" ON projects;
CREATE POLICY "insert_org_projects"
  ON projects FOR INSERT
  TO authenticated
  WITH CHECK (can_write_delivery(organization_id));

DROP POLICY IF EXISTS "update_org_projects" ON projects;
CREATE POLICY "update_org_projects"
  ON projects FOR UPDATE
  TO authenticated
  USING (can_write_delivery(organization_id))
  WITH CHECK (can_write_delivery(organization_id));

DROP POLICY IF EXISTS "delete_org_projects" ON projects;
CREATE POLICY "delete_org_projects"
  ON projects FOR DELETE
  TO authenticated
  USING (can_write_delivery(organization_id));

DROP POLICY IF EXISTS "insert_org_project_tasks" ON project_tasks;
CREATE POLICY "insert_org_project_tasks"
  ON project_tasks FOR INSERT
  TO authenticated
  WITH CHECK (can_write_delivery(organization_id));

DROP POLICY IF EXISTS "update_org_project_tasks" ON project_tasks;
CREATE POLICY "update_org_project_tasks"
  ON project_tasks FOR UPDATE
  TO authenticated
  USING (can_write_delivery(organization_id))
  WITH CHECK (can_write_delivery(organization_id));

DROP POLICY IF EXISTS "delete_org_project_tasks" ON project_tasks;
CREATE POLICY "delete_org_project_tasks"
  ON project_tasks FOR DELETE
  TO authenticated
  USING (can_write_delivery(organization_id));

NOTIFY pgrst, 'reload schema';
