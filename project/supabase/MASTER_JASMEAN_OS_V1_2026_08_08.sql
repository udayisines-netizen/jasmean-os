-- ============================================================
-- JASMEAN OS V1 MASTER MIGRATION
-- Generated 2026-08-08
-- ============================================================
--
-- WHAT THIS FILE IS
-- This is the DELTA required to bring the CURRENT PRODUCTION Supabase database
-- (i.e. a database that already has migrations 0001-0024 from
-- project/supabase/migrations applied — organizations, profiles,
-- organization_members, notifications, audit_logs, core helper functions,
-- companies/contacts/leads/pipelines/deals/activities/tags/meetings, the
-- prospecting engine, and projects/project_tasks) up to the Jasmean OS V1
-- schema. It does NOT re-run 0001-0024: those are assumed already live. It is
-- the exact concatenation, in dependency-safe order, of migrations
-- 0025-0034 (project/supabase/migrations/20260808*.sql), which are also
-- committed to git individually for future fresh-environment reproducibility.
--
-- WHY INDEXES/RLS/GRANTS ARE NOT GROUPED INTO THEIR OWN SECTIONS 15-17
-- Each object's indexes, RLS policies, and grants are created immediately
-- after the object itself, in the same section, rather than deferred to a
-- separate later section. Moving them to the end would require every
-- CREATE POLICY/CREATE INDEX statement to be reordered after every
-- CREATE TABLE across the whole file, which is unnecessary risk for a
-- production database — the colocated ordering is guaranteed dependency-safe
-- and is exactly what was tested. Sections 01-14 below map 1:1 to source
-- migration files; a table listing which section covers indexes/RLS/grants
-- for each object is included as a comment before that object.
--
-- SAFETY
-- No DROP TABLE, no TRUNCATE, no DELETE, no data loss of any kind.
-- CREATE TABLE IF NOT EXISTS / ADD COLUMN IF NOT EXISTS / CREATE OR REPLACE
-- FUNCTION / DROP POLICY IF EXISTS + CREATE POLICY throughout. Existing rows
-- in companies, contacts, leads, deals, projects, prospects, prospect_searches,
-- scoring_rules, workers, and every other existing table are untouched.
--
-- This script is transaction-safe: every statement in it can run inside a
-- single BEGIN/COMMIT block (no CREATE INDEX CONCURRENTLY, no ALTER TYPE ...
-- ADD VALUE used mid-transaction, no other non-transactional DDL).

BEGIN;


-- ============================================================
-- 01 CORE SECURITY HELPERS + 02 ORGANIZATION / RBAC
-- Source: 20260808000001_0025_core_rbac_hardening.sql
-- Canonical is_org_member/has_org_role/can_write_crm/can_write_delivery/
-- can_write_finance helpers, plus role-aware RLS hardening applied in place
-- across companies/contacts/leads/pipelines/deals/tags/meetings/activities/
-- prospecting/projects/project_tasks (indexes and grants for these tables
-- already exist from 0001-0024; only their INSERT/UPDATE/DELETE policies are
-- re-pointed onto the new helpers here).
-- ============================================================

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



-- ============================================================
-- 03 CRM / CLIENTS (extension) + 05 FINANCE
-- Source: 20260808000002_0026_finance_core.sql
-- quotes, quote_items, invoices, invoice_items, payments, expenses,
-- subscriptions, finance_number_sequences + next_document_number(),
-- convert_quote_to_invoice(), get_finance_overview(),
-- get_finance_recurring_revenue(). Indexes/RLS/grants colocated per table.
-- ============================================================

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



-- ============================================================
-- 03 CRM / CLIENTS
-- Source: 20260808000003_0027_clients_extension.sql
-- Adds account_manager_id, lifecycle dates, billing metadata to companies.
-- ============================================================

/*
# Clients extension (Jasmean OS — Phase 2)

Companies remains the single canonical client/business entity (no duplicate clients
table). This migration adds the columns the existing Client detail page's Overview/
Finance tabs need: an account manager distinct from the deal owner, lifecycle dates,
and basic billing metadata.

All columns are nullable additions via ADD COLUMN IF NOT EXISTS — no data loss, no
rewrite of existing rows.
*/

ALTER TABLE companies ADD COLUMN IF NOT EXISTS account_manager_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS service_relationship text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS onboarding_date date;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contract_start_date date;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contract_end_date date;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS became_client_at timestamptz;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS churned_at timestamptz;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS billing_email text;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS payment_terms_days int;

