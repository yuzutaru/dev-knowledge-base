-- ============================================================
-- FindMyWave: Full Schema (consolidated)
-- ============================================================

-- ------------------------------------------------------------
-- 0. Extensions
-- ------------------------------------------------------------
create extension if not exists fuzzystrmatch;

-- ------------------------------------------------------------
-- 1. Tables
-- ------------------------------------------------------------

-- surf_spots: static catalog of surf locations
create table public.surf_spots (
  id      text primary key, -- human-readable slug
  name    text not null,
  region  text not null,
  country text not null,
  flag    text not null
);

create index idx_surf_spots_country on public.surf_spots (country);

-- photographer_profiles: one row per photographer
create table public.photographer_profiles (
  id                       uuid primary key references auth.users(id) on delete cascade,
  full_name                text not null,
  email                    text not null unique,
  user_name                text not null unique,
  phone                    text,
  currency                 text not null default 'USD' check (char_length(currency) = 3),
  created_at               timestamptz not null default now(),
  
  -- Provider-agnostic payment fields
  payout_provider          text check (payout_provider in ('stripe', 'xendit')),
  charges_enabled          boolean not null default false,
  payouts_enabled          boolean not null default false,
  onboarded_at             timestamptz,
  
  -- Stripe Connect Express
  stripe_account_id        text unique,
  
  -- Xendit disbursement details
  xendit_user_id                    text unique,
  xendit_disbursement_channel_code  text,
  xendit_disbursement_account_number text,
  xendit_disbursement_account_holder text
);

-- search_requests: searcher's query (photo or video)
create table public.search_requests (
  id               uuid primary key default gen_random_uuid(),
  uploader_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  media_type       text not null check (media_type in ('photo','video')),
  storage_path     text unique,
  duration_ms      integer,
  surf_spot_id     text not null references public.surf_spots(id) on delete restrict,
  captured_at      timestamptz not null,
  capture_timezone text not null,
  time_from        time,
  time_to          time,
  top_colour       text,
  bottom_colour    text,
  hair             text,
  gender           text,
  stance           text check (stance is null or stance in ('regular','goofy','unsure')),
  surfboard_type   text,
  status           text not null default 'pending' check (status in ('pending','processing','completed','failed')),
  results_json     jsonb,
  error_message    text,
  created_at       timestamptz not null default now(),
  processed_at     timestamptz
);

create index idx_search_requests_uploader  on public.search_requests (uploader_id, created_at desc);
create index idx_search_requests_pending   on public.search_requests (status) where status in ('pending','processing');
create index idx_search_requests_spot_captured on public.search_requests (surf_spot_id, captured_at desc);

-- photographer_upload_reservations: signed-upload quota slots
create table public.photographer_upload_reservations (
  id                     uuid primary key default gen_random_uuid(),
  photographer_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  original_path          text not null unique,
  size_bytes             bigint not null check (size_bytes > 0),
  reservation_expires_at timestamptz not null,
  created_at             timestamptz not null default now()
);

create index idx_photog_upload_reservations_owner on public.photographer_upload_reservations (photographer_id, reservation_expires_at desc);
create index idx_photog_upload_reservations_expiry on public.photographer_upload_reservations (reservation_expires_at);

-- photographer_sessions: grouping of media with pricing
create table public.photographer_sessions (
  id                       uuid primary key default gen_random_uuid(),
  photographer_id          uuid not null default auth.uid() references public.photographer_profiles(id) on delete cascade,
  surf_spot_id             text not null references public.surf_spots(id) on delete restrict,
  single_photo_price_cents integer check (single_photo_price_cents is null or single_photo_price_cents > 0),
  buy_all_price_cents      integer check (buy_all_price_cents is null or buy_all_price_cents > 0),
  surf_date                date,
  time_from                time,
  time_to                  time,
  created_at               timestamptz not null default now()
);

