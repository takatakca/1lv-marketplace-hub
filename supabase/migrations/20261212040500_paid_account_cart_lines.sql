-- The variant engine still called the bulk release function retired in
-- 20261002144500. That aborted every checkout executed as service_role.
-- Preserve the engine, its ACLs and the separate intent-bound cleanup job.
-- Abort migration if the known call site has drifted or occurs twice.
DO $$
DECLARE
  v_definition text := pg_get_functiondef(
    'public.create_marketplace_order_unchecked(uuid,text,text,jsonb,jsonb,jsonb,uuid,text)'::regprocedure
  );
  v_call constant text := 'PERFORM public.release_expired_inventory_reservations(50);';
BEGIN
  IF cardinality(string_to_array(v_definition, v_call)) <> 2 THEN
    RAISE EXCEPTION 'Expected exactly one retired bulk inventory release in checkout';
  END IF;
  EXECUTE replace(v_definition, v_call, '');
END;
$$;

-- Account lines carry an opaque revision across list -> checkout -> payment.
-- A timestamp cannot distinguish multiple writes in one transaction, and SKU
-- plus quantity alone cannot distinguish a removal followed by a new addition.
ALTER TABLE public.customer_cart_items
  ADD COLUMN cart_revision uuid NOT NULL DEFAULT gen_random_uuid();

CREATE FUNCTION public.rotate_cart_revision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.cart_revision := gen_random_uuid();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_cart_revision() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER rotate_cart_revision
BEFORE UPDATE ON public.customer_cart_items
FOR EACH ROW EXECUTE FUNCTION public.rotate_cart_revision();

-- Preserve the old return type for older clients. Both reads in this stable
-- projection use the same statement snapshot and authorized account.
CREATE FUNCTION public.list_my_cart_with_revisions()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_customer uuid := public.require_my_cart_session();
BEGIN
  RETURN (
    SELECT COALESCE(jsonb_agg(
      to_jsonb(item) || jsonb_build_object('cart_revision', c.cart_revision)
      ORDER BY c.created_at, c.id
    ), '[]'::jsonb)
    FROM public.list_my_cart_items() AS item
    JOIN public.customer_cart_items AS c
      ON c.customer_id = v_customer
     AND c.product_id = item.product_id
     AND c.variant_id IS NOT DISTINCT FROM item.variant_id
     AND c.quantity = item.quantity
  );
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_cart_with_revisions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_cart_with_revisions() TO authenticated;

-- Keep revisions off buyer/vendor order projections. No raw browser grants.
CREATE TABLE public.checkout_cart_bindings (
  order_item_id uuid PRIMARY KEY REFERENCES public.order_items(id) ON DELETE CASCADE,
  order_id uuid NOT NULL,
  cart_revision uuid NOT NULL,
  state text NOT NULL DEFAULT 'account'
    CHECK (state IN ('account', 'guest_pending', 'guest_paid'))
);
CREATE INDEX checkout_cart_bindings_order_idx ON public.checkout_cart_bindings (order_id);
ALTER TABLE public.checkout_cart_bindings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "TAKATAK authenticated sessions only"
ON public.checkout_cart_bindings AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.is_takatak_authorized_session()))
WITH CHECK ((SELECT public.is_takatak_authorized_session()));
REVOKE ALL ON TABLE public.checkout_cart_bindings FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.checkout_cart_bindings TO service_role;
GRANT UPDATE (state) ON TABLE public.checkout_cart_bindings TO service_role;

