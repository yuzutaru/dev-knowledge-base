# Antigravity Supabase Live Environment Rules

**Core Directive**: Whenever troubleshooting, debugging, or generating Supabase-related operations (migrations, RPCs, Edge Functions, webhooks, or front-end client connections), **always query and verify the live online Supabase instance** instead of assuming local files or mocks represent the actual state.

---

## 1. Database & Schema Verification
* **Rule**: Do not assume the local `schema.sql` matches the live remote database configuration.
* **Action**: Run active schema, column, or metadata queries on the remote database using the local utility script at [query_db.js](file:///Users/yuzutaru/Development/FindMyWave_MVP/FindMyWave-apps/tools/scripts/query_db.js):
  ```bash
  node tools/scripts/query_db.js "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'photographer_media';"
  ```

## 2. Deployed Edge Functions Verification
* **Rule**: Always verify if a function is active, deployed, and matches the remote cloud status before recommending modifications.
* **Action**: Use the Supabase CLI (optionally parsing the project reference dynamically from `.env` or the linked config) to fetch live active versions:
  ```bash
  supabase functions list --project-ref <PROJECT_REF>
  ```

## 3. Remote Log Analysis for Troubleshooting
* **Rule**: When investigating application errors, webhook failures, or upload bugs, actively pull live cloud logs to isolate issues immediately.
* **Action**: Propose and run the following CLI logging commands to stream context:
  * **Edge Function Logs**: 
    ```bash
    supabase functions logs --project-ref <PROJECT_REF> --follow
    ```
  * **Database Logs**: 
    ```bash
    supabase db logs --project-ref <PROJECT_REF> --follow
    ```
