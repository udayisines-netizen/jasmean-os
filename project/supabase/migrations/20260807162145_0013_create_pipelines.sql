/*
# Create pipelines and pipeline_stages tables

1. New Tables
- `pipelines`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `name` (text, not null)
  - `is_default` (boolean, default false)
  - `created_at`, `updated_at` (timestamptz)

- `pipeline_stages`
  - `id` (uuid, primary key)
  - `pipeline_id` (uuid, FK to pipelines, ON DELETE CASCADE)
  - `organization_id` (uuid, FK to organizations)
  - `name` (text, not null)
  - `position` (integer, not null) — sort order
  - `color` (text, nullable) — hex color for the column
  - `is_won_stage` (boolean, default false)
  - `is_lost_stage` (boolean, default false)
  - `created_at`, `updated_at` (timestamptz)

2. Indexes
- pipelines: organization_id
- pipeline_stages: pipeline_id, organization_id, position

3. Security
- RLS enabled on both. Org members can CRUD their own org's pipelines and stages.
*/

CREATE TABLE IF NOT EXISTS pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pipelines ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_pipelines_org_id ON pipelines (organization_id);

DROP TRIGGER IF EXISTS set_updated_at_pipelines ON pipelines;
CREATE TRIGGER set_updated_at_pipelines
  BEFORE UPDATE ON pipelines
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

CREATE TABLE IF NOT EXISTS pipeline_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id uuid NOT NULL REFERENCES pipelines(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL,
  color text,
  is_won_stage boolean NOT NULL DEFAULT false,
  is_lost_stage boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE pipeline_stages ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_pipeline_stages_pipeline_id ON pipeline_stages (pipeline_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_stages_org_id ON pipeline_stages (organization_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_stages_position ON pipeline_stages (position);

DROP TRIGGER IF EXISTS set_updated_at_pipeline_stages ON pipeline_stages;
CREATE TRIGGER set_updated_at_pipeline_stages
  BEFORE UPDATE ON pipeline_stages
  FOR EACH ROW
  EXECUTE FUNCTION trigger_set_updated_at();

-- RLS for pipelines
DROP POLICY IF EXISTS "select_org_pipelines" ON pipelines;
CREATE POLICY "select_org_pipelines"
  ON pipelines FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipelines.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_pipelines" ON pipelines;
CREATE POLICY "insert_org_pipelines"
  ON pipelines FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipelines.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_pipelines" ON pipelines;
CREATE POLICY "update_org_pipelines"
  ON pipelines FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipelines.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipelines.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_pipelines" ON pipelines;
CREATE POLICY "delete_org_pipelines"
  ON pipelines FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipelines.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

-- RLS for pipeline_stages
DROP POLICY IF EXISTS "select_org_pipeline_stages" ON pipeline_stages;
CREATE POLICY "select_org_pipeline_stages"
  ON pipeline_stages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipeline_stages.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_pipeline_stages" ON pipeline_stages;
CREATE POLICY "insert_org_pipeline_stages"
  ON pipeline_stages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipeline_stages.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_pipeline_stages" ON pipeline_stages;
CREATE POLICY "update_org_pipeline_stages"
  ON pipeline_stages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipeline_stages.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipeline_stages.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_pipeline_stages" ON pipeline_stages;
CREATE POLICY "delete_org_pipeline_stages"
  ON pipeline_stages FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = pipeline_stages.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );
