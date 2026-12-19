-- Account-scoped saved searches and in-app new-listing alerts.
-- No email/SMS is claimed or queued until the owner configures a verified
-- transactional sender; in-app alerts are created atomically by this database.

CREATE TABLE public.saved_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  query text NOT NULL DEFAULT '',
  query_normalized text NOT NULL DEFAULT '',
  filters jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(filters) = 'object'),
  alerts_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_searches_query_length CHECK (char_length(query) <= 120)
);

CREATE UNIQUE INDEX saved_searches_customer_query_filters_uidx
  ON public.saved_searches (customer_id, query_normalized, filters);
CREATE INDEX saved_searches_alerts_enabled_idx
  ON public.saved_searches (created_at)
  WHERE alerts_enabled = true;
CREATE INDEX saved_searches_customer_created_idx
  ON public.saved_searches (customer_id, created_at DESC);

CREATE TABLE public.saved_search_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  saved_search_id uuid NOT NULL REFERENCES public.saved_searches(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT saved_search_alerts_search_product_unique
    UNIQUE (saved_search_id, product_id)
);
CREATE INDEX saved_search_alerts_customer_created_idx
  ON public.saved_search_alerts (customer_id, created_at DESC);
CREATE INDEX saved_search_alerts_customer_unread_idx
  ON public.saved_search_alerts (customer_id, created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_search_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "TAKATAK authenticated sessions only"
ON public.saved_searches
AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.is_takatak_authorized_session()))
WITH CHECK ((SELECT public.is_takatak_authorized_session()));

CREATE POLICY "TAKATAK authenticated sessions only"
ON public.saved_search_alerts
AS RESTRICTIVE FOR ALL TO authenticated
USING ((SELECT public.is_takatak_authorized_session()))
WITH CHECK ((SELECT public.is_takatak_authorized_session()));

REVOKE ALL ON TABLE public.saved_searches
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.saved_search_alerts
FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.saved_searches TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.saved_search_alerts TO service_role;