-- photographer_media: sellable content
create table public.photographer_media (
  id                     uuid primary key default gen_random_uuid(),
  photographer_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  media_type             text not null check (media_type in ('photo','video')),
  original_path          text not null unique,
  reservation_id         uuid unique references public.photographer_upload_reservations(id) on delete set null,
  preview_image_path     text unique,
  preview_clip_path      text unique,
  preview_ready          boolean not null default false,
  duration_ms            integer,
  size_bytes             bigint not null check (size_bytes > 0),
  session_id             uuid not null references public.photographer_sessions(id) on delete cascade,
  captured_at            timestamptz not null,
  capture_timezone       text not null,
  price_cents            integer check (price_cents > 0),
  ai_tags                jsonb,
  created_at             timestamptz not null default now(),
  expires_at             timestamptz not null default (now() + interval '3 days'),
  ai_face_data           jsonb,

  constraint photo_has_no_clip check (media_type <> 'photo' or preview_clip_path is null)
);

create index idx_photog_media_session_captured on public.photographer_media (session_id, captured_at desc);
create index idx_photog_media_owner     on public.photographer_media (photographer_id, created_at desc);
create index idx_photog_media_expiry    on public.photographer_media (expires_at);

-- photographer_bundle_tiers: "buy N photos for $X" tiers
create table public.photographer_bundle_tiers (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.photographer_sessions(id) on delete cascade,
  quantity        integer not null check (quantity > 1),
  price_cents     integer not null check (price_cents > 0),
  created_at      timestamptz not null default now(),
  unique (session_id, quantity)
);

create index idx_bundle_tiers_session on public.photographer_bundle_tiers (session_id, quantity);

-- photographer_purchases: one row per payment session
create table public.photographer_purchases (
  id                  uuid primary key default gen_random_uuid(),
  searcher_user_id    uuid references auth.users(id) on delete set null,
  buyer_email         text,
  photographer_id     uuid not null references public.photographer_profiles(id) on delete restrict,
  session_id          uuid not null references public.photographer_sessions(id) on delete restrict,
  subtotal_cents      integer not null check (subtotal_cents > 0),
  app_fee_cents       integer not null check (app_fee_cents >= 0),
  total_cents         integer not null check (total_cents > 0),
  currency            text not null check (char_length(currency) = 3),
  provider            text check (provider in ('stripe', 'xendit')),
  provider_payment_id text unique, -- Stripe PI or Xendit Invoice ID
  provider_charge_id  text,
  provider_payout_id  text,
  payout_status       text,
  status              text not null default 'pending' check (status in ('pending','paid','failed','refunded','expired')),
  created_at          timestamptz not null default now(),
  paid_at             timestamptz,
  refunded_at         timestamptz
);

create index idx_purchases_photographer on public.photographer_purchases (photographer_id, created_at desc);
create index idx_purchases_searcher on public.photographer_purchases (searcher_user_id, created_at desc);
create index idx_purchases_status on public.photographer_purchases (status) where status = 'pending';

-- photographer_purchase_items: items in a purchase
create table public.photographer_purchase_items (
  purchase_id      uuid not null references public.photographer_purchases(id) on delete cascade,
  media_id         uuid not null references public.photographer_media(id) on delete restrict,
  unit_price_cents integer not null check (unit_price_cents > 0),
  primary key (purchase_id, media_id)
);

create index idx_purchase_items_media on public.photographer_purchase_items (media_id);

-- payment_webhook_events: idempotency tracking
create table public.payment_webhook_events (
  provider    text not null,
  delivery_id text not null,
  event_type  text not null,
  received_at timestamptz not null default now(),
  primary key (provider, delivery_id)
);

-- ------------------------------------------------------------
-- 2. Functions & Triggers
-- ------------------------------------------------------------

-- get_countries: distinct sorted countries
create or replace function public.get_countries()
returns setof text
language sql
security definer
stable
as $$
  select distinct country
  from public.surf_spots
  order by country;
$$;