CREATE INDEX IF NOT EXISTS idx_companies_account_manager_id ON companies (account_manager_id);

-- Stamp lifecycle timestamps automatically when status transitions, so
-- "how long has this client been active" / "when did they churn" is queryable
-- without relying on every caller to remember to set it.
CREATE OR REPLACE FUNCTION stamp_company_lifecycle_dates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('onboarding','active') AND OLD.status NOT IN ('onboarding','active') AND NEW.became_client_at IS NULL THEN
    NEW.became_client_at := now();
  END IF;
  IF NEW.status = 'churned' AND OLD.status <> 'churned' THEN
    NEW.churned_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_lifecycle_dates_companies ON companies;
CREATE TRIGGER stamp_lifecycle_dates_companies
  BEFORE UPDATE ON companies
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION stamp_company_lifecycle_dates();



-- ============================================================
-- 07 TEAM
-- Source: 20260808000004_0028_team_invites.sql
-- organization_invites + accept_organization_invite().
-- ============================================================

/*
# Team invites (Jasmean OS — Phase 6)

organization_members.user_id is NOT NULL (FK to auth.users) by design, so a person who
does not yet have an account cannot be represented there. Rather than weakening that FK
or writing to auth.users directly from SQL (unsupported/risky), invitations are modeled
as their own lightweight, email-keyed table. When the invited person signs up (or if
they already have an account) and calls accept_organization_invite(), the app creates
their real organization_members row.

Actual email delivery is an external dependency (no email provider is configured in
this environment) — see the Team page for where this is surfaced to the admin instead
of silently pretending an email was sent.
*/

CREATE TABLE IF NOT EXISTS organization_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','sales','project_manager','finance','member','viewer')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked','expired')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days')
);

