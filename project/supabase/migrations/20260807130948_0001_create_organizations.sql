/*
# Create organizations table and updated_at trigger function

1. New Functions
- `trigger_set_updated_at()`: reusable trigger function that sets updated_at = now() on row update.

2. New Tables
- `organizations`
  - `id` (uuid, primary key, auto-generated)
  - `name` (text, not null) — display name of the organization
  - `slug` (text, not null, unique) — URL-friendly identifier
  - `created_at` (timestamptz, defaults to now)
  - `updated_at` (timestamptz, defaults to now)

3. Indexes
- Unique index on `slug` for fast lookups

4. Security
- RLS enabled on `organizations`.
- SELECT policy is added in migration 0003 after organization_members exists.

5. Important Notes
- This is the top-level tenant entity. All business tables in future lots will reference `organization_id`.
- Jasmean is the first organization, created via the /setup bootstrap flow.
*/

-- Reusable updated_at trigger function
CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_slug ON organizations (slug);

DROP TRIGGER IF EXISTS set_updated_at_organizations ON organizations;
CREATE TRIGGER set_updated_at_organizations
  BEFORE UPDATE ON organizations
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();