-- search_by_country: search with fuzzy prefix matching
create or replace function public.search_by_country(q text)
returns setof public.surf_spots
language sql
security definer
stable
as $$
  select * from public.surf_spots
  where
    lower(country) like lower(q) || '%'
    or (
      length(q) >= 4
      and levenshtein(substr(lower(country), 1, length(q) + 1), lower(q)) <= 2
    )
  order by country, name;
$$;

-- search_spots: search across name, region, country
create or replace function public.search_spots(q text)
returns setof public.surf_spots
language sql
security definer
stable
as $$
  select * from public.surf_spots
  where
    q = ''
    or lower(name) like '%' || lower(q) || '%'
    or lower(region) like '%' || lower(q) || '%'
    or lower(country) like lower(q) || '%'
    or (
      length(q) >= 4
      and levenshtein(substr(lower(country), 1, length(q) + 1), lower(q)) <= 2
    )
  order by name;
$$;

-- is_photographer: check if user is a photographer
create or replace function public.is_photographer()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.photographer_profiles
    where id = auth.uid()
  );
$$;

-- is_payable_photographer: photographer with active payments (RPC for auth.uid)
create or replace function public.is_payable_photographer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.photographer_profiles
     where id = auth.uid()
       and payout_provider is not null
       and charges_enabled = true
  );
$$;

-- is_payable_photographer: computed column for photographer_profiles
create or replace function public.is_payable_photographer(profile public.photographer_profiles)
returns boolean
language sql
stable
as $$
  select profile.payout_provider is not null and profile.charges_enabled = true;
$$;

-- payout_state: computed column for photographer_profiles
-- Returns 'none' | 'pending' | 'active' derived from existing payment fields.
-- PostgREST exposes this automatically via ?select=*,payout_state — no migration needed.
create or replace function public.payout_state(profile public.photographer_profiles)
returns text
language sql
stable
as $$
  select case
    when profile.payout_provider is null then 'none'
    when profile.charges_enabled = true and profile.payouts_enabled = true then 'active'
    else 'pending'
  end;
$$;

-- handle_new_photographer: auto-create profile on signup
create or replace function public.handle_new_photographer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is null then
    return new;
  end if;

  insert into public.photographer_profiles (id, full_name, email, user_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.email,
    coalesce(new.raw_user_meta_data->>'user_name', 'user_' || substring(new.id::text, 1, 8)),
    coalesce(new.phone, new.raw_user_meta_data->>'phone')
  );
  return new;
end;
$$;

create trigger on_auth_user_created_photographer
  after insert on auth.users
  for each row execute function public.handle_new_photographer();

-- sync_user_name_to_auth_metadata: keep auth metadata in sync
create or replace function public.sync_user_name_to_auth_metadata()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('user_name', new.user_name)
  where id = new.id;
  return new;
end;
$$;

create trigger on_photographer_profile_upsert_sync_user_name
  after insert or update of user_name on public.photographer_profiles
  for each row execute function public.sync_user_name_to_auth_metadata();

-- Quota & usage helpers
create or replace function public.photographer_originals_quota_bytes()
returns bigint language sql immutable as $$ select 1099511627776::bigint; $$;

create or replace function public.current_photographer_originals_usage_bytes()
returns bigint
language sql
security definer
stable
set search_path = public
as $$
  with committed as (
    select coalesce(sum(pm.size_bytes), 0) as bytes
    from public.photographer_media pm
    where pm.photographer_id = auth.uid()
  ),
  reserved as (
    select coalesce(sum(r.size_bytes), 0) as bytes
    from public.photographer_upload_reservations r
    where r.photographer_id = auth.uid()
      and r.reservation_expires_at > now()
      and not exists (
        select 1
        from public.photographer_media pm
        where pm.reservation_id = r.id
      )
  )
  select committed.bytes + reserved.bytes
  from committed, reserved;
$$;

