# FindMyWave iOS - Project Context

**iOS screens are the source of truth for cross-platform UI. Treat changes here as design changes that Android and Web should follow.**

## Architecture

### Multi-Module Structure
- **Core**: Shared utilities, themes, localization, colors, fonts, shared widgets (`CustomAlertOverlay`, `IconTile`, `SettingsRow`, `StatusPill`), network infrastructure (`AuthenticatedURLSession`, `SessionRefresher`, `RetryPolicy`)
- **FeatureAuth**: Authentication module (Login, Register, CountryPicker, session management, deep link handling)
- **FeatureDashboard**: Feature module with Clean Architecture (Data/Domain/Presentation) — surf spots, upload sessions, photographer media, search
- **FeatureProfile**: Photographer profile & settings module (profile display, Stripe/Xendit onboarding, KYC, payment status)
- **App**: FindMyWaveApp at root level — owns NavigationStack and all ViewModels

### Navigation Pattern
- **NavigationStack** lives at `FindMyWaveApp` level (top of hierarchy)
- Navigation state is lifted to the highest parent that owns NavigationStack
- Use callbacks `() -> Void` to bubble up navigation requests from child components
- Use `AppRoute` enum for type-safe routing with `.navigationDestination(for:)`
- Deep link support via `.onOpenURL` for `findmywave://` scheme (auth callbacks)

```swift
enum AppRoute: Hashable {
    case login            // → LoginScreen
    case register         // → RegisterScreen
    case myMedia          // → MyUploadedMediaScreen
    case sessionDetail    // → SessionDetailScreen
    case uploadSession    // → UploadSessionScreen
    case profileSettings  // → ProfileScreen (FeatureProfile)
}
```

### Data Layer (Clean Architecture)
```
Data/
├── Local/
│   ├── SurfSpotDataSource.swift       # Protocol + stub implementation
│   └── CountryDataSource.swift        # Protocol + stub implementation
├── Model/
│   ├── SurfSpotDTO.swift              # Codable DTO (snake_case)
│   ├── CountryDTO.swift               # Codable DTO (snake_case)
│   └── WatermarkResponse.swift        # Edge function response DTO
├── Remote/
│   ├── SurfSpotRemoteDataSource.swift # URLSession API implementation
│   ├── CountryRemoteDataSource.swift  # RPC API implementation
│   ├── PhotographerMediaApi.swift     # Protocol for media operations
│   └── PhotographerMediaRepoImpl.swift # Concrete API implementation
├── Repository/
│   ├── SurfSpotRepositoryImpl.swift    # Implements SurfSpotRepository
│   ├── CountryRepositoryImpl.swift     # Implements CountryRepository
│   └── PhotographerMediaRepo.swift     # Orchestrates upload flows
└── Util/
    ├── ImageProcessor.swift            # Watermark with icon + text tiles
    └── Retry.swift                     # Retry policy for transient failures

Domain/
├── Model/
│   ├── SurfSpot.swift                 # Domain model (UUID, name, region, flag, country)
│   ├── Country.swift                  # Domain model
│   ├── PhotographerMedia.swift        # Domain model
│   └── UploadMediaItem.swift          # Upload item model
├── Repository protocols              # SurfSpotRepository, CountryRepository
└── Usecase/                           # 8+ use cases (Get, Create, Delete, Upload, UpdatePricing)

Presentation/
├── Screen/      # MenuScreen, DashboardScreen, FindContentScreen, ChooseLocationScreen,
│                # MyUploadedMediaScreen, SessionDetailScreen, UploadSessionScreen, CustomPriceSheet, SearchResultsScreen
├── Widget/      # 20+ reusable components (LocationCard, DateAndTimeSelectionCard, MediaUploadCard,
│                # PricingCard, AIAssistanceCard, RecentSessionsCard, etc.)
├── ViewModel/   # MenuViewModel, DashboardViewModel, UploadSessionViewModel (@Observable)
├── Model/       # ActiveSheet, ColourField, GenderType, HairType, StanceType, etc.
└── State/       # MenuState, ChooseLocationState, UploadSessionState, MyUploadedMediaState, etc.
```

### Clean Architecture Feature Generation Guidelines
When generating a new feature (e.g. within `FeatureDashboard` or a new module), always follow the established layers in order:

1. **Domain Model (`Domain/Model/`)**:
   - Define a pure, lightweight Swift struct representing the business entity.
   - Example: `SurfSpot.swift` (should conform to `Sendable` and/or `Identifiable`).

2. **Data Model / DTO (`Data/Model/`)**:
   - Define the database serialization structure (`Codable`/`Encodable`/`Decodable`) matching database tables or Edge Function contracts.
   - Use snake_case mapping with `CodingKeys` for Supabase parity.
   - Example: `CreateSearchRequestBody.swift`.

3. **API Boundary (`Data/Remote/`)**:
   - Declare a protocol `FeatureApi` conforming to `Sendable`.
   - Implement `FeatureApiImpl` utilizing `AuthenticatedURLSession.shared`, handling all raw HTTP requests, serialization, and header configuration.

4. **Repository (`Data/Repository/`)**:
   - Declare the protocol `FeatureRepository: Sendable` and implementation class `FeatureRepoImpl` (or wire them directly matching existing patterns like `SearchRequestRepository`).
   - Coordinate the API layer, storage uploads, edge function invocations, and any local caches.
   - Never expose raw URLRequest/URLSession logic outside of the `Data/Remote` implementation.

5. **Use Case (`Domain/Usecase/`)**:
   - Create focused classes like `DoSomethingUseCase` wrapping the repository.
   - Maintain a single `execute` method, handling any high-level business formatting (e.g., date parsing or `convertToDbTime`).

6. **Presentation (`Presentation/`)**:
   - **State**: Build state models to capture UI status (`SomeState`).
   - **ViewModel**: Create manual DI constructors (`public init(...)`), inject Use Cases, and use `@Observable` to drive state.
   - **Screen / Widget**: Implement stateless child Views with binding/callbacks, bubble up actions, and separate screen routing.

### FeatureProfile Module (Clean Architecture)
```
FeatureProfile/
├── Data/
│   ├── Model/          — PhotographerProfileDTO, ProfileResponseDTO, StripeOnboardDTOs
│   ├── Remote/         — ProfileApi, OnboardingApi (Stripe/Xendit), OnboardingApiImpl, ProfileRepoImpl
│   └── Repository/     — ProfileRepository
├── Domain/
│   └── UseCase/        — GetProfileUseCase, OnboardingUseCases
├── Presentation/
│   ├── Screen/         — ProfileScreen
│   ├── Widget/         — ProfileCard, KycCard, PaymentStatusCard, AccountSettingCard, PreferencesCard
│   ├── ViewModel/      — ProfileViewModel
│   └── State/          — ProfileUiState
```

### Data Flow
1. **ViewModel** calls `GetSurfSpotsUseCase.execute()`
2. **UseCase** calls `SurfSpotRepository.fetchSurfSpots()`
3. **Repository** delegates to `SurfSpotDataSource.getSurfSpots()` (URLSession)
4. **RemoteDataSource** makes REST call to Supabase, decodes `[SurfSpotDTO]` → `[SurfSpot]`
5. Domain model flows back through layers to Presentation

### State Management
- Use `@State` for local screen state (selected tab, filters)
- Use `@Binding` for passing state down to children
- Use callbacks `@escaping () -> Void` for bubbling events up
- Never manage navigation state in child components

## Patterns & Conventions

### Callbacks Pattern
```swift
// Parent owns state and navigation
@State private var showChooseLocation = false

// Pass callback to child
ChildComponent(onAction: { showChooseLocation = true })

// Child just calls the callback
Button(action: onAction) { }
```

### Localization
- All strings use `L10n.constantName` from Core module
- Defined in `Core/Sources/Core/Localization.swift`
- Add new strings there first, then use in UI

### Theming
- All colors from `FindMyWaveTheme.Colors.*`
- Support light/dark mode via theme system
- Use semantic color names (onSurface, onSurfaceVariant, etc.)

### Supabase Configuration
Credentials are stored in `Modules/Core/Sources/Core/Data/Remote/SupabaseConfig.swift` (gitignored for security).

**Setup for new developers:**
1. Copy `Modules/Core/Sources/Core/Data/Remote/SupabaseConfig.swift.example` to `SupabaseConfig.swift`
2. Fill in real credentials:
   ```swift
   static let baseURL = "https://project-id.supabase.co"
   static let anonPublic = "YOUR_ANON_KEY"
   ```
