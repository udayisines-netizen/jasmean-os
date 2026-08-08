/*
# Generic notifications + audit logging (Jasmean OS — Phases 12, 16)

## Problem found during audit
notifications (0004) has SELECT/UPDATE (own row) policies but no INSERT policy and no
SECURITY DEFINER function that creates a row — nothing in the system has ever been able
to produce a notification. audit_logs (0005) is real but only prospecting writes to it
via log_prospecting_audit() (0022); no CRM/Delivery/Finance mutation is audited.

## Fix
- create_notification(): generic SECURITY DEFINER insert, org-scoped, used by triggers
  below (not exposed for arbitrary use — see grants).
- log_audit_event(): generalizes log_prospecting_audit() into a table-agnostic helper.
- A small, deliberately non-spammy set of triggers for the events explicitly called out
  as useful: quote accepted/rejected, invoice paid/overdue, payment recorded, ticket
  assigned, ticket closed, project completed, role changed. No "record read" logging,
  no per-field-change diffing.
*/

CREATE OR REPLACE FUNCTION create_notification(p_org_id uuid, p_user_id uuid, p_title text, p_body text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO notifications (organization_id, user_id, title, body)
  VALUES (p_org_id, p_user_id, p_title, p_body)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION log_audit_event(p_org_id uuid, p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb DEFAULT '{}'::jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, metadata)
  VALUES (p_org_id, auth.uid(), p_action, p_entity_type, p_entity_id, p_metadata)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- create_notification is only ever called from trigger functions below (SECURITY
-- DEFINER context), never directly by the client — no authenticated/anon grant.
-- log_audit_event IS safe for direct client use (mirrors log_prospecting_audit's
-- existing exposure) since it always stamps auth.uid() itself.
REVOKE EXECUTE ON FUNCTION create_notification(uuid, uuid, text, text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION log_audit_event(uuid, text, text, uuid, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION log_audit_event(uuid, text, text, uuid, jsonb) TO authenticated;

-- ============================================================
-- Quotes: accepted / rejected
-- ============================================================

CREATE OR REPLACE FUNCTION audit_quote_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'accepted' AND OLD.status <> 'accepted' THEN
    NEW.accepted_at := now();
    PERFORM log_audit_event(NEW.organization_id, 'quote.accepted', 'quote', NEW.id, jsonb_build_object('quote_number', NEW.quote_number));
    IF NEW.owner_id IS NOT NULL THEN
      PERFORM create_notification(NEW.organization_id, NEW.owner_id, 'Quote accepted', NEW.quote_number || ' was accepted by the client.');
    END IF;
  ELSIF NEW.status = 'rejected' AND OLD.status <> 'rejected' THEN
    NEW.rejected_at := now();
    PERFORM log_audit_event(NEW.organization_id, 'quote.rejected', 'quote', NEW.id, jsonb_build_object('quote_number', NEW.quote_number));
    IF NEW.owner_id IS NOT NULL THEN
      PERFORM create_notification(NEW.organization_id, NEW.owner_id, 'Quote rejected', NEW.quote_number || ' was rejected by the client.');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_status_change_quotes ON quotes;
CREATE TRIGGER audit_status_change_quotes
  BEFORE UPDATE ON quotes
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_quote_status_change();

-- ============================================================
-- Invoices: paid / overdue
-- ============================================================

CREATE OR REPLACE FUNCTION audit_invoice_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'paid' AND OLD.status <> 'paid' THEN
    PERFORM log_audit_event(NEW.organization_id, 'invoice.paid', 'invoice', NEW.id, jsonb_build_object('invoice_number', NEW.invoice_number, 'total_cents', NEW.total_cents));
  ELSIF NEW.status = 'overdue' AND OLD.status <> 'overdue' THEN
    PERFORM log_audit_event(NEW.organization_id, 'invoice.overdue', 'invoice', NEW.id, jsonb_build_object('invoice_number', NEW.invoice_number));
    IF NEW.created_by IS NOT NULL THEN
      PERFORM create_notification(NEW.organization_id, NEW.created_by, 'Invoice overdue', NEW.invoice_number || ' is now overdue.');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_status_change_invoices ON invoices;
CREATE TRIGGER audit_status_change_invoices
  AFTER UPDATE ON invoices
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_invoice_status_change();

-- ============================================================
-- Payments recorded
-- ============================================================

CREATE OR REPLACE FUNCTION audit_payment_recorded()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM log_audit_event(NEW.organization_id, 'payment.recorded', 'payment', NEW.id, jsonb_build_object('invoice_id', NEW.invoice_id, 'amount_cents', NEW.amount_cents));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_recorded_payments ON payments;
CREATE TRIGGER audit_recorded_payments AFTER INSERT ON payments FOR EACH ROW EXECUTE FUNCTION audit_payment_recorded();

-- ============================================================
-- Support tickets: assigned / closed
-- ============================================================

CREATE OR REPLACE FUNCTION audit_ticket_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL THEN
    PERFORM log_audit_event(NEW.organization_id, 'ticket.assigned', 'support_ticket', NEW.id, jsonb_build_object('subject', NEW.subject));
    PERFORM create_notification(NEW.organization_id, NEW.assigned_to, 'Ticket assigned to you', NEW.subject);
  END IF;
  IF NEW.status = 'closed' AND OLD.status <> 'closed' THEN
    PERFORM log_audit_event(NEW.organization_id, 'ticket.closed', 'support_ticket', NEW.id, jsonb_build_object('subject', NEW.subject));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_change_tickets ON support_tickets;
CREATE TRIGGER audit_change_tickets
  AFTER UPDATE ON support_tickets
  FOR EACH ROW
  WHEN (NEW.assigned_to IS DISTINCT FROM OLD.assigned_to OR NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_ticket_change();

-- ============================================================
-- Projects: completed
-- ============================================================

CREATE OR REPLACE FUNCTION audit_project_completed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    NEW.completed_at := now();
    PERFORM log_audit_event(NEW.organization_id, 'project.completed', 'project', NEW.id, jsonb_build_object('name', NEW.name));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_completed_projects ON projects;
CREATE TRIGGER audit_completed_projects
  BEFORE UPDATE ON projects
  FOR EACH ROW
  WHEN (NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_project_completed();

-- ============================================================
-- organization_members: role changed
-- ============================================================

CREATE OR REPLACE FUNCTION audit_member_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    PERFORM log_audit_event(NEW.organization_id, 'member.role_changed', 'organization_member', NEW.id, jsonb_build_object('old_role', OLD.role, 'new_role', NEW.role));
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM log_audit_event(NEW.organization_id, 'member.status_changed', 'organization_member', NEW.id, jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_role_change_members ON organization_members;
CREATE TRIGGER audit_role_change_members
  AFTER UPDATE ON organization_members
  FOR EACH ROW
  WHEN (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status)
  EXECUTE FUNCTION audit_member_role_change();

NOTIFY pgrst, 'reload schema';
