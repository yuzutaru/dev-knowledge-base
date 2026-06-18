alter table public.photographer_sessions
add column buy_all_price_cents integer check (buy_all_price_cents is null or buy_all_price_cents > 0);

-- Update quote_purchase
drop function if exists public.quote_purchase(uuid, uuid[]);
drop function if exists public.quote_purchase(uuid, uuid[], boolean);

create or replace function public.quote_purchase(p_session_id uuid, p_media_ids uuid[], p_buy_all boolean default false)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare
  v_photographer_id uuid; v_session_price integer; v_currency text; v_payout_provider text;
  v_stripe_account_id text; v_xendit_user_id text; v_charges_enabled boolean;
  v_count integer; v_subtotal bigint := 0; v_bundle_price integer; v_app_fee integer; v_total integer;
  v_buy_all_price integer;
  v_line_items jsonb := '[]'::jsonb; v_media record; v_unit_price integer;
begin
  if p_media_ids is null or array_length(p_media_ids, 1) is null then raise exception 'empty media_ids' using errcode = '22023'; end if;
  v_count := array_length(p_media_ids, 1);
  
  select photographer_id, single_photo_price_cents, buy_all_price_cents
    into v_photographer_id, v_session_price, v_buy_all_price
    from public.photographer_sessions where id = p_session_id;
    
  if v_photographer_id is null then raise exception 'session not found' using errcode = 'P0002'; end if;
  
  v_currency := (select currency from public.photographer_profiles where id = v_photographer_id);
  v_payout_provider := (select payout_provider from public.photographer_profiles where id = v_photographer_id);
  v_stripe_account_id := (select stripe_account_id from public.photographer_profiles where id = v_photographer_id);
  v_xendit_user_id := (select xendit_user_id from public.photographer_profiles where id = v_photographer_id);
  v_charges_enabled := (select charges_enabled from public.photographer_profiles where id = v_photographer_id);

  for v_media in select id, media_type, preview_image_path, price_cents, session_id from public.photographer_media where id = any(p_media_ids) loop
    if v_media.session_id <> p_session_id then raise exception 'session mismatch' using errcode = '22023'; end if;
    v_unit_price := coalesce(v_media.price_cents, v_session_price);
    if v_unit_price is null then raise exception 'no price' using errcode = '22023'; end if;
    v_subtotal := v_subtotal + v_unit_price;
    v_line_items := v_line_items || jsonb_build_array(jsonb_build_object('media_id', v_media.id, 'media_type', v_media.media_type, 'preview_image_path', v_media.preview_image_path, 'unit_price_cents', v_unit_price));
  end loop;

  if jsonb_array_length(v_line_items) <> v_count then raise exception 'missing media' using errcode = '22023'; end if;
  
  if p_buy_all and v_buy_all_price is not null then
    v_subtotal := v_buy_all_price;
    v_bundle_price := v_buy_all_price;
  else
    v_bundle_price := (select price_cents from public.photographer_bundle_tiers where session_id = p_session_id and quantity = v_count);
    if v_bundle_price is not null then v_subtotal := v_bundle_price; end if;
  end if;
  
  v_app_fee := ceil((v_subtotal * public.app_fee_bps())::numeric / 10000)::integer + public.app_fixed_fee_cents();
  v_total := v_subtotal::integer + v_app_fee;

  return jsonb_build_object('session_id', p_session_id, 'photographer_id', v_photographer_id, 'currency', v_currency, 'payout_provider', v_payout_provider, 'stripe_account_id', v_stripe_account_id, 'xendit_user_id', v_xendit_user_id, 'charges_enabled', v_charges_enabled, 'item_count', v_count, 'bundle_applied', v_bundle_price is not null, 'subtotal_cents', v_subtotal::integer, 'app_fee_cents', v_app_fee, 'total_cents', v_total, 'line_items', v_line_items);
end;
$$;

revoke execute on function public.quote_purchase(uuid, uuid[], boolean) from public;
grant execute on function public.quote_purchase(uuid, uuid[], boolean) to anon, authenticated, service_role;


