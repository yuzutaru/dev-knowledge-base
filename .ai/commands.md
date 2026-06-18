# Command Registry

## Android (apps/android)

* dev → ./gradlew installDebug
* build → ./gradlew assembleRelease
* test → ./gradlew test
* test:dashboard → ./gradlew :dashboard:test
* test:profile → ./gradlew :profile:test
* lint → ./gradlew lint

## iOS (apps/ios)

* dev → xcodebuild -scheme FindMyWave -destination 'platform=iOS Simulator,name=iPhone 15' build
* build → xcodebuild -scheme FindMyWave -configuration Release build
* test → xcodebuild test -scheme FindMyWave -destination 'platform=iOS Simulator,name=iPhone 15'
* test:dashboard → xcodebuild test -scheme FindMyWave -only-testing:FeatureDashboardTest
* test:profile → xcodebuild test -scheme FindMyWave -only-testing:FeatureProfileTests
* test:auth → xcodebuild test -scheme FindMyWave -only-testing:FeatureAuthTest

## Web (apps/web)

* dev → cd apps/web && pnpm dev
* build → cd apps/web && pnpm build
* typecheck → cd apps/web && pnpm typecheck

## Supabase (backend/supabase)

* dev → supabase start
* stop → supabase stop
* reset → supabase db reset
* push → supabase db push
* gen-types → supabase gen types typescript --local > types.ts
* migration:new → supabase migration new
* deploy-functions → supabase functions deploy <name> --project-ref <ref>

## Packages

* api-contract:generate → pnpm --filter api-contract generate
* design-system:build → pnpm --filter design-system build
* mcp-server:dev → pnpm --filter mcp-server dev

## Rules

* Only use commands listed here
* Never invent commands
* Always run commands from correct directory
* Prefer deterministic CLI commands
