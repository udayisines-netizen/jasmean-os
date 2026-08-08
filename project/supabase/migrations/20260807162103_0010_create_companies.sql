/*
# Create companies table

1. New Tables
- `companies`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `name` (text, not null)
  - `legal_name` (text, nullable)
  - `website` (text, nullable)
  - `industry` (text, nullable)
  - `email` (text, nullable)
  - `phone` (text, nullable)
  - `address` (text, nullable)
  - `city` (text, nullable)
  - `postal_code` (text, nullable)
  - `country` (text, nullable)
  - `linkedin_url` (text, nullable)
  - `source` (text, nullable)
  - `employee_range` (text, nullable)
  - `notes` (text, nullable)
  - `status` (text, not null, default 'prospect') — prospect, qualified, client, partner, inactive
  - `owner_id` (uuid, FK to auth.users, nullable)
  - `created_at`, `updated_at` (timestamptz)

2. Indexes
- organization_id, owner_id, status, industry, city

3. Security
- RLS enabled. Org members can CRUD their own org's companies.
*/

CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  legal_name text,
  website text,
  industry text,
  email text,
  phone text,
  address text,
  city text,
  postal_code text,
  country text,
  linkedin_url text,
  source text,
  employee_range text,
  notes text,
  status text NOT NULL DEFAULT 'prospect' CHECK (status IN ('prospect','qualified','client','partner','inactive')),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_companies_org_id ON companies (organization_id);
CREATE INDEX IF NOT EXISTS idx_companies_owner_id ON companies (owner_id);
CREATE INDEX IF NOT EXISTS idx_companies_status ON companies (status);
CREATE INDEX IF NOT EXISTS idx_companies_industry ON companies (industry);
CREATE INDEX IF NOT EXISTS idx_companies_city ON companies (city);

DROP TRIGGER IF EXISTS set_updated_at_companies ON companies;
CREATE TRIGGER set_updated_at_companies
  BEFORE UPDATE ON companies
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_companies" ON companies;
CREATE POLICY "select_org_companies"
  ON companies FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = companies.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_companies" ON companies;
CREATE POLICY "insert_org_companies"
  ON companies FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = companies.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_companies" ON companies;
CREATE POLICY "update_org_companies"
  ON companies FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = companies.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = companies.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_companies" ON companies;
CREATE POLICY "delete_org_companies"
  ON companies FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = companies.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );
