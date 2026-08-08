-- ============================================================
-- JASMEAN OS V1 — VERIFICATION SCRIPT
-- Generated 2026-08-08
-- ============================================================
--
-- READ-ONLY. No INSERT/UPDATE/DELETE/DDL anywhere in this file — safe to run
-- against production at any time, as often as you like.
--
-- Run this in the Supabase SQL Editor after MASTER_JASMEAN_OS_V1_2026_08_08.sql.
-- Every row below should show status = 'PASS'. Any 'FAIL' row identifies
-- exactly what's missing so it can be investigated before trusting the app
-- against that database.

-- ============================================================
-- 1. Tables exist
-- ============================================================
WITH expected_tables(table_name) AS (
  VALUES
    ('finance_number_sequences'), ('quotes'), ('quote_items'),
    ('invoices'), ('invoice_items'), ('payments'), ('expenses'), ('subscriptions'),
    ('contracts'), ('support_tickets'), ('support_ticket_messages'),
    ('campaigns'), ('campaign_steps'), ('campaign_targets'), ('campaign_suppressions'),
    ('organization_invites'), ('client_portal_members'), ('organization_settings')
)
SELECT
  'table exists: ' || et.table_name AS check_name,
  CASE WHEN it.table_name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
FROM expected_tables et
LEFT JOIN information_schema.tables it
  ON it.table_schema = 'public' AND it.table_name = et.table_name
ORDER BY 1;

-- ============================================================
-- 2. Key columns exist
-- ============================================================
WITH expected_columns(table_name, column_name) AS (
  VALUES
    ('companies', 'account_manager_id'), ('companies', 'became_client_at'),
    ('projects', 'visibility'), ('project_tasks', 'visibility'),
    ('quotes', 'total_cents'), ('invoices', 'amount_remaining_cents'),
    ('payments', 'reconciled'), ('expenses', 'reconciled'),
    ('subscriptions', 'billing_interval'), ('contracts', 'reference_number'),
    ('support_tickets', 'assigned_to'), ('support_ticket_messages', 'visibility'),
    ('client_portal_members', 'role'), ('organization_settings', 'default_currency')
)
SELECT
  'column exists: ' || ec.table_name || '.' || ec.column_name AS check_name,
  CASE WHEN c.column_name IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
FROM expected_columns ec
LEFT JOIN information_schema.columns c
  ON c.table_schema = 'public' AND c.table_name = ec.table_name AND c.column_name = ec.column_name
ORDER BY 1;

-- ============================================================
-- 3. Money columns are integer types, never float/numeric
-- ============================================================
SELECT
  'money column is integer type: ' || table_name || '.' || column_name AS check_name,
  CASE WHEN data_type IN ('bigint', 'integer') THEN 'PASS' ELSE 'FAIL (' || data_type || ')' END AS status
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name LIKE '%_cents'
ORDER BY 1;

-- ============================================================
-- 4. RLS is enabled on every new business table
-- ============================================================
WITH expected_tables(table_name) AS (
  VALUES
    ('finance_number_sequences'), ('quotes'), ('quote_items'),
    ('invoices'), ('invoice_items'), ('payments'), ('expenses'), ('subscriptions'),
    ('contracts'), ('support_tickets'), ('support_ticket_messages'),
    ('campaigns'), ('campaign_steps'), ('campaign_targets'), ('campaign_suppressions'),
    ('organization_invites'), ('client_portal_members'), ('organization_settings')
)
SELECT
  'RLS enabled: ' || et.table_name AS check_name,
  CASE WHEN c.relrowsecurity THEN 'PASS' ELSE 'FAIL' END AS status
FROM expected_tables et
JOIN pg_class c ON c.relname = et.table_name
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
ORDER BY 1;

-- ============================================================
-- 5. Helper functions exist
-- ============================================================
WITH expected_functions(function_name) AS (
  VALUES
    ('is_org_member'), ('has_org_role'), ('can_write_crm'), ('can_write_delivery'),
    ('can_write_finance'), ('can_view_finance'), ('next_document_number'),
    ('convert_quote_to_invoice'), ('refresh_overdue_invoices'),
    ('get_finance_overview'), ('get_finance_recurring_revenue'),
    ('get_pre_accounting_summary'), ('get_sales_metrics'), ('get_delivery_metrics'),
    ('get_support_metrics'), ('accept_organization_invite'),
    ('is_portal_member'), ('can_portal_write'), ('create_notification'), ('log_audit_event')
)
SELECT
  'function exists: ' || ef.function_name AS check_name,
  CASE WHEN p.proname IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