3. File is auto-ignored by git, credentials never committed

## Recent Work

- **Multi-Platform Localization Support**: Implemented comprehensive multi-language support (English, Spanish) across Web, iOS, and Android platforms. Android utilizes `AppCompatDelegate.setApplicationLocales` for live switching, iOS uses a custom live `NSLocale` replacement mechanism without app restarts, and Web relies on `react-i18next`.

- **Face Matching Accuracy**: Enhanced `face-match-search` Edge Function with eliminatory filters (hair/gender), increased similarity threshold to 0.30, and tweaked scoring weights.
- **Anonymous Authentication**: Fixed anonymous sign-in states across Android, iOS, and Web. Implemented strict route guards for protected web dashboard sections.
- **UI State Management**: Resolved `SearchResultScreen` infinite loading issues in both Android and iOS. Fixed iOS MainActor preview isolation compilation errors.
- **Payments**: Fixed Stripe Checkout redirection bugs on Android.

### Session May 30
#### Upload Rollback Mechanism & Face Blur Fix (completed)
1. ✅ Implemented a robust client-side **Upload Rollback Mechanism** in iOS (`PhotographerMediaRepo.swift`), Android (`UploadSessionRepositoryImpl.kt`), and Web (`photographer-media.ts`). If any step in the upload flow fails (e.g., reservation slot, original upload, preview uploads, database media row creation, or face-blur processing), the client initiates a rollback to delete any successfully uploaded original content and preview images from Supabase storage and delete the database row if it was created, ensuring system and storage consistency.
2. ✅ Fixed a bug in Deno Edge Function `face-blur-image/index.ts` where `patch.repage` was incorrectly invoked. Replaced with `patch.resetPage` and updated `main.composite` signature with `Point` object from `@imagemagick/magick-wasm`.
3. ✅ Added storage delete policy (`content-previews: photographer delete own`) to Supabase `schema.sql` to authorize authenticated photographers to delete their own previews from the `content-previews` bucket in case of a rollback.
4. ✅ Integrated `p_resize_preview_path` parameter throughout Android, iOS, and Web client media record creation requests, ensuring the resized preview is accurately mapped and registered.

### Session May 28
#### Face Match Flow & AI Search (completed)
1. ✅ Updated `FindContentScreen.swift` and `FindContentSection.swift` to support the surfer's "Find My Wave" search trigger.
2. ✅ Implemented `MenuViewModel.findMyWave()` to handle selfie image upload to the `search-media` bucket, insert the `search_requests` row, and asynchronously trigger the `face-match-search` Edge Function.
3. ✅ Added `SearchResultsScreen.swift` to lazy-load and poll search request status, rendering matched photographer photos with confidence indicators, selected states, and price calculations in a custom grid.

### Session May 22
#### Documentation Update (completed)
- Aligned all README, agents.md, GEMINI.md, CLAUDE.md files with current codebase state
- Added FeatureProfile module documentation across all doc files
- Updated AppRoute enum to show all 6 routes
- Updated test targets to include all 5 test plans

### Session May 13
#### Session Expired & Token Refresh (completed)
1. ✅ Updated `DashboardViewModel.loadMyUploadedSessions` to catch 401/JWT errors
2. ✅ Implemented automatic token refresh via `SessionRefresherRegistry` before retrying the request
3. ✅ Added `.sessionExpired` state to `MyUploadedMediaStatus` for explicit expiration tracking
4. ✅ Added localized strings for "Session Expired" alert title and message in both Core and main app
5. ✅ Created `CustomAlertOverlay` in Core module to match app design (blurred background, white card)
6. ✅ Enhanced `DashboardScreen` and `MyUploadedMediaScreen` with the custom red alert dialog for `.sessionExpired`
7. ✅ Wired "OK" button in the alert to the global `onLogoutClick` callback to log the user out and return to the main tab