CREATE OR REPLACE FUNCTION public.save_my_search(
  _query text,
  _filters jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_query text;
  v_query_normalized text;
  v_filters jsonb;
  v_category text;
  v_min_price numeric;
  v_max_price numeric;
  v_min_rating numeric;
  v_canadian_only boolean := false;
  v_sale_only boolean := false;
  v_existing_id uuid;
  v_saved_id uuid;
  v_count integer;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_takatak_authorized_session() THEN
    RAISE EXCEPTION 'TAKATAK-authenticated customer session required'
      USING ERRCODE = '42501';
  END IF;

  v_query := btrim(regexp_replace(COALESCE(_query, ''), '\s+', ' ', 'g'));
  IF char_length(v_query) > 120 THEN
    RAISE EXCEPTION 'Saved search query must be 120 characters or fewer'
      USING ERRCODE = '22023';
  END IF;

  v_query_normalized := lower(btrim(regexp_replace(
    regexp_replace(v_query, '[^[:alnum:][:space:]-]+', ' ', 'g'),
    '\s+', ' ', 'g'
  )));

  IF _filters IS NULL OR jsonb_typeof(_filters) <> 'object' THEN
    RAISE EXCEPTION 'Saved search filters must be a JSON object'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_object_keys(_filters) AS filter_keys(key)
    WHERE key NOT IN (
      'category_slug', 'min_price', 'max_price',
      'canadian_only', 'sale_only', 'min_rating'
    )
  ) THEN
    RAISE EXCEPTION 'Saved search contains an unsupported filter'
      USING ERRCODE = '22023';
  END IF;

  IF _filters ? 'category_slug' THEN
    IF jsonb_typeof(_filters->'category_slug') <> 'string' THEN
      RAISE EXCEPTION 'Category filter must be text'
        USING ERRCODE = '22023';
    END IF;
    v_category := NULLIF(btrim(_filters->>'category_slug'), '');
    IF char_length(COALESCE(v_category, '')) > 80 THEN
      RAISE EXCEPTION 'Category filter is too long'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF _filters ? 'min_price' THEN
    IF jsonb_typeof(_filters->'min_price') <> 'number' THEN
      RAISE EXCEPTION 'Minimum price must be numeric'
        USING ERRCODE = '22023';
    END IF;
    v_min_price := (_filters->>'min_price')::numeric;
    IF v_min_price < 0 OR v_min_price > 1000000 THEN
      RAISE EXCEPTION 'Minimum price is outside the supported range'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF _filters ? 'max_price' THEN
    IF jsonb_typeof(_filters->'max_price') <> 'number' THEN
      RAISE EXCEPTION 'Maximum price must be numeric'
        USING ERRCODE = '22023';
    END IF;
    v_max_price := (_filters->>'max_price')::numeric;
    IF v_max_price < 0 OR v_max_price > 1000000 THEN
      RAISE EXCEPTION 'Maximum price is outside the supported range'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_min_price IS NOT NULL AND v_max_price IS NOT NULL
     AND v_min_price > v_max_price THEN
    RAISE EXCEPTION 'Minimum price cannot exceed maximum price'
      USING ERRCODE = '22023';
  END IF;

  IF _filters ? 'canadian_only' THEN
    IF jsonb_typeof(_filters->'canadian_only') <> 'boolean' THEN
      RAISE EXCEPTION 'Canadian-only filter must be boolean'
        USING ERRCODE = '22023';
    END IF;
    v_canadian_only := (_filters->>'canadian_only')::boolean;
  END IF;

  IF _filters ? 'sale_only' THEN
    IF jsonb_typeof(_filters->'sale_only') <> 'boolean' THEN
      RAISE EXCEPTION 'Sale-only filter must be boolean'
        USING ERRCODE = '22023';
    END IF;
    v_sale_only := (_filters->>'sale_only')::boolean;
  END IF;

  IF _filters ? 'min_rating' THEN
    IF jsonb_typeof(_filters->'min_rating') <> 'number' THEN
      RAISE EXCEPTION 'Minimum rating must be numeric'
        USING ERRCODE = '22023';
    END IF;
    v_min_rating := (_filters->>'min_rating')::numeric;
    IF v_min_rating < 0 OR v_min_rating > 5 THEN
      RAISE EXCEPTION 'Minimum rating must be between zero and five'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_filters := jsonb_strip_nulls(jsonb_build_object(
    'category_slug', v_category,
    'min_price', v_min_price,
    'max_price', v_max_price,
    'canadian_only', CASE WHEN v_canadian_only THEN true ELSE NULL END,
    'sale_only', CASE WHEN v_sale_only THEN true ELSE NULL END,
    'min_rating', CASE WHEN COALESCE(v_min_rating, 0) > 0 THEN v_min_rating ELSE NULL END
  ));

  IF v_query_normalized = '' AND v_filters = '{}'::jsonb THEN
    RAISE EXCEPTION 'A search term or at least one filter is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT s.id INTO v_existing_id
  FROM public.saved_searches AS s
  WHERE s.customer_id = v_user_id
    AND s.query_normalized = v_query_normalized
    AND s.filters = v_filters;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.saved_searches
    SET query = v_query, updated_at = now()
    WHERE id = v_existing_id
      AND customer_id = v_user_id;
    RETURN v_existing_id;
  END IF;

  SELECT count(*)::integer INTO v_count
  FROM public.saved_searches AS s
  WHERE s.customer_id = v_user_id;

  IF v_count >= 50 THEN
    RAISE EXCEPTION 'Saved search limit reached'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.saved_searches (
    customer_id, query, query_normalized, filters
  ) VALUES (
    v_user_id, v_query, v_query_normalized, v_filters
  )
  RETURNING id INTO v_saved_id;

  RETURN v_saved_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_saved_searches()
