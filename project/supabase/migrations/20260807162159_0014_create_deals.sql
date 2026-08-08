/*
# Create deals table

1. New Tables
- `deals`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `company_id` (uuid, FK to companies, nullable, ON DELETE SET NULL)
  - `primary_contact_id` (uuid, FK to contacts, nullable, ON DELETE SET NULL)
  - `pipeline_id` (uuid, FK to pipelines, nullable, ON DELETE SET NULL)
  - `stage_id` (uuid, FK to pipeline_stages, nullable, ON DELETE SET NULL)
  - `title` (text, not null)
  - `value` (numeric, not null, default 0)
  - `probability` (integer, default 0) — 0-100
  - `expected_close_date` (date, nullable)
  - `owner_id` (uuid, FK to auth.users, nullable)
  - `status` (text, not null, default 'open') — open, won, lost
  - `lost_reason` (text, nullable)
  - `won_at` (timestamptz, nullable)
  - `lost_at` (timestamptz, nullable)
  - `created_at`, `updated_at` (timestamptz)

2. Indexes
- organization_id, pipeline_id, stage_id, status, owner_id, company_id

3. Security
- RLS enabled. Org members can CRUD their own org's deals.
*/

CREATE TABLE IF NOT EXISTS deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  primary_contact_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  pipeline_id uuid REFERENCES pipelines(id) ON DELETE SET NULL,
  stage_id uuid REFERENCES pipeline_stages(id) ON DELETE SET NULL,
  title text NOT NULL,
  value numeric NOT NULL DEFAULT 0,
  probability integer NOT NULL DEFAULT 0 CHECK (probability >= 0 AND probability <= 100),
  expected_close_date date,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','won','lost')),
  lost_reason text,
  won_at timestamptz,
  lost_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE deals ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_deals_org_id ON deals (organization_id);
CREATE INDEX IF NOT EXISTS idx_deals_pipeline_id ON deals (pipeline_id);
CREATE INDEX IF NOT EXISTS idx_deals_stage_id ON deals (stage_id);
CREATE INDEX IF NOT EXISTS idx_deals_status ON deals (status);
CREATE INDEX IF NOT EXISTS idx_deals_owner_id ON deals (owner_id);
CREATE INDEX IF NOT EXISTS idx_deals_company_id ON deals (company_id);

DROP TRIGGER IF EXISTS set_updated_at_deals ON deals;
CREATE TRIGGER set_updated_at_deals
  BEFORE UPDATE ON deals
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_deals" ON deals;
CREATE POLICY "select_org_deals"
  ON deals FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deals.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_deals" ON deals;
CREATE POLICY "insert_org_deals"
  ON deals FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deals.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_deals" ON deals;
CREATE POLICY "update_org_deals"
  ON deals FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deals.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deals.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_deals" ON deals;
CREATE POLICY "delete_org_deals"
  ON deals FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deals.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );
