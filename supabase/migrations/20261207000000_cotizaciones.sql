-- =============================================================
-- Módulo Cotizaciones · ingredientes, inventario, recetas,
-- cotizaciones y producciones.
-- Moneda: COP en enteros. Las cantidades se guardan siempre en la
-- unidad base del ingrediente (g / ml / unidad).
-- =============================================================

-- ---------- Tipos ----------
create type public.ingredient_unit as enum ('g', 'ml', 'unidad');
create type public.ingredient_movement_kind as enum ('initial', 'purchase', 'adjustment', 'consumption', 'reversal');
create type public.quote_status as enum ('borrador', 'enviada', 'aceptada', 'rechazada', 'vencida', 'convertida');
create type public.production_status as enum ('confirmada', 'anulada');

-- ---------- Ingredientes y empaques ----------
create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  base_unit public.ingredient_unit not null,
  purchase_unit text not null default '',
  purchase_content numeric(14,3) not null check (purchase_content > 0),
  purchase_price int not null check (purchase_price >= 0),
  stock_base numeric(14,3) not null default 0 check (stock_base >= 0),
  low_stock_base numeric(14,3) not null default 0 check (low_stock_base >= 0),
  is_packaging boolean not null default false,
  notes text not null default '',
  last_purchase_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ingredients_name_idx on public.ingredients (lower(name));
create index ingredients_packaging_idx on public.ingredients (is_packaging);
create trigger ingredients_touch before update on public.ingredients for each row execute function public.touch_updated_at();

-- ---------- Recetas ----------
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 140),
  description text not null default '',
  product_id uuid references public.products(id) on delete set null,
  prep_minutes numeric(8,2) not null default 0 check (prep_minutes >= 0),
  packaging_per_unit int check (packaging_per_unit is null or packaging_per_unit >= 0),
  other_per_unit int check (other_per_unit is null or other_per_unit >= 0),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipes_product_idx on public.recipes(product_id);
create trigger recipes_touch before update on public.recipes for each row execute function public.touch_updated_at();

create table public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  quantity_base numeric(14,3) not null check (quantity_base > 0),
  unique (recipe_id, ingredient_id)
);
create index recipe_items_recipe_idx on public.recipe_items(recipe_id);
create index recipe_items_ingredient_idx on public.recipe_items(ingredient_id);

-- ---------- Secuencias legibles ----------
create sequence public.quote_number_seq start 1;
create sequence public.production_number_seq start 1;

