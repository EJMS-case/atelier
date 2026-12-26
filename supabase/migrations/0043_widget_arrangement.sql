-- 0043: the widget draws each look as she arranged it (owner, 2026-12-26:
-- "show the outfit like it does in planner view … the way I arrange it"; then
-- "remove the jewelry. Keep stockings!").
--
-- Replaces widget_outfits in place. Each look also carries `a`: her saved
-- arrangement, back to front, as [piece key, x, y, w, h, flip] in percent of
-- the builder's 3:4 canvas, or null when the day has no hand-made one (every
-- entry of a builder layout has a z; an AI layout has none). Jewelry is left
-- out of looks and pieces. Code check, 14-day window and grants are unchanged.
-- Applied live 2026-12-26 as widget_feed_arrangement and
-- widget_feed_without_jewelry; this file is their sum.

create or replace function public.widget_outfits(feed_token text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with ok as (
    select 1
    from user_settings
    where key = 'widget_feed'
      and length(coalesce(feed_token, '')) >= 24
      and value::jsonb ->> 'token' = feed_token
  ),
  x as (
    select p.date d, a.n,
      coalesce(nullif(a.v ->> 'occasion', ''), p.occasion, '') o,
      left(btrim(coalesce(p.notes, '')), 60) c,
      case when cardinality(p.weathers) > 0 then to_jsonb(p.weathers)
        when p.weather <> '' then jsonb_build_array(p.weather) else '[]'::jsonb end w,
      dense_rank() over (order by w.id) k,
      left(w.name, 40) t,
      case when w.image like '%/wardrobe-images/%' then split_part(w.image, '/wardrobe-images/', 2) else '' end m,
      -- the order the widget draws in: clothes, layer, shoes, coat, bag, rest
      case
        when w.category ~ 'Dress|Jump|Sets|Occ|Swim' then 1
        when concat(w.category, w.subcategory) ~ 'Bottoms|Pants|Shorts|Skirts|Leggings' then 3
        when w.category ~ 'Top|Knit|Ath|Loun' then 2
        when w.subcategory = 'Coats' then 6
        when w.category = 'Outerwear' then 4
        when w.category = 'Shoes' then 5
        when w.category = 'Bags' then 7
        else 8
      end r,
      -- the arrangement belongs to the day's first look, as in the planner
      case when a.n = 1 then (
        select s from jsonb_array_elements(case
            when jsonb_typeof(p.layout_data) = 'array' then p.layout_data
            when jsonb_typeof(l.layout_data) = 'array' then l.layout_data
            else '[]'::jsonb end) s
        where s ->> 'id' = w.id
          and jsonb_typeof(s -> 'x') = 'number' and jsonb_typeof(s -> 'y') = 'number'
          and jsonb_typeof(s -> 'w') = 'number' and jsonb_typeof(s -> 'h') = 'number'
          and jsonb_typeof(s -> 'z') = 'number'
        limit 1
      ) end s
    from planned_outfits p
      left join outfit_logs l on l.id = p.outfit_log_id,
      jsonb_array_elements(case when jsonb_typeof(p.outfits) = 'array' then p.outfits else '[]'::jsonb end) with ordinality a(v, n),
      jsonb_array_elements_text(case when jsonb_typeof(a.v -> 'items') = 'array' then a.v -> 'items' else '[]'::jsonb end) e
      join wardrobe_items w on w.id = e
    where exists (select 1 from ok)
      -- no jewelry: it is too small to see on the widget
      and not (coalesce(w.category, '') = 'Accessories' and coalesce(w.subcategory, '') ~* 'earring|jewel|necklace|brooch|bracelet|^rings?$')
      and p.date - (now() at time zone 'America/New_York')::date between -14 and 14
  ),
  g as (
    select d, n, o, c, w, jsonb_agg(k order by r, k) p,
      jsonb_agg(jsonb_build_array(k, round((s ->> 'x')::numeric, 1), round((s ->> 'y')::numeric, 1),
        round((s ->> 'w')::numeric, 1), round((s ->> 'h')::numeric, 1),
        case when s -> 'flip' = 'true'::jsonb then 1 else 0 end)
        order by (s ->> 'z')::numeric, r, k) filter (where s is not null) a
    from x group by d, n, o, c, w
  )
  select case when exists (select 1 from ok) then jsonb_build_object(
    'looks',  coalesce((select jsonb_agg(jsonb_build_object('d', d, 'o', o, 'c', c, 'w', w, 'p', p, 'a', a) order by d, n) from g), '[]'::jsonb),
    'pieces', coalesce((select jsonb_agg(distinct jsonb_build_object('k', k, 't', t, 'm', m)) from x), '[]'::jsonb)
  ) else null end;
$function$;
