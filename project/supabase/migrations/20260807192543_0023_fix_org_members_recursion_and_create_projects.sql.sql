/*
# Fix organization_members RLS recursion + create projects & project_tasks

## 1. Fix infinite recursion on organization_members SELECT policy

### Root cause
The `select_own_org_members` policy on `organization_members` queried the same table
the policy was on, causing infinite RLS recursion: `infinite recursion detected in policy
for relation "organization_members"`. This broke every page that called `get_user_org_id()`
or any query that touched organization_members — including Pipeline.

### Fix
Replace the self-referential SELECT policy with one using the existing `is_org_member()`
SECURITY DEFINER helper (already present in the DB), which checks membership without
triggering RLS recursion.

## 2. New Tables

### projects
- id, organization_id, company_id (nullable client link), name, description
- project_type (website, saas, web_app, automation, motion, branding, maintenance, other)
- status (planned, active, blocked, review, completed, cancelled)
- priority (low, medium, high, urgent)
- owner_id, start_date, due_date, completed_at, budget, currency, progress
- created_by, created_at, updated_at

### project_tasks
- id, organization_id, project_id (CASCADE), title, description
- status (todo, in_progress, review, done, cancelled)
- priority (low, medium, high, urgent)
- assignee_id, due_date, completed_at, position
- created_by, created_at, updated_at

## 3. Security
- projects: org members SELECT/INSERT/UPDATE; org admins DELETE
- project_tasks: org members SELECT/INSERT/UPDATE; org admins DELETE
- All policies use is_org_member() (SECURITY DEFINER) to avoid recursion.

## 4. Activities extension
- Add nullable project_id column to activities (no data loss).
- Extend activity_type CHECK to include 'project_event'.

## 5. Notes
- Companies table reused as canonical client entity (no new clients table).
- No finance tables in this migration.
- No prospecting/worker tables touched.
*/

-- ============================================================
-- 1. Fix organization_members RLS recursion
-- ============================================================

-- The is_org_member function already exists; just fix the policy.
DROP POLICY IF EXISTS "select_own_org_members" ON organization_members;
CREATE POLICY "select_own_org_members"
  ON organization_members FOR SELECT
  TO authenticated
  USING (is_org_member(organization_id));

-- ============================================================
-- 2. Create projects table
-- ============================================================

CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  project_type text NOT NULL DEFAULT 'other' CHECK (project_type IN ('website','saas','web_app','automation','motion','branding','maintenance','other')),
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','blocked','review','completed','cancelled')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  start_date date,
  due_date date,
  completed_at timestamptz,
  budget numeric(12,2),
  currency text NOT NULL DEFAULT 'USD',
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_projects_org_id ON projects (organization_id);
CREATE INDEX IF NOT EXISTS idx_projects_company_id ON projects (company_id);
CREATE INDEX IF NOT EXISTS idx_projects_owner_id ON projects (owner_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects (status);
CREATE INDEX IF NOT EXISTS idx_projects_due_date ON projects (due_date);

DROP TRIGGER IF EXISTS set_updated_at_projects ON projects;
CREATE TRIGGER set_updated_at_projects
  BEFORE UPDATE ON projects
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_projects" ON projects;
CREATE POLICY "select_org_projects"
  ON projects FOR SELECT
  TO authenticated
  USING (is_org_member(organization_id));

DROP POLICY IF EXISTS "insert_org_projects" ON projects;
CREATE POLICY "insert_org_projects"
  ON projects FOR INSERT
  TO authenticated
  WITH CHECK (is_org_member(organization_id));

DROP POLICY IF EXISTS "update_org_projects" ON projects;
CREATE POLICY "update_org_projects"
  ON projects FOR UPDATE
  TO authenticated
  USING (is_org_member(organization_id))
  WITH CHECK (is_org_member(organization_id));

DROP POLICY IF EXISTS "delete_org_projects" ON projects;
CREATE POLICY "delete_org_projects"
  ON projects FOR DELETE
  TO authenticated
  USING (is_org_admin(organization_id));

-- ============================================================
-- 3. Create project_tasks table
-- ============================================================

CREATE TABLE IF NOT EXISTS project_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','review','done','cancelled')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
  assignee_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  due_date date,
  completed_at timestamptz,
  position integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE project_tasks ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_tasks_org_id ON project_tasks (organization_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON project_tasks (project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee_id ON project_tasks (assignee_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON project_tasks (status);
CREATE INDEX IF NOT EXISTS idx_tasks_position ON project_tasks (position);

DROP TRIGGER IF EXISTS set_updated_at_project_tasks ON project_tasks;
CREATE TRIGGER set_updated_at_project_tasks
  BEFORE UPDATE ON project_tasks
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

DROP POLICY IF EXISTS "select_org_project_tasks" ON project_tasks;
CREATE POLICY "select_org_project_tasks"
  ON project_tasks FOR SELECT
  TO authenticated
  USING (is_org_member(organization_id));

DROP POLICY IF EXISTS "insert_org_project_tasks" ON project_tasks;
CREATE POLICY "insert_org_project_tasks"
  ON project_tasks FOR INSERT
  TO authenticated
  WITH CHECK (is_org_member(organization_id));

DROP POLICY IF EXISTS "update_org_project_tasks" ON project_tasks;
CREATE POLICY "update_org_project_tasks"
  ON project_tasks FOR UPDATE
  TO authenticated
  USING (is_org_member(organization_id))
  WITH CHECK (is_org_member(organization_id));

DROP POLICY IF EXISTS "delete_org_project_tasks" ON project_tasks;
CREATE POLICY "delete_org_project_tasks"
  ON project_tasks FOR DELETE
  TO authenticated
  USING (is_org_admin(organization_id));

-- ============================================================
-- 4. Extend activities to support project_id
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'activities' AND column_name = 'project_id'
  ) THEN
    ALTER TABLE activities ADD COLUMN project_id uuid REFERENCES projects(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS idx_activities_project_id ON activities (project_id);
  END IF;
END $$;

-- Extend activity_type CHECK to include 'project_event'
ALTER TABLE activities DROP CONSTRAINT IF EXISTS activities_activity_type_check;
ALTER TABLE activities ADD CONSTRAINT activities_activity_type_check
  CHECK (activity_type IN ('note','call','email','meeting','task','status_change','project_event'));