RETURNS TABLE (
  id uuid,
  query text,
  filters jsonb,
  alerts_enabled boolean,
  created_at timestamptz,
  updated_at timestamptz,
  alert_count bigint,
  unread_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_takatak_authorized_session() THEN
    RAISE EXCEPTION 'TAKATAK-authenticated customer session required'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.query,
    s.filters,
    s.alerts_enabled,
    s.created_at,
    s.updated_at,
    count(a.id)::bigint,
    count(a.id) FILTER (WHERE a.read_at IS NULL)::bigint
  FROM public.saved_searches AS s
  LEFT JOIN public.saved_search_alerts AS a
    ON a.saved_search_id = s.id
   AND a.customer_id = v_user_id
  WHERE s.customer_id = v_user_id
  GROUP BY s.id
  ORDER BY s.updated_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_saved_search_alerts(
  _limit integer DEFAULT 50
)
RETURNS TABLE (
  alert_id uuid,
  saved_search_id uuid,
  search_query text,
  product_id uuid,
  product_slug text,
  product_title text,
  product_price numeric,
  compare_at_price numeric,
  product_images jsonb,
  vendor_name text,
  created_at timestamptz,
  read_at timestamptz,
  product_available boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_takatak_authorized_session() THEN
    RAISE EXCEPTION 'TAKATAK-authenticated customer session required'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    a.id,
    a.saved_search_id,
    s.query,
    p.id,
    p.slug,
    p.title,
    p.price,
    p.compare_at_price,
    p.images,
    v.store_name,
    a.created_at,
    a.read_at,
    (
      p.status = 'active'::public.product_status
      AND v.status = 'active'::public.vendor_status
      AND v.subscription_status IN ('active', 'trialing')
      AND (NOT p.track_inventory OR p.inventory_quantity > 0)
    )
  FROM public.saved_search_alerts AS a
  JOIN public.saved_searches AS s
    ON s.id = a.saved_search_id
   AND s.customer_id = v_user_id
  JOIN public.products AS p ON p.id = a.product_id
  JOIN public.vendors AS v ON v.id = p.vendor_id
  WHERE a.customer_id = v_user_id
  ORDER BY a.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(_limit, 50), 1), 100);
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_my_saved_search_alerts_read(
  _alert_ids uuid[] DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_updated integer;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_takatak_authorized_session() THEN
    RAISE EXCEPTION 'TAKATAK-authenticated customer session required'
      USING ERRCODE = '42501';
  END IF;
  IF _alert_ids IS NOT NULL AND cardinality(_alert_ids) > 100 THEN
    RAISE EXCEPTION 'At most 100 alert ids may be marked at once'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.saved_search_alerts
  SET read_at = now()
  WHERE customer_id = v_user_id
    AND read_at IS NULL
    AND (_alert_ids IS NULL OR id = ANY(_alert_ids));

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_my_saved_search_alerts_enabled(
  _search_id uuid,
  _enabled boolean
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_takatak_authorized_session() THEN
    RAISE EXCEPTION 'TAKATAK-authenticated customer session required'
      USING ERRCODE = '42501';
  END IF;
  IF _search_id IS NULL OR _enabled IS NULL THEN
    RAISE EXCEPTION 'Saved search and alert state are required'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.saved_searches
  SET alerts_enabled = _enabled, updated_at = now()
  WHERE id = _search_id
    AND customer_id = v_user_id;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_my_saved_search(_search_id uuid)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL OR NOT public.is_takatak_authorized_session() THEN
    RAISE EXCEPTION 'TAKATAK-authenticated customer session required'
      USING ERRCODE = '42501';
  END IF;
  IF _search_id IS NULL THEN
    RAISE EXCEPTION 'Saved search id is required'
      USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.saved_searches
  WHERE id = _search_id
    AND customer_id = v_user_id;

  RETURN FOUND;
END;
$$;

-- Match the same public catalogue eligibility and relevance rules as search v2.
-- Alerts are inserted once per saved-search/product pair, in the product write
-- transaction, and can only be read or changed through account-scoped RPCs.
CREATE OR REPLACE FUNCTION public.queue_saved_search_alerts_for_product()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_vendor_country text;
  v_vendor_name text;
  v_rating_average numeric := 0;
  v_product_text text;
  v_product_document tsvector;
  v_search record;
  v_search_query tsquery;
  v_filters jsonb;
BEGIN
  IF NEW.status <> 'active'::public.product_status
     OR (NEW.track_inventory AND NEW.inventory_quantity <= 0) THEN
    RETURN NEW;
  END IF;

  SELECT v.country, v.store_name
  INTO v_vendor_country, v_vendor_name
  FROM public.vendors AS v
  WHERE v.id = NEW.vendor_id
    AND v.status = 'active'::public.vendor_status
    AND v.subscription_status IN ('active', 'trialing');

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(summary.rating_average, 0::numeric)
  INTO v_rating_average
  FROM public.get_public_product_review_summary(NEW.id) AS summary;

  v_product_text := lower(concat_ws(
    ' ',
    NEW.title,
    NEW.category_slug,
    NEW.short_description,
    NEW.description,
    v_vendor_name
  ));

  v_product_document := to_tsvector(
    'simple'::regconfig,
    COALESCE(NEW.title, '') || ' ' ||
    COALESCE(NEW.short_description, '') || ' ' ||
    COALESCE(NEW.description, '') || ' ' ||
    COALESCE(NEW.category_slug, '') || ' ' ||
    COALESCE(NEW.sku, '') || ' ' ||
    COALESCE(v_vendor_name, '')
  );

  FOR v_search IN
    SELECT s.id, s.customer_id, s.query_normalized, s.filters
    FROM public.saved_searches AS s
    WHERE s.alerts_enabled = true
  LOOP
    v_filters := v_search.filters;
    v_search_query := CASE
      WHEN v_search.query_normalized = '' THEN NULL
      ELSE websearch_to_tsquery('simple'::regconfig, v_search.query_normalized)
    END;

    IF (
      v_search.query_normalized = ''
      OR (
        v_search_query IS NOT NULL
        AND v_product_document @@ v_search_query
      )
      OR strpos(v_product_text, v_search.query_normalized) > 0
      OR extensions.similarity(lower(NEW.title), v_search.query_normalized) >= 0.18
      OR extensions.similarity(lower(v_vendor_name), v_search.query_normalized) >= 0.25
    )
    AND (
      v_filters->>'category_slug' IS NULL
      OR NEW.category_slug = v_filters->>'category_slug'
    )
    AND (
      v_filters->>'min_price' IS NULL
      OR NEW.price >= (v_filters->>'min_price')::numeric
    )
    AND (
      v_filters->>'max_price' IS NULL
      OR NEW.price <= (v_filters->>'max_price')::numeric
    )
    AND (
      NOT COALESCE((v_filters->>'canadian_only')::boolean, false)
      OR v_vendor_country = 'CA'
    )
    AND (
      NOT COALESCE((v_filters->>'sale_only')::boolean, false)
      OR (
        NEW.compare_at_price IS NOT NULL
        AND NEW.compare_at_price > NEW.price
      )
    )
    AND (
      v_filters->>'min_rating' IS NULL
      OR v_rating_average >= (v_filters->>'min_rating')::numeric
    ) THEN
      INSERT INTO public.saved_search_alerts (
        saved_search_id, customer_id, product_id
      ) VALUES (
        v_search.id, v_search.customer_id, NEW.id
      )
      ON CONFLICT (saved_search_id, product_id) DO NOTHING;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_saved_search_alerts_for_product()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS products_queue_saved_search_alerts
ON public.products;
CREATE TRIGGER products_queue_saved_search_alerts
AFTER INSERT OR UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.queue_saved_search_alerts_for_product();

REVOKE ALL ON FUNCTION public.save_my_search(text, jsonb)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_search(text, jsonb)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.list_my_saved_searches()
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_saved_searches()
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.list_my_saved_search_alerts(integer)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_saved_search_alerts(integer)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.mark_my_saved_search_alerts_read(uuid[])
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_my_saved_search_alerts_read(uuid[])
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.set_my_saved_search_alerts_enabled(uuid, boolean)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_saved_search_alerts_enabled(uuid, boolean)
TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.delete_my_saved_search(uuid)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_saved_search(uuid)
TO authenticated, service_role;

-- Production must never display demo catalog or dashboard seed data.
UPDATE public.marketplace_settings
SET demo_mode = false
WHERE id = true
  AND demo_mode = true;

CREATE OR REPLACE FUNCTION public.get_1lv_schema_version()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT '20261206154500';
$$;

REVOKE ALL ON FUNCTION public.get_1lv_schema_version()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_1lv_schema_version()
TO service_role;
