## Project conventions

- This repository uses TanStack Start, Vite, and Supabase. Follow the
  environment-variable names in `.env.example`; never put privileged values
  in browser code or documentation.
- Database schema changes belong in ordered files under `supabase/migrations/`.
  The four files under `drizzle/migrations/` are historical source migrations.
  `drizzle/schema.ts` is intentionally blank; do not generate Drizzle changes
  until the schema definition is deliberately maintained.
- Admin browser screens use the browser Supabase client under admin-only RLS
  policies. Use server functions with the service-role client only for work
  that requires it, including delivery links, admin accounts, and certificates.
- Client portal code never queries the database from the browser. Portal
  actions are public server functions in `src/lib/portal.functions.ts` and
  must resolve the delivery token before accessing project data.
- There is no active payment flow. The payment tables and columns remain for
  historical compatibility; do not add payment behavior without an explicit
  product decision.
- Uploads go through `src/lib/upload-items.ts` and `uploadPrivateFile`.
- Delivery tokens are looked up by SHA-256 hash. The encrypted token copy is
  only for admin re-display; never log or return a token outside authorized
  admin server functions.
- Project files and previews use the private `project-files` bucket. Clients
  receive only short-lived signed URLs created server-side.
- Render the white logo only on dark `bg-ink` surfaces.
