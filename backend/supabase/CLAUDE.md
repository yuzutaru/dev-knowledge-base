# FindMyWave Backend — Development Guide

## Essential Commands

### Supabase CLI Setup
- **Login**: `supabase login`
- **Link Project**: `supabase link --project-ref your-project-id`
- **Deploy Functions**:
  ```bash
  supabase functions deploy photographer-upload-slot \
    stripe-onboard stripe-onboard-status stripe-webhook \
    xendit-onboard xendit-onboard-status xendit-webhook \
    create-payment-link purchase-downloads \
    generate-preview tag-image face-match-search \
    --project-ref your-project-id
  ```

### Database Management
- **Apply Schema**: Run these files in order in the Supabase SQL Editor:
  1. `supabase/schema.sql` — Full schema (tables, functions, triggers, RLS, storage)
  2. `supabase/seed.sql`   — Surf spot reference data
- **Tear Down**: Follow the DROP cascade steps in `GEMINI.md`.

### Scripts & Cleanup
- **Run Cleanup**: `pnpx tsx supabase/cleanup-expired-photographer-media.ts`
- **Environment Variables**:
    - `SUPABASE_URL`: Project URL
    - `SUPABASE_SERVICE_ROLE_KEY`: Service role key (use for scripts and Edge Functions)
    - `ANON_KEY`: Client-side key
    - `STRIPE_SECRET_KEY`: Stripe secret key (server-side only; use `sk_test_` in development)
    - `STRIPE_WEBHOOK_SECRET`: Stripe webhook signing secret (`whsec_...`) for `stripe-webhook`
    - `XENDIT_SECRET_KEY`: Xendit secret key (server-side only)
    - `XENDIT_CALLBACK_TOKEN`: Xendit static callback token for verifying `xendit-webhook` requests
    - `APP_URL`: App base URL used for payment redirect/return URLs
    - `GOOGLE_VISION_API_KEY`: Google Cloud Vision API key used by `face-blur-image` for face detection

## Technical Standards

### API & Authentication
- **Public Reads**: Use `anon` key.
- **Photographer Writes**: Require `email + password` auth and `is_payable_photographer()` RLS check (presence in `photographer_profiles` AND `payout_provider IS NOT NULL AND charges_enabled = true`).
- **Searcher Writes**: Anonymous sign-in; no profile row.
- **Service Writes**: Use `service_role` for cleanup, AI tagging, and payment webhook processing.
- **Photographer Data Access**: Use a session-first pattern (load sessions via `my_recent_photographer_sessions` or `my_photographer_sessions`, then load media for a session via `my_session_media`). `my_uploaded_media` is limited to 30 days as a legacy endpoint.

### Payment Providers

Photographers choose their payout provider at onboarding. The choice is stored in `photographer_profiles.payout_provider` (`'stripe'` or `'xendit'`).

- **Stripe (global)**: Express Connect. Call `stripe-onboard` (returns a hosted onboarding URL) with country inferred from phone dial prefix (e.g. `+62` ➡️ `'ID'`, `+61` ➡️ `'AU'`, `+1` ➡️ `'US'`). After redirecting to the hosted KYC page, users return via wouter routes `/photographer/onboarding/return` and `/photographer/onboarding/refresh` which map to `/account`. Upon loading `/account`, the custom hook `useProfileSettings.ts` triggers `stripeOnboardStatus` to perform a self-healing database sync. Buyers pay via Stripe Checkout; funds split atomically via destination charge (`application_fee_amount` stays on platform, `subtotal_cents` transferred to connected account). No payout step needed — `payout_status='not_required'`.
- **Xendit (Indonesia)**: Inline onboarding — call `xendit-onboard` with `{ channel_code, account_number, account_holder_name }`. `charges_enabled` is set immediately. Buyer pays via Xendit Invoice; on `invoice.paid` webhook the platform issues a Xendit Disbursement for `subtotal_cents` to the photographer's bank account. *(Note: Xendit integration is currently pending; all Xendit edge functions are guarded and return 501/skipped early).*
- **Fee Model**: 10% + $2.00 platform surcharge. `app_fee_bps()` returns 1000 (basis points), and `app_fixed_fee_cents()` returns 200. Customer pays `ceil(net * 1.10) + 200`; photographer receives exactly their listed `subtotal_cents`.
- **Buyer Auth**: Buyers stay anonymous in Supabase. Payment provider collects email. Purchases linked via `provider_payment_id` (Stripe PaymentIntent id or Xendit Invoice id).
- **One session per payment**: Bundle pricing is session-scoped, so one payment = one `photographer_session`.
- **Webhook verification**: Stripe signs with HMAC-SHA256 (`Stripe-Signature` header, verified against `STRIPE_WEBHOOK_SECRET`). Xendit uses a static callback token (`x-callback-token` header, compared to `XENDIT_CALLBACK_TOKEN`). Both handlers deduplicate via `payment_webhook_events(provider, delivery_id)`.