ALTER TABLE organization_invites ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_org_invites_org_id ON organization_invites (organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_invites_pending_email ON organization_invites (organization_id, lower(email)) WHERE status = 'pending';

DROP POLICY IF EXISTS "select_org_invites" ON organization_invites;
CREATE POLICY "select_org_invites" ON organization_invites FOR SELECT TO authenticated USING (is_org_admin(organization_id));
DROP POLICY IF EXISTS "insert_org_invites" ON organization_invites;
CREATE POLICY "insert_org_invites" ON organization_invites FOR INSERT TO authenticated WITH CHECK (is_org_admin(organization_id));
DROP POLICY IF EXISTS "update_org_invites" ON organization_invites;
CREATE POLICY "update_org_invites" ON organization_invites FOR UPDATE TO authenticated USING (is_org_admin(organization_id)) WITH CHECK (is_org_admin(organization_id));
DROP POLICY IF EXISTS "delete_org_invites" ON organization_invites;
CREATE POLICY "delete_org_invites" ON organization_invites FOR DELETE TO authenticated USING (is_org_admin(organization_id));

CREATE OR REPLACE FUNCTION accept_organization_invite(p_invite_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite organization_invites;
  v_user_email text;
  v_member_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email INTO v_user_email FROM auth.users WHERE id = auth.uid();

  SELECT * INTO v_invite FROM organization_invites WHERE id = p_invite_id AND status = 'pending';
  IF v_invite.id IS NULL THEN
    RAISE EXCEPTION 'Invite not found or already used';
  END IF;
  IF v_invite.expires_at < now() THEN
    UPDATE organization_invites SET status = 'expired' WHERE id = p_invite_id;
    RAISE EXCEPTION 'Invite has expired';
  END IF;
  IF v_user_email IS NULL OR lower(v_user_email) <> lower(v_invite.email) THEN
    RAISE EXCEPTION 'This invite was sent to a different email address';
  END IF;

  INSERT INTO organization_members (organization_id, user_id, role, status)
  VALUES (v_invite.organization_id, auth.uid(), v_invite.role, 'active')
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'
  RETURNING id INTO v_member_id;

  UPDATE organization_invites SET status = 'accepted', accepted_at = now() WHERE id = p_invite_id;

  RETURN v_member_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION accept_organization_invite(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION accept_organization_invite(uuid) TO authenticated;

-- Lets an invited (not-yet-a-member) user see invites addressed to their own email,
-- so the app can show "you've been invited to X" on first login without exposing
-- other organizations' invites.
-- Uses auth.jwt() rather than a direct SELECT against auth.users: the authenticated
-- role is not granted table-level access to auth.users outside SECURITY DEFINER
-- functions, but the JWT's email claim is always readable by its own owner.
DROP POLICY IF EXISTS "select_own_pending_invites" ON organization_invites;
CREATE POLICY "select_own_pending_invites"
  ON organization_invites FOR SELECT
  TO authenticated
  USING (
    status = 'pending'
    AND lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );



-- ============================================================
-- 09 CONTRACTS + 10 SUPPORT
-- Source: 20260808000005_0029_contracts_support.sql
-- contracts, support_tickets, support_ticket_messages.
-- ============================================================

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



-- ============================================================
-- 08 CAMPAIGNS
-- Source: 20260808000006_0030_campaigns.sql
-- campaigns, campaign_steps, campaign_targets, campaign_suppressions.
-- ============================================================

/*
# Campaigns (Jasmean OS — Phase 7)

Internal sales/outreach coordination only — no bulk SMTP, no sending from the frontend.
campaigns -> campaign_steps (a sequence template) -> campaign_targets (a lead/contact/
prospect enrolled in that sequence, tracked manually through the flow). A suppression
list gives a simple per-org do-not-contact mechanism that future provider integrations
can also honor.
*/

CREATE TABLE IF NOT EXISTS campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','completed','archived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_campaigns_org_id ON campaigns (organization_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns (status);

DROP TRIGGER IF EXISTS set_updated_at_campaigns ON campaigns;
CREATE TRIGGER set_updated_at_campaigns BEFORE UPDATE ON campaigns FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_campaigns" ON campaigns;
CREATE POLICY "select_org_campaigns" ON campaigns FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "insert_org_campaigns" ON campaigns;
CREATE POLICY "insert_org_campaigns" ON campaigns FOR INSERT TO authenticated WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "update_org_campaigns" ON campaigns;
CREATE POLICY "update_org_campaigns" ON campaigns FOR UPDATE TO authenticated USING (can_write_crm(organization_id)) WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "delete_org_campaigns" ON campaigns;
CREATE POLICY "delete_org_campaigns" ON campaigns FOR DELETE TO authenticated USING (can_write_crm(organization_id));

CREATE TABLE IF NOT EXISTS campaign_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  step_number int NOT NULL,
  channel text NOT NULL DEFAULT 'email' CHECK (channel IN ('email','call','linkedin','other')),
  delay_days int NOT NULL DEFAULT 0 CHECK (delay_days >= 0),
  subject text,
  body text,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, step_number)
);

ALTER TABLE campaign_steps ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_campaign_steps_campaign_id ON campaign_steps (campaign_id);

DROP TRIGGER IF EXISTS set_updated_at_campaign_steps ON campaign_steps;
CREATE TRIGGER set_updated_at_campaign_steps BEFORE UPDATE ON campaign_steps FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_campaign_steps" ON campaign_steps;
CREATE POLICY "select_org_campaign_steps" ON campaign_steps FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "insert_org_campaign_steps" ON campaign_steps;
CREATE POLICY "insert_org_campaign_steps" ON campaign_steps FOR INSERT TO authenticated WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "update_org_campaign_steps" ON campaign_steps;
CREATE POLICY "update_org_campaign_steps" ON campaign_steps FOR UPDATE TO authenticated USING (can_write_crm(organization_id)) WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "delete_org_campaign_steps" ON campaign_steps;
CREATE POLICY "delete_org_campaign_steps" ON campaign_steps FOR DELETE TO authenticated USING (can_write_crm(organization_id));

CREATE TABLE IF NOT EXISTS campaign_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES contacts(id) ON DELETE CASCADE,
  prospect_id uuid REFERENCES prospects(id) ON DELETE CASCADE,
  current_step int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','replied','converted','unsubscribed','bounced')),
  last_contacted_at timestamptz,
  next_step_at timestamptz,
  outcome text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(lead_id, contact_id, prospect_id) = 1)
);

