-- =============================================================
-- Adicionales para tus productos: un único catálogo que aparece en TODOS los productos.
--  1. Tabla `addons` (nombre, descripción, precio, foto, categoría, disponible/archivado).
--  2. Migra los adicionales que estaban dentro de cada producto (grupos opcionales de
--     selección múltiple) sin mezclar los que tienen precio distinto ni perder fotos.
--  3. create_order suma los adicionales del catálogo (precio × cantidad, recalculado aquí).
-- Seguro de repetir: no duplica ni borra datos.
-- =============================================================

create table if not exists public.addons (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text not null default '' check (char_length(description) <= 300),
  price integer not null default 0 check (price >= 0),
  image_id uuid references public.media(id) on delete set null,
  category text not null default 'Otros complementos' check (char_length(category) between 1 and 40),
  sort integer not null default 0,
  is_active boolean not null default true,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists addons_listing_idx on public.addons (is_archived, is_active, category, sort);
drop trigger if exists addons_touch on public.addons;
create trigger addons_touch before update on public.addons for each row execute function public.touch_updated_at();

alter table public.addons enable row level security;
drop policy if exists addons_read on public.addons;
drop policy if exists addons_staff_write on public.addons;
create policy addons_read on public.addons for select to anon, authenticated using ((is_active and not is_archived) or public.is_staff());
create policy addons_staff_write on public.addons for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select on public.addons to anon, authenticated;
grant insert, update, delete on public.addons to authenticated;
grant all on public.addons to service_role;

-- ---------- Migración de los adicionales que ya estaban en los productos ----------
-- Un adicional = opción de un grupo opcional de selección múltiple. Se unifican solo los que
-- tienen el mismo nombre Y el mismo precio; con el mismo nombre y otro precio se conservan
-- aparte (el segundo lleva el precio entre paréntesis para distinguirlos; se puede renombrar).
do $$
declare
  r record;
  v_key text;
  v_name text;
  v_cat text;
begin
  if not exists (select 1 from public.addons) then
    for r in
      select distinct on (lower(btrim(o->>'name')), (o->>'price')::int)
             btrim(o->>'name') as name, coalesce((o->>'price')::int, 0) as price,
             (select m.id from public.media m where m.id::text = o->>'image_id') as image_id
      from public.products p,
           jsonb_array_elements(coalesce(p.option_groups, '[]'::jsonb)) g,
           jsonb_array_elements(coalesce(g->'options', '[]'::jsonb)) o
      where g->>'type' = 'multiple' and not coalesce((g->>'required')::boolean, false)
        and coalesce((g->>'active')::boolean, true) and coalesce((o->>'active')::boolean, true)
        and coalesce(btrim(o->>'name'), '') <> ''
      order by lower(btrim(o->>'name')), (o->>'price')::int, (o->>'image_id') nulls last, p.created_at
    loop
      v_name := r.name;
      if exists (select 1 from public.addons a where lower(a.name) = lower(v_name)) then
        v_name := v_name || ' ($' || to_char(r.price, 'FM999G999') || ')';
      end if;
      v_key := 'a_' || substr(md5(lower(r.name) || '|' || r.price), 1, 10);
      v_cat := case
        when lower(r.name) ~ '(rosa|flor|ramillete|ramo)' then 'Flores'
        when lower(r.name) ~ 'globo' then 'Globos'
        else 'Toppings y extras' end;
      insert into public.addons (key, name, price, image_id, category)
      values (v_key, v_name, greatest(r.price, 0), r.image_id, v_cat)
      on conflict (key) do nothing;
    end loop;
  end if;
end $$;

-- Quita de cada producto los grupos que ya pasaron al catálogo (si no, se verían duplicados).
-- Las elecciones propias del producto (obligatorias o de selección única) no se tocan.
update public.products p
set option_groups = coalesce((
  select jsonb_agg(g)
  from jsonb_array_elements(p.option_groups) g
  where not (g->>'type' = 'multiple' and not coalesce((g->>'required')::boolean, false))
), '[]'::jsonb)
where exists (
  select 1 from jsonb_array_elements(p.option_groups) g
  where g->>'type' = 'multiple' and not coalesce((g->>'required')::boolean, false)
);

-- ---------- Creación atómica de pedidos (incluye el catálogo de adicionales) ----------
create or replace function public.create_order(p jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'America/Bogota')::date;
  v_dm public.delivery_methods%rowtype;
  v_item jsonb;
  v_prod public.products%rowtype;
  v_var public.product_variants%rowtype;
  v_has_variants boolean;
  v_qty int;
  v_unit int;
  v_subtotal int := 0;
  v_lead int := 0;
  v_lines jsonb := '[]'::jsonb;
  v_coupon record;
  v_discount int := 0;
  v_total int;
  v_customer_id uuid;
  v_order public.orders%rowtype;
  v_email text := lower(btrim(p->'customer'->>'email'));
  v_desired date := nullif(p->>'desired_date','')::date;
  v_line jsonb;
  v_add int;
  v_addnames text;
  v_cust jsonb;
  v_add2 int;
  v_names2 text;
  v_n1 int;
  v_n2 int;
begin
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'EMPTY_CART' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p->'items') > 50 then
    raise exception 'TOO_MANY_ITEMS' using errcode = 'P0001';
  end if;

  select * into v_dm from public.delivery_methods where id = (p->>'delivery_method_id')::uuid and is_active;
  if not found then raise exception 'INVALID_DELIVERY_METHOD' using errcode = 'P0001'; end if;
  if v_dm.requires_address and coalesce(btrim(p->>'address'),'') = '' then
    raise exception 'ADDRESS_REQUIRED' using errcode = 'P0001';
  end if;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    select * into v_prod from public.products where id = (v_item->>'product_id')::uuid for update;
    if not found or not v_prod.is_active then
      raise exception 'PRODUCT_UNAVAILABLE:%', coalesce(v_item->>'product_id','') using errcode = 'P0001';
    end if;
    if v_prod.stock_status = 'agotado' then
      raise exception 'PRODUCT_SOLD_OUT:%', v_prod.name using errcode = 'P0001';
    end if;

    v_qty := (v_item->>'quantity')::int;
    if v_qty is null or v_qty < v_prod.min_quantity or v_qty > v_prod.max_quantity
       or (v_qty - v_prod.min_quantity) % v_prod.quantity_step <> 0 then
      raise exception 'INVALID_QUANTITY:%', v_prod.name using errcode = 'P0001';
    end if;

    select exists(select 1 from public.product_variants where product_id = v_prod.id and is_active) into v_has_variants;
    v_var := null;
    if v_has_variants then
      select * into v_var from public.product_variants
        where id = nullif(v_item->>'variant_id','')::uuid and product_id = v_prod.id and is_active for update;
      if not found then raise exception 'VARIANT_REQUIRED:%', v_prod.name using errcode = 'P0001'; end if;
      v_unit := v_var.price;
      if v_var.stock_quantity is not null then
        if v_var.stock_quantity < v_qty then raise exception 'INSUFFICIENT_STOCK:%', v_prod.name using errcode = 'P0001'; end if;
        update public.product_variants set stock_quantity = stock_quantity - v_qty where id = v_var.id;
      end if;
    else
      v_unit := v_prod.price;
    end if;

    -- Opciones del producto y adicionales: el precio lo define la base de datos, nunca el navegador.
    -- Cada clave repetida en la lista es una unidad más (máximo 10 por adicional).
    v_add := 0; v_addnames := ''; v_add2 := 0; v_names2 := ''; v_n1 := 0; v_n2 := 0;
    if jsonb_typeof(v_item->'addons') = 'array' and jsonb_array_length(v_item->'addons') > 0 then
      select coalesce(sum((o->>'price')::int * c.n), 0),
             coalesce(string_agg(case when c.n > 1 then (o->>'name') || ' ×' || c.n else o->>'name' end, ', ' order by o->>'name'), ''),
             count(*)::int
        into v_add, v_addnames, v_n1
      from jsonb_array_elements(coalesce(v_prod.option_groups, '[]'::jsonb)) g,
           jsonb_array_elements(coalesce(g->'options', '[]'::jsonb)) o,
           lateral (select least(count(*), 10)::int as n
                    from jsonb_array_elements_text(v_item->'addons') k where k = o->>'key') c
      where coalesce((o->>'active')::boolean, true) and c.n > 0;

      -- Catálogo general de adicionales (disponibles en todos los productos).
      select coalesce(sum(a.price * c.n), 0),
             coalesce(string_agg(case when c.n > 1 then a.name || ' ×' || c.n else a.name end, ', ' order by a.name), ''),
             count(*)::int
        into v_add2, v_names2, v_n2
      from public.addons a,
           lateral (select least(count(*), 10)::int as n
                    from jsonb_array_elements_text(v_item->'addons') k where k = a.key) c
      where a.is_active and not a.is_archived and c.n > 0;

      if (select count(distinct k) from jsonb_array_elements_text(v_item->'addons') k) > v_n1 + v_n2 then
        raise exception 'ADDON_UNAVAILABLE' using errcode = 'P0001';
      end if;
      v_add := v_add + v_add2;
      v_addnames := concat_ws(', ', nullif(v_addnames, ''), nullif(v_names2, ''));
    end if;
    v_unit := v_unit + v_add;
    v_cust := coalesce(v_item->'customization','{}'::jsonb);
    if v_addnames <> '' then v_cust := v_cust || jsonb_build_object('adicionales', v_addnames); end if;

    if v_prod.track_inventory and v_prod.stock_quantity is not null then
      if v_prod.stock_quantity < v_qty then raise exception 'INSUFFICIENT_STOCK:%', v_prod.name using errcode = 'P0001'; end if;
      update public.products set stock_quantity = stock_quantity - v_qty,
        stock_status = case when stock_quantity - v_qty <= 0 then 'agotado'::public.stock_status else stock_status end
        where id = v_prod.id;
    end if;

    if length(v_cust::text) > 6000 then
      raise exception 'CUSTOMIZATION_TOO_LARGE' using errcode = 'P0001';
    end if;

    v_lead := greatest(v_lead, v_prod.prep_days_min);
    v_subtotal := v_subtotal + v_unit * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_prod.id, 'variant_id', v_var.id, 'product_name', v_prod.name,
      'variant_name', v_var.name, 'unit_price', v_unit, 'quantity', v_qty,
      'line_total', v_unit * v_qty,
      'customization', v_cust,
      'reference_image_path', nullif(v_item->>'reference_image_path',''));
  end loop;

  if v_desired is not null and v_desired < v_today + v_lead then
    raise exception 'DATE_TOO_SOON:%', (v_today + v_lead)::text using errcode = 'P0001';
  end if;

  select * into v_coupon from public.coupon_discount(p->>'coupon_code', v_subtotal);
  if v_coupon.error is not null then
    raise exception 'COUPON:%', v_coupon.error using errcode = 'P0001';
  end if;
  v_discount := coalesce(v_coupon.discount, 0);
  if v_coupon.coupon_id is not null then
    update public.coupons set used_count = used_count + 1 where id = v_coupon.coupon_id;
  end if;

  v_total := greatest(v_subtotal - v_discount, 0) + v_dm.price;

  insert into public.customers (email, full_name, phone, user_id)
  values (v_email, btrim(p->'customer'->>'name'), btrim(p->'customer'->>'phone'), nullif(p->>'user_id','')::uuid)
  on conflict (lower(email)) do update set
    full_name = excluded.full_name,
    phone = excluded.phone,
    user_id = coalesce(public.customers.user_id, excluded.user_id)
  returning id into v_customer_id;

  insert into public.orders (
    customer_id, user_id, customer_name, customer_email, customer_phone,
    address, city, neighborhood, desired_date,
    delivery_method_id, delivery_method_name, delivery_fee, notes,
    subtotal, discount, total, coupon_code, payment_method, payer,
    recipient_name, recipient_phone, recipient_relationship, occasion, gift_message, delivery_slot)
  values (
    v_customer_id, nullif(p->>'user_id','')::uuid, btrim(p->'customer'->>'name'), v_email, btrim(p->'customer'->>'phone'),
    coalesce(btrim(p->>'address'),''), coalesce(btrim(p->>'city'),''), coalesce(btrim(p->>'neighborhood'),''), v_desired,
    v_dm.id, v_dm.name, v_dm.price, coalesce(btrim(p->>'notes'),''),
    v_subtotal, v_discount, v_total, v_coupon.code, (p->>'payment_method')::public.payment_method,
    coalesce(p->'payer','{}'::jsonb),
    coalesce(btrim(p->>'recipient_name'),''), coalesce(btrim(p->>'recipient_phone'),''),
    coalesce(btrim(p->>'recipient_relationship'),''), coalesce(btrim(p->>'occasion'),''),
    coalesce(btrim(p->>'gift_message'),''), coalesce(btrim(p->>'delivery_slot'),''))
  returning * into v_order;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    insert into public.order_items (order_id, product_id, variant_id, product_name, variant_name,
      unit_price, quantity, line_total, customization, reference_image_path)
    values (v_order.id, (v_line->>'product_id')::uuid, nullif(v_line->>'variant_id','')::uuid,
      v_line->>'product_name', v_line->>'variant_name', (v_line->>'unit_price')::int,
      (v_line->>'quantity')::int, (v_line->>'line_total')::int, v_line->'customization',
      v_line->>'reference_image_path');
  end loop;

  return jsonb_build_object('id', v_order.id, 'number', v_order.number,
    'public_token', v_order.public_token, 'total', v_order.total,
    'subtotal', v_subtotal, 'discount', v_discount, 'delivery_fee', v_dm.price);
end $$;

