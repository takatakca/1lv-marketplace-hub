-- Address book for explicitly saved Canadian addresses. No backfill from orders.
-- All RPCs derive ownership from auth.uid(). The expected user is a precondition
-- so a tab whose session has just changed cannot save to the next account.
CREATE TABLE public.saved_shipping_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shipping_address jsonb NOT NULL CHECK (jsonb_typeof(shipping_address) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_shipping_addresses_owner_idx
  ON public.saved_shipping_addresses (customer_id, created_at DESC);

ALTER TABLE public.saved_shipping_addresses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "TAKATAK authenticated sessions only"
ON public.saved_shipping_addresses AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.is_takatak_authorized_session()) AND customer_id = (SELECT auth.uid()))
WITH CHECK ((SELECT public.is_takatak_authorized_session()) AND customer_id = (SELECT auth.uid()));

REVOKE ALL ON public.saved_shipping_addresses FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.list_my_shipping_addresses(_expected_user_id uuid)
RETURNS TABLE (id uuid, shipping_address jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_customer uuid := auth.uid();
BEGIN
  IF v_customer IS NULL OR v_customer IS DISTINCT FROM _expected_user_id
     OR public.is_takatak_authorized_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'TAKATAK customer session required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT a.id, a.shipping_address
    FROM public.saved_shipping_addresses a
    WHERE a.customer_id = v_customer
    ORDER BY a.created_at DESC, a.id;
END;
$$;

CREATE FUNCTION public.save_my_shipping_address(_expected_user_id uuid, _address jsonb)
RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_customer uuid := auth.uid();
  v_address jsonb;
  v_id uuid;
BEGIN
  IF v_customer IS NULL OR v_customer IS DISTINCT FROM _expected_user_id
     OR public.is_takatak_authorized_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'TAKATAK customer session required' USING ERRCODE = '42501';
  END IF;

  -- Reuse checkout validation, retaining only its seven canonical fields.
  v_address := public.normalize_canadian_checkout_address(_address, 'Shipping');
  IF EXISTS (SELECT 1 FROM jsonb_each_text(v_address) AS field
             WHERE field.value ~ '[[:cntrl:]]' OR field.value !~ '[^[:space:]]') THEN
    RAISE EXCEPTION 'Shipping address contains invalid text' USING ERRCODE = '22023';
  END IF;

  -- Serialize concurrent submissions and retries per customer.
  PERFORM 1 FROM public.profiles p WHERE p.id = v_customer FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer profile required' USING ERRCODE = '42501';
  END IF;
  SELECT a.id INTO v_id FROM public.saved_shipping_addresses a
    WHERE a.customer_id = v_customer AND a.shipping_address = v_address;
  IF FOUND THEN RETURN v_id; END IF;

  IF (SELECT count(*) FROM public.saved_shipping_addresses a
      WHERE a.customer_id = v_customer) >= 10 THEN
    RAISE EXCEPTION 'Shipping address limit reached' USING ERRCODE = '54000';
  END IF;

  INSERT INTO public.saved_shipping_addresses (customer_id, shipping_address)
    VALUES (v_customer, v_address) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE FUNCTION public.delete_my_shipping_address(_expected_user_id uuid, _address_id uuid)
RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_customer uuid := auth.uid();
BEGIN
  IF v_customer IS NULL OR v_customer IS DISTINCT FROM _expected_user_id
     OR public.is_takatak_authorized_session() IS NOT TRUE THEN
    RAISE EXCEPTION 'TAKATAK customer session required' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.saved_shipping_addresses a
    WHERE a.customer_id = v_customer AND a.id = _address_id;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_shipping_addresses(uuid),
  public.save_my_shipping_address(uuid, jsonb),
  public.delete_my_shipping_address(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_my_shipping_addresses(uuid),
  public.save_my_shipping_address(uuid, jsonb),
  public.delete_my_shipping_address(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_1lv_schema_version()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT '20261212041000'; $$;
REVOKE ALL ON FUNCTION public.get_1lv_schema_version() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_1lv_schema_version() TO service_role;
