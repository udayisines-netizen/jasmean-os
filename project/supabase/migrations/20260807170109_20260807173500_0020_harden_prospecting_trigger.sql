/*
# Harden the prospecting timestamp trigger

1. Change
- Recreate `set_updated_at` with an explicit `search_path`.

2. Security
- Prevents search-path shadowing for the trigger function used by prospecting tables.

3. Important notes
- No data is changed and no tables or columns are removed.
*/

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
