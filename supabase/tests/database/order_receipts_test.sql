begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

select ok(not has_table_privilege('anon','public.order_receipt_dispatch','SELECT')
  and not has_table_privilege('authenticated','public.order_receipt_dispatch','UPDATE')
  and not has_table_privilege('authenticated','public.order_receipt_dispatch','SELECT'),
  'receipt attempts are private');
select ok(not has_function_privilege('anon','public.claim_order_receipt(uuid,text,bigint,text)','execute')
  and not has_function_privilege('authenticated','public.claim_order_receipt(uuid,text,bigint,text)','execute')
  and not has_function_privilege('authenticated','public.finish_order_receipt(uuid,uuid,text)','execute')
  and not has_function_privilege('anon','public.finish_order_receipt(uuid,uuid,text)','execute'),
  'customers and visitors cannot claim or complete a dispatch');
select ok(has_function_privilege('service_role','public.claim_order_receipt(uuid,text,bigint,text)','execute')
  and has_function_privilege('service_role','public.finish_order_receipt(uuid,uuid,text)','execute'),
  'service can claim and complete a dispatch');
insert into public.orders (id, customer_email, stripe_payment_intent_id, total)
values ('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30', 'payer@example.invalid', 'pi_receipt_test', 12.50);
create function pg_temp.try_claim() returns jsonb language sql as $$
  select public.claim_order_receipt('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30','pi_receipt_test',1250,'cad');
$$;
select is(pg_temp.try_claim()->>'state', 'ineligible', 'unpaid order blocked');
update public.orders set payment_status='paid' where stripe_payment_intent_id = 'pi_receipt_test';
select is(pg_temp.try_claim()->>'state', 'ineligible', 'uncommitted stock blocked');
update public.orders set inventory_committed_at=now() where stripe_payment_intent_id = 'pi_receipt_test';
select is(public.claim_order_receipt('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30','pi_other',1250,'cad')->>'state',
  'ineligible','wrong intent blocked');
select is(public.claim_order_receipt('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30','pi_receipt_test',1249,'cad')->>'state',
  'ineligible','wrong total blocked');
select is(public.claim_order_receipt('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30','pi_receipt_test',1250,'usd')->>'state',
  'ineligible','wrong currency blocked');
create temp table claims as select pg_temp.try_claim() as first;
select is((select first->>'email' from claims), 'payer@example.invalid', 'only winning claim gets order recipient');
select is(pg_temp.try_claim(), '{"state":"sending"}'::jsonb, 'duplicate cannot acquire a sending receipt');
select ok(public.finish_order_receipt('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30',
  (select (first->>'claim_id')::uuid from claims),'retryable'), 'pre-acceptance failure recorded');
select is(pg_temp.try_claim()->>'state','claimed','safe retry obtains a new token');
select ok(not public.finish_order_receipt('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30',
  (select (first->>'claim_id')::uuid from claims),'sent'), 'old claim cannot finish newer receipt');
select ok(public.finish_order_receipt('ed0dcd3c-ebd4-4781-bcec-a42b0022fa30',
  (select claim_id from public.order_receipt_dispatch where intent_id='pi_receipt_test'),'sent'), 'current worker finishes');
select is(pg_temp.try_claim(),'{"state":"sent"}'::jsonb,'sent receipt cannot be reclaimed');
insert into public.orders (customer_email,stripe_payment_intent_id,total,payment_status,inventory_committed_at)
values ('other@example.invalid','pi_receipt_second',17,'paid',now());
select is(public.claim_order_receipt(id,'pi_receipt_second',1700,'CAD')->>'state','claimed','second receipt is independent') from public.orders
  where stripe_payment_intent_id='pi_receipt_second';
select ok(public.finish_order_receipt(order_id,claim_id,'uncertain'), 'ambiguous outcome recorded') from public.order_receipt_dispatch
  where intent_id='pi_receipt_second';
select is(public.claim_order_receipt(id,'pi_receipt_second',1700,'CAD'),'{"state":"uncertain"}'::jsonb,
  'ambiguous acceptance requires review') from public.orders where stripe_payment_intent_id='pi_receipt_second';
update public.orders set payment_status='refunded' where stripe_payment_intent_id='pi_receipt_second';
select is(public.claim_order_receipt(id,'pi_receipt_second',1700,'CAD')->>'state',
  'ineligible','refund supersedes any other dispatch state') from public.orders where stripe_payment_intent_id='pi_receipt_second';
select * from finish();
rollback;
