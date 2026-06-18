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
  
  if p_buy_all then
    v_bundle_price := (select price_cents from public.photographer_bundle_tiers where session_id = p_session_id order by quantity desc limit 1);
    if v_bundle_price is not null then
      v_subtotal := v_bundle_price;
    else
      v_bundle_price := (select price_cents from public.photographer_bundle_tiers where session_id = p_session_id and quantity = v_count);
      if v_bundle_price is not null then v_subtotal := v_bundle_price; end if;
    end if;
  else
    v_bundle_price := (select price_cents from public.photographer_bundle_tiers where session_id = p_session_id and quantity = v_count);
    if v_bundle_price is not null then v_subtotal := v_bundle_price; end if;
  end if;
  
  v_app_fee := ceil((v_subtotal * public.app_fee_bps())::numeric / 10000)::integer + public.app_fixed_fee_cents();
  v_total := v_subtotal::integer + v_app_fee;

  return jsonb_build_object('session_id', p_session_id, 'photographer_id', v_photographer_id, 'currency', v_currency, 'payout_provider', v_payout_provider, 'stripe_account_id', v_stripe_account_id, 'xendit_user_id', v_xendit_user_id, 'charges_enabled', v_charges_enabled, 'item_count', v_count, 'bundle_applied', v_bundle_price is not null, 'subtotal_cents', v_subtotal::integer, 'app_fee_cents', v_app_fee, 'total_cents', v_total, 'line_items', v_line_items);
end;
$$;
