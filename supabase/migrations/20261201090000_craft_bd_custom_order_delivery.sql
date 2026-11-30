-- =============================================================================
-- Craft BD — custom order delivery address, delivery charge, and payment step
-- =============================================================================
-- A custom order now records where the finished piece is going and what the
-- studio charges to deliver it. The quote covers the piece price plus that
-- delivery charge, and the customer approves the combined total.
--
-- The production flow gains a `payment_received` milestone between the quality
-- check and dispatch so the studio records payment before the parcel leaves.
-- =============================================================================

alter table public.custom_orders
  add column shipping_address jsonb,
  add column delivery_charge_bdt numeric(12, 2) not null default 0;

alter table public.custom_orders
  add constraint custom_orders_delivery_charge_non_negative check (
    delivery_charge_bdt >= 0
  );

alter type public.custom_order_status
  add value if not exists 'payment_received' after 'quality_check';

-- The address is captured with the brief. The delivery charge belongs to the
-- studio estimate, so the customer-facing guard locks both after submission.
create or replace function public.guard_customer_custom_order_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null
     or public.is_admin()
     or public.owns_artisan(old.artisan_id) then
    return new;
  end if;

  if actor <> old.customer_id then
    raise exception 'CRAFT_BD_NOT_ORDER_PARTICIPANT';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'quoted' and new.status in ('approved', 'declined'))
      or (old.status in ('submitted', 'quoted') and new.status = 'cancelled')
    ) then
      raise exception 'CRAFT_BD_INVALID_STATUS_TRANSITION';
    end if;
  end if;

  if new.request_code is distinct from old.request_code
     or new.customer_id is distinct from old.customer_id
     or new.artisan_id is distinct from old.artisan_id
     or new.category_id is distinct from old.category_id
     or new.product_type is distinct from old.product_type
     or new.design_description is distinct from old.design_description
     or new.color is distinct from old.color
     or new.size is distinct from old.size
     or new.material is distinct from old.material
     or new.quantity is distinct from old.quantity
     or new.reference_image_url is distinct from old.reference_image_url
     or new.custom_notes is distinct from old.custom_notes
     or new.budget_min_bdt is distinct from old.budget_min_bdt
     or new.budget_max_bdt is distinct from old.budget_max_bdt
     or new.shipping_address is distinct from old.shipping_address
     or new.price_estimate_bdt is distinct from old.price_estimate_bdt
     or new.delivery_charge_bdt is distinct from old.delivery_charge_bdt
     or new.estimated_days is distinct from old.estimated_days
     or new.artisan_note is distinct from old.artisan_note
  then
    raise exception 'CRAFT_BD_FIELDS_LOCKED';
  end if;

  return new;
end;
$$;
