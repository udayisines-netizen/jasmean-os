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

NOTIFY pgrst, 'reload schema';