-- Update my_photographer_sessions
drop function if exists public.my_photographer_sessions();
create or replace function public.my_photographer_sessions()
returns table (
  session_id uuid, spot_name text, spot_flag text, created_at timestamptz,
  single_photo_price_cents integer, buy_all_price_cents integer, currency text, bundles jsonb,
  media_count bigint, latest_captured_at timestamptz,
  surf_date date, time_from time, time_to time
) language sql security invoker stable as $$
  select
    ps.id as session_id, ss.name as spot_name, ss.flag as spot_flag, ps.created_at,
    ps.single_photo_price_cents, ps.buy_all_price_cents, pp.currency,
    coalesce((select jsonb_agg(jsonb_build_object('quantity', bt.quantity, 'price_cents', bt.price_cents) order by bt.quantity)
              from public.photographer_bundle_tiers bt where bt.session_id = ps.id), '[]'::jsonb) as bundles,
    count(pm.id) as media_count, max(pm.captured_at) as latest_captured_at,
    ps.surf_date, ps.time_from, ps.time_to
  from public.photographer_sessions ps
  join public.surf_spots ss on ps.surf_spot_id = ss.id
  join public.photographer_profiles pp on ps.photographer_id = pp.id
  left join public.photographer_media pm on pm.session_id = ps.id
  where ps.photographer_id = auth.uid()
  group by ps.id, ss.name, ss.flag, ps.created_at, ps.single_photo_price_cents, ps.buy_all_price_cents, pp.currency, ps.surf_date, ps.time_from, ps.time_to
  order by max(pm.captured_at) desc nulls last, ps.created_at desc;
$$;
grant execute on function public.my_photographer_sessions() to authenticated;


-- Update my_recent_photographer_sessions
drop function if exists public.my_recent_photographer_sessions(integer);
create or replace function public.my_recent_photographer_sessions(days integer default 14)
returns table (
  session_id uuid, spot_name text, spot_flag text, created_at timestamptz,
  single_photo_price_cents integer, buy_all_price_cents integer, currency text, bundles jsonb,
  media_count bigint, latest_captured_at timestamptz,
  surf_date date, time_from time, time_to time, preview_image_path text
) language sql security invoker stable as $$
  select
    ps.id as session_id, ss.name as spot_name, ss.flag as spot_flag, ps.created_at,
    ps.single_photo_price_cents, ps.buy_all_price_cents, pp.currency,
    coalesce((select jsonb_agg(jsonb_build_object('quantity', bt.quantity, 'price_cents', bt.price_cents) order by bt.quantity)
              from public.photographer_bundle_tiers bt where bt.session_id = ps.id), '[]'::jsonb) as bundles,
    count(pm.id) as media_count, max(pm.captured_at) as latest_captured_at,
    ps.surf_date, ps.time_from, ps.time_to,
    (select m.preview_image_path from public.photographer_media m where m.session_id = ps.id and m.preview_image_path is not null order by m.captured_at desc limit 1) as preview_image_path
  from public.photographer_sessions ps
  join public.surf_spots ss on ps.surf_spot_id = ss.id
  join public.photographer_profiles pp on ps.photographer_id = pp.id
  left join public.photographer_media pm on pm.session_id = ps.id
  where ps.photographer_id = auth.uid()
    and ps.created_at >= now() - (days || ' days')::interval
  group by ps.id, ss.name, ss.flag, ps.created_at, ps.single_photo_price_cents, ps.buy_all_price_cents, pp.currency, ps.surf_date, ps.time_from, ps.time_to
  order by max(pm.captured_at) desc nulls last, ps.created_at desc;
$$;
grant execute on function public.my_recent_photographer_sessions(integer) to authenticated;


-- Update my_uploaded_media
drop function if exists public.my_uploaded_media();
create or replace function public.my_uploaded_media()
returns table (
  id uuid, photographer_id uuid, media_type text, original_path text, reservation_id uuid,
  preview_image_path text, preview_clip_path text, preview_ready boolean,
  duration_ms integer, size_bytes bigint,
  session_id uuid, captured_at timestamptz, capture_timezone text, ai_tags jsonb,
  created_at timestamptz, expires_at timestamptz, price_cents integer,
  spot_name text, spot_flag text, single_photo_price_cents integer, buy_all_price_cents integer, currency text, bundles jsonb
) language sql security invoker stable as $$
  select 
    pm.id, pm.photographer_id, pm.media_type, pm.original_path, pm.reservation_id,
    pm.preview_image_path, pm.preview_clip_path, pm.preview_ready,
    pm.duration_ms, pm.size_bytes, pm.session_id, pm.captured_at, pm.capture_timezone, pm.ai_tags,
    pm.created_at, pm.expires_at, pm.price_cents,
    ss.name as spot_name, ss.flag as spot_flag, ps.single_photo_price_cents, ps.buy_all_price_cents, pp.currency,
    coalesce((select jsonb_agg(jsonb_build_object('quantity', bt.quantity, 'price_cents', bt.price_cents) order by bt.quantity)
              from public.photographer_bundle_tiers bt where bt.session_id = pm.session_id), '[]'::jsonb) as bundles
  from public.photographer_media pm
  join public.photographer_sessions ps on pm.session_id = ps.id
  join public.surf_spots ss on ps.surf_spot_id = ss.id
  join public.photographer_profiles pp on pm.photographer_id = pp.id
  where pm.photographer_id = auth.uid()
    and pm.created_at >= now() - interval '30 days'
  order by pm.created_at desc;
$$;
grant execute on function public.my_uploaded_media() to authenticated;