ALTER TABLE campaign_targets ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_campaign_targets_campaign_id ON campaign_targets (campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_targets_lead_id ON campaign_targets (lead_id);
CREATE INDEX IF NOT EXISTS idx_campaign_targets_contact_id ON campaign_targets (contact_id);
CREATE INDEX IF NOT EXISTS idx_campaign_targets_prospect_id ON campaign_targets (prospect_id);
CREATE INDEX IF NOT EXISTS idx_campaign_targets_status ON campaign_targets (status);

DROP TRIGGER IF EXISTS set_updated_at_campaign_targets ON campaign_targets;
CREATE TRIGGER set_updated_at_campaign_targets BEFORE UPDATE ON campaign_targets FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_campaign_targets" ON campaign_targets;
CREATE POLICY "select_org_campaign_targets" ON campaign_targets FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "insert_org_campaign_targets" ON campaign_targets;
CREATE POLICY "insert_org_campaign_targets" ON campaign_targets FOR INSERT TO authenticated WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "update_org_campaign_targets" ON campaign_targets;
CREATE POLICY "update_org_campaign_targets" ON campaign_targets FOR UPDATE TO authenticated USING (can_write_crm(organization_id)) WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "delete_org_campaign_targets" ON campaign_targets;
CREATE POLICY "delete_org_campaign_targets" ON campaign_targets FOR DELETE TO authenticated USING (can_write_crm(organization_id));

CREATE TABLE IF NOT EXISTS campaign_suppressions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, email)
);

ALTER TABLE campaign_suppressions ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_campaign_suppressions_org_id ON campaign_suppressions (organization_id);

DROP POLICY IF EXISTS "select_org_campaign_suppressions" ON campaign_suppressions;
CREATE POLICY "select_org_campaign_suppressions" ON campaign_suppressions FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "insert_org_campaign_suppressions" ON campaign_suppressions;
CREATE POLICY "insert_org_campaign_suppressions" ON campaign_suppressions FOR INSERT TO authenticated WITH CHECK (can_write_crm(organization_id));
DROP POLICY IF EXISTS "delete_org_campaign_suppressions" ON campaign_suppressions;
CREATE POLICY "delete_org_campaign_suppressions" ON campaign_suppressions FOR DELETE TO authenticated USING (can_write_crm(organization_id));



-- ============================================================
-- 11 CLIENT PORTAL + 12 PROSPECTING (visibility columns)
-- Source: 20260808000007_0031_client_portal.sql
-- client_portal_members, is_portal_member()/can_portal_write(), visibility
-- column on projects/project_tasks, company-scoped portal SELECT/INSERT
-- policies on companies/projects/project_tasks/quotes/quote_items/invoices/
-- invoice_items/contracts/support_tickets/support_ticket_messages.
-- ============================================================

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



-- ============================================================
-- 02 ORGANIZATION / RBAC (provisioning fix) + 13 SETTINGS
-- Source: 20260808000008_0032_org_provisioning_and_settings.sql
-- Fixes scoring-rule auto-provisioning gap (new orgs never got seeded
-- scoring rules); adds organization_settings.
-- ============================================================

/*
# Fix scoring-rule auto-provisioning + add organization_settings (Jasmean OS — Phase 1/13)

## Bug found during audit
trigger_seed_pipeline_on_org_create() (0018) only calls seed_default_pipeline() on new
organizations. seed_default_scoring_rules() (0019) exists but is never invoked by that
trigger — it was only ever run once, ad hoc, for organizations that already existed at
the time migration 0021 was written (a one-off backfill INSERT). Every organization
created after that point silently gets NO scoring rules, so Prospecting's scoring
feature is dark for them with no error surfaced anywhere. This redefines the trigger
function (CREATE OR REPLACE — same trigger, no new trigger object) to call both seeders.

## organization_settings
A single settings row per org (workspace defaults) backing the Settings module —
default currency, default invoice payment terms, and notification toggles. Auto-
provisioned by the same trigger so it always exists once an org exists.
*/

