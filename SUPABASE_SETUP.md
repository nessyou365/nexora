# NEXORA Supabase setup

## 1. Create a Supabase project

Create a project in the Supabase dashboard. In **Project Settings → API**, copy the project URL and the publishable key (or legacy anon key). The browser app must never use the `service_role` key.

## 2. Configure the frontend

Copy `.env.example` to `.env.local` and set:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

Restart the Vite server after changing environment variables. If either value is missing, NEXORA stays in demo mode and uses the separate local demo adapter in `src/backend/demo.js`.

## 3. Create schema and security policies

Open **SQL Editor** in Supabase and run [`supabase/schema.sql`](supabase/schema.sql). It creates the requested application tables, an auth profile trigger, campus achievement seeds, storage buckets, and row-level security policies. The messages policy relies on `conversation_members` so only members of a thread can read it.

Review the SQL and your campus privacy requirements before using real student data. The provided default makes approved campus profiles and campus content visible to signed-in users in the same project.

## 4. Configure Auth

In **Authentication → URL Configuration**, add the local and production app URLs to the Site URL / Redirect URLs. For password reset, allow `http://localhost:5173/reset-password` and the deployed `/reset-password` URL. Email/password registration and login are used by the frontend; turn off email confirmation only if that fits your own deployment policy.

## 5. Run locally

```sh
npm install
npm run dev
```

The frontend uses the Supabase publishable/anon key, which is designed for browser use when RLS is enabled. Never add a service-role key to a `VITE_` variable or client code. Database administration and privileged tasks belong in a trusted server or Supabase dashboard.

## Implemented data layer

`src/backend/repository.js` contains the Supabase CRUD, relationship, search, upload, auth, and challenge operations. `src/backend/demo.js` is the local-storage fallback used when credentials are absent. Storage uploads go into the user's own folder in the `avatars` or `post-media` bucket. Configure Google/other OAuth providers separately in Supabase if you add them later.
