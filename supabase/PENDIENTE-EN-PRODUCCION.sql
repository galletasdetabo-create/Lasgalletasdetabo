-- ===== 20261122120000_order_gift_fields =====
-- =============================================================
-- Datos del detalle sorpresa: destinatario, ocasión, mensaje y jornada.
-- Complementa el flujo de compra para el servicio de regalos.
-- =============================================================

alter table public.orders
  add column if not exists recipient_name text not null default '',
  add column if not exists recipient_phone text not null default '',
  add column if not exists recipient_relationship text not null default '',
  add column if not exists occasion text not null default '',
  add column if not exists gift_message text not null default '',
  add column if not exists delivery_slot text not null default '';

-- ---------- Creación atómica de pedidos (versión con datos del detalle) ----------
-- Recalcula precios, valida disponibilidad, aplica cupón y descuenta inventario
-- en una sola transacción. Solo la invoca el servidor (service_role).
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

    if v_prod.track_inventory and v_prod.stock_quantity is not null then
      if v_prod.stock_quantity < v_qty then raise exception 'INSUFFICIENT_STOCK:%', v_prod.name using errcode = 'P0001'; end if;
      update public.products set stock_quantity = stock_quantity - v_qty,
        stock_status = case when stock_quantity - v_qty <= 0 then 'agotado'::public.stock_status else stock_status end
        where id = v_prod.id;
    end if;

    if length(coalesce(v_item->'customization','{}'::jsonb)::text) > 6000 then
      raise exception 'CUSTOMIZATION_TOO_LARGE' using errcode = 'P0001';
    end if;

    v_lead := greatest(v_lead, v_prod.prep_days_min);
    v_subtotal := v_subtotal + v_unit * v_qty;
    v_lines := v_lines || jsonb_build_object(
      'product_id', v_prod.id, 'variant_id', v_var.id, 'product_name', v_prod.name,
      'variant_name', v_var.name, 'unit_price', v_unit, 'quantity', v_qty,
      'line_total', v_unit * v_qty,
      'customization', coalesce(v_item->'customization','{}'::jsonb),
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

-- ===== 20261201000000_product_page =====
-- =============================================================
-- Página de producto editable: etiqueta, destacados, "Incluye", adicionales con precio,
-- texto de información. Los adicionales se suman al precio en create_order.
-- =============================================================
alter table public.products
  add column if not exists badge_text text not null default '',
  add column if not exists badge_icon text not null default 'gift',
  add column if not exists highlights jsonb not null default '[]'::jsonb,
  add column if not exists includes_title text not null default 'Incluye',
  add column if not exists includes jsonb not null default '[]'::jsonb,
  add column if not exists addons_title text not null default 'Agrega adicionales',
  add column if not exists addons_hint text not null default 'Personaliza y hazlo aún más especial',
  add column if not exists addons jsonb not null default '[]'::jsonb,
  add column if not exists info_text text not null default '';

-- ---------- Creación atómica de pedidos (versión con datos del detalle) ----------
-- Recalcula precios, valida disponibilidad, aplica cupón y descuenta inventario
-- en una sola transacción. Solo la invoca el servidor (service_role).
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

    -- Adicionales (toppings, extras): el precio lo define el producto, nunca el navegador.
    v_add := 0; v_addnames := '';
    if jsonb_typeof(v_item->'addons') = 'array' and jsonb_array_length(v_item->'addons') > 0 then
      select coalesce(sum((a->>'price')::int), 0), coalesce(string_agg(a->>'name', ', ' order by a->>'name'), '')
        into v_add, v_addnames
      from jsonb_array_elements(coalesce(v_prod.addons, '[]'::jsonb)) a
      where a->>'key' in (select jsonb_array_elements_text(v_item->'addons'));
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

-- ===== 20261202000000_option_groups =====
-- =============================================================
-- Grupos de opciones por producto (selección única o múltiple, mínimo/máximo, obligatorios,
-- con imagen y precio adicional) en lugar de la lista simple de adicionales.
-- =============================================================
alter table public.products
  add column if not exists option_groups jsonb not null default '[]'::jsonb;
alter table public.products drop column if exists addons;
alter table public.products drop column if exists addons_title;
alter table public.products drop column if exists addons_hint;

-- ---------- Creación atómica de pedidos (versión con datos del detalle) ----------
-- Recalcula precios, valida disponibilidad, aplica cupón y descuenta inventario
-- en una sola transacción. Solo la invoca el servidor (service_role).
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

    -- Opciones y adicionales: el precio lo define el producto, nunca el navegador.
    v_add := 0; v_addnames := '';
    if jsonb_typeof(v_item->'addons') = 'array' and jsonb_array_length(v_item->'addons') > 0 then
      select coalesce(sum((o->>'price')::int), 0), coalesce(string_agg(o->>'name', ', ' order by o->>'name'), '')
        into v_add, v_addnames
      from jsonb_array_elements(coalesce(v_prod.option_groups, '[]'::jsonb)) g,
           jsonb_array_elements(coalesce(g->'options', '[]'::jsonb)) o
      where coalesce((o->>'active')::boolean, true)
        and o->>'key' in (select jsonb_array_elements_text(v_item->'addons'));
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