FROM expected_functions ef
LEFT JOIN pg_proc p ON p.proname = ef.function_name
  AND p.pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
ORDER BY 1;

-- ============================================================
-- 6. Viewer write restriction: write policies must reference a role-aware
--    helper, not a bare "any active member" check
-- ============================================================
SELECT
  'write policy is role-aware: ' || tablename || '.' || policyname AS check_name,
  CASE
    WHEN (qual || COALESCE(with_check, '')) ~ 'can_write_(crm|delivery|finance)|is_org_admin|is_org_owner|can_portal_write'
    THEN 'PASS'
    ELSE 'FAIL'
  END AS status
FROM pg_policies
WHERE schemaname = 'public'
  AND cmd IN ('INSERT', 'UPDATE', 'DELETE')
  AND tablename IN (
    'companies','contacts','leads','deals','pipelines','pipeline_stages','tags','entity_tags',
    'meetings','activities','projects','project_tasks','quotes','quote_items','invoices',
    'invoice_items','payments','expenses','subscriptions','contracts','campaigns',
    'campaign_steps','campaign_targets','campaign_suppressions'
  )
ORDER BY 1;

-- ============================================================
-- 7. Portal isolation: every portal-facing policy filters by company via
--    is_portal_member()/can_portal_write() — never a bare organization check
-- ============================================================
SELECT
  'portal policy is company-scoped: ' || tablename || '.' || policyname AS check_name,
  CASE
    WHEN (qual || COALESCE(with_check, '')) ~ 'is_portal_member|can_portal_write'
    THEN 'PASS'
    ELSE 'FAIL'
  END AS status
FROM pg_policies
WHERE schemaname = 'public'
  AND policyname LIKE 'portal_%'
ORDER BY 1;

-- ============================================================
-- 8. Numbering sequence table has no client-facing write policy
--    (should return zero rows — a row here means a write policy leaked in)
-- ============================================================
SELECT
  'finance_number_sequences has NO write policy for: ' || cmd AS check_name,
  'FAIL — unexpected write policy found' AS status
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'finance_number_sequences'
  AND cmd IN ('INSERT', 'UPDATE', 'DELETE');

-- ============================================================
-- 9. Scoring rule auto-provisioning: every organization has at least one
--    scoring rule (the gap this master SQL fixes)
-- ============================================================
SELECT
  'org has scoring rules: ' || o.name AS check_name,
  CASE WHEN COUNT(sr.id) > 0 THEN 'PASS' ELSE 'FAIL' END AS status
FROM organizations o
LEFT JOIN scoring_rules sr ON sr.organization_id = o.id
GROUP BY o.id, o.name
ORDER BY 1;

-- ============================================================
-- 10. Every organization has a settings row
-- ============================================================
SELECT
  'org has settings row: ' || o.name AS check_name,
  CASE WHEN os.organization_id IS NOT NULL THEN 'PASS' ELSE 'FAIL' END AS status
FROM organizations o
LEFT JOIN organization_settings os ON os.organization_id = o.id
ORDER BY 1;

-- ============================================================
-- 11. Security-definer functions are hardened (STABLE/VOLATILE fine either
--     way, but search_path must be pinned and anon must not have execute
--     on privileged helpers)
-- ============================================================
SELECT
  'function has pinned search_path: ' || p.proname AS check_name,
  CASE WHEN p.proconfig IS NOT NULL AND EXISTS (
    SELECT 1 FROM unnest(p.proconfig) cfg WHERE cfg LIKE 'search_path=%'
  ) THEN 'PASS' ELSE 'FAIL' END AS status
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
WHERE p.proname IN (
  'is_org_member','has_org_role','can_write_crm','can_write_delivery','can_write_finance',
  'can_view_finance','next_document_number','convert_quote_to_invoice','refresh_overdue_invoices',
  'get_finance_overview','accept_organization_invite','is_portal_member','can_portal_write',
  'create_notification','log_audit_event'
)
ORDER BY 1;

SELECT
  'anon has NO execute on: ' || p.proname AS check_name,
  CASE WHEN NOT has_function_privilege('anon', p.oid, 'EXECUTE') THEN 'PASS' ELSE 'FAIL' END AS status
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public'
WHERE p.proname IN (
  'is_org_member','has_org_role','can_write_crm','can_write_delivery','can_write_finance',
  'can_view_finance','next_document_number','convert_quote_to_invoice','refresh_overdue_invoices',
  'accept_organization_invite','is_portal_member','can_portal_write','create_notification'
)
ORDER BY 1;
