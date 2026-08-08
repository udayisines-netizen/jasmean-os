/*
# Team invites (Jasmean OS — Phase 6)

organization_members.user_id is NOT NULL (FK to auth.users) by design, so a person who
does not yet have an account cannot be represented there. Rather than weakening that FK
or writing to auth.users directly from SQL (unsupported/risky), invitations are modeled
as their own lightweight, email-keyed table. When the invited person signs up (or if
they already have an account) and calls accept_organization_invite(), the app creates
their real organization_members row.

Actual email delivery is an external dependency (no email provider is configured in
this environment) — see the Team page for where this is surfaced to the admin instead
of silently pretending an email was sent.
*/

CREATE TABLE IF NOT EXISTS organization_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','sales','project_manager','finance','member','viewer')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked','expired')),
  invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days')
);

ALTER TABLE organization_invites ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_org_invites_org_id ON organization_invites (organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_invites_pending_email ON organization_invites (organization_id, lower(email)) WHERE status = 'pending';

DROP POLICY IF EXISTS "select_org_invites" ON organization_invites;
CREATE POLICY "select_org_invites" ON organization_invites FOR SELECT TO authenticated USING (is_org_admin(organization_id));
DROP POLICY IF EXISTS "insert_org_invites" ON organization_invites;
CREATE POLICY "insert_org_invites" ON organization_invites FOR INSERT TO authenticated WITH CHECK (is_org_admin(organization_id));
DROP POLICY IF EXISTS "update_org_invites" ON organization_invites;
CREATE POLICY "update_org_invites" ON organization_invites FOR UPDATE TO authenticated USING (is_org_admin(organization_id)) WITH CHECK (is_org_admin(organization_id));
DROP POLICY IF EXISTS "delete_org_invites" ON organization_invites;
CREATE POLICY "delete_org_invites" ON organization_invites FOR DELETE TO authenticated USING (is_org_admin(organization_id));

CREATE OR REPLACE FUNCTION accept_organization_invite(p_invite_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite organization_invites;
  v_user_email text;
  v_member_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email INTO v_user_email FROM auth.users WHERE id = auth.uid();

  SELECT * INTO v_invite FROM organization_invites WHERE id = p_invite_id AND status = 'pending';
  IF v_invite.id IS NULL THEN
    RAISE EXCEPTION 'Invite not found or already used';
  END IF;
  IF v_invite.expires_at < now() THEN
    UPDATE organization_invites SET status = 'expired' WHERE id = p_invite_id;
    RAISE EXCEPTION 'Invite has expired';
  END IF;
  IF v_user_email IS NULL OR lower(v_user_email) <> lower(v_invite.email) THEN
    RAISE EXCEPTION 'This invite was sent to a different email address';
  END IF;

  INSERT INTO organization_members (organization_id, user_id, role, status)
  VALUES (v_invite.organization_id, auth.uid(), v_invite.role, 'active')
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'
  RETURNING id INTO v_member_id;

  UPDATE organization_invites SET status = 'accepted', accepted_at = now() WHERE id = p_invite_id;

  RETURN v_member_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION accept_organization_invite(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION accept_organization_invite(uuid) TO authenticated;

-- Lets an invited (not-yet-a-member) user see invites addressed to their own email,
-- so the app can show "you've been invited to X" on first login without exposing
-- other organizations' invites.
-- Uses auth.jwt() rather than a direct SELECT against auth.users: the authenticated
-- role is not granted table-level access to auth.users outside SECURITY DEFINER
-- functions, but the JWT's email claim is always readable by its own owner.
DROP POLICY IF EXISTS "select_own_pending_invites" ON organization_invites;
CREATE POLICY "select_own_pending_invites"
  ON organization_invites FOR SELECT
  TO authenticated
  USING (
    status = 'pending'
    AND lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

NOTIFY pgrst, 'reload schema';
