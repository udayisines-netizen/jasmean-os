/*
# Create organization_members table

1. New Tables
- `organization_members`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `user_id` (uuid, FK to auth.users)
  - `role` (text, not null) — one of: owner, admin, sales, project_manager, finance, member, viewer
  - `status` (text, not null, default 'invited') — one of: invited, active, disabled
  - `created_at` (timestamptz)
  - `updated_at` (timestamptz)

2. Constraints
- Unique constraint on (organization_id, user_id) — a user can only be a member of an organization once.
- CHECK constraint on role values.
- CHECK constraint on status values.

3. Indexes
- Index on organization_id for org-level queries
- Index on user_id for membership lookups

4. Security
- RLS enabled.
- SELECT: members can see all members of their own organization.
- INSERT: only owner/admin can add members.
- UPDATE: only owner/admin can change member roles/status.
- DELETE: only owner can remove members.

5. Important Notes
- This is the join table between users and organizations.
- The role column drives the entire permission system.
*/

CREATE TABLE IF NOT EXISTS organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','admin','sales','project_manager','finance','member','viewer')),
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_org_members_org_user ON organization_members (organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON organization_members (organization_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON organization_members (user_id);

DROP TRIGGER IF EXISTS set_updated_at_org_members ON organization_members;
CREATE TRIGGER set_updated_at_org_members
  BEFORE UPDATE ON organization_members
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

-- Helper: check if current user is owner or admin of a given org
CREATE OR REPLACE FUNCTION is_org_admin(org_uuid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE organization_id = org_uuid
      AND user_id = auth.uid()
      AND status = 'active'
      AND role IN ('owner','admin')
  );
$$;

-- Helper: check if current user is owner of a given org
CREATE OR REPLACE FUNCTION is_org_owner(org_uuid uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE organization_id = org_uuid
      AND user_id = auth.uid()
      AND status = 'active'
      AND role = 'owner'
  );
$$;

-- Now add the organizations SELECT policy (depends on organization_members existing)
DROP POLICY IF EXISTS "select_org_membership" ON organizations;
CREATE POLICY "select_org_membership"
  ON organizations FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organizations.id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "select_own_org_members" ON organization_members;
CREATE POLICY "select_own_org_members"
  ON organization_members FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members m
      WHERE m.organization_id = organization_members.organization_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_members" ON organization_members;
CREATE POLICY "insert_org_members"
  ON organization_members FOR INSERT
  TO authenticated
  WITH CHECK (is_org_admin(organization_id));

DROP POLICY IF EXISTS "update_org_members" ON organization_members;
CREATE POLICY "update_org_members"
  ON organization_members FOR UPDATE
  TO authenticated
  USING (is_org_admin(organization_id))
  WITH CHECK (is_org_admin(organization_id));

DROP POLICY IF EXISTS "delete_org_members" ON organization_members;
CREATE POLICY "delete_org_members"
  ON organization_members FOR DELETE
  TO authenticated
  USING (is_org_owner(organization_id));
