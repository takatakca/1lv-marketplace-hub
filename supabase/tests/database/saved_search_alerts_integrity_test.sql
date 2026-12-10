begin;

create extension if not exists pgtap with schema extensions;
select plan(34);

select ok(
  to_regclass('public.saved_searches') is not null
  and to_regclass('public.saved_search_alerts') is not null,
  'account saved-search and alert tables exist'
);

select is(
  (select count(*)::integer
   from pg_policies
   where schemaname = 'public'
     and tablename in ('saved_searches', 'saved_search_alerts')
     and policyname = 'TAKATAK authenticated sessions only'
     and permissive = 'RESTRICTIVE'),
  2,
  'both saved-search tables enforce restrictive TAKATAK session RLS'
);

select ok(
  not has_table_privilege('authenticated', 'public.saved_searches', 'SELECT')
  and not has_table_privilege('authenticated', 'public.saved_search_alerts', 'SELECT'),
  'browser roles cannot directly read saved-search or alert rows'
);

select ok(
  not has_table_privilege('authenticated', 'public.saved_searches', 'INSERT')
  and not has_table_privilege('authenticated', 'public.saved_searches', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.saved_search_alerts', 'INSERT')
  and not has_table_privilege('authenticated', 'public.saved_search_alerts', 'UPDATE'),
  'browser roles cannot bypass account-scoped saved-search RPCs'
);

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.saved_search_alerts'::regclass
      and conname = 'saved_search_alerts_search_product_unique'
  ),
  'one product creates at most one alert per saved search'
);

select ok(
  to_regprocedure('public.save_my_search(text,jsonb)') is not null
  and has_function_privilege('authenticated','public.save_my_search(text,jsonb)','EXECUTE')
  and not has_function_privilege('anon','public.save_my_search(text,jsonb)','EXECUTE'),
  'saved-search creation is authenticated-only'
);

select ok(
  to_regprocedure('public.list_my_saved_searches()') is not null
  and to_regprocedure('public.list_my_saved_search_alerts(integer)') is not null
  and to_regprocedure('public.mark_my_saved_search_alerts_read(uuid[])') is not null,
  'account saved-search and notification projections exist'
);

select ok(
  to_regprocedure('public.set_my_saved_search_alerts_enabled(uuid,boolean)') is not null
  and to_regprocedure('public.delete_my_saved_search(uuid)') is not null,
  'saved searches can be disabled and deleted'
);

select ok(
  exists (
    select 1 from pg_trigger
    where tgname = 'products_queue_saved_search_alerts'
      and not tgisinternal
  ),
  'newly published or updated products queue matching alerts'
);

select ok(
  position('public.is_takatak_authorized_session()' in pg_get_functiondef(
    'public.save_my_search(text,jsonb)'::regprocedure)) > 0
  and position('Saved search limit reached' in pg_get_functiondef(
    'public.save_my_search(text,jsonb)'::regprocedure)) > 0,
  'saved-search creation verifies TAKATAK session and enforces a bounded account quota'
);

set local session_replication_role = replica;

insert into public.profiles (id, display_name) values
  ('11111111-1111-4111-8111-111111111111', 'Saved Search User A'),
  ('22222222-2222-4222-8222-222222222222', 'Saved Search User B');

insert into public.takatak_authorized_sessions
  (session_id, user_id, takatak_person_id)
values
  ('33333333-3333-4333-8333-333333333333',
   '11111111-1111-4111-8111-111111111111',
   '44444444-4444-4444-8444-444444444444'),
  ('55555555-5555-4555-8555-555555555555',
   '22222222-2222-4222-8222-222222222222',
   '66666666-6666-4666-8666-666666666666');

insert into public.vendors (
  id, user_id, store_name, slug, country, status, subscription_status
) values (
  '88888888-8888-4888-8888-888888888888',
  '11111111-1111-4111-8111-111111111111',
  'Saved Search Test Store',
  'saved-search-test-store',
  'CA',
  'active',
  'active'
);

set local session_replication_role = origin;

