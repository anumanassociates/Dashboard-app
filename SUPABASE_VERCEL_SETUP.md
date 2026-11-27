# Making Data Persistent on Vercel with Supabase (PostgreSQL)

This project automatically detects `DATABASE_URL` (or `POSTGRES_URL` / `SUPABASE_DB_URL`):
- **When `DATABASE_URL` is set (Vercel / `.env.local`):** Uses **Supabase PostgreSQL (`pg`)**, auto-creates all tables (`drawings`, `drawing_revisions`, `wbs_milestones`, `cost_items`, `change_orders`, `qaqc_ncrs`, `qaqc_inspections`, `hse_logs`, `daily_site_logs`, `audit_logs`, `lookup_values`, and all 11 `rfi_*` tables) on first API request, and auto-seeds all 140 drawings + starter operational & RFI pilot data.
- **When `DATABASE_URL` is unset (Local Dev fallback):** Uses local SQLite at `data/dashboard.db`.

---

## Step-by-Step Setup (Takes ~2 Minutes)

### 1. Copy your Supabase Connection String
1. Open your Supabase project in [Supabase Dashboard](https://supabase.com/dashboard).
2. Click the **Connect** button at the top of the project page (or **Project Settings → Database**).
3. Select **Method: Transaction pooler** (port `6543` — best for Vercel Serverless) and **Type: URI**.
4. Copy the connection string and replace `[YOUR-PASSWORD]` with your database password:
   ```
   postgresql://postgres.<PROJECT-REF>:<YOUR-PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres
   ```

### 2. Add `DATABASE_URL` to Vercel
1. Open your project in **Vercel Dashboard → Settings → Environment Variables**.
2. Add:
   - **Key:** `DATABASE_URL`
   - **Value:** your Supabase URI from Step 1
   - **Environments:** check **Production**, **Preview**, and **Development**
3. Click **Save**.

### 3. Redeploy on Vercel
1. Trigger a **Redeploy** in Vercel (or push any commit to `main`).
2. Visit `/api/dashboard` or `/` on your live Vercel URL — tables and initial data will auto-initialize in Supabase on the first request, and every subsequent submission, Excel import, PM approval, and RFI/WIR transition will persist permanently in Supabase!
