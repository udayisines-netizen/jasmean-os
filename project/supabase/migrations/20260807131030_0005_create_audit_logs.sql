/*
# Create audit_logs table

1. New Tables
- `audit_logs`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `user_id` (uuid, FK to auth.users, nullable) — who performed the action
  - `action` (text, not null) — e.g. 'lead.created', 'invoice.sent'
  - `entity_type` (text, nullable) — e.g. 'lead', 'project'
  - `entity_id` (uuid, nullable) — ID of the affected entity
  - `metadata` (jsonb, nullable) — additional context
  - `created_at` (timestamptz)

2. Indexes
- Index on organization_id
- Index on created_at for ordering

3. Security
- RLS enabled.
- SELECT: members of an organization can read audit logs for their org.
- No INSERT/UPDATE/DELETE from the client — audit logs are written server-side via SECURITY DEFINER functions or edge functions.

4. Important Notes
- This table powers the "Recent activity" feed on the Overview dashboard.
- It will also serve as the audit trail for compliance.
*/

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_id ON audit_logs (organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);

DROP POLICY IF EXISTS "select_org_audit_logs" ON audit_logs;
CREATE POLICY "select_org_audit_logs"
  ON audit_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = audit_logs.organization_id
        AND organization_members.user_id = auth.uid()
        AND organization_members.status = 'active'
    )
  );
