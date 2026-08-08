/*
# Create tags and entity_tags tables

1. New Tables
- `tags`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `name` (text, not null)
  - `color` (text, nullable) — hex color
  - `created_at` (timestamptz)
  - Unique constraint on (organization_id, name)

- `entity_tags`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `tag_id` (uuid, FK to tags, ON DELETE CASCADE)
  - `entity_type` (text, not null) — company, contact, lead, deal
  - `entity_id` (uuid, not null)
  - `created_at` (timestamptz)
  - Unique constraint on (tag_id, entity_type, entity_id)

2. Indexes
- tags: organization_id
- entity_tags: tag_id, entity_type, entity_id, organization_id

3. Security
- RLS enabled on both. Org members can CRUD their own org's tags and entity_tags.

4. Important Notes
- entity_tags is a polymorphic join table — entity_type + entity_id reference any entity.
- This allows tags to be attached to companies, contacts, leads, and deals.
*/

CREATE TABLE IF NOT EXISTS tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tags ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_org_name ON tags (organization_id, name);
CREATE INDEX IF NOT EXISTS idx_tags_org_id ON tags (organization_id);

CREATE TABLE IF NOT EXISTS entity_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('company','contact','lead','deal')),
  entity_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE entity_tags ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_entity_tags_unique ON entity_tags (tag_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_entity_tags_entity ON entity_tags (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_entity_tags_org_id ON entity_tags (organization_id);
CREATE INDEX IF NOT EXISTS idx_entity_tags_tag_id ON entity_tags (tag_id);

-- RLS for tags
DROP POLICY IF EXISTS "select_org_tags" ON tags;
CREATE POLICY "select_org_tags"
  ON tags FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_tags" ON tags;
CREATE POLICY "insert_org_tags"
  ON tags FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "update_org_tags" ON tags;
CREATE POLICY "update_org_tags"
  ON tags FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_tags" ON tags;
CREATE POLICY "delete_org_tags"
  ON tags FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

-- RLS for entity_tags
DROP POLICY IF EXISTS "select_org_entity_tags" ON entity_tags;
CREATE POLICY "select_org_entity_tags"
  ON entity_tags FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = entity_tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "insert_org_entity_tags" ON entity_tags;
CREATE POLICY "insert_org_entity_tags"
  ON entity_tags FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = entity_tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );

DROP POLICY IF EXISTS "delete_org_entity_tags" ON entity_tags;
CREATE POLICY "delete_org_entity_tags"
  ON entity_tags FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = entity_tags.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );
