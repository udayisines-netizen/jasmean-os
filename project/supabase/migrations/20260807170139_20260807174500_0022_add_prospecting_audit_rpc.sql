/*
# Add secure prospecting audit logging

1. New function
- `log_prospecting_audit` writes an audit record for the authenticated user's active organization.

2. Security
- The organization is derived from `get_user_org_id` and the actor from `auth.uid`; callers cannot forge either value.
- Anonymous execution is revoked.

3. Important notes
- This function supports search creation, launch, cancellation, retry, and prospect actions without opening direct audit table writes.
*/

CREATE OR REPLACE FUNCTION log_prospecting_audit(p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb DEFAULT '{}')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE org_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT get_user_org_id() INTO org_id;
  IF org_id IS NULL THEN RAISE EXCEPTION 'No organization'; END IF;
  INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (org_id, auth.uid(), p_action, p_entity_type, p_entity_id, p_metadata);
END;
$$;
REVOKE ALL ON FUNCTION log_prospecting_audit(text, text, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION log_prospecting_audit(text, text, uuid, jsonb) TO authenticated;
