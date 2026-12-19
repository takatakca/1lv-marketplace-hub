-- Only signed payment processing can call these service-only functions.
-- Do not copy addresses, message bodies or provider responses into the ledger.
CREATE TABLE public.order_receipt_dispatch (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE RESTRICT,
  intent_id text NOT NULL UNIQUE,
  claim_id uuid NOT NULL DEFAULT gen_random_uuid(),
  state text NOT NULL DEFAULT 'sending'
    CHECK (state IN ('sending', 'retryable', 'uncertain', 'sent')),
  attempts integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.order_receipt_dispatch ENABLE ROW LEVEL SECURITY;
CREATE POLICY "TAKATAK authenticated sessions only"
ON public.order_receipt_dispatch AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.is_takatak_authorized_session()))
WITH CHECK ((SELECT public.is_takatak_authorized_session()));
REVOKE ALL ON public.order_receipt_dispatch FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.order_receipt_dispatch TO service_role;

CREATE FUNCTION public.claim_order_receipt(
  _order_id uuid, _intent_id text, _cents bigint, _currency text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_token uuid;
  v_state text;
BEGIN
  SELECT * INTO v_order FROM public.orders
    WHERE id = _order_id AND stripe_payment_intent_id = _intent_id
      AND payment_status = 'paid' AND inventory_committed_at IS NOT NULL
      AND inventory_released_at IS NULL AND total * 100 = _cents AND _cents > 0
      AND lower(currency) = lower(_currency)
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('state', 'ineligible');
  END IF;

  -- A lost SMTP acknowledgement is ambiguous. Never reclaim a timed-out
  -- sending row automatically. Only a proven pre-acceptance failure may retry.
  INSERT INTO public.order_receipt_dispatch AS d (order_id, intent_id)
    VALUES (_order_id, _intent_id)
    ON CONFLICT (order_id) DO UPDATE SET
      claim_id = gen_random_uuid(), state = 'sending',
      attempts = d.attempts + 1, updated_at = now()
    WHERE d.state = 'retryable' AND d.intent_id = _intent_id
    RETURNING claim_id INTO v_token;
  IF v_token IS NULL THEN
    SELECT state INTO v_state FROM public.order_receipt_dispatch
      WHERE order_id = _order_id AND intent_id = _intent_id;
    RETURN jsonb_build_object('state', coalesce(v_state, 'ineligible'));
  END IF;
  RETURN jsonb_build_object('state', 'claimed', 'claim_id', v_token,
    'email', v_order.customer_email, 'order_number', v_order.order_number);
END;
$$;

CREATE FUNCTION public.finish_order_receipt(
  _order_id uuid, _claim_id uuid, _state text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.order_receipt_dispatch SET state = _state, updated_at = now()
  WHERE order_id = _order_id AND claim_id = _claim_id AND state = 'sending'
    AND _state IN ('retryable', 'uncertain', 'sent');
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_order_receipt(uuid,text,bigint,text),
  public.finish_order_receipt(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_order_receipt(uuid,text,bigint,text),
  public.finish_order_receipt(uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_1lv_schema_version()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT '20261212041500';
$$;
REVOKE ALL ON FUNCTION public.get_1lv_schema_version() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_1lv_schema_version() TO service_role;