### Upload & Quota Patterns
- **Reservation-First**: Photographers MUST call the Edge Function slot before uploading.
- **Provider Gate**: `request_photographer_upload_slot` and `create_photographer_media` return 403 until `payout_provider IS NOT NULL AND charges_enabled = true`.
- **1 TiB Limit**: Total usage (committed media + active reservations) must stay under 1 TiB per user (effectively unlimited).
- **3-Day TTL**: All sellable content is temporary and expires 3 days after creation.
- **Rollback & Storage Deletion**: In case of a failed upload session, clients trigger a rollback that deletes the database media row, the original file from `content-originals`, and any preview files from `content-previews`. A bucket policy on `content-previews` allows authenticated photographers to delete their own objects to support this cleanup.
- **Preview Resizing, Watermarking, and Blurring Flow (photos)**:
  1. The client resizes (max edge 1280px) and watermarks (triple wave icon + "FindMyWave" brand label + photographer username) the photo on the frontend using canvas.
  2. The client uploads the processed preview directly to `content-previews/{photographer_id}/{media_id}-preview.jpg` (authorized by RLS policies).
  3. The client invokes the `generate-preview` Edge function (with `{ media_id }`).
  4. The function downloads the pre-watermarked preview, performs Google Cloud Vision `FACE_DETECTION` (using `GOOGLE_VISION_API_KEY`), pads face bboxes by 20%, blurs them using ImageMagick `regionMask`, and overwrites the blurred JPEG in `content-previews`.

- **Auto-Tagging & Face Detection (photos)**: A Database Webhook (`AFTER INSERT` on `photographer_media`) triggers the `tag-image` edge function. It uses the Google Vision API to extract Labels, Objects, and Dominant Colors for `ai_tags` (Top Color, Bottom Color, Hair, Gender, Stance, Surfboard Type) and also extracts face landmark annotations (bounding boxes, landmarks, angles) to cache in `ai_face_data` via the `set_media_face_data` RPC.
- **Face Matching & Search**: Surfers upload selfies to search for photographer media. The `face-match-search` edge function downloads the surfer's selfie, detects face landmarks via Google Vision, scales and compares them against cached candidate face geometries (ratios of inter-eye, nose, mouth positions), filters by spot and time range, applies bonus scoring from `ai_tags` filters, and completes the `search_requests` row with sorted matching results in `results_json`.
- **2-Hour Reservation**: Unconsumed upload slots are pruned after 2 hours.

### Pricing & Overrides
- **Hierarchy**: Per-photo override (`price_cents`) → session default (`photographer_sessions.single_photo_price_cents`) → bundle tiers
- **Quote**: Use `quote_purchase(session_id, media_ids[])` RPC for server-authoritative pricing — never trust client totals.
- **Update Price**: Use `update_media_price(media_id, price_cents)` RPC to override price after upload.

### Error Handling
- `401 Unauthorized`: Missing or invalid Bearer token, or invalid webhook signature (Stripe HMAC or Xendit callback token).
- `403 Forbidden`: User exists but lacks the photographer profile, or payment provider onboarding is incomplete (`charges_enabled = false`).
- `409 Conflict`: Quota exceeded (1 TiB), reservation already exists, or photographer not accepting payments.

## Style Guidelines
- **SQL**: Use `text` over `varchar`. Always enable RLS. Prefer `SECURITY DEFINER` for RPCs that require elevated privileges (like AI tagging or purchase access). Use `:= (subquery)` assignment pattern in PL/pgSQL instead of `SELECT ... INTO var` to avoid parser ambiguity with composite variables in CTEs.
- **TypeScript**: Strict typing. Use `deno.json` or `import map` for Edge Functions.
- **Edge Functions**: Import shared helpers from `functions/_shared/stripe.ts` (Stripe + common utils) or `functions/_shared/xendit.ts` (Xendit). All new functions must set `verify_jwt = false` in `supabase/config.toml` and handle auth manually. Functions that read binary assets at runtime (e.g. fonts via `Deno.readFile`) must also declare `static_files = ["./functions/<name>/assets/*"]` in `config.toml` — the CLI bundler only auto-includes statically-imported `.ts`/`.js` files. Deploying `static_files` requires Docker running locally (do not use `--use-api`).

---

## 🚀 Recent Milestones & Updates

- **Multi-Platform Localization Support**: Implemented comprehensive multi-language support (English, Spanish) across Web, iOS, and Android platforms. Android utilizes `AppCompatDelegate.setApplicationLocales` for live switching, iOS uses a custom live `NSLocale` replacement mechanism without app restarts, and Web relies on `react-i18next`.

- **Face Matching Accuracy**: Enhanced `face-match-search` Edge Function with eliminatory filters (hair/gender), increased similarity threshold to 0.30, and tweaked scoring weights.
- **Anonymous Authentication**: Fixed anonymous sign-in states across Android, iOS, and Web. Implemented strict route guards for protected web dashboard sections.
- **UI State Management**: Resolved `SearchResultScreen` infinite loading issues in both Android and iOS. Fixed iOS MainActor preview isolation compilation errors.
- **Payments**: Fixed Stripe Checkout redirection bugs on Android.
