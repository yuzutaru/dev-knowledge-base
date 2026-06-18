# AI Rules

## General Behavior

* Do not guess
* Do not hallucinate APIs or fields
* Always follow architecture.md
* Always use commands from commands.md
* iOS screens are the source of truth for cross-platform UI

## Backend Changes

* Any schema change MUST:

  1. Create incremental SQL file (prefer over full schema reset)
  2. Run in Supabase SQL Editor or via supabase db push
  3. Regenerate types if needed
  4. Update GEMINI.md, CLAUDE.md, AGENTS.md if the change affects public APIs

## Mobile Changes

* Do not create new API models unless defined in api-contract or matching Supabase schema
* Ensure Android and iOS stay consistent (iOS leads, Android follows)
* Never generate an Android/Web screen without first reading its iOS counterpart

## Web Changes

* Follow iOS screen structure, copy, and flow 1:1
* Use shadcn/ui components and Tailwind CSS
* State management via React hooks and React Query

## Safety Rules

* Do not delete data without explicit instruction
* Do not reset database unless asked
* Never commit secrets (SupabaseConfig.swift, .env files)

## Workflow Rules

When asked to implement a feature:

1. Update schema (if needed) — create incremental SQL file
2. Generate types
3. Update API contract (if needed)
4. Update iOS first (source of truth for UI)
5. Update Android (mirror iOS structure)
6. Update Web (mirror iOS structure)

## Code Quality

* Prefer existing patterns over new ones
* Keep changes minimal and consistent
* Avoid unnecessary refactors
* Use Clean Architecture layers (Data/Domain/Presentation) in mobile apps

When API changes:
1. Update schema.yaml in api-contract (if applicable)
2. Run api-contract generate
3. Update iOS models/usage
4. Update Android models/usage
5. Update Web hooks/types