/*
# Create leads table

1. New Tables
- `leads`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `company_id` (uuid, FK to companies, nullable, ON DELETE SET NULL)
  - `contact_id` (uuid, FK to contacts, nullable, ON DELETE SET NULL)
  - `source` (text, nullable)
  - `status` (text, not null, default 'new') — new, qualified, to_contact, contacted, replied, meeting, proposal, won, lost
  - `score` (integer, default 0) — 0-100 lead score
  - `estimated_value` (numeric, default 0)
  - `assigned_to` (uuid, FK to auth.users, nullable)
  - `next_action_at` (timestamptz, nullable)
  - `notes` (text, nullable)
  - `created_at`, `updated_at` (timestamptz)

2. Indexes
- organization_id, status, assigned_to, company_id, next_action_at

3. Security
- RLS enabled. Org members can CRUD their own org's leads.
*/

CREATE TABLE IF NOT EXISTS leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  source text,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','qualified','to_contact','contacted','replied','meeting','proposal','won','lost')),
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
  estimated_value numeric NOT NULL DEFAULT 0,
  assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  next_action_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_leads_org_id ON leads (organization_id);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads (status);
CREATE INDEX IF NOT EXISTS idx_leads_assigned_to ON leads (assigned_to);
CREATE INDEX IF NOT EXISTS idx_leads_company_id ON leads (company_id);
CREATE INDEX IF NOT EXISTS idx_leads_next_action ON leads (next_action_at);

DROP TRIGGER IF EXISTS set_updated_at_leads ON leads;
CREATE TRIGGER set_updated_at_leads
  BEFORE UPDATE ON leads
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_leads" ON leads;
CREATE POLICY "select_org_leads"
  ON leads FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = leads.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_leads" ON leads;
CREATE POLICY "insert_org_leads"
  ON leads FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = leads.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_leads" ON leads;
CREATE POLICY "update_org_leads"
  ON leads FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = leads.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = leads.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_leads" ON leads;
CREATE POLICY "delete_org_leads"
  ON leads FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = leads.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );
