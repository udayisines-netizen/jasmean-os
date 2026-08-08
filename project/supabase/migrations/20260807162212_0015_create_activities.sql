/*
# Create activities table

1. New Tables
- `activities`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `company_id` (uuid, FK to companies, nullable, ON DELETE CASCADE)
  - `contact_id` (uuid, FK to contacts, nullable, ON DELETE CASCADE)
  - `lead_id` (uuid, FK to leads, nullable, ON DELETE CASCADE)
  - `deal_id` (uuid, FK to deals, nullable, ON DELETE CASCADE)
  - `activity_type` (text, not null) — note, call, email, meeting, task, status_change
  - `title` (text, nullable)
  - `description` (text, nullable)
  - `due_date` (timestamptz, nullable) — for tasks
  - `completed` (boolean, default false) — for tasks
  - `created_by` (uuid, FK to auth.users, nullable)
  - `created_at`, `updated_at` (timestamptz)

2. Indexes
- organization_id, company_id, contact_id, lead_id, deal_id, created_at

3. Security
- RLS enabled. Org members can SELECT/INSERT/UPDATE their own org's activities.
- DELETE restricted to org admins/owners.
*/

CREATE TABLE IF NOT EXISTS activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid REFERENCES companies(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES contacts(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES leads(id) ON DELETE CASCADE,
  deal_id uuid REFERENCES deals(id) ON DELETE CASCADE,
  activity_type text NOT NULL CHECK (activity_type IN ('note','call','email','meeting','task','status_change')),
  title text,
  description text,
  due_date timestamptz,
  completed boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE activities ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_activities_org_id ON activities (organization_id);
CREATE INDEX IF NOT EXISTS idx_activities_company_id ON activities (company_id);
CREATE INDEX IF NOT EXISTS idx_activities_contact_id ON activities (contact_id);
CREATE INDEX IF NOT EXISTS idx_activities_lead_id ON activities (lead_id);
CREATE INDEX IF NOT EXISTS idx_activities_deal_id ON activities (deal_id);
CREATE INDEX IF NOT EXISTS idx_activities_created_at ON activities (created_at DESC);

DROP TRIGGER IF EXISTS set_updated_at_activities ON activities;
CREATE TRIGGER set_updated_at_activities
  BEFORE UPDATE ON activities
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_activities" ON activities;
CREATE POLICY "select_org_activities"
  ON activities FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = activities.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_activities" ON activities;
CREATE POLICY "insert_org_activities"
  ON activities FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = activities.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_activities" ON activities;
CREATE POLICY "update_org_activities"
  ON activities FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = activities.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = activities.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_activities" ON activities;
CREATE POLICY "delete_org_activities"
  ON activities FOR DELETE
  TO authenticated
  USING (is_org_admin(organization_id));