insert into public.categories (slug, name_en, name_fr, active, position)
values ('saved-search-electronics', 'Electronics', 'Électronique', true, 0);

select set_config('request.jwt.claims',jsonb_build_object(
  'sub','11111111-1111-4111-8111-111111111111',
  'role','authenticated',
  'session_id','33333333-3333-4333-8333-333333333333',
  'email','takatak.44444444-4444-4444-8444-444444444444@auth.1lv.ca',
  'app_metadata',jsonb_build_object(
    'auth_source','takatak',
    'takatak_person_id','44444444-4444-4444-8444-444444444444'),
  'amr',jsonb_build_array(jsonb_build_object('method','otp'))
)::text,true);

create temporary table test_saved_search (id uuid);
insert into test_saved_search
select public.save_my_search(
  'wireless headphones',
  '{"category_slug":"saved-search-electronics","min_price":50,"max_price":120,"canadian_only":true,"sale_only":true}'::jsonb
);

select is(
  (select id from test_saved_search),
  public.save_my_search(
    'WIRELESS HEADPHONES',
    '{"category_slug":"saved-search-electronics","min_price":50,"max_price":120,"canadian_only":true,"sale_only":true}'::jsonb
  ),
  'duplicate normalized search returns the existing saved-search id'
);

select is(
  (select count(*)::integer from public.saved_searches
   where customer_id = '11111111-1111-4111-8111-111111111111'),
  1,
  'duplicate saves do not create duplicate searches'
);

select lives_ok(
  $product_one$ INSERT INTO public.products (
    id, vendor_id, slug, title, description, short_description,
    category_slug, price, compare_at_price, sku, inventory_quantity,
    track_inventory, images, status
  ) VALUES (
    '99999999-9999-4999-8999-999999999999',
    '88888888-8888-4888-8888-888888888888',
    'wireless-studio-headphones',
    'Wireless Studio Headphones',
    'Closed back wireless headphones',
    'Wireless studio audio',
    'saved-search-electronics',
    89.99,
    129.99,
    'SEARCH-HEADPHONES-001',
    5,
    true,
    '["https://example.com/headphones.jpg"]'::jsonb,
    'active'
  ) $product_one$,
  'a newly published live product is accepted and evaluated for alerts'
);

select is(
  (select count(*)::integer from public.saved_search_alerts
   where saved_search_id = (select id from test_saved_search)),
  1,
  'matching product creates one in-account alert'
);

select lives_ok(
  $product_update$ UPDATE public.products
   SET title = 'Wireless Headphones Studio Edition'
   WHERE id = '99999999-9999-4999-8999-999999999999' $product_update$,
  'product edits can be re-evaluated without duplicate alerts'
);

select is(
  (select count(*)::integer from public.saved_search_alerts
   where saved_search_id = (select id from test_saved_search)),
  1,
  'repeated product updates do not duplicate saved-search alerts'
);

select is(
  (select count(*)::integer from public.list_my_saved_search_alerts(20)),
  1,
  'customer alert projection returns the matching product'
);

select is(
  public.mark_my_saved_search_alerts_read(NULL),
  1,
  'customer can mark their own alert as read'
);

select set_config('request.jwt.claims',jsonb_build_object(
  'sub','22222222-2222-4222-8222-222222222222',
  'role','authenticated',
  'session_id','55555555-5555-4555-8555-555555555555',
  'email','takatak.66666666-6666-4666-8666-666666666666@auth.1lv.ca',
  'app_metadata',jsonb_build_object(
    'auth_source','takatak',
    'takatak_person_id','66666666-6666-4666-8666-666666666666'),
  'amr',jsonb_build_array(jsonb_build_object('method','otp'))
)::text,true);

select is(
  (select count(*)::integer from public.list_my_saved_search_alerts(20)),
  0,
  'another customer cannot see the first customer alert'
);

select is(
  public.mark_my_saved_search_alerts_read(ARRAY[
    (select id from public.saved_search_alerts
     where saved_search_id = (select id from test_saved_search))
  ]),
  0,
  'another customer cannot mark the first customer alert as read'
);