#### Architecture & Patterns
- **Retry Logic**: Uses a simple `isRetry` flag to prevent infinite loops if refresh fails or the account is truly unauthorized.
- **Custom UI Overlays**: Introduced `CustomAlertOverlay` for branded, high-impact alerts that differ from system dialogs.
- **State-Driven UI**: The UI reacts to the `.sessionExpired` enum case by showing a non-dismissible (until OK is pressed) blurred overlay.
- **Callback Delegation**: Navigation and logout actions are bubbled up to the app root (`FindMyWaveApp`) via standard closure patterns.

#### Files Modified
- `Modules/Core/Sources/Core/Presentation/Widget/CustomAlertOverlay.swift` (New)
- `Modules/FeatureDashboard/Sources/FeatureDashboard/Presentation/ViewModel/DashboardViewModel.swift`
- `Modules/FeatureDashboard/Sources/FeatureDashboard/Presentation/State/MyUploadedMediaState.swift`
- `Modules/FeatureDashboard/Sources/FeatureDashboard/Presentation/Screen/DashboardScreen.swift`
- `Modules/FeatureDashboard/Sources/FeatureDashboard/Presentation/Screen/MyUploadedMediaScreen.swift`
- `Modules/FeatureDashboard/Sources/FeatureDashboard/Presentation/Screen/MenuScreen.swift`
- `Modules/Core/Sources/Core/Localization.swift`
- `Modules/Core/Sources/Core/Resources/en.lproj/Localizable.strings`
- `FindMyWave/en.lproj/Localizable.strings`
- `FindMyWave/FindMyWaveApp.swift`

### Session Apr 30
#### Watermark Icon Enhancement (completed)
1. ✅ Created `CoreImages.swift` in Core module — exposes `CoreImages.appIconWaves: UIImage?` from Core's bundle
2. ✅ Updated `ImageProcessor.processWatermark(data:iconImage:)` — new optional `iconImage` parameter (default `nil`, backward compatible)
3. ✅ Each watermark tile now renders `[AppIconWaves] FindMyWave` — icon sized to text height, 4pt gap, 30% opacity
4. ✅ Updated xSpacing to account for combined tile width (icon + gap + text)
5. ✅ Updated call site in `PhotographerMediaRepo.uploadSession` to pass `CoreImages.appIconWaves`

#### Watermark API Response Alignment (completed)
1. ✅ Created `WatermarkResponse` Codable struct (`Data/Model/WatermarkResponse.swift`) with `preview_path`, `public_url`, `bytes`
2. ✅ Updated `PhotographerMediaApi` protocol: `sendWatermarkedImg` returns `WatermarkResponse` (was `Void`)
3. ✅ Updated `PhotographerMediaRepoImpl.sendWatermarkedImg` to decode and return `WatermarkResponse`; throws `AppError.decodingFailed` on bad JSON
4. ✅ Updated `MockPhotographerMediaApi` with `watermarkResult` stub property and matching return type
5. ✅ `PhotographerMediaRepo.uploadSession` explicitly discards with `_ =` — response available to use when needed

### Session Apr 27
#### Inventory Card Photo Management (completed)
- Created `DeletePhotographerMediaItemUseCase`, `InventoryUploadStatus` enum
- Enhanced `SessionMediaCell` with delete overlay, `inventoryCard()` with PhotosPicker
- Photo loading, video detection (UTType), JPEG compression at 0.9

### Session Apr 17
#### Auth Navigation (completed)
- `AppRoute` enum, `NavigationStack` lifted to app root, `AuthViewModel.makeDefault()` factory

### Session Apr 15–16
#### Navigation Refactor + Supabase API Integration + Upload Selfie Preview Fix

## Next Steps (Suggestions)
- Add error handling UI for failed network calls (show toast/alert in ViewModel)
- Implement pagination/filtering for large spot lists
- Add pull-to-refresh on FindContentScreen
- Cache surf spots locally (reduce API calls)
- Complete Xendit onboarding flow in FeatureProfile

## Build & Test
```bash
# Build the app
Cmd+B (in Xcode)

# Preview any screen
Cmd+Alt+P (in Xcode Canvas)

# Run all tests (from Xcode)
Cmd+U

# Run all tests (terminal)
xcodebuild test

# Run specific test target
xcodebuild test -scheme FindMyWave -only-testing:FeatureDashboardTest

# Run specific test class
xcodebuild test -scheme FindMyWave -only-testing:FeatureProfileTests
```