create or replace function public.my_photographer_storage_usage()
returns table (quota_bytes bigint, used_bytes bigint, remaining_bytes bigint)
language sql
security invoker
stable
as $$
  select
    public.photographer_originals_quota_bytes() as quota_bytes,
    public.current_photographer_originals_usage_bytes() as used_bytes,
    greatest(public.photographer_originals_quota_bytes() - public.current_photographer_originals_usage_bytes(), 0::bigint) as remaining_bytes
  where public.is_photographer();
$$;

-- request_photographer_upload_slot
create or replace function public.request_photographer_upload_slot(
  p_original_path text,
  p_size_bytes    bigint
) returns public.photographer_upload_reservations
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.photographer_upload_reservations;
begin
  if not public.is_payable_photographer() then
    raise exception 'photographer is not payable (payment provider onboarding incomplete)' using errcode = '42501';
  end if;

  if p_size_bytes is null or p_size_bytes <= 0 then
    raise exception 'size_bytes must be a positive integer' using errcode = '22023';
  end if;

  if split_part(p_original_path, '/', 1) <> auth.uid()::text then
    raise exception 'original path must be under auth.uid()' using errcode = '22023';
  end if;

  perform 1 from public.photographer_profiles where id = auth.uid() for update;

  insert into public.photographer_upload_reservations (
    photographer_id, original_path, size_bytes, reservation_expires_at
  ) values (
    auth.uid(), p_original_path, p_size_bytes, now() + interval '2 hours'
  )
  returning * into v_row;

  return v_row;
end;
$$;

-- create_photographer_media
create or replace function public.create_photographer_media(
  p_media_type               text,
  p_original_path            text,
  p_session_id               uuid,
  p_captured_at              timestamptz,
  p_capture_timezone         text,
  p_reservation_id           uuid,
  p_duration_ms              integer default null,
  p_price_cents              integer default null,
  p_single_photo_price_cents integer default null,
  p_currency                 text    default null,
  p_bundle_tiers             jsonb   default null,
  p_preview_path             text    default null
) returns public.photographer_media
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row            public.photographer_media;
  v_tier           jsonb;
  v_size_bytes     bigint;
  v_res_expires_at timestamptz;
  v_res_path       text;
  v_res_size       bigint;
  v_session_owner  uuid;
begin
  if not public.is_payable_photographer() then
    raise exception 'photographer is not payable (payment provider onboarding incomplete)' using errcode = '42501';
  end if;

  if p_reservation_id is null then
    raise exception 'reservation is required' using errcode = '22023';
  end if;

  v_session_owner := (select photographer_id from public.photographer_sessions where id = p_session_id);
  if v_session_owner is null or v_session_owner <> auth.uid() then
    raise exception 'session % not found or not owned by user', p_session_id using errcode = 'P0002';
  end if;

  v_res_expires_at := (select reservation_expires_at from public.photographer_upload_reservations where id = p_reservation_id and photographer_id = auth.uid());
  v_res_path := (select original_path from public.photographer_upload_reservations where id = p_reservation_id and photographer_id = auth.uid());
  v_res_size := (select size_bytes from public.photographer_upload_reservations where id = p_reservation_id and photographer_id = auth.uid());

  if v_res_expires_at is null then raise exception 'reservation % not found', p_reservation_id using errcode = 'P0002'; end if;
  if v_res_expires_at <= now() then raise exception 'reservation % expired', p_reservation_id using errcode = '22023'; end if;
  if v_res_path <> p_original_path then raise exception 'reservation % mismatch', p_reservation_id using errcode = '22023'; end if;

  v_size_bytes := (select (o.metadata->>'size')::bigint from storage.objects o where o.bucket_id = 'content-originals' and o.name = p_original_path and (storage.foldername(o.name))[1] = auth.uid()::text);
  if v_size_bytes is null then raise exception 'original % not found', p_original_path using errcode = 'P0002'; end if;
  if v_size_bytes <> v_res_size then raise exception 'size mismatch for original %', p_original_path using errcode = '22023'; end if;

  if p_single_photo_price_cents is not null then
    update public.photographer_sessions set single_photo_price_cents = p_single_photo_price_cents where id = p_session_id and photographer_id = auth.uid();
  end if;
  if p_currency is not null then
    update public.photographer_profiles set currency = p_currency where id = auth.uid();
  end if;
  if p_bundle_tiers is not null then
    delete from public.photographer_bundle_tiers where session_id = p_session_id;
    insert into public.photographer_bundle_tiers (session_id, quantity, price_cents)
    select p_session_id, (t->>'quantity')::int, (t->>'price_cents')::int from jsonb_array_elements(p_bundle_tiers) t;
  end if;

  insert into public.photographer_media (
    media_type, original_path, reservation_id, session_id, captured_at, capture_timezone, duration_ms, size_bytes, price_cents,
    preview_image_path, preview_ready
  ) values (
    p_media_type, p_original_path, p_reservation_id, p_session_id, p_captured_at, p_capture_timezone, p_duration_ms, v_size_bytes, p_price_cents,
    p_preview_path, (p_preview_path is not null)
  ) returning * into v_row;

  return v_row;
