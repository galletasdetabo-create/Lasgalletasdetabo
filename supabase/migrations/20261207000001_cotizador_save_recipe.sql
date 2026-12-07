-- Guardado atómico de recetas: cabecera + reemplazo de ingredientes en
-- una sola transacción. Evita dejar una receta con ítems a medias.
create or replace function public.cotizador_save_recipe(p jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_items jsonb := coalesce(p->'items', '[]'::jsonb);
  v_count int;
  v_distinct int;
begin
  if not public.is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p->>'name', ''))) < 1 then
    raise exception 'NAME_REQUIRED' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_items) <> 'array' then
    raise exception 'INVALID_ITEMS' using errcode = 'P0001';
  end if;

  select count(*), count(distinct x->>'ingredient_id')
    into v_count, v_distinct
    from jsonb_array_elements(v_items) x;
  if v_count = 0 then raise exception 'RECIPE_EMPTY' using errcode = 'P0001'; end if;
  if v_count <> v_distinct then raise exception 'DUPLICATE_INGREDIENT' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(v_items) x where coalesce((x->>'quantity_base')::numeric, 0) <= 0) then
    raise exception 'INVALID_QUANTITY' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.recipes (name, description, product_id, prep_minutes, packaging_per_unit, other_per_unit, is_active, created_by)
    values (
      btrim(p->>'name'),
      coalesce(btrim(p->>'description'), ''),
      nullif(p->>'product_id', '')::uuid,
      coalesce((p->>'prep_minutes')::numeric, 0),
      nullif(p->>'packaging_per_unit', '')::int,
      nullif(p->>'other_per_unit', '')::int,
      coalesce((p->>'is_active')::boolean, true),
      v_uid
    ) returning id into v_id;
  else
    update public.recipes set
      name = btrim(p->>'name'),
      description = coalesce(btrim(p->>'description'), ''),
      product_id = nullif(p->>'product_id', '')::uuid,
      prep_minutes = coalesce((p->>'prep_minutes')::numeric, 0),
      packaging_per_unit = nullif(p->>'packaging_per_unit', '')::int,
      other_per_unit = nullif(p->>'other_per_unit', '')::int,
      is_active = coalesce((p->>'is_active')::boolean, true)
    where id = v_id;
    if not found then raise exception 'RECIPE_NOT_FOUND' using errcode = 'P0001'; end if;
    delete from public.recipe_items where recipe_id = v_id;
  end if;

  insert into public.recipe_items (recipe_id, ingredient_id, quantity_base)
  select v_id, (x->>'ingredient_id')::uuid, (x->>'quantity_base')::numeric
  from jsonb_array_elements(v_items) x;

  return v_id;
end $$;

revoke execute on function public.cotizador_save_recipe(jsonb) from public, anon;
grant execute on function public.cotizador_save_recipe(jsonb) to authenticated;
grant execute on function public.cotizador_save_recipe(jsonb) to service_role;