CREATE FUNCTION public.create_marketplace_order_from_cart(
  _customer_id uuid,
  _customer_email text,
  _customer_phone text,
  _shipping_address jsonb,
  _billing_address jsonb,
  _items jsonb,
  _idempotency_key uuid,
  _promotion_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_result jsonb;
BEGIN
  -- The canonical RPC still validates all items and owns locking, prices,
  -- stock, tax, promotions and idempotency. A retry never rebinds an order.
  v_result := public.create_marketplace_order_locked(
    _customer_id, _customer_email, _customer_phone, _shipping_address,
    _billing_address, _items, _idempotency_key, _promotion_code
  );

  IF v_result->'reused' IS DISTINCT FROM 'false'::jsonb THEN
    RETURN v_result;
  END IF;

  IF _customer_id IS NOT NULL THEN
    INSERT INTO public.checkout_cart_bindings (order_item_id, order_id, cart_revision)
    SELECT oi.id, oi.order_id, c.cart_revision
    FROM public.order_items AS oi
    JOIN public.customer_cart_items AS c
      ON c.customer_id = _customer_id
     AND c.product_id = oi.product_id
     AND c.variant_id IS NOT DISTINCT FROM oi.variant_id
     AND c.quantity = oi.quantity
    JOIN jsonb_array_elements(_items) AS submitted(line)
      ON line->>'cart_revision' = c.cart_revision::text
     AND (line->>'product_id')::uuid = c.product_id
     AND NULLIF(line->>'variant_id', '')::uuid IS NOT DISTINCT FROM c.variant_id
     AND (line->>'quantity')::integer = c.quantity
    WHERE oi.order_id = (v_result->>'order_id')::uuid;
  ELSE
    -- Guest revisions are browser-generated correlation IDs. They are never
    -- accepted for account rows, and cannot authorize a receipt lookup.
    INSERT INTO public.checkout_cart_bindings (order_item_id, order_id, cart_revision, state)
    SELECT oi.id, oi.order_id, (line->>'guest_revision')::uuid, 'guest_pending'
    FROM public.order_items AS oi
    JOIN jsonb_array_elements(_items) AS submitted(line)
      ON (line->>'product_id')::uuid = oi.product_id
     AND NULLIF(line->>'variant_id', '')::uuid IS NOT DISTINCT FROM oi.variant_id
     AND (line->>'quantity')::integer = oi.quantity
    WHERE oi.order_id = (v_result->>'order_id')::uuid
      AND line->>'guest_revision' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
  END IF;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.create_marketplace_order_from_cart(
  uuid, text, text, jsonb, jsonb, jsonb, uuid, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_marketplace_order_from_cart(
  uuid, text, text, jsonb, jsonb, jsonb, uuid, text
) TO service_role;

CREATE FUNCTION public.reconcile_paid_cart()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  -- Only the trusted Stripe handler writes this transition as service_role
  -- after signature, order, amount, currency and inventory checks.
  IF CURRENT_USER <> 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NEW.customer_id IS NULL THEN
    UPDATE public.checkout_cart_bindings SET state = 'guest_paid'
    WHERE order_id = NEW.id AND state = 'guest_pending';
    RETURN NEW;
  END IF;

  -- A concurrent cart writer wins. Do not wait on a customer's open edit or
  -- reuse its old quantity after a change, even if it returns to that value.
  WITH purchased AS (
    SELECT c.id, c.cart_revision
    FROM public.order_items AS oi
    JOIN public.checkout_cart_bindings AS b
      ON b.order_item_id = oi.id AND b.order_id = oi.order_id AND b.state = 'account'
    JOIN public.customer_cart_items AS c
      ON c.customer_id = NEW.customer_id
     AND c.product_id = oi.product_id
     AND c.variant_id IS NOT DISTINCT FROM oi.variant_id
     AND c.quantity = oi.quantity
     AND c.cart_revision = b.cart_revision
    WHERE oi.order_id = NEW.id
    FOR UPDATE OF c SKIP LOCKED
  )
  DELETE FROM public.customer_cart_items AS cart
  USING purchased AS p
  WHERE cart.id = p.id AND cart.cart_revision = p.cart_revision;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_paid_cart() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER reconcile_paid_cart
AFTER UPDATE OF payment_status ON public.orders
FOR EACH ROW WHEN (
  OLD.payment_status IN ('unpaid', 'failed') AND NEW.payment_status = 'paid'
  AND NEW.status = 'processing'
  AND OLD.customer_id IS NOT DISTINCT FROM NEW.customer_id
  AND OLD.checkout_request_hash = NEW.checkout_request_hash
  AND OLD.stripe_payment_intent_id = NEW.stripe_payment_intent_id
  AND NEW.stripe_payment_intent_id ~ '^pi_[A-Za-z0-9]+$'
  AND OLD.inventory_committed_at = NEW.inventory_committed_at
  AND NEW.inventory_released_at IS NULL
  AND OLD.total = NEW.total AND OLD.currency = NEW.currency
) EXECUTE FUNCTION public.reconcile_paid_cart();

-- Reuse the same high-entropy guest receipt capability and require the exact
-- order ID, a verified payment transition and a still-paid committed order.
CREATE FUNCTION public.list_paid_guest_cart_lines(
  _order_id uuid, _order_number text, _checkout_key uuid
)
RETURNS TABLE (product_id uuid, variant_id uuid, quantity integer, guest_revision uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT oi.product_id, oi.variant_id, oi.quantity, b.cart_revision
  FROM public.orders AS o
  JOIN public.order_items AS oi ON oi.order_id = o.id
  JOIN public.checkout_cart_bindings AS b
    ON b.order_item_id = oi.id AND b.order_id = o.id AND b.state = 'guest_paid'
  WHERE o.id = _order_id AND o.customer_id IS NULL
    AND o.id = (public.lookup_guest_order(_order_number, _checkout_key)->>'id')::uuid
    AND o.payment_status = 'paid'
    AND o.inventory_committed_at IS NOT NULL AND o.inventory_released_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.list_paid_guest_cart_lines(uuid, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_paid_guest_cart_lines(uuid, text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_1lv_schema_version()
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT '20261212040500';
$$;

REVOKE ALL ON FUNCTION public.get_1lv_schema_version() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_1lv_schema_version() TO service_role;
