begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

select ok(
  has_function_privilege('authenticated', 'public.list_my_cart_with_revisions()', 'execute')
  and not has_function_privilege('anon', 'public.list_my_cart_with_revisions()', 'execute'),
  'revision projection requires an authenticated session');
select ok(
  not has_table_privilege('authenticated', 'public.checkout_cart_bindings', 'select,insert,update,delete')
  and not has_table_privilege('anon', 'public.checkout_cart_bindings', 'select,insert,update,delete'),
  'browser roles have no access to the bindings');
select ok(
  has_function_privilege('service_role',
    'public.create_marketplace_order_from_cart(uuid,text,text,jsonb,jsonb,jsonb,uuid,text)', 'execute')
  and not has_function_privilege('authenticated',
    'public.create_marketplace_order_from_cart(uuid,text,text,jsonb,jsonb,jsonb,uuid,text)', 'execute')
  and not has_function_privilege('anon',
    'public.create_marketplace_order_from_cart(uuid,text,text,jsonb,jsonb,jsonb,uuid,text)', 'execute'),
  'only the trusted server can create orders with cart bindings');
select throws_ok('select public.list_my_cart_with_revisions()', '42501',
  'Authorized TAKATAK customer session required', 'missing session fails closed');

-- Only external Auth fixtures bypass foreign keys. Application writes below
-- execute the real list, locked checkout, inventory and payment triggers.
set local session_replication_role = replica;
insert into public.profiles (id, display_name) values
  ('11111111-1111-4111-8111-111111111111', 'Cart A'),
  ('22222222-2222-4222-8222-222222222222', 'Cart B');
insert into public.takatak_authorized_sessions (session_id, user_id, takatak_person_id)
values ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111',
        '44444444-4444-4444-8444-444444444444');
insert into public.vendors (id, user_id, store_name, slug, status, subscription_status)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'Cart Vendor', 'paid-cart-vendor', 'active', 'active');
set local session_replication_role = origin;

insert into public.categories (slug, name_en) values ('paid-cart-test', 'Paid cart');
insert into public.products (
  id, vendor_id, slug, title, category_slug, price, inventory_quantity, images, status
)
select ('cccccccc-cccc-4ccc-8ccc-ccccccccccc' || n)::uuid,
       'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'paid-cart-' || n, 'Cart product ' || n,
       'paid-cart-test', 12, 80, '["https://example.invalid/cart.jpg"]'::jsonb, 'active'
from generate_series(1,9) as g(n);

insert into public.product_variants (
  id, product_id, vendor_id, sku, price, inventory_quantity, option_signature
)
select ('dddddddd-dddd-4ddd-8ddd-ddddddddddd' || n)::uuid,
       'cccccccc-cccc-4ccc-8ccc-ccccccccccc7', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'PAID-CART-' || n, 18, 80, 'size-' || n
from generate_series(1,2) as g(n);

insert into public.customer_cart_items (customer_id, product_id, variant_id, quantity)
select '11111111-1111-4111-8111-111111111111', p.id, v.id, 2
from public.products p left join public.product_variants v on v.product_id = p.id
where p.category_slug = 'paid-cart-test' and p.slug <> 'paid-cart-9';
insert into public.customer_cart_items (customer_id, product_id, quantity)
values ('22222222-2222-4222-8222-222222222222','cccccccc-cccc-4ccc-8ccc-ccccccccccc1',2);

select set_config('request.jwt.claims','{
  "sub":"11111111-1111-4111-8111-111111111111","role":"authenticated",
  "session_id":"33333333-3333-4333-8333-333333333333",
  "email":"takatak.44444444-4444-4444-8444-444444444444@auth.1lv.ca",
  "app_metadata":{"auth_source":"takatak","takatak_person_id":"44444444-4444-4444-8444-444444444444"},
  "amr":[{"method":"otp"}]
}',true);