end;
$$;

-- my_search_history
create or replace function public.my_search_history()
returns setof public.search_requests language sql security invoker stable as $$
  select * from public.search_requests where uploader_id = auth.uid() order by created_at desc;
$$;

-- my_photographer_sessions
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

-- my_recent_photographer_sessions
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

-- my_session_media
create or replace function public.my_session_media(p_session_id uuid)
returns table (
  id uuid, media_type text, original_path text, reservation_id uuid,
  preview_image_path text, preview_clip_path text, preview_ready boolean,
  duration_ms integer, size_bytes bigint,
  captured_at timestamptz, capture_timezone text, ai_tags jsonb,
  created_at timestamptz, expires_at timestamptz, price_cents integer
) language sql security invoker stable as $$
  select 
    pm.id, pm.media_type, pm.original_path, pm.reservation_id,
    pm.preview_image_path, pm.preview_clip_path, pm.preview_ready,
    pm.duration_ms, pm.size_bytes, pm.captured_at, pm.capture_timezone, pm.ai_tags,
    pm.created_at, pm.expires_at, pm.price_cents
  from public.photographer_media pm
  where pm.session_id = p_session_id
    and pm.photographer_id = auth.uid()
  order by pm.captured_at desc;
$$;

-- my_uploaded_media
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

-- set_media_ai_tags
create or replace function public.set_media_ai_tags(p_media_id uuid, p_tags jsonb)
returns public.photographer_media language plpgsql security definer set search_path = public as $$
declare v_row public.photographer_media;
begin
  update public.photographer_media set ai_tags = p_tags where id = p_media_id returning * into v_row;
  if not found then raise exception 'media % not found', p_media_id using errcode = 'P0002'; end if;
  return v_row;
end;
$$;

-- set_media_face_data
create or replace function public.set_media_face_data(p_media_id uuid, p_face_data jsonb)
returns public.photographer_media language plpgsql security definer set search_path = public as $$
declare v_row public.photographer_media;
begin
  update public.photographer_media set ai_face_data = p_face_data where id = p_media_id returning * into v_row;
  if not found then raise exception 'media % not found', p_media_id using errcode = 'P0002'; end if;
  return v_row;
end;
$$;

-- update_media_price
create or replace function public.update_media_price(p_media_id uuid, p_price_cents integer)
returns public.photographer_media language plpgsql security invoker set search_path = public as $$
declare v_row public.photographer_media;
begin
  if not public.is_photographer() then raise exception 'not a photographer' using errcode = '42501'; end if;
  if p_price_cents <= 0 then raise exception 'price must be positive' using errcode = '22023'; end if;
  update public.photographer_media set price_cents = p_price_cents where id = p_media_id and photographer_id = auth.uid() returning * into v_row;
  if v_row is null then raise exception 'media % not found', p_media_id using errcode = 'P0002'; end if;
  return v_row;
