# Source of Truth: iOS

**iOS is the source of truth for cross-platform UI. Never generate a Web screen without first reading its iOS counterpart.**

## Project Snapshot

| Item | Value |
|------|-------|
| Platform | Web (React + Vite) |
| Language | TypeScript 5.9 |
| UI | React, shadcn/ui, Tailwind CSS v4 |
| Routing | Wouter |
| Backend | Supabase (REST + Edge Functions + Storage) |
| API Codegen | Orval (from OpenAPI spec in `lib/api-spec/`) |
| Deployment | Vercel (`vercel.json` configured) |
| Package Manager | pnpm (workspace monorepo within `apps/web/`) |

## Workspace Structure

```
apps/web/
├── artifacts/
│   ├── findmywave/           # Main React + Vite frontend app
│   │   ├── src/
│   │   │   ├── App.tsx       # Main app with Wouter routes
│   │   │   ├── pages/        # Page components
│   │   │   ├── components/   # Shared components (LocationSelector, Navbar, theme, ui/)
│   │   │   └── hooks/        # Custom hooks
│   │   ├── package.json
│   │   └── vite.config.ts
│   └── mockup-sandbox/       # Design mockup sandbox (Vite + shadcn/ui)
├── lib/
│   ├── api-spec/             # OpenAPI spec + Orval config
│   │   ├── openapi.yaml
│   │   └── orval.config.ts
│   └── api-client-react/     # Generated React Query hooks from OpenAPI
├── scripts/                  # Utility scripts (uploads, etc.)
├── pnpm-workspace.yaml       # Sub-workspace config
├── tsconfig.base.json
└── vercel.json               # Vercel deployment config
```

## Clean Architecture for Web

When adding new features, **always follow Clean Architecture principles** to maintain separation of concerns:

1. **Presentation Layer (`src/pages`, `src/components`)**: 
   - Responsible strictly for UI rendering and capturing user input.
   - Avoid embedding business logic or direct data fetching in components.
2. **Domain/Business Logic Layer (`src/domain/` or custom hooks)**:
   - Contains core business rules, models, and use cases.
   - Should be independent of external services or specific UI implementations.
3. **Data/Infrastructure Layer (`src/services`, `lib/api-client-react/`)**:
   - Handles external communication, API calls, and data mapping.
   - Use the generated Orval hooks or Supabase client, keeping them abstracted from the presentation layer.

### Established Clean Architecture Reference Patterns

To see how to implement this cleanly, refer to these 1:1 mapped standard flows in the codebase:
- **Surfer Search Flow**:
  - UI Page: `src/pages/home.tsx` (consumes `useSearch` hook)
  - Custom Hook (Presenter): `src/hooks/use-search.ts`
  - Use Case: `src/domain/usecases/execute-search.ts`
  - Repository: `src/data/search-repository.ts`
- **Photographer Upload Session Flow**:
  - UI Page: `src/pages/photographer/upload-session.tsx` (consumes `useUploadSession` hook)
  - Custom Hook (Presenter): `src/hooks/use-upload-session.ts`
  - Use Cases: `src/domain/usecases/create-photographer-session.usecase.ts` & `src/domain/usecases/upload-photographer-media.usecase.ts`
  - Repository: `src/data/photographer-media-repository.ts`

## Generation Workflow

When asked to generate or update a UI screen, follow these steps:

1. Locate the corresponding iOS screen file in `apps/ios/Modules/Feature*/Sources/Feature*/Presentation/Screen/` (e.g., `UploadSessionScreen.swift`, `ProfileScreen.swift`).
2. Read the iOS file fully, noting sections, sub-components, state flow, modal/dialog behavior, and exact copy.
3. Map iOS sub-components to their Web React equivalents (see table below).
4. Match section order, labels, and interaction states exactly 1:1.
5. Use platform-native styling (Tailwind/shadcn), but **structure, copy, and flow must match iOS**.

## Sub-component Mapping

### Dashboard Components
| iOS (SwiftUI) | Web (React) |
|---|---|
| `LocationCard` | `<LocationCard />` / `<LocationSelector />` in components/ |
| `DateAndTimeSelectionCard` | `<DateAndTimeSelectionCard />` |
| `MediaUploadCard` | `<MediaUploadCard />` |
| `PricingCard` | `<PricingCard />` |
| `SessionMediaCell` | Session row component in session pages |
| Modal alert (success/error) | shadcn `<Dialog />` / `<AlertDialog />` |
| Search results gallery | `<SearchResults />` / `/search/:searchId` page |

### Profile Components
| iOS (SwiftUI) | Web (React) |
|---|---|
| `ProfileCard` | `<ProfileCard />` |
| `KycCard` | `<KycCard />` |
| `PaymentStatusCard` | `<PaymentStatusCard />` |
| `AccountSettingCard` | `<AccountSettingCard />` |
| `PreferencesCard` | `<PreferencesCard />` |
| `CustomAlertOverlay` | `<SessionExpiredDialog />` |

## Platform-Native Elements

While structure and content must mirror iOS, preserve native Web idioms for:
* Navigation (`wouter` routing vs. iOS NavigationStack)
* Browser-standard gesture and scroll behavior
* Component library choices (shadcn/ui + Tailwind)
* State management (React hooks + React Query vs. iOS @Observable)
* Theme toggle (dark/light mode via `<ThemeProvider />`)

## Key Web-Specific Patterns

**Face Match Flow (Surfers)**
When a surfer hits "Find My Wave" on the home page:
1. The surfer's selfie is uploaded to the `search-media` bucket.
2. A new row in `search_requests` is inserted.
3. The custom `face-match-search` edge function is invoked asynchronously with the `search_id`.
4. The page redirects to `/search/:searchId` which polls the status of the search request and displays matching photographer photos once completed.

### Stripe Onboarding Redirect Routes
The web app handles Stripe Connect onboarding return/refresh via Wouter routes:
- `/photographer/onboarding/return` → redirects to `/account?return=true`
- `/photographer/onboarding/refresh` → redirects to `/account?refresh=true`

Upon mounting the profile page, a self-healing hook auto-calls `stripeOnboardStatus` to sync DB flags.

### Country Prefix Mapping
The frontend auto-infers Stripe country code from phone number prefix (e.g., `+62` → `ID`, `+61` → `AU`, `+1` → `US`).

## Commands

```bash
# Start dev server
cd apps/web && pnpm dev

# Build for production
cd apps/web && pnpm build

# Type checking
cd apps/web && pnpm typecheck
```

---

## 🚀 Recent Milestones & Updates

- **Multi-Platform Localization Support**: Implemented comprehensive multi-language support (English, Spanish) across Web, iOS, and Android platforms. Android utilizes `AppCompatDelegate.setApplicationLocales` for live switching, iOS uses a custom live `NSLocale` replacement mechanism without app restarts, and Web relies on `react-i18next`.

- **Face Matching Accuracy**: Enhanced `face-match-search` Edge Function with eliminatory filters (hair/gender), increased similarity threshold to 0.30, and tweaked scoring weights.
- **Anonymous Authentication**: Fixed anonymous sign-in states across Android, iOS, and Web. Implemented strict route guards for protected web dashboard sections.
- **UI State Management**: Resolved `SearchResultScreen` infinite loading issues in both Android and iOS. Fixed iOS MainActor preview isolation compilation errors.
- **Payments**: Fixed Stripe Checkout redirection bugs on Android.
