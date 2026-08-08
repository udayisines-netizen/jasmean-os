/*
# Create notifications table

1. New Tables
- `notifications`
  - `id` (uuid, primary key)
  - `organization_id` (uuid, FK to organizations)
  - `user_id` (uuid, FK to auth.users) — recipient
  - `title` (text, not null)
  - `body` (text, nullable)
  - `read_at` (timestamptz, nullable) — null means unread
  - `created_at` (timestamptz)

2. Indexes
- Index on user_id for per-user queries
- Index on organization_id

3. Security
- RLS enabled.
- SELECT: users can see only their own notifications.
- UPDATE: users can mark their own notifications as read (update read_at).
- No INSERT/DELETE from the client — notifications are created server-side.

4. Important Notes
- Notifications are scoped to both organization and user.
- The read_at column tracks read state.
*/

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_org_id ON notifications (organization_id);

DROP POLICY IF EXISTS "select_own_notifications" ON notifications;
CREATE POLICY "select_own_notifications"
  ON notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "update_own_notifications" ON notifications;
CREATE POLICY "update_own_notifications"
  ON notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
