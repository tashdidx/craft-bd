-- =============================================================================
-- Craft BD — artisan workspace access
-- =============================================================================
-- Artisans manage the orders that contain their pieces and the bespoke requests
-- assigned to their studio. Access is ownership-based: an artisan row whose
-- `profile_id` matches the signed-in user.
--
-- The helpers are security definer so policy checks on `orders` and `profiles`
-- can read `order_items` without recursively evaluating those tables' RLS.
-- =============================================================================

create or replace function public.artisan_handles_order(target_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1
    from public.order_items oi
    join public.artisans a on a.id = oi.artisan_id
    where oi.order_id = target_order_id
      and a.profile_id = (select auth.uid())
  );
$$;

create or replace function public.artisan_serves_customer(target_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
    or exists (
      select 1
      from public.orders o
      join public.order_items oi on oi.order_id = o.id
      join public.artisans a on a.id = oi.artisan_id
      where o.customer_id = target_customer_id
        and a.profile_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.custom_orders co
      join public.artisans a on a.id = co.artisan_id
      where co.customer_id = target_customer_id
        and a.profile_id = (select auth.uid())
    );
$$;

-- -----------------------------------------------------------------------------
-- Orders: read and update the orders a studio participates in
-- -----------------------------------------------------------------------------
drop policy if exists orders_artisan_read on public.orders;
create policy orders_artisan_read
  on public.orders for select
  to authenticated
  using (public.artisan_handles_order(id));

drop policy if exists orders_artisan_update on public.orders;
create policy orders_artisan_update
  on public.orders for update
  to authenticated
  using (public.artisan_handles_order(id))
  with check (public.artisan_handles_order(id));

-- -----------------------------------------------------------------------------
-- Profiles: read the customer behind a served order
-- -----------------------------------------------------------------------------
drop policy if exists profiles_artisan_read_customers on public.profiles;
create policy profiles_artisan_read_customers
  on public.profiles for select
  to authenticated
  using (public.artisan_serves_customer(id));

-- -----------------------------------------------------------------------------
-- Artisan order guard
-- -----------------------------------------------------------------------------
-- RLS restricts which orders an artisan may update. This trigger restricts what
-- may change on those rows: only the delivery status and payment status, and
-- only along the same transitions the back office uses. Administrators keep
-- their existing unrestricted update rights.
-- -----------------------------------------------------------------------------
create or replace function public.guard_artisan_order_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null or public.is_admin() then
    return new;
  end if;

  if not public.artisan_handles_order(old.id) then
    raise exception 'CRAFT_BD_NOT_ORDER_PARTICIPANT';
  end if;

  if new.order_number is distinct from old.order_number
     or new.customer_id is distinct from old.customer_id
     or new.subtotal_bdt is distinct from old.subtotal_bdt
     or new.shipping_bdt is distinct from old.shipping_bdt
     or new.gift_wrap_bdt is distinct from old.gift_wrap_bdt
     or new.shipping_address is distinct from old.shipping_address
     or new.gift_message is distinct from old.gift_message
     or new.gift_wrap is distinct from old.gift_wrap
     or new.placed_at is distinct from old.placed_at
  then
    raise exception 'CRAFT_BD_ORDER_FIELDS_LOCKED';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'pending' and new.status in ('processing', 'cancelled'))
      or (old.status = 'processing' and new.status in ('shipped', 'cancelled'))
      or (old.status = 'shipped' and new.status = 'delivered')
    ) then
      raise exception 'CRAFT_BD_INVALID_STATUS_TRANSITION';
    end if;
  end if;

  if new.payment_status is distinct from old.payment_status then
    if not (
      (old.payment_status = 'unpaid' and new.payment_status = 'paid')
      or (old.payment_status = 'paid' and new.payment_status = 'refunded')
    ) then
      raise exception 'CRAFT_BD_INVALID_PAYMENT_TRANSITION';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists orders_guard_artisan_update on public.orders;

create trigger orders_guard_artisan_update
  before update on public.orders
  for each row execute function public.guard_artisan_order_update();

comment on function public.artisan_handles_order(uuid) is
  'True when the signed-in artisan owns at least one order item on the order.';

comment on function public.artisan_serves_customer(uuid) is
  'True when the signed-in artisan has an order or commission for this customer.';

comment on function public.guard_artisan_order_update() is
  'Limits artisan order edits to valid delivery and payment transitions.';

-- -----------------------------------------------------------------------------
-- API grants
-- -----------------------------------------------------------------------------
grant execute on function public.artisan_handles_order(uuid)
  to anon, authenticated, service_role;

grant execute on function public.artisan_serves_customer(uuid)
  to anon, authenticated, service_role;