end;
$$;

-- app_fee_bps
create or replace function public.app_fee_bps() returns integer language sql immutable as $$ select 1000; $$;

-- app_fixed_fee_cents
create or replace function public.app_fixed_fee_cents() returns integer language sql immutable as $$ select 200; $$;

-- quote_purchase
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

-- purchase_download_paths
create or replace function public.purchase_download_paths(p_provider_payment_id text)
returns jsonb language plpgsql security definer stable set search_path = public as $$
declare v_purchase_id uuid; v_photographer_id uuid; v_session_id uuid; v_status text; v_paid_at timestamptz; v_paths jsonb;
begin
  select id, photographer_id, session_id, status, paid_at into v_purchase_id, v_photographer_id, v_session_id, v_status, v_paid_at
  from public.photographer_purchases where provider_payment_id = p_provider_payment_id;
  if v_purchase_id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  if v_status <> 'paid' then raise exception 'not paid' using errcode = '42501'; end if;
  v_paths := (select jsonb_agg(jsonb_build_object('media_id', pm.id, 'media_type', pm.media_type, 'original_path', pm.original_path))
              from public.photographer_purchase_items pi join public.photographer_media pm on pm.id = pi.media_id
              where pi.purchase_id = v_purchase_id);
  return jsonb_build_object('purchase_id', v_purchase_id, 'photographer_id', v_photographer_id, 'session_id', v_session_id, 'paid_at', v_paid_at, 'items', coalesce(v_paths, '[]'::jsonb));
end;
$$;

-- photographer_dashboard_stats
create or replace function public.photographer_dashboard_stats()
returns json
language sql
security invoker
stable
set search_path = public
as $$
  select json_build_object(
    'total_revenue_cents',
      coalesce((
        select sum(pp.subtotal_cents)
        from public.photographer_purchases pp
        where pp.photographer_id = auth.uid()
          and pp.status = 'paid'
      ), 0),

    'pending_payout_cents',
      coalesce((
        select sum(pp.subtotal_cents)
        from public.photographer_purchases pp
        where pp.photographer_id = auth.uid()
          and pp.status = 'paid'
          and pp.payout_status is distinct from 'paid_out'
      ), 0),

    'photos_sold',
      coalesce((
        select count(*)
        from public.photographer_purchase_items pi
        join public.photographer_purchases pp on pp.id = pi.purchase_id
        where pp.photographer_id = auth.uid()
          and pp.status = 'paid'
      ), 0),

    'total_sessions',
      (select count(*)
       from public.photographer_sessions ps
       where ps.photographer_id = auth.uid()),

    'currency',
      coalesce((
        select pp.currency
        from public.photographer_profiles pp
        where pp.id = auth.uid()
      ), 'USD')
  );
$$;

-- ------------------------------------------------------------
-- 3. RLS Policies
-- ------------------------------------------------------------

alter table public.surf_spots enable row level security;
create policy "Surf spots are publicly readable" on public.surf_spots for select using (true);

alter table public.photographer_profiles enable row level security;
create policy "Photographer profiles are publicly readable" on public.photographer_profiles for select using (true);
create policy "Users insert their own photographer profile" on public.photographer_profiles for insert to authenticated with check (id = auth.uid());
create policy "Users update their own photographer profile" on public.photographer_profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

alter table public.search_requests enable row level security;
create policy "search_requests: owner read" on public.search_requests for select to authenticated using (uploader_id = auth.uid());
create policy "search_requests: owner insert" on public.search_requests for insert to authenticated with check (uploader_id = auth.uid());
create policy "search_requests: owner delete" on public.search_requests for delete to authenticated using (uploader_id = auth.uid());

alter table public.photographer_upload_reservations enable row level security;
create policy "upload_reservations: owner read" on public.photographer_upload_reservations for select to authenticated using (photographer_id = auth.uid());

