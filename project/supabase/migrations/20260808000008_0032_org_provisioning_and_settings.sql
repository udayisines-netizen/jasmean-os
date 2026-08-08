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

NOTIFY pgrst, 'reload schema';