-- ---------- Producciones ----------
create table public.productions (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('PROD-' || nextval('public.production_number_seq')::text),
  recipe_id uuid references public.recipes(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  recipe_name text not null,
  quantity int not null check (quantity > 0 and quantity <= 100000),
  unit_sale_price int not null check (unit_sale_price >= 0),
  total_sale int not null check (total_sale >= 0),
  total_cost int not null check (total_cost >= 0),
  profit int not null,
  real_margin numeric(6,2),
  customer_ref text not null default '',
  notes text not null default '',
  status public.production_status not null default 'confirmada',
  snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object'),
  quote_id uuid,
  idempotency_key uuid not null unique default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  cancel_reason text not null default ''
);
create index productions_created_idx on public.productions(created_at desc);
create index productions_status_idx on public.productions(status);
create index productions_recipe_idx on public.productions(recipe_id);

-- ---------- Movimientos de inventario ----------
create table public.ingredient_movements (
  id bigint generated always as identity primary key,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  kind public.ingredient_movement_kind not null,
  quantity_base numeric(14,3) not null,
  unit_cost numeric(14,4) not null default 0,
  total_cost int not null default 0,
  stock_after numeric(14,3) not null default 0,
  production_id uuid references public.productions(id) on delete set null,
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index ingredient_movements_ingredient_idx on public.ingredient_movements(ingredient_id, created_at desc);
create index ingredient_movements_production_idx on public.ingredient_movements(production_id);
create index ingredient_movements_kind_idx on public.ingredient_movements(kind, created_at desc);

-- ---------- Cotizaciones ----------
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('COT-' || nextval('public.quote_number_seq')::text),
  recipe_id uuid references public.recipes(id) on delete set null,
  recipe_name text not null,
  product_id uuid references public.products(id) on delete set null,
  quantity int not null check (quantity > 0 and quantity <= 100000),
  margin_percent numeric(6,2) not null check (margin_percent >= 0 and margin_percent < 100),
  delivery_fee int not null default 0 check (delivery_fee >= 0),
  extra_costs int not null default 0 check (extra_costs >= 0),
  manual_unit_price int check (manual_unit_price is null or manual_unit_price >= 0),
  unit_price int not null check (unit_price >= 0),
  total_sale int not null check (total_sale >= 0),
  total_cost int not null check (total_cost >= 0),
  profit int not null,
  real_margin numeric(6,2),
  rounding text not null default 'none',
  snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object'),
  status public.quote_status not null default 'borrador',
  customer_name text not null default '',
  customer_contact text not null default '',
  notes text not null default '',
  valid_until date,
  converted_production_id uuid references public.productions(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quotes_created_idx on public.quotes(created_at desc);
create index quotes_status_idx on public.quotes(status);
create trigger quotes_touch before update on public.quotes for each row execute function public.touch_updated_at();

-- =============================================================
-- Funciones transaccionales
-- =============================================================

-- Registra una compra: actualiza costo vigente, suma existencias y
-- deja movimiento histórico. No sobrescribe movimientos anteriores.
create or replace function public.cotizador_register_purchase(p jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ing public.ingredients%rowtype;
  v_content numeric;
  v_price int;
  v_unit_cost numeric;
  v_stock numeric;
  v_note text := coalesce(btrim(p->>'note'), '');
begin
  if not public.is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into v_ing from public.ingredients where id = nullif(p->>'ingredient_id','')::uuid for update;
  if not found then raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0001'; end if;

  v_content := coalesce(nullif(p->>'purchase_content','')::numeric, 0);
  v_price := coalesce(nullif(p->>'purchase_price','')::int, -1);
  if v_content <= 0 then raise exception 'INVALID_PURCHASE_CONTENT' using errcode = 'P0001'; end if;
  if v_price < 0 then raise exception 'INVALID_PURCHASE_PRICE' using errcode = 'P0001'; end if;

  v_unit_cost := v_price / v_content;
  v_stock := v_ing.stock_base + v_content;

  update public.ingredients set
    purchase_content = v_content,
    purchase_price = v_price,
    purchase_unit = coalesce(nullif(btrim(p->>'purchase_unit'), ''), purchase_unit),
    stock_base = v_stock,
    last_purchase_at = now()
  where id = v_ing.id;

  insert into public.ingredient_movements (ingredient_id, kind, quantity_base, unit_cost, total_cost, stock_after, note, created_by)
  values (v_ing.id, 'purchase', v_content, round(v_unit_cost, 4), v_price, v_stock,
          coalesce(nullif(v_note, ''), 'Compra de ' || v_content::text || ' ' || v_ing.base_unit::text), v_uid);

  return jsonb_build_object('id', v_ing.id, 'stock_base', v_stock, 'unit_cost', round(v_unit_cost, 4));
end $$;

-- Ajusta existencias a un valor objetivo dejando el movimiento.
create or replace function public.cotizador_adjust_stock(p jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ing public.ingredients%rowtype;
  v_target numeric;
  v_delta numeric;
  v_unit_cost numeric;
  v_note text := coalesce(btrim(p->>'note'), '');
begin
  if not public.is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into v_ing from public.ingredients where id = nullif(p->>'ingredient_id','')::uuid for update;
  if not found then raise exception 'INGREDIENT_NOT_FOUND' using errcode = 'P0001'; end if;

  v_target := nullif(p->>'stock_base','')::numeric;
  if v_target is null or v_target < 0 then raise exception 'INVALID_STOCK' using errcode = 'P0001'; end if;
  v_delta := v_target - v_ing.stock_base;
  v_unit_cost := case when v_ing.purchase_content > 0 then v_ing.purchase_price / v_ing.purchase_content else 0 end;

  update public.ingredients set stock_base = v_target where id = v_ing.id;

  if v_delta <> 0 then
    insert into public.ingredient_movements (ingredient_id, kind, quantity_base, unit_cost, total_cost, stock_after, note, created_by)
    values (v_ing.id, 'adjustment', v_delta, round(v_unit_cost, 4), round(v_delta * v_unit_cost)::int, v_target,
            coalesce(nullif(v_note, ''), 'Ajuste de inventario'), v_uid);
  end if;

  return jsonb_build_object('id', v_ing.id, 'stock_base', v_target, 'delta', v_delta);
end $$;

-- Confirma una producción de forma transaccional: valida y descuenta
-- existencias, guarda costos históricos y registra los movimientos.
create or replace function public.cotizador_confirm_production(p jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_recipe public.recipes%rowtype;
  v_quote public.quotes%rowtype;
  v_existing public.productions%rowtype;
  v_settings jsonb;
  v_qty int := coalesce(nullif(p->>'quantity','')::int, 0);
  v_unit_price int := coalesce(nullif(p->>'unit_sale_price','')::int, 0);
  v_quote_id uuid := nullif(p->>'quote_id','')::uuid;
  v_idem uuid := coalesce(nullif(p->>'idempotency_key','')::uuid, gen_random_uuid());
  v_labor_hour numeric;
  v_elec numeric; v_gas numeric; v_water numeric; v_pack numeric; v_other numeric;
  v_labor_unit numeric; v_pack_unit numeric; v_services_unit numeric; v_other_unit numeric; v_fixed_unit numeric;
  v_items jsonb := '[]'::jsonb;
  v_item record;
  v_json jsonb;
  v_req numeric;
  v_unit_cost numeric;
  v_line_cost numeric;
  v_ing_cost numeric := 0;
  v_has_pack boolean := false;
  v_total_cost int;
  v_total_sale int;
  v_profit int;
  v_margin numeric;
  v_stock numeric;
  v_prod public.productions%rowtype;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if v_qty < 1 or v_qty > 100000 then raise exception 'INVALID_QUANTITY' using errcode = 'P0001'; end if;

  -- Idempotencia: reintentos o doble clic no duplican la producción.
  select * into v_existing from public.productions where idempotency_key = v_idem;
  if found then
    return jsonb_build_object('id', v_existing.id, 'number', v_existing.number, 'duplicate', true,
      'total_cost', v_existing.total_cost, 'total_sale', v_existing.total_sale, 'profit', v_existing.profit,
      'real_margin', v_existing.real_margin);
  end if;

  select * into v_recipe from public.recipes where id = nullif(p->>'recipe_id','')::uuid;
  if not found then raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0001'; end if;

  if v_quote_id is not null then
    select * into v_quote from public.quotes where id = v_quote_id for update;
    if not found then raise exception 'QUOTE_NOT_FOUND' using errcode = 'P0001'; end if;
    if v_quote.converted_production_id is not null then raise exception 'QUOTE_ALREADY_CONVERTED' using errcode = 'P0001'; end if;
    -- El precio pactado manda sobre cualquier valor del cliente.
    v_unit_price := v_quote.unit_price;
  end if;
  if v_unit_price < 0 then raise exception 'INVALID_PRICE' using errcode = 'P0001'; end if;

  select value into v_settings from public.site_settings where key = 'cotizador';
  v_settings := coalesce(v_settings, '{}'::jsonb);
  v_labor_hour := coalesce((v_settings->>'labor_hour_value')::numeric, 0);
  v_elec := coalesce((v_settings->>'electricity_per_unit')::numeric, 0);
  v_gas := coalesce((v_settings->>'gas_per_unit')::numeric, 0);
  v_water := coalesce((v_settings->>'water_per_unit')::numeric, 0);
  v_pack := coalesce((v_settings->>'packaging_cost_per_unit')::numeric, 0);
  v_other := coalesce((v_settings->>'other_cost_per_unit')::numeric, 0);
  v_labor_unit := v_labor_hour / 60.0 * coalesce(v_recipe.prep_minutes, 0);

  -- Bloquea los ingredientes en orden estable y calcula consumo/costo.
  for v_item in
    select i.id, i.name, i.base_unit, i.is_packaging, i.purchase_price, i.purchase_content, i.stock_base,
           ri.quantity_base
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = v_recipe.id
    order by i.id
    for update of i
  loop
    v_req := round(v_item.quantity_base * v_qty, 3);
    if v_item.stock_base < v_req then
      raise exception 'INSUFFICIENT_STOCK:%', v_item.name using errcode = 'P0001';
    end if;
    v_unit_cost := v_item.purchase_price / v_item.purchase_content;
    v_line_cost := v_unit_cost * v_req;
    v_ing_cost := v_ing_cost + v_line_cost;
    if v_item.is_packaging then v_has_pack := true; end if;
    v_items := v_items || jsonb_build_object(
      'ingredient_id', v_item.id,
      'name', v_item.name,
      'base_unit', v_item.base_unit,
      'quantity_base', v_item.quantity_base,
      'required_base', v_req,
      'unit_cost', round(v_unit_cost, 4),
      'line_cost', round(v_line_cost),
      'is_packaging', v_item.is_packaging
    );
  end loop;

  if jsonb_array_length(v_items) = 0 then raise exception 'RECIPE_EMPTY' using errcode = 'P0001'; end if;

  -- Evita contar el empaque dos veces: si está inventariado en la receta,
  -- no se suma además el costo de empaque configurado.
  v_pack_unit := case when v_has_pack then 0 else coalesce(v_recipe.packaging_per_unit::numeric, v_pack) end;
  v_services_unit := v_elec + v_gas + v_water;
  v_other_unit := coalesce(v_recipe.other_per_unit::numeric, v_other);
  v_fixed_unit := v_labor_unit + v_pack_unit + v_services_unit + v_other_unit;

  v_total_cost := greatest(round(v_ing_cost + v_fixed_unit * v_qty)::int, 0);
  v_total_sale := v_unit_price * v_qty;
  v_profit := v_total_sale - v_total_cost;
  v_margin := case when v_total_sale > 0 then round(v_profit::numeric / v_total_sale * 100, 2) else null end;

  insert into public.productions (
    recipe_id, product_id, recipe_name, quantity, unit_sale_price, total_sale, total_cost,
    profit, real_margin, customer_ref, notes, snapshot, quote_id, idempotency_key, created_by
  ) values (
    v_recipe.id, v_recipe.product_id, v_recipe.name, v_qty, v_unit_price, v_total_sale, v_total_cost,
    v_profit, v_margin, coalesce(btrim(p->>'customer_ref'), ''), coalesce(btrim(p->>'notes'), ''),
    jsonb_build_object(
      'ingredients', v_items,
      'labor_per_unit', round(v_labor_unit, 2),
      'packaging_per_unit', v_pack_unit,
      'services_per_unit', v_services_unit,
      'other_per_unit', v_other_unit,
      'fixed_per_unit', round(v_fixed_unit, 2),
      'ingredient_cost_per_unit', round(v_ing_cost / v_qty, 2),
      'cost_per_unit', round(v_total_cost::numeric / v_qty, 2),
      'settings', v_settings,
      'recipe', jsonb_build_object('id', v_recipe.id, 'name', v_recipe.name, 'prep_minutes', v_recipe.prep_minutes)
    ),
    v_quote_id, v_idem, v_uid
  ) returning * into v_prod;

  -- Descuenta existencias y registra cada movimiento.
  for v_json in select value from jsonb_array_elements(v_items) loop
    update public.ingredients
      set stock_base = stock_base - (v_json->>'required_base')::numeric
      where id = (v_json->>'ingredient_id')::uuid
      returning stock_base into v_stock;
    insert into public.ingredient_movements (ingredient_id, kind, quantity_base, unit_cost, total_cost, stock_after, production_id, note, created_by)
    values ((v_json->>'ingredient_id')::uuid, 'consumption', -((v_json->>'required_base')::numeric),
            (v_json->>'unit_cost')::numeric, -((v_json->>'line_cost')::numeric)::int, v_stock, v_prod.id,
            'Producción ' || v_prod.number || ' · ' || v_prod.recipe_name, v_uid);
  end loop;

  if v_quote_id is not null then
    update public.quotes set status = 'convertida', converted_production_id = v_prod.id where id = v_quote_id;
  end if;

  return jsonb_build_object(
    'id', v_prod.id, 'number', v_prod.number, 'duplicate', false,
    'total_cost', v_prod.total_cost, 'total_sale', v_prod.total_sale,
    'profit', v_prod.profit, 'real_margin', v_prod.real_margin
  );
end $$;

-- Anula una producción: devuelve existencias, crea movimientos de
-- reversión y conserva el registro original. No permite anular dos veces.
create or replace function public.cotizador_cancel_production(p_production_id uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_prod public.productions%rowtype;
  v_move record;
  v_stock numeric;
  v_reason text := coalesce(btrim(p_reason), '');
begin
  if not public.is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if char_length(v_reason) < 3 then raise exception 'REASON_REQUIRED' using errcode = 'P0001'; end if;

  select * into v_prod from public.productions where id = p_production_id for update;
  if not found then raise exception 'PRODUCTION_NOT_FOUND' using errcode = 'P0001'; end if;
  if v_prod.status = 'anulada' then raise exception 'ALREADY_CANCELLED' using errcode = 'P0001'; end if;

  for v_move in
    select ingredient_id, quantity_base, unit_cost, total_cost
    from public.ingredient_movements
    where production_id = v_prod.id and kind = 'consumption'
    order by ingredient_id
  loop
    update public.ingredients
      set stock_base = stock_base + (-v_move.quantity_base)
      where id = v_move.ingredient_id
      returning stock_base into v_stock;
    insert into public.ingredient_movements (ingredient_id, kind, quantity_base, unit_cost, total_cost, stock_after, production_id, note, created_by)
    values (v_move.ingredient_id, 'reversal', -v_move.quantity_base, v_move.unit_cost, -v_move.total_cost, v_stock,
            v_prod.id, 'Anulación ' || v_prod.number || ': ' || v_reason, v_uid);
  end loop;

  update public.productions
    set status = 'anulada', cancelled_at = now(), cancelled_by = v_uid, cancel_reason = v_reason
    where id = v_prod.id;

  return jsonb_build_object('id', v_prod.id, 'number', v_prod.number, 'status', 'anulada');
end $$;

-- =============================================================
-- Seguridad: RLS y permisos
-- =============================================================
alter table public.ingredients enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_items enable row level security;
alter table public.productions enable row level security;
alter table public.ingredient_movements enable row level security;
alter table public.quotes enable row level security;

create policy ingredients_staff on public.ingredients for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy recipes_staff on public.recipes for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy recipe_items_staff on public.recipe_items for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy productions_staff on public.productions for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy quotes_staff on public.quotes for all to authenticated using (public.is_staff()) with check (public.is_staff());
create policy movements_staff_read on public.ingredient_movements for select to authenticated using (public.is_staff());
create policy movements_staff_insert on public.ingredient_movements for insert to authenticated with check (public.is_staff());

revoke all on public.ingredients, public.recipes, public.recipe_items, public.productions,
  public.ingredient_movements, public.quotes from anon, authenticated;

grant select, insert, update, delete on public.ingredients, public.recipes, public.recipe_items,
  public.productions, public.quotes to authenticated;
grant select, insert on public.ingredient_movements to authenticated;
grant usage, select on sequence public.quote_number_seq, public.production_number_seq,
  public.ingredient_movements_id_seq to authenticated;

revoke execute on function public.cotizador_register_purchase(jsonb),
  public.cotizador_adjust_stock(jsonb),
  public.cotizador_confirm_production(jsonb),
  public.cotizador_cancel_production(uuid, text) from public, anon, authenticated;
grant execute on function public.cotizador_register_purchase(jsonb),
  public.cotizador_adjust_stock(jsonb),
  public.cotizador_confirm_production(jsonb),
  public.cotizador_cancel_production(uuid, text) to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Valor inicial de configuración del cotizador (todo en cero: el
-- administrador registra sus costos reales). No es público.
insert into public.site_settings (key, value, is_public, admin_only)
values ('cotizador', jsonb_build_object(
  'default_margin_percent', 40,
  'labor_hour_value', 0,
  'electricity_per_unit', 0,
  'gas_per_unit', 0,
  'water_per_unit', 0,
  'packaging_cost_per_unit', 0,
  'other_cost_per_unit', 0,
  'default_delivery_fee', 0,
  'low_stock_threshold', 0,
  'rounding', 'up_100',
  'quote_validity_days', 15
), false, false)
on conflict (key) do nothing;