alter table public.photographer_sessions enable row level security;
create policy "sessions: public read" on public.photographer_sessions for select using (true);
create policy "sessions: photographer insert own" on public.photographer_sessions for insert to authenticated with check (photographer_id = auth.uid() and public.is_photographer());
create policy "sessions: photographer update own" on public.photographer_sessions for update to authenticated using (photographer_id = auth.uid()) with check (photographer_id = auth.uid());
create policy "sessions: photographer delete own" on public.photographer_sessions for delete to authenticated using (photographer_id = auth.uid());

alter table public.photographer_media enable row level security;
create policy "photographer_media: public read" on public.photographer_media for select using (true);
create policy "photographer_media: photographer insert own" on public.photographer_media for insert to authenticated with check (photographer_id = auth.uid() and public.is_photographer());
create policy "photographer_media: photographer update own" on public.photographer_media for update to authenticated using (photographer_id = auth.uid()) with check (photographer_id = auth.uid());
create policy "photographer_media: photographer delete own" on public.photographer_media for delete to authenticated using (photographer_id = auth.uid());

alter table public.photographer_bundle_tiers enable row level security;
create policy "bundle_tiers: public read" on public.photographer_bundle_tiers for select using (true);
create policy "bundle_tiers: photographer insert own" on public.photographer_bundle_tiers for insert to authenticated with check (exists (select 1 from public.photographer_sessions s where s.id = session_id and s.photographer_id = auth.uid()) and public.is_photographer());
create policy "bundle_tiers: photographer update own" on public.photographer_bundle_tiers for update to authenticated using (exists (select 1 from public.photographer_sessions s where s.id = session_id and s.photographer_id = auth.uid())) with check (exists (select 1 from public.photographer_sessions s where s.id = session_id and s.photographer_id = auth.uid()));
create policy "bundle_tiers: photographer delete own" on public.photographer_bundle_tiers for delete to authenticated using (exists (select 1 from public.photographer_sessions s where s.id = session_id and s.photographer_id = auth.uid()));

alter table public.photographer_purchases enable row level security;
create policy "purchases: photographer read own" on public.photographer_purchases for select to authenticated using (photographer_id = auth.uid());

alter table public.photographer_purchase_items enable row level security;
create policy "purchase_items: photographer read own" on public.photographer_purchase_items for select to authenticated using (exists (select 1 from public.photographer_purchases p where p.id = purchase_id and p.photographer_id = auth.uid()));

alter table public.payment_webhook_events enable row level security;