CREATE OR REPLACE FUNCTION trigger_seed_pipeline_on_org_create()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM seed_default_pipeline(NEW.id);
  PERFORM seed_default_scoring_rules(NEW.id);
  INSERT INTO organization_settings (organization_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

-- Backfill: give every existing organization that is missing its scoring rule catalog
-- (any org created after 0021 ran, or before it if the backfill somehow missed them)
-- the same default rules. ON CONFLICT DO NOTHING inside seed_default_scoring_rules
-- means this is safe to run against orgs that already have custom/seeded rules.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT id FROM organizations LOOP
    PERFORM seed_default_scoring_rules(r.id);
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS organization_settings (
  organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  default_currency text NOT NULL DEFAULT 'USD',
  default_payment_terms_days int NOT NULL DEFAULT 30,
  notify_invoice_overdue boolean NOT NULL DEFAULT true,
  notify_task_overdue boolean NOT NULL DEFAULT true,
  notify_ticket_assigned boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE organization_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_updated_at_org_settings ON organization_settings;
CREATE TRIGGER set_updated_at_org_settings BEFORE UPDATE ON organization_settings FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_settings" ON organization_settings;
CREATE POLICY "select_org_settings" ON organization_settings FOR SELECT TO authenticated USING (is_org_member(organization_id));
DROP POLICY IF EXISTS "update_org_settings" ON organization_settings;
CREATE POLICY "update_org_settings" ON organization_settings FOR UPDATE TO authenticated USING (is_org_admin(organization_id)) WITH CHECK (is_org_admin(organization_id));

-- Backfill settings rows for existing organizations that predate this table.
INSERT INTO organization_settings (organization_id)
SELECT id FROM organizations
ON CONFLICT (organization_id) DO NOTHING;



-- ============================================================
-- 06 PRE-ACCOUNTING + 14 DASHBOARD / INTELLIGENCE RPC
-- Source: 20260808000009_0033_pre_accounting_and_intelligence.sql
-- get_pre_accounting_summary(), get_sales_metrics(), get_delivery_metrics(),
-- get_support_metrics().
-- ============================================================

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



-- ============================================================
-- 13 NOTIFICATIONS / AUDIT
-- Source: 20260808000010_0034_notifications_and_audit.sql
-- create_notification(), log_audit_event(), and triggers for quote
-- accepted/rejected, invoice paid/overdue, payment recorded, ticket
-- assigned/closed, project completed, member role/status changed.
-- ============================================================

/*
# Generic notifications + audit logging (Jasmean OS — Phases 12, 16)

## Problem found during audit
notifications (0004) has SELECT/UPDATE (own row) policies but no INSERT policy and no
SECURITY DEFINER function that creates a row — nothing in the system has ever been able
to produce a notification. audit_logs (0005) is real but only prospecting writes to it
via log_prospecting_audit() (0022); no CRM/Delivery/Finance mutation is audited.

## Fix
- create_notification(): generic SECURITY DEFINER insert, org-scoped, used by triggers
  below (not exposed for arbitrary use — see grants).
- log_audit_event(): generalizes log_prospecting_audit() into a table-agnostic helper.
- A small, deliberately non-spammy set of triggers for the events explicitly called out
  as useful: quote accepted/rejected, invoice paid/overdue, payment recorded, ticket
  assigned, ticket closed, project completed, role changed. No "record read" logging,
  no per-field-change diffing.
*/

CREATE OR REPLACE FUNCTION create_notification(p_org_id uuid, p_user_id uuid, p_title text, p_body text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO notifications (organization_id, user_id, title, body)
  VALUES (p_org_id, p_user_id, p_title, p_body)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION log_audit_event(p_org_id uuid, p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb DEFAULT '{}'::jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (p_org_id, auth.uid(), p_action, p_entity_type, p_entity_id, p_metadata)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- create_notification is only ever called from trigger functions below (SECURITY
-- DEFINER context), never directly by the client — no authenticated/anon grant.
-- log_audit_event IS safe for direct client use (mirrors log_prospecting_audit's
-- existing exposure) since it always stamps auth.uid() itself.
REVOKE EXECUTE ON FUNCTION create_notification(uuid, uuid, text, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION log_audit_event(uuid, text, text, uuid, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION log_audit_event(uuid, text, text, uuid, jsonb) TO authenticated;

-- ============================================================
-- Quotes: accepted / rejected
-- ============================================================

CREATE OR REPLACE FUNCTION audit_quote_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'accepted' AND OLD.status <> 'accepted' THEN
    NEW.accepted_at := now();
    PERFORM log_audit_event(NEW.organization_id, 'quote.accepted', 'quote', NEW.id, jsonb_build_object('quote_number', NEW.quote_number));
    IF NEW.owner_id IS NOT NULL THEN
      PERFORM create_notification(NEW.organization_id, NEW.owner_id, 'Quote accepted', NEW.quote_number || ' was accepted by the client.');
    END IF;
  ELSIF NEW.status = 'rejected' AND OLD.status <> 'rejected' THEN
    NEW.rejected_at := now();
    PERFORM log_audit_event(NEW.organization_id, 'quote.rejected', 'quote', NEW.id, jsonb_build_object('quote_number', NEW.quote_number));
    IF NEW.owner_id IS NOT NULL THEN
      PERFORM create_notification(NEW.organization_id, NEW.owner_id, 'Quote rejected', NEW.quote_number || ' was rejected by the client.');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_status_change_quotes ON quotes;
CREATE TRIGGER audit_status_change_quotes
  BEFORE UPDATE ON quotes
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_quote_status_change();

-- ============================================================
-- Invoices: paid / overdue
-- ============================================================

CREATE OR REPLACE FUNCTION audit_invoice_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'paid' AND OLD.status <> 'paid' THEN
    PERFORM log_audit_event(NEW.organization_id, 'invoice.paid', 'invoice', NEW.id, jsonb_build_object('invoice_number', NEW.invoice_number, 'total_cents', NEW.total_cents));
  ELSIF NEW.status = 'overdue' AND OLD.status <> 'overdue' THEN
    PERFORM log_audit_event(NEW.organization_id, 'invoice.overdue', 'invoice', NEW.id, jsonb_build_object('invoice_number', NEW.invoice_number));
    IF NEW.created_by IS NOT NULL THEN
      PERFORM create_notification(NEW.organization_id, NEW.created_by, 'Invoice overdue', NEW.invoice_number || ' is now overdue.');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_status_change_invoices ON invoices;
CREATE TRIGGER audit_status_change_invoices
  AFTER UPDATE ON invoices
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_invoice_status_change();

-- ============================================================
-- Payments recorded
-- ============================================================

CREATE OR REPLACE FUNCTION audit_payment_recorded()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM log_audit_event(NEW.organization_id, 'payment.recorded', 'payment', NEW.id, jsonb_build_object('invoice_id', NEW.invoice_id, 'amount_cents', NEW.amount_cents));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_recorded_payments ON payments;
CREATE TRIGGER audit_recorded_payments AFTER INSERT ON payments FOR EACH ROW EXECUTE FUNCTION audit_payment_recorded();

-- ============================================================
-- Support tickets: assigned / closed
-- ============================================================

CREATE OR REPLACE FUNCTION audit_ticket_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL THEN
    PERFORM log_audit_event(NEW.organization_id, 'ticket.assigned', 'support_ticket', NEW.id, jsonb_build_object('subject', NEW.subject));
    PERFORM create_notification(NEW.organization_id, NEW.assigned_to, 'Ticket assigned to you', NEW.subject);
  END IF;
  IF NEW.status = 'closed' AND OLD.status <> 'closed' THEN
    PERFORM log_audit_event(NEW.organization_id, 'ticket.closed', 'support_ticket', NEW.id, jsonb_build_object('subject', NEW.subject));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_change_tickets ON support_tickets;
CREATE TRIGGER audit_change_tickets
  AFTER UPDATE ON support_tickets
  FOR EACH ROW
  WHEN (NEW.assigned_to IS DISTINCT FROM OLD.assigned_to OR NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_ticket_change();

-- ============================================================
-- Projects: completed
-- ============================================================

CREATE OR REPLACE FUNCTION audit_project_completed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    NEW.completed_at := now();
    PERFORM log_audit_event(NEW.organization_id, 'project.completed', 'project', NEW.id, jsonb_build_object('name', NEW.name));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_completed_projects ON projects;
CREATE TRIGGER audit_completed_projects
  BEFORE UPDATE ON projects
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_project_completed();

-- ============================================================
-- organization_members: role changed
-- ============================================================

CREATE OR REPLACE FUNCTION audit_member_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    PERFORM log_audit_event(NEW.organization_id, 'member.role_changed', 'organization_member', NEW.id, jsonb_build_object('old_role', OLD.role, 'new_role', NEW.role));
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM log_audit_event(NEW.organization_id, 'member.status_changed', 'organization_member', NEW.id, jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_role_change_members ON organization_members;
CREATE TRIGGER audit_role_change_members
  AFTER UPDATE ON organization_members
  FOR EACH ROW
  WHEN (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_member_role_change();



COMMIT;

NOTIFY pgrst, 'reload schema';