create temporary table submitted as
select line from jsonb_array_elements(public.list_my_cart_with_revisions()) as s(line);
select is((select count(distinct line->>'cart_revision') from submitted), 9::bigint,
  'the customer sees one distinct revision for each of their own nine lines');

-- #5 was rewritten by another tab after this checkout loaded. #6 is from a
-- legacy request. #8 purchases less than the stored quantity. Leave SKU B out.
update public.customer_cart_items set quantity = 2
where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc5';
update submitted set line = line - 'cart_revision' where line->>'slug' = 'paid-cart-6';
update submitted set line = line || '{"quantity":1}'::jsonb where line->>'slug' = 'paid-cart-8';
delete from submitted where line->>'variant_sku' = 'PAID-CART-2';

create function pg_temp.cart_checkout(_key uuid, _customer uuid)
returns jsonb language sql as $$
  select public.create_marketplace_order_from_cart(
    _customer, 'paid-cart@example.invalid', '+15145551234',
    '{"first_name":"Cart","last_name":"Test","address":"123 Test Street",
      "city":"Montreal","province":"QC","postal_code":"H2H2H2","country":"Canada"}'::jsonb,
    null, (select jsonb_agg(line) from submitted), _key, null
  );
$$;

select is((pg_temp.cart_checkout('99999999-9999-4999-8999-999999999999', null)->>'reused')::boolean,
  false, 'guest checkout with an injected revision is still a guest order');
select is((select count(*) from public.checkout_cart_bindings), 0::bigint,
  'a guest cannot bind a customer cart');

select is((pg_temp.cart_checkout('55555555-5555-4555-8555-555555555555',
  '11111111-1111-4111-8111-111111111111')->>'reused')::boolean,
  false, 'signed-in checkout creates a fresh order');
select is((select count(*) from public.checkout_cart_bindings), 5::bigint,
  'only exact quantity, revision and SKU matches are bound');

