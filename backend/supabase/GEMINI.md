# FindMyWave Backend

## What this project is

A surf spot discovery app backend. Helps surfers find surf spots worldwide by name, region, or country. Two-sided marketplace: searchers find content of themselves at surf spots; photographers sell their photos and videos.

## Tech stack

- **Database**: Supabase (hosted Postgres)
- **Language**: TypeScript / Deno
- **API**: Supabase auto-generated REST API via PostgREST + Deno Edge Functions
- **Payments**: Stripe Connect Express (global) + Xendit (Indonesia - currently pending and guarded)

## Project structure

```
FindMyWave-backend/
  surf-spot.ts
  supabase/
    schema.sql              # Full consolidated schema (run first)
    seed.sql                # 329 surf spots (run second)
    cleanup-expired-photographer-media.ts
    functions/
      _shared/
        watermark.ts        # ImageMagick WASM (currently unused)
        stripe.ts
        xendit.ts
      photographer-upload-slot/
      stripe-onboard/
      stripe-onboard-status/
      stripe-webhook/
      xendit-onboard/
      xendit-onboard-status/
      xendit-webhook/
      create-payment-link/
      purchase-downloads/
      generate-preview/
      tag-image/
      face-match-search/
    config.toml
```

## Database

### `surf_spots`

| Column    | Type | Notes |
|-----------|------|-------|
| `id`      | text | PK, human-readable slug (e.g. `gerupuk-inside`) |
| `name`    | text | Display name |
| `region`  | text | Sub-region within country |
| `country` | text | Country name |
| `flag`    | text | Emoji flag |

- RLS enabled: public SELECT only, no client-side writes.
- 329 rows of seed data across ~40 countries.

### Marketplace tables

Two-sided marketplace:
- **Searcher** — signed in anonymously, uploads selfie queries, creates `search_requests` rows.
- **Photographer** — signed in with email + password, has a row in `photographer_profiles`. Must complete payment provider onboarding (Stripe or Xendit) before uploading (`is_payable_photographer()` gate).

#### `photographer_profiles`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK, FK → `auth.users` |
| `full_name` | text | |
| `email` | text | Unique |
| `user_name` | text | Unique handle (e.g. `@yuzutaru`); required at sign-up |
| `currency` | text | 3-char ISO code, default `USD` |

#### `photographer_upload_reservations`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `photographer_id` | uuid | FK → `auth.users` |
| `original_path` | text | Unique path in storage |
| `size_bytes` | bigint | Bytes to be uploaded |
| `resize_preview_path` | text | Path in content-previews written back by resize-image (best-effort) |
| `reservation_expires_at` | timestamptz | `now() + 2 hours` |

#### `photographer_sessions`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `photographer_id` | uuid | FK → `photographer_profiles` |
| `surf_spot_id` | text | FK → `surf_spots` |
| `single_photo_price_cents` | integer | Session-level price fallback |

#### `photographer_media`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `photographer_id` | uuid | FK → `auth.users` |
| `session_id` | uuid | FK → `photographer_sessions` |
| `size_bytes` | bigint | Actual size of original object |
| `reservation_id` | uuid | FK → reservation used |
| `price_cents` | integer | Per-photo override; null = use session price |
| `expires_at` | timestamptz | `now() + 3 days` |
| `ai_face_data` | jsonb | Extracted face landmarks and geometry from Google Vision API |

Pricing hierarchy: `price_cents` → `single_photo_price_cents` → bundle tier in `photographer_bundle_tiers`.

#### `photographer_bundle_tiers`

| Column | Type | Notes |
|---|---|---|
| `session_id` | uuid | FK → `photographer_sessions` |
| `quantity` | integer | Must be > 1 |
| `price_cents` | integer | Bundle price for exactly this many photos |

Unique per `(session_id, quantity)`.

#### `photographer_purchases`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | PK |
| `searcher_user_id` | uuid | Anon auth user; nullable |
| `buyer_email` | text | Collected by payment provider (Stripe/Xendit) |
| `photographer_id` | uuid | FK → `photographer_profiles` |
| `session_id` | uuid | FK → `photographer_sessions` |
| `subtotal_cents` | integer | Photographer's net amount |
| `app_fee_cents` | integer | 10% platform surcharge + $2.00 (200 cents) fixed fee |
| `total_cents` | integer | What the buyer paid |
| `currency` | text | |
| `provider` | text | 'stripe' or 'xendit' |
| `provider_payment_id` | text | Stripe PaymentIntent id or Xendit Invoice id |
| `status` | text | `pending` \| `paid` \| `failed` \| `expired` |
| `paid_at` | timestamptz | |
| `refunded_at` | timestamptz | |

