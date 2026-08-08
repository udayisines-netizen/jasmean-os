/*
# Create meetings table

1. New Tables
- `meetings`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `company_id` (uuid, FK to companies, nullable, ON DELETE SET NULL)
  - `contact_id` (uuid, FK to contacts, nullable, ON DELETE SET NULL)
  - `deal_id` (uuid, FK to deals, nullable, ON DELETE SET NULL)
  - `lead_id` (uuid, FK to leads, nullable, ON DELETE SET NULL)
  - `title` (text, not null)
  - `description` (text, nullable)
  - `scheduled_at` (timestamptz, not null)
  - `duration_minutes` (integer, default 30)
  - `location` (text, nullable)
  - `status` (text, not null, default 'scheduled') — scheduled, completed, cancelled
  - `created_by` (uuid, FK to auth.users, nullable)
  - `created_at`, `updated_at` (timestamptz)

2. Indexes
- organization_id, scheduled_at, company_id, contact_id, deal_id

3. Security
- RLS enabled. Org members can CRUD their own org's meetings.
*/

CREATE TABLE IF NOT EXISTS meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  deal_id uuid REFERENCES deals(id) ON DELETE SET NULL,
  lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  scheduled_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 30,
  location text,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_meetings_org_id ON meetings (organization_id);
CREATE INDEX IF NOT EXISTS idx_meetings_scheduled_at ON meetings (scheduled_at);
CREATE INDEX IF NOT EXISTS idx_meetings_company_id ON meetings (company_id);
CREATE INDEX IF NOT EXISTS idx_meetings_contact_id ON meetings (contact_id);
CREATE INDEX IF NOT EXISTS idx_meetings_deal_id ON meetings (deal_id);

DROP TRIGGER IF EXISTS set_updated_at_meetings ON meetings;
CREATE TRIGGER set_updated_at_meetings
  BEFORE UPDATE ON meetings
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_meetings" ON meetings;
CREATE POLICY "select_org_meetings"
  ON meetings FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = meetings.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_meetings" ON meetings;
CREATE POLICY "insert_org_meetings"
  ON meetings FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = meetings.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_meetings" ON meetings;
CREATE POLICY "update_org_meetings"
  ON meetings FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = meetings.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = meetings.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_meetings" ON meetings;
CREATE POLICY "delete_org_meetings"
  ON meetings FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = meetings.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );
