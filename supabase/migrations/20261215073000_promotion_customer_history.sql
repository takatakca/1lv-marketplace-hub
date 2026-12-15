-- Count a checkout once when either the account or the normalized checkout
-- email matches. Keep the promotion lock, expiry handling and existing grants.
-- Require the known predicate exactly once before editing the function body.
DO $migration$
DECLARE
  definition text := pg_get_functiondef(
    'public.reserve_order_promotion(uuid,text,uuid,text,numeric)'::regprocedure
  );
  previous constant text := $old$      (_customer_id IS NOT NULL AND customer_id = _customer_id)
      OR (
        _customer_id IS NULL
        AND lower(customer_email) = lower(_customer_email)
      )$old$;
  replacement constant text := $new$      (_customer_id IS NOT NULL AND customer_id = _customer_id)
      OR lower(btrim(customer_email)) = lower(btrim(_customer_email))$new$;
BEGIN
  IF cardinality(string_to_array(definition, previous)) <> 2 THEN
    RAISE EXCEPTION 'Unexpected promotion customer usage predicate';
  END IF;
  EXECUTE replace(definition, previous, replacement);
END;
$migration$;

CREATE OR REPLACE FUNCTION public.get_1lv_schema_version()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT '20261215073000';
$$;
REVOKE ALL ON FUNCTION public.get_1lv_schema_version() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_1lv_schema_version() TO service_role;