-- Refresh the stale revision on retry. It must never be attached retroactively.
update submitted set line = line || jsonb_build_object('cart_revision',
  (select cart_revision from public.customer_cart_items
   where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc5'))
where line->>'slug' = 'paid-cart-5';
select is((pg_temp.cart_checkout('55555555-5555-4555-8555-555555555555',
  '11111111-1111-4111-8111-111111111111')->>'reused')::boolean,
  true, 'retries retain the original order');
select is((select count(*) from public.checkout_cart_bindings), 5::bigint,
  'an idempotent retry never binds a newer revision');

-- #2 additional quantity, #3 edited back to the same quantity, #4 re-added,
-- #9 new since checkout. All must survive.
update public.customer_cart_items set quantity = 3
where product_id in ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2','cccccccc-cccc-4ccc-8ccc-ccccccccccc3');
update public.customer_cart_items set quantity = 2
where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
delete from public.customer_cart_items where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4';
insert into public.customer_cart_items (customer_id, product_id, quantity) values
  ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-ccccccccccc4',2),
  ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-ccccccccccc9',1);

update public.orders set stripe_payment_intent_id = 'pi_cartTest', payment_status = 'failed'
where customer_id = '11111111-1111-4111-8111-111111111111';
select is(jsonb_array_length(public.list_my_cart_with_revisions()), 10,
  'failed checkout preserves the entire account cart');

-- Independent orders exercising the three negative payment gates with the
-- very same still-purchasable lines. Run their checkouts as the API role.
grant select on submitted to service_role;
set local role service_role;
do $$
declare
  v_intent text;
  v_order uuid;
begin
  foreach v_intent in array array['pi_noCommit','pi_changed','pi_nonService'] loop
    v_order := (pg_temp.cart_checkout(gen_random_uuid(),
      '11111111-1111-4111-8111-111111111111')->>'order_id')::uuid;
    update public.orders set stripe_payment_intent_id = v_intent where id = v_order;
    if v_intent <> 'pi_noCommit' then
      perform public.commit_order_inventory(v_order);
    end if;
  end loop;
end;
$$;
update public.orders set payment_status = 'paid', status = 'processing'
where stripe_payment_intent_id = 'pi_noCommit';
set local role postgres;
select is(jsonb_array_length(public.list_my_cart_with_revisions()), 10,
  'paid without a prior inventory commit leaves even unchanged revisions intact');
set local role service_role;
update public.orders set payment_status = 'paid', status = 'processing',
  stripe_payment_intent_id = 'pi_replaced' where stripe_payment_intent_id = 'pi_changed';
set local role postgres;
select is(jsonb_array_length(public.list_my_cart_with_revisions()), 10,
  'a simultaneous PaymentIntent replacement cannot reconcile a cart');
update public.orders set payment_status = 'paid', status = 'processing'
where stripe_payment_intent_id = 'pi_nonService';
select is(jsonb_array_length(public.list_my_cart_with_revisions()), 10,
  'an administrative status edit outside the service role cannot reconcile a cart');

select ok((select public.commit_order_inventory(id) from public.orders
  where stripe_payment_intent_id = 'pi_cartTest'), 'inventory commits before payment reconciliation');
select is(jsonb_array_length(public.list_my_cart_with_revisions()), 10,
  'inventory alone is insufficient to reconcile a cart');

set local role service_role;
update public.orders set payment_status = 'paid', status = 'processing'
where stripe_payment_intent_id = 'pi_cartTest';
set local role postgres;

select is((select array_agg((item->>'slug') || ':' || (item->>'quantity') order by item->>'slug')
  from jsonb_array_elements(public.list_my_cart_with_revisions()) as s(item)),
  array['paid-cart-2:3','paid-cart-3:2','paid-cart-4:2','paid-cart-5:2','paid-cart-6:2',
        'paid-cart-7:2','paid-cart-8:2','paid-cart-9:1'],
  'only the unchanged purchased parent line and purchased SKU were removed');
select is((select variant_id from public.customer_cart_items
  where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc7'),
  'dddddddd-dddd-4ddd-8ddd-ddddddddddd2'::uuid, 'unselected sibling SKU remains');
select is((select quantity from public.customer_cart_items
  where customer_id = '22222222-2222-4222-8222-222222222222'), 2,
  'another customer with the same product and quantity is unaffected');

insert into public.customer_cart_items (customer_id, product_id, quantity)
values ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-ccccccccccc1',2);
set local role service_role;
update public.orders set payment_status = 'paid' where stripe_payment_intent_id = 'pi_cartTest';
set local role postgres;
select is(jsonb_array_length(public.list_my_cart_with_revisions()), 9,
  'repeated payment notification leaves newly added lines intact');

-- The guest capability grants access only to revisions from that exact order.
-- Browser input alone never proves successful payment.
update submitted set line = line ||
  '{"guest_revision":"77777777-7777-4777-8777-777777777777"}'::jsonb
where line->>'variant_sku' = 'PAID-CART-1';
create temporary table guest_receipt as
select pg_temp.cart_checkout('88888888-8888-4888-8888-888888888888', null) as receipt;
create temporary view paid_guest_lines as
select l.* from guest_receipt r cross join lateral public.list_paid_guest_cart_lines(
  (r.receipt->>'order_id')::uuid, r.receipt->>'order_number',
  '88888888-8888-4888-8888-888888888888'
) as l;
select ok(has_function_privilege('anon','public.list_paid_guest_cart_lines(uuid,text,uuid)','execute'),
  'guests can request the capability-checked reconciliation projection');
select is((select count(*) from paid_guest_lines), 0::bigint,
  'even the correct guest receipt capability returns no lines while unpaid');
update submitted set line = line ||
  '{"guest_revision":"66666666-6666-4666-8666-666666666666"}'::jsonb
where line->>'variant_sku' = 'PAID-CART-1';
select is((pg_temp.cart_checkout('88888888-8888-4888-8888-888888888888',null)->>'reused')::boolean,
  true, 'guest retry with newer browser revisions reuses the first order');
update public.orders set stripe_payment_intent_id = 'pi_guestCart'
where id = (select (receipt->>'order_id')::uuid from guest_receipt);
select public.commit_order_inventory(id) from public.orders where stripe_payment_intent_id = 'pi_guestCart';
set local role service_role;
update public.orders set payment_status = 'paid', status = 'processing'
where stripe_payment_intent_id = 'pi_guestCart';
set local role postgres;
select is((select guest_revision from paid_guest_lines
  where product_id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc7'
    and variant_id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1' and quantity = 2),
  '77777777-7777-4777-8777-777777777777'::uuid,
  'paid guest lookup returns the original SKU, quantity and revision');
select is((select count(*) from paid_guest_lines), 1::bigint,
  'guest lookup excludes every line without a guest revision');
select is((select count(*) from guest_receipt r cross join lateral public.list_paid_guest_cart_lines(
  (r.receipt->>'order_id')::uuid, r.receipt->>'order_number', gen_random_uuid()
) as l), 0::bigint, 'wrong lookup key cannot authorize a guest cart change');
select is((select count(*) from guest_receipt r cross join lateral public.list_paid_guest_cart_lines(
  gen_random_uuid(), r.receipt->>'order_number', '88888888-8888-4888-8888-888888888888'
) as l), 0::bigint, 'wrong order ID cannot authorize a guest cart change');
update public.orders set payment_status = 'refunded' where stripe_payment_intent_id = 'pi_guestCart';
select is((select count(*) from paid_guest_lines), 0::bigint,
  'a refunded receipt no longer authorizes guest cart cleanup');

-- Exercise the checkout path, including stock rollback on a declined promotion.
insert into public.promotions(code, name, discount_type, discount_value, active, per_customer_limit)
values ('CARTONE', 'One per customer', 'fixed', 1, true, 1);
create function pg_temp.discount_checkout(_customer uuid, _email text)
returns jsonb language sql as $$
  select public.create_marketplace_order_from_cart(
    _customer, _email, '+15145551234',
    '{"first_name":"Cart","last_name":"Test","address":"123 Test Street",
      "city":"Montreal","province":"QC","postal_code":"H2H2H2","country":"Canada"}'::jsonb,
    null, '[{"product_id":"cccccccc-cccc-4ccc-8ccc-ccccccccccc9","quantity":1}]'::jsonb,
    gen_random_uuid(), 'CARTONE'
  );
$$;
select lives_ok($q$select pg_temp.discount_checkout(null,'guest@example.invalid')$q$,
  'guest reserves the discount');
select is((select inventory_quantity from public.products where slug = 'paid-cart-9'), 79,
  'guest reserves one item');
select throws_ok($q$select pg_temp.discount_checkout('11111111-1111-4111-8111-111111111111',
  'GUEST@example.invalid')$q$, 'P0001', 'Promotion customer usage limit has been reached',
  'account checkout includes the prior guest reservation');
select is((select inventory_quantity from public.products where slug = 'paid-cart-9'), 79,
  'declined promotion rolls back the additional stock reservation');
select lives_ok($q$select pg_temp.discount_checkout('22222222-2222-4222-8222-222222222222',
  'other@example.invalid')$q$, 'unrelated customer retains their own allowance');
select throws_ok($q$select pg_temp.discount_checkout('22222222-2222-4222-8222-222222222222',
  'changed@example.invalid')$q$, 'P0001', 'Promotion customer usage limit has been reached',
  'account usage still counts after a contact change');
select throws_ok($q$select pg_temp.discount_checkout(null,'other@example.invalid')$q$,
  'P0001', 'Promotion customer usage limit has been reached',
  'guest checkout includes the earlier account reservation');
update public.promotion_redemptions set status='released', released_at=now()
where code_snapshot='CARTONE' and customer_id is null;
select lives_ok($q$select pg_temp.discount_checkout('11111111-1111-4111-8111-111111111111',
  'guest@example.invalid')$q$, 'released discount no longer counts');

select * from finish();
rollback;