-- ------------------------------------------------------------
-- 4. Storage Buckets & Policies
-- ------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('search-media',      'search-media',      false, 52428800, array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime']),
  ('content-originals', 'content-originals', false, 53687091200, array['image/jpeg','image/png','image/webp','image/heic','video/mp4','video/quicktime']),
  ('content-previews',  'content-previews',  true,  20971520, array['image/jpeg','image/webp','video/mp4'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- search-media policies
create policy "search-media: uploader read own" on storage.objects for select to authenticated using (bucket_id = 'search-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "search-media: uploader insert own" on storage.objects for insert to authenticated with check (bucket_id = 'search-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "search-media: uploader delete own" on storage.objects for delete to authenticated using (bucket_id = 'search-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- content-originals policies
create policy "content-originals: photographer read own" on storage.objects for select to authenticated using (bucket_id = 'content-originals' and (storage.foldername(name))[1] = auth.uid()::text and public.is_photographer());
create policy "content-originals: photographer delete own" on storage.objects for delete to authenticated using (bucket_id = 'content-originals' and (storage.foldername(name))[1] = auth.uid()::text and public.is_photographer());

-- content-previews policies
create policy "content-previews: public read" on storage.objects for select using (bucket_id = 'content-previews');
create policy "content-previews: photographer insert own" on storage.objects for insert to authenticated with check (bucket_id = 'content-previews' and (storage.foldername(name))[1] = auth.uid()::text and public.is_photographer());
create policy "content-previews: photographer update own" on storage.objects for update to authenticated using (bucket_id = 'content-previews' and (storage.foldername(name))[1] = auth.uid()::text and public.is_photographer());
create policy "content-previews: photographer delete own" on storage.objects for delete to authenticated using (bucket_id = 'content-previews' and (storage.foldername(name))[1] = auth.uid()::text and public.is_photographer());

-- ------------------------------------------------------------
-- 5. Grants
-- ------------------------------------------------------------

grant execute on function public.get_countries() to anon, authenticated;
grant execute on function public.search_by_country(text) to anon, authenticated;
grant execute on function public.search_spots(text) to anon, authenticated;
grant execute on function public.request_photographer_upload_slot(text, bigint) to authenticated;
grant execute on function public.create_photographer_media(text, text, uuid, timestamptz, text, uuid, integer, integer, integer, text, jsonb, text) to authenticated;
grant execute on function public.my_photographer_storage_usage() to authenticated;
grant execute on function public.my_search_history() to authenticated;
grant execute on function public.my_photographer_sessions() to authenticated;
grant execute on function public.my_recent_photographer_sessions(integer) to authenticated;
grant execute on function public.my_session_media(uuid) to authenticated;
grant execute on function public.my_uploaded_media() to authenticated;
grant execute on function public.photographer_dashboard_stats() to authenticated;
grant execute on function public.update_media_price(uuid, integer) to authenticated;
revoke execute on function public.set_media_ai_tags(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_media_ai_tags(uuid, jsonb) to service_role;
revoke execute on function public.set_media_face_data(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_media_face_data(uuid, jsonb) to service_role;
revoke execute on function public.quote_purchase(uuid, uuid[]) from public;
grant execute on function public.quote_purchase(uuid, uuid[]) to anon, authenticated, service_role;
revoke execute on function public.quote_purchase(uuid, uuid[], boolean) from public;
grant execute on function public.quote_purchase(uuid, uuid[], boolean) to anon, authenticated, service_role;
revoke execute on function public.purchase_download_paths(text) from public;
grant execute on function public.purchase_download_paths(text) to anon, authenticated, service_role;

-- Grant access to service_role for all tables
grant all on public.surf_spots to service_role;
grant all on public.photographer_profiles to service_role;
grant all on public.search_requests to service_role;
grant all on public.photographer_upload_reservations to service_role;
grant all on public.photographer_sessions to service_role;
grant all on public.photographer_media to service_role;
grant all on public.photographer_bundle_tiers to service_role;
grant all on public.photographer_purchases to service_role;
grant all on public.photographer_purchase_items to service_role;
grant all on public.payment_webhook_events to service_role;

-- Grant broad permissions to authenticated (RLS will restrict actual row access)
grant select, insert, update, delete on public.surf_spots to authenticated;
grant select, insert, update, delete on public.photographer_profiles to authenticated;
grant select, insert, update, delete on public.search_requests to authenticated;
grant select, insert, update, delete on public.photographer_upload_reservations to authenticated;
grant select, insert, update, delete on public.photographer_sessions to authenticated;
grant select, insert, update, delete on public.photographer_media to authenticated;
grant select, insert, update, delete on public.photographer_bundle_tiers to authenticated;
grant select, insert, update, delete on public.photographer_purchases to authenticated;
grant select, insert, update, delete on public.photographer_purchase_items to authenticated;
grant select, insert, update, delete on public.payment_webhook_events to authenticated;

-- Grant limited permissions to anon (RLS will restrict actual row access)
grant select on public.surf_spots to anon;
grant select on public.photographer_profiles to anon;
grant select, insert on public.search_requests to anon;
grant select on public.photographer_sessions to anon;
grant select on public.photographer_media to anon;
grant select on public.photographer_bundle_tiers to anon;