select is(
  public.delete_my_saved_search((select id from test_saved_search)),
  false,
  'another customer cannot delete the first customer search'
);

select is(
  public.set_my_saved_search_alerts_enabled((select id from test_saved_search), false),
  false,
  'another customer cannot change the first customer alert settings'
);

select set_config('request.jwt.claims',jsonb_build_object(
  'sub','11111111-1111-4111-8111-111111111111',
  'role','authenticated',
  'session_id','33333333-3333-4333-8333-333333333333',
  'email','takatak.44444444-4444-4444-8444-444444444444@auth.1lv.ca',
  'app_metadata',jsonb_build_object(
    'auth_source','takatak',
    'takatak_person_id','44444444-4444-4444-8444-444444444444'),
  'amr',jsonb_build_array(jsonb_build_object('method','otp'))
)::text,true);

select is(
  public.set_my_saved_search_alerts_enabled((select id from test_saved_search), false),
  true,
  'owner can disable notifications for one saved search'
);

select lives_ok(
  $product_two$ INSERT INTO public.products (
    id, vendor_id, slug, title, category_slug, price, compare_at_price,
    sku, inventory_quantity, track_inventory, images, status
  ) VALUES (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '88888888-8888-4888-8888-888888888888',
    'wireless-headphones-budget',
    'Wireless Headphones Budget',
    'saved-search-electronics',
    99.99,
    129.99,
    'SEARCH-HEADPHONES-002',
    3,
    true,
    '["https://example.com/headphones-budget.jpg"]'::jsonb,
    'active'
  ) $product_two$,
  'new products continue publishing while one search has alerts disabled'
);

select is(
  (select count(*)::integer from public.saved_search_alerts
   where saved_search_id = (select id from test_saved_search)),
  1,
  'disabled search does not create new alerts'
);

select is(
  public.set_my_saved_search_alerts_enabled((select id from test_saved_search), true),
  true,
  'owner can re-enable notifications for one saved search'
);

select lives_ok(
  $product_three$ INSERT INTO public.products (
    id, vendor_id, slug, title, category_slug, price, compare_at_price,
    sku, inventory_quantity, track_inventory, images, status
  ) VALUES (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '88888888-8888-4888-8888-888888888888',
    'wireless-headphones-plus',
    'Wireless Headphones Plus',
    'saved-search-electronics',
    109.99,
    149.99,
    'SEARCH-HEADPHONES-003',
    4,
    true,
    '["https://example.com/headphones-plus.jpg"]'::jsonb,
    'active'
  ) $product_three$,
  'new matching product is alerted after notifications are re-enabled'
);

select is(
  (select count(*)::integer from public.saved_search_alerts
   where saved_search_id = (select id from test_saved_search)),
  2,
  're-enabled search receives a new product alert'
);

select is(
  (select unread_count::integer from public.list_my_saved_searches()
   where id = (select id from test_saved_search)),
  1,
  'saved-search summary exposes the correct unread count'
);

select throws_ok(
  $$ SELECT public.save_my_search(
    'invalid price',
    '{"min_price":200,"max_price":100}'::jsonb
  ) $$,
  '22023',
  'Minimum price cannot exceed maximum price',
  'invalid price range is rejected by the database'
);

select throws_ok(
  $$ SELECT public.save_my_search(
    'invalid filter',
    '{"unexpected":"value"}'::jsonb
  ) $$,
  '22023',
  'Saved search contains an unsupported filter',
  'unknown filter keys are rejected'
);

select is(
  public.delete_my_saved_search((select id from test_saved_search)),
  true,
  'owner can delete their own saved search'
);

select is(
  (select count(*)::integer from public.saved_search_alerts
   where saved_search_id = (select id from test_saved_search)),
  0,
  'deleting a search cascades its in-app alerts'
);

select is(
  public.get_1lv_schema_version(),
  '20261206154500',
  'production schema marker matches the saved-search migration'
);

select * from finish();
rollback;