One Checkout = one photographer + one session (enforced at app level; bundle pricing is session-scoped).

#### `photographer_purchase_items`

| Column | Type | Notes |
|---|---|---|
| `purchase_id` | uuid | FK → `photographer_purchases` |
| `media_id` | uuid | FK → `photographer_media` |
| `unit_price_cents` | integer | Frozen photographer net at time of sale |

## RPCs

### `is_photographer()`
Checks presence in `photographer_profiles`. Base membership check.

### `is_payable_photographer()`
`is_photographer() AND payout_provider IS NOT NULL AND charges_enabled = true`. Gates `request_photographer_upload_slot` and `create_photographer_media`.

### `app_fee_bps()`
Returns `1000` (10% in basis points). Shared constant for fee math.

### `app_fixed_fee_cents()`
Returns `200` ($2.00 in cents). Shared constant for fixed fee math.

### `create_photographer_media()`
Upload finalization after reservation. Requires `is_payable_photographer()`. Accepts `p_price_cents` per-photo override.

### `update_media_price(media_id, price_cents)`
Updates price override on an existing media record.

### `my_photographer_sessions()`
Lists all sessions for the authenticated photographer, including aggregated media count, latest capture time, and bundle tiers.

### `my_recent_photographer_sessions(days integer default 14)`

Same as `my_photographer_sessions` but filtered by `created_at >= now() - interval 'X days'`.

### `my_session_media(p_session_id)`
Lists all media tied to a specific session for the authenticated photographer.

### `my_uploaded_media()`
Lists media uploaded by the authenticated photographer within the last 30 days (legacy endpoint; transitioning to session-first APIs).

### `quote_purchase(p_session_id, p_media_ids[])`
Server-authoritative pricing. Resolves per-media price (per-photo override → session default → exact-quantity bundle tier). Returns `{subtotal_cents, app_fee_cents, total_cents, currency, line_items}`.

### `purchase_download_paths(p_checkout_session_id)`
Anon-callable. Returns original storage paths for all items in a `paid` purchase. The `checkout_session_id` is the unguessable access token.

### `set_media_ai_tags(media_id, tags)`
Service-role only. Writes AI appearance tags to `photographer_media.ai_tags`. The `tag-image` edge function, triggered automatically by a Database Webhook on `AFTER INSERT`, uses Gemini 2.5 Flash-Lite to extract semantic details (Top Color, Bottom Color, Hair, Gender, Stance, Surfboard Type) into a structured JSON schema and calls this RPC.

### `set_media_face_data(media_id, face_data)`
Service-role only. Writes face landmarks, bounding boxes, and angles extracted from Google Vision API `FACE_DETECTION` to `photographer_media.ai_face_data` for downstream face matching.

## Supabase CLI Setup

1. **Install**: `brew install supabase/tap/supabase`
2. **Login**: `supabase login`
3. **Access Token**: Can also set `SUPABASE_ACCESS_TOKEN` env var.
4. **Deploy Functions**:
   ```bash
   supabase functions deploy photographer-upload-slot \
     stripe-onboard stripe-onboard-status stripe-webhook \
     xendit-onboard xendit-onboard-status xendit-webhook \
     create-payment-link purchase-downloads \
     generate-preview tag-image face-match-search \
     --project-ref your-project-ref
   ```

## Stripe Connect Onboarding Flow

1. **Initiation**: The photographer initiates verification from their profile settings page.
2. **Dynamic Country Mapping**: The frontend (`useProfileSettings.ts`) infers the default Stripe account country code from the registered phone number prefix (`+62` ➡️ `'ID'`, `+61` ➡️ `'AU'`, `+1` ➡️ `'US'`).
3. **Onboarding URL**: `POST /functions/v1/stripe-onboard` generates the Express Connect account (Step A) and hosted onboarding link (Step B).
4. **Redirect & Return Flows**: The photographer is redirected to Stripe Connect's hosted KYC page. Upon completion or refresh, wouter routing handles the return URLs seamlessly:
   - `/photographer/onboarding/return` ➡️ `/account?return=true`
   - `/photographer/onboarding/refresh` ➡️ `/account?refresh=true`
5. **Self-Healing Sync**: When `/account` mounts, if the photographer profile has a `stripe_account_id` set but charges are not yet active, the hook triggers a quick status sync check via `stripeOnboardStatus` to update DB and UI flags automatically.

## Upload slot flow

