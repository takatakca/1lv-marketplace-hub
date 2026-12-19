begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.saved_shipping_addresses'::regclass)
  and exists (select 1 from pg_policies where schemaname = 'public'
    and tablename = 'saved_shipping_addresses' and permissive = 'RESTRICTIVE'
    and policyname = 'TAKATAK authenticated sessions only'),
  'address book enforces the restrictive session policy'
);
select ok(
  not has_table_privilege('authenticated', 'public.saved_shipping_addresses', 'SELECT,INSERT,UPDATE,DELETE')
  and not has_table_privilege('anon', 'public.saved_shipping_addresses', 'SELECT,INSERT,UPDATE,DELETE'),
  'guests and accounts cannot directly read or mutate address rows'
);
select ok(
  (select bool_and(has_function_privilege('authenticated', signature, 'EXECUTE')
    and not has_function_privilege('anon', signature, 'EXECUTE'))
   from unnest(array['public.list_my_shipping_addresses(uuid)',
     'public.save_my_shipping_address(uuid,jsonb)',
     'public.delete_my_shipping_address(uuid,uuid)']) as rpc(signature)),
  'only signed-in customers may call the three RPCs from a browser'
);
select throws_ok(
  $$select * from public.list_my_shipping_addresses(null)$$,
  '42501', 'TAKATAK customer session required', 'no address book for guests'
);

set local session_replication_role = replica;
insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');
insert into public.profiles (id, display_name) values
  ('11111111-1111-4111-8111-111111111111', 'Address User A'),
  ('22222222-2222-4222-8222-222222222222', 'Address User B');
insert into public.takatak_authorized_sessions (session_id, user_id, takatak_person_id)
values
  ('33333333-3333-4333-8333-333333333333',
   '11111111-1111-4111-8111-111111111111',
   '44444444-4444-4444-8444-444444444444'),
  ('55555555-5555-4555-8555-555555555555',
   '22222222-2222-4222-8222-222222222222',
   '66666666-6666-4666-8666-666666666666');
set local session_replication_role = origin;

create temporary table address_claims as
select user_id, jsonb_build_object(
  'sub',user_id, 'role','authenticated', 'session_id',session_id,
  'email','takatak.' || takatak_person_id::text || '@auth.1lv.ca',
  'app_metadata',jsonb_build_object('auth_source','takatak','takatak_person_id',takatak_person_id),
  'amr',jsonb_build_array(jsonb_build_object('method','otp'))
)::text as claims
from public.takatak_authorized_sessions
where session_id in ('33333333-3333-4333-8333-333333333333','55555555-5555-4555-8555-555555555555');

select set_config('request.jwt.claims',claims,true) from address_claims
  where user_id = '11111111-1111-4111-8111-111111111111';
create temporary table address_sample as
select '{"first_name":" Yves ","last_name":"Test","address":"1 rue Test",
  "city":"Montréal","province":"qc","postal_code":"h2x-1y4","country":"ca",
  "customer_id":"22222222-2222-4222-8222-222222222222","phone":"omit"}'::jsonb as addr;
create temporary table address_saved as
select public.save_my_shipping_address(auth.uid(), addr) as id from address_sample;

select is(
  (select shipping_address from public.list_my_shipping_addresses(auth.uid())),
  '{"first_name":"Yves","last_name":"Test","address":"1 rue Test","city":"Montréal",
    "province":"QC","postal_code":"H2X 1Y4","country":"Canada"}'::jsonb,
  'checkout normalizes fields, drops unrelated information and ignores client ownership'
);
select is(
  (select public.save_my_shipping_address(auth.uid(),shipping_address)
   from public.list_my_shipping_addresses(auth.uid())),
  (select id from address_saved), 'retry with normalized data returns the original row'
);
select is((select count(*)::int from public.list_my_shipping_addresses(auth.uid())),
  1, 'retry created no duplicate');
select throws_ok(
  $$select public.save_my_shipping_address(auth.uid(),addr || '{"postal_code":"99999"}'::jsonb)
    from address_sample$$, '22023', 'Shipping postal code is invalid', 'malformed postal codes rejected'
);
select throws_ok(
  $$select public.save_my_shipping_address(auth.uid(),addr || '{"country":"US"}'::jsonb)
    from address_sample$$, '22023', '1LV checkout supports Canadian addresses only', 'non-Canadian address rejected'
);
select throws_ok(
  $$select public.save_my_shipping_address(auth.uid(),addr || jsonb_build_object('city', 'X' || chr(10)))
    from address_sample$$, '22023', 'Shipping address contains invalid text', 'line breaks rejected'
);

select set_config('request.jwt.claims',claims,true) from address_claims
  where user_id = '22222222-2222-4222-8222-222222222222';
select is((select count(*)::int from public.list_my_shipping_addresses(auth.uid())), 0,
  'another authorized account does not see the saved recipient');
select is(public.delete_my_shipping_address(auth.uid(),(select id from address_saved)), false,
  'another account cannot delete even a known address id');
select throws_ok(
  $$select * from public.list_my_shipping_addresses('11111111-1111-4111-8111-111111111111')$$,
  '42501', 'TAKATAK customer session required', 'stale tab cannot read across account switches'
);
select throws_ok(
  $$select public.save_my_shipping_address('11111111-1111-4111-8111-111111111111',addr)
    from address_sample$$, '42501', 'TAKATAK customer session required',
  'stale tab cannot save personal information to another account'
);
select throws_ok(
  $$select public.delete_my_shipping_address('11111111-1111-4111-8111-111111111111',id)
    from address_saved$$, '42501', 'TAKATAK customer session required',
  'stale tab cannot delete records'
);
select ok(
  (select public.save_my_shipping_address(auth.uid(),addr) from address_sample) <>
  (select id from address_saved), 'same address on another account has its own id'
);

select set_config('request.jwt.claims',claims,true) from address_claims
  where user_id = '11111111-1111-4111-8111-111111111111';
select is(public.delete_my_shipping_address(auth.uid(),(select id from address_saved)), true,
  'owner may remove a saved address');
select is((select count(*)::int from public.list_my_shipping_addresses(auth.uid())), 0,
  'removed address no longer returned');
select is((select count(*)::int from public.saved_shipping_addresses), 1,
  'other account retained its own address');
select count(public.save_my_shipping_address(auth.uid(),addr ||
  jsonb_build_object('address', n::text || ' rue Exemple')))
from address_sample cross join generate_series(1, 10) numbers(n);
select throws_ok(
  $$select public.save_my_shipping_address(auth.uid(),addr) from address_sample$$,
  '54000', 'Shipping address limit reached', 'per-account address book is bounded'
);
update public.takatak_authorized_sessions set revoked_at = now() where user_id = auth.uid();
select throws_ok(
  $$select * from public.list_my_shipping_addresses(auth.uid())$$,
  '42501', 'TAKATAK customer session required', 'revoked session cannot retrieve addresses'
);

select * from finish();
rollback;
