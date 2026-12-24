-- 0041 · The iPhone widget reads the planner (owner, 2026-12-24: "can the
-- atelier app send the widget information when things are saved?").
--
-- BREAK-GLASS ROLLBACK (stops the widget at once; nothing else depends on it):
--   drop function if exists public.widget_outfits(text);
--   (or, softer: delete from user_settings where key = 'widget_feed';)
--
-- Same pattern as 0040. Every table stays pinned to the owner; no policy and
-- no table grant is added. ONE security-definer function answers ONE question:
-- "the planned looks 14 days either side of today, for whoever holds the feed
-- code". The code lives in user_settings (key `widget_feed`, as
-- {"token": "<32 random chars>", "at": "..."}). Replacing or deleting it kills
-- the old address.
--
-- It returns dates, occasions, piece names and photo file names. Never notes,
-- prices, brands, trips, ids or anything else in the rows.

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
    select d, n, o, jsonb_agg(k order by r, k) p from x group by d, n, o
  )
  select case when exists (select 1 from ok) then jsonb_build_object(
    'looks',  coalesce((select jsonb_agg(jsonb_build_object('d', d, 'o', o, 'p', p) order by d, n) from g), '[]'::jsonb),
    'pieces', coalesce((select jsonb_agg(distinct jsonb_build_object('k', k, 't', t, 'm', m)) from x), '[]'::jsonb)
  ) else null end;
$$;

revoke all on function public.widget_outfits(text) from public;
grant execute on function public.widget_outfits(text) to anon, authenticated;