1. **Request Slot**: `POST /functions/v1/photographer-upload-slot` — returns `{ reservation_id, upload_token }`.
2. **Local Processing**: Client resizes the image (max edge 1280px) and applies the stylized tiled watermark (waves icon + "FindMyWave" + photographer username) on the frontend canvas.
3. **Direct Preview Upload**: Client uploads the processed watermarked JPEG directly to `content-previews/{photographer_id}/{media_id}-preview.jpg`.
4. **Upload Original**: PUT original high-res image to the signed URL using `upload_token` from the slot.
5. **Finalize Media**: Call `create_photographer_media` RPC with `p_reservation_id` and `p_preview_path`. This inserts a row into `photographer_media` with `preview_ready = true`.
6. **Face Blur**: Client invokes `POST /functions/v1/generate-preview` to detect and blur faces on the uploaded preview, overwriting the file back to `content-previews`.
7. **Auto-Tagging**: A Database Webhook triggers `tag-image` on insert, which uses Gemini 2.5 Flash-Lite to extract semantic `ai_tags` and Google Vision API for face data.
8. **Rollback (on failure)**: If any step of the upload session fails client-side (e.g. watermark, upload, database finalization, face-blur), the client performs a rollback, deleting the database media row, the original file from `content-originals`, and any preview files from `content-previews` (authorized by the `content-previews: photographer delete own` bucket policy).
## Purchase flow (buyer)

1. Call `POST /functions/v1/create-payment-link` with `{ session_id, media_ids[] }`.
   - Returns `{ payment_url, total_cents, subtotal_cents, app_fee_cents, currency }`.
2. Redirect buyer to `payment_url` (Stripe Checkout or Xendit Invoice; provider chosen from photographer's `payout_provider`).
3. Payment processed by provider. `stripe-webhook` or `xendit-webhook` marks the purchase `paid` and initiates payout.
4. Call `POST /functions/v1/purchase-downloads` with `{ provider_payment_id }` (Stripe PaymentIntent id or Xendit Invoice id) → 1-hour signed URLs for `content-originals`.

## Photographer media cleanup

The `cleanup-expired-photographer-media.ts` script prunes:
- Media older than 3 days (deletes `content-originals` + `content-previews` objects + rows).
- Unconsumed reservations older than 2 hours, freeing quota.

```bash
export SUPABASE_URL=...
export SUPABASE_SERVICE_ROLE_KEY=...
pnpx tsx supabase/cleanup-expired-photographer-media.ts
```

## Commands

### Apply database schema

**For a fresh database**, run in Supabase Dashboard > SQL Editor, in order:
1. `supabase/schema.sql`
2. `supabase/seed.sql`

**For an existing database**, your schema should already match the consolidated state.

### Tear down and reset

Wipe buckets in Dashboard UI first, then run DROP CASCADE for all tables and functions. See `storage-setup.sql` comments for the full list.

## Working with this codebase

- **Always verify against the Live Online Supabase Database & Logs**: When debugging database constraints, schemas, RPCs, webhooks, or Edge Functions, do not assume local files represent the live state. Use `node tools/scripts/query_db.js "YOUR QUERY"` to query the online database, and use `supabase functions logs --project-ref <PROJECT_REF> --follow` to check Edge Function logs.
- Always enable RLS on new tables.
- Use `:= (subquery)` assignment pattern in PL/pgSQL — do not use `SELECT ... INTO multi_var` (causes parser errors with composite variables in CTEs).
- `.env` contains secrets — always in `.gitignore`, never commit.
- Never duplicate Stripe/Xendit client init — import from functions/_shared/stripe.ts or xendit.ts.
- Webhook endpoints must return 200 for unhandled event types so payment providers do not retry.


## 🚀 Recent Milestones & Updates

- **Multi-Platform Localization Support**: Implemented comprehensive multi-language support (English, Spanish) across Web, iOS, and Android platforms. Android utilizes `AppCompatDelegate.setApplicationLocales` for live switching, iOS uses a custom live `NSLocale` replacement mechanism without app restarts, and Web relies on `react-i18next`.
- **Face Matching Accuracy**: Enhanced `face-match-search` Edge Function with eliminatory filters (hair/gender), increased similarity threshold to 0.30, and tweaked scoring weights.
- **Anonymous Authentication**: Fixed anonymous sign-in states across Android, iOS, and Web. Implemented strict route guards for protected web dashboard sections.
- **UI State Management**: Resolved `SearchResultScreen` infinite loading issues in both Android and iOS. Fixed iOS MainActor preview isolation compilation errors.
- **Payments**: Fixed Stripe Checkout redirection bugs on Android.
- **Real API Data Mapping**: Transitioned the photographer dashboard stat cards from hardcoded placeholder values to live data fetched from Supabase via PostgREST endpoints (calculating total revenue, counting sessions).
