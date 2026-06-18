# Source of Truth: iOS

**iOS is the source of truth for cross-platform UI. Never generate an Android screen without first reading its iOS counterpart.**

## Project Snapshot

| Item | Value |
|------|-------|
| Platform | Android (min SDK 24) |
| Language | Kotlin |
| UI | Jetpack Compose + Material 3 |
| Backend | Supabase (REST + Edge Functions + Storage) |
| Architecture | Clean Architecture — Data / Domain / Presentation |
| DI | Hilt |
| Modules | `:app`, `:auth`, `:core`, `:dashboard`, `:profile` |
| Tests | JUnit + mock-based (dashboard, profile) |

## Generation Workflow

When asked to generate or update a UI screen, follow these steps:

1. Locate the corresponding iOS screen file in `apps/ios/Modules/Feature*/Sources/Feature*/Presentation/Screen/` (e.g., `UploadSessionScreen.swift`, `ProfileScreen.swift`).
2. Read the iOS file fully, noting sections, sub-components, state flow, modal/dialog behavior, and exact copy.
3. Map iOS sub-components to their Android Compose equivalents (see table below).
4. Match section order, labels, and interaction states exactly 1:1.
5. Use platform-native styling (Material 3), but **structure, copy, and flow must match iOS**.

## Sub-component Mapping

### Dashboard Components
| iOS (SwiftUI) | Android (Compose) |
|---|---|
| `LocationCard` | `LocationCard` composable in `dashboard/.../widget/` |
| `DateAndTimeSelectionCard` | `DateAndTimeSelectionCard` |
| `MediaUploadCard` | `MediaUploadCard` |
| `PricingCard` | `PricingCard` |
| `AIAssistanceCard` | `AiAssistanceCard` |
| `RecentSessionsCard` | `RecentSessionsSection` |
| `RecentRevenueCard` | `RecentRevenueSection` |
| `SessionMediaCell` | `SessionRow` |
| `TopNavigationBar` | `TopNavigationBar` |
| `BottomNavigationBar` | `BottomNavigatonBar` |
| `WavyHeader` | `WavyHeader` |
| `StatCard` | `StatCard` |
| `StatusPill` | `StatusPill` |
| `IconTile` | `IconTile` |
| Modal alert (success/error) | `AlertDialog` / `UploadStatusDialog` |
| `SearchResultsScreen` | `SearchResultsScreen` composable in `dashboard/.../screen/` |

### Profile Components
| iOS (SwiftUI) | Android (Compose) |
|---|---|
| `ProfileCard` | `ProfileCard` in `profile/.../widget/` |
| `KycCard` | `KycCard` |
| `PaymentStatusCard` | `PaymentStatusCard` |
| `AccountSettingCard` | `AccountSettingCard` |
| `PreferencesCard` | `PreferencesCard` |
| `CustomAlertOverlay` | `ProfileErrorDialog` |

## Platform-Native Elements

While structure and content must mirror iOS, preserve native Android idioms for:
* Navigation (Compose Navigation + NavHost vs. iOS NavigationStack)
* Gesture and scroll behavior
* Material 3 component choices for standard elements (buttons, text fields, etc.)
* Hilt dependency injection (vs. iOS manual DI / factory methods)
* StateFlow + Coroutines (vs. iOS @Observable + async/await)

## Module Layout

```
:app      → MainActivity, NavHost, Hilt Application
:auth     → Login, Register, session management
:core     → Theme, shared widgets, base classes
:dashboard → Surf spots, upload, sessions, media management
:profile  → Photographer settings, Stripe/Xendit onboarding, KYC
```

---

## 🚀 Recent Milestones & Updates

- **Multi-Platform Localization Support**: Implemented comprehensive multi-language support (English, Spanish) across Web, iOS, and Android platforms. Android utilizes `AppCompatDelegate.setApplicationLocales` for live switching, iOS uses a custom live `NSLocale` replacement mechanism without app restarts, and Web relies on `react-i18next`.

- **Face Matching Accuracy**: Enhanced `face-match-search` Edge Function with eliminatory filters (hair/gender), increased similarity threshold to 0.30, and tweaked scoring weights.
- **Anonymous Authentication**: Fixed anonymous sign-in states across Android, iOS, and Web. Implemented strict route guards for protected web dashboard sections.
- **UI State Management**: Resolved `SearchResultScreen` infinite loading issues in both Android and iOS. Fixed iOS MainActor preview isolation compilation errors.
- **Payments**: Fixed Stripe Checkout redirection bugs on Android.
