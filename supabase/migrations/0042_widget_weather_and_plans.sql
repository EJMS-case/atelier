-- 0042 · The widget shows the day's weather and what she typed for it
-- (owner, 2026-12-25: "include the weather selected and anything I put in the
-- occasion").
--
-- Replaces 0041's function in place: same code check, same window, same grants.
-- Two keys join each look:
--   c · the day's `notes`: the builder's "What you're doing" line ("Christmas")
--   w · the weathers she picked (the plural wins, as in lib/multitag.js)
-- 0041 said "never notes"; she asked for this one on the widget, so whoever
-- holds the feed address can now read those lines for 14 days either side.
--
-- ROLLBACK: re-run 0041's `create or replace`. The widget draws without c / w.

create or replace function public.widget_outfits(feed_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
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
      end r
    from planned_outfits p,
      jsonb_array_elements(case when jsonb_typeof(p.outfits) = 'array' then p.outfits else '[]'::jsonb end) with ordinality a(v, n),
      jsonb_array_elements_text(case when jsonb_typeof(a.v -> 'items') = 'array' then a.v -> 'items' else '[]'::jsonb end) e
      join wardrobe_items w on w.id = e
    where exists (select 1 from ok)
      and p.date - (now() at time zone 'America/New_York')::date between -14 and 14
  ),
  g as (
    select d, n, o, c, w, jsonb_agg(k order by r, k) p from x group by d, n, o, c, w
  )
  select case when exists (select 1 from ok) then jsonb_build_object(
    'looks',  coalesce((select jsonb_agg(jsonb_build_object('d', d, 'o', o, 'c', c, 'w', w, 'p', p) order by d, n) from g), '[]'::jsonb),
    'pieces', coalesce((select jsonb_agg(distinct jsonb_build_object('k', k, 't', t, 'm', m)) from x), '[]'::jsonb)
  ) else null end;
$$;

revoke all on function public.widget_outfits(text) from public;
grant execute on function public.widget_outfits(text) to anon, authenticated;
