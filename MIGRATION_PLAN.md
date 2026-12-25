# Rexolve Drop migration and deployment plan

## Scope and current state

This document tracks the fresh-backend setup for independent Supabase project
`krlfaalhziivqgmuvzxv`. Its identity was verified in the dashboard and the
read-only inventory found no public application relations, Auth users or
identities, Storage buckets, or Storage objects. The schema migration was
reviewed, applied, and independently verified on 2026-12-24. The Lovable Cloud
backend remains untouched. No source records or Storage objects were imported,
no initial administrator or environment secrets were configured, and nothing
was deployed.

The PostgreSQL custom-format archive (`PGDMP`) was listed using PostgreSQL
client tools. Its verbose TOC has 741 entries, including application objects,
Supabase Auth/Storage/platform objects, and a `vault.secrets` data entry.
No archive rows or secret values were extracted, and no restore was attempted.
The archive is not a safe whole-database restore source. The local backup
manifest records checksums for the archive, its ZIP, and one verified
`project-files` object; this does not prove that the one object is the complete
source bucket inventory.

On 2026-12-25, the two reviewed follow-up migrations were applied in order to
this same verified project through the authenticated Supabase SQL Editor. The
profile grant change and the transactional delivery-link rotation RPC were
independently checked afterward. They did not update or delete application
rows, change the bucket, or replace its existing Storage policy. The target
has one default `admin_settings` row; all other application tables are empty,
there are no Auth users or identities, and the private bucket has no objects.
The project has no `supabase_migrations.schema_migrations` ledger for these
manually executed scripts; do not run the original baseline with the CLI
without first reconciling migration history.

No database connection string or service-role key was used locally. The target
inventory was performed read-only through the authenticated Supabase dashboard;
no source database data was restored.

## Ordered schema bootstrap

Applied to the verified independent project:
[`supabase/migrations/20261219090000_rexolve_drop_schema.sql`](./supabase/migrations/20261219090000_rexolve_drop_schema.sql)
after read-only preflight and review. It contains the application schema
represented by the local Drizzle history, plus required extension and
private-bucket setup. It is not a data restore.

Included application-created objects:

- Enums: `app_role`, `project_status`, `payment_status`,
  `payment_tx_status`, `file_category`, and `token_status`.
- Tables: `user_roles`, `profiles`, `admin_settings`, `projects`,
  `project_activity`, `project_files`, `project_previews`, `delivery_tokens`,
  `payments`, `download_logs`, and `delivery_certificates`.
- Sequence: `project_reference_seq`.
- Functions: `has_role`, `projects_before_write`, `projects_after_write`,
  and `confirm_payment`.
- Triggers: `projects_before_write` and `projects_after_write`.
- Application RLS policies and grants from the source migrations, plus the
  admin-only policy on `storage.objects` for `project-files`.
- Indexes, checks, foreign keys, generated columns, defaults, and deprecation
  comments declared by the source migrations.
- The private `project-files` bucket row (`public = false`).

Independent verification confirmed eleven application tables, 111 columns,
40 constraints, 34 indexes, RLS enabled on all eleven tables, fourteen public
policies, four public functions, two public project triggers, and the private
bucket with zero objects. All eleven pre-existing Supabase Storage triggers
remained present.

The clean schema deliberately omits the old public one-time administrator
bootstrap/reset route and its fixed administrator identity. First-admin
provisioning is an owner-controlled dashboard operation, not a public HTTP
endpoint. The migration also checks for conflicting app objects and a
non-private or mismatched `project-files` bucket before creating anything.
This guard does not replace a complete live target inventory.

Supabase-managed prerequisites were not recreated: `auth` and `storage`
schemas/tables, Auth and Storage roles, `auth.uid()`, Supabase platform
policies/triggers, Realtime objects, and platform extensions such as
`pg_stat_statements`, `plpgsql`, and `supabase_vault`. The script requests
`pgcrypto` and `uuid-ossp`; both were already installed in the target.

The local source history has four migrations in order:
`0000_rexolve_drop_core.sql`, `0001_project_files_storage_access.sql`,
`0002_owner_password_reset_flag.sql`, and `0003_remove_payment_gate.sql`.
The bootstrap includes the application schema needed by the current code,
including deprecated payment structures for history compatibility, but does
not include the obsolete one-time bootstrap/reset flags. `payment_required`
defaults to `false`, matching migration `0003`. `0000` seeds the singleton
`admin_settings` row; if settings are selectively transferred, reconcile this
seed with the source row rather than importing a duplicate.

The target inventory included Supabase-managed Storage functions and triggers
and platform extensions outside the application schema. The separate legacy
archive was not restored.

## Follow-up security migrations

Applied to project `krlfaalhziivqgmuvzxv` on 2026-12-25, in order:

- [`20261225090000_restrict_profile_password_updates.sql`](./supabase/migrations/20261225090000_restrict_profile_password_updates.sql):
  revoked table-wide profile `UPDATE` from `authenticated` and granted only
  column-level `UPDATE(full_name)`. Read-only verification returned no
  authenticated table-wide or `must_change_password` update privilege, while
  `full_name` and service-role updates remained allowed.
- [`20261225090100_rotate_delivery_links_atomically.sql`](./supabase/migrations/20261225090100_rotate_delivery_links_atomically.sql):
  installed the `SECURITY DEFINER` `rotate_delivery_link` function with
  `search_path` fixed to `public, pg_temp`. Verification confirmed execution is
  denied to `anon` and `authenticated` and allowed to `service_role`.

The original private bucket and its single admin-only `storage.objects` policy
remain unchanged. The application schema still contains the deprecated
payment-history table and payment-related project fields; no application UI,
payment API, checkout, or payment gate depends on them.

## Data, users, and migration risks

1. Make a separate, verified copy of the backup and retain its checksum
   manifest. Inspect the archive table-of-contents and dump metadata first.
2. Rehearse the full process on a disposable Supabase project or isolated
   database before touching the intended target. Do not use a blanket restore
   until Supabase-managed schemas and objects have been excluded.
3. Decide separately whether to transfer any source Auth users. The prior
   source audit found two Auth users and one administrator role; the fresh
   target inventory found zero users and zero identities. Do not restore
   managed `auth` tables directly. If users
   are transferred, use a supported Supabase process and preserve user UUIDs,
   identities, and hashes where supported; otherwise stop and ask the owner
   to approve account recovery. The fresh target still needs its first
   administrator created through an owner-authorized Supabase Auth process,
   then assigned matching `user_roles` and `profiles` rows.
   Supabase's documented [user management guide](https://supabase.com/docs/guides/auth/managing-user-data)
   describes exporting user data, while the
   [backup restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/dashboard-restore)
   says Auth settings and API keys are not copied. Neither page confirms that
   this source archive can safely import managed Auth rows into the target.
4. Transfer only owner-approved, useful records after a source export and
   target preflight. Candidate priorities: administrator identities/profiles
   (only through supported Auth migration), active project records and their
   files/previews, current settings, and certificates. Preserve IDs and
   relationships where practical. Payments are deprecated in the current
   product and should be transferred only if the owner needs the historical
   accounting record. Activity/download logs are optional audit history, not
   prerequisites for operating the fresh app. No records have been imported.
5. Account for trigger side effects during data loading. `projects_after_write`
   creates activity rows, and `projects_before_write` assigns references and
   updates timestamps and unlock timestamps. A plain data-only
   import can therefore create duplicate activity or change imported values.
   Confirm a supported trigger-aware import method in the rehearsal before
   choosing the final data-transfer command.
6. Preserve `delivery_tokens.token_hash` and `token_ciphertext` byte-for-byte.
   Hash validation works independently of the encryption key, but decrypting
   existing ciphertext requires the exact key that encrypted it. The
   application SHA-256 hashes the raw environment string into the AES-256-GCM
   key; stored ciphertext is base64 of the 12-byte IV, 16-byte authentication
   tag, and encrypted token. Lovable shows the secret name but its value is
   write-only in the available interface, so the value and continuity with
   existing ciphertext cannot be verified here. Configure the matching key
   securely; if the key was replaced after ciphertext was created, the old
   ciphertext will not decrypt with the replacement. Existing token hashes
   still validate recipients' original raw tokens. The approved test link may
   be recreated, but do not assume that repairs older ciphertext.
7. The fresh schema does not include the old bootstrap/reset flags or public
   endpoint. The app's `/admin` sign-in checks `user_roles`, and first-time
   administrator accounts must change their temporary password. No initial
   Auth account has been created yet.

## Authentication and dashboard settings

- Configure the new project for email/password Auth, matching the source.
  Google OAuth was disabled in the source; do not enable it unless separately
  requested and configured.
- Set the Auth Site URL to the canonical production domain. Add only approved
  production and preview callback/redirect URLs to the allowlist. Keep signup
  policy and email confirmation behavior aligned with the reviewed source.
- Migrate/recreate the existing Auth users and roles through the approved
  Supabase process only if the owner approves selective user transfer. For a
  fresh first administrator, the owner creates an Auth user in the dashboard
  and assigns the matching UUID a `user_roles` row and `profiles` row. Verify
  that admin access is based on `user_roles`, not merely a profile field.
- Create or retain the `project-files` bucket as private. Apply the migration's
  policy so only authenticated administrators manage objects; public
  recipients must continue to receive short-lived signed URLs from server
  functions.
- The second private bucket used for the database export is backup infrastructure,
  not an application bucket; do not recreate or expose it without a separate
  need.

## Storage-object restore

The verified application object is stored at:

`12e01f67-7874-4824-952a-4d6567407b2f/files/955bfaf4-e505-4af0-88bd-38ae1f9a802d-landscape_photos_all.zip`

Its database reference is `project_files.storage_path`, and the audited
reference matches the original object path. Keep the bucket private and preserve
the full path and filename. After the database and bucket are ready, upload the
object with that exact key, then verify its size (5,331,700 bytes) and SHA-256
against `BACKUP_MANIFEST.md`. Do not extract the ZIP as part of the object
restore. The local backup manifest includes only this one verified Storage object;
confirm the complete source bucket inventory before declaring Storage fully
migrated. Supabase's [backup restore documentation](https://supabase.com/docs/guides/platform/migrating-within-supabase/dashboard-restore)
states that bucket metadata may be restored while object bytes require a
separate transfer.

## Environment variables

Copy names only from `.env.example`; provision values in local untracked env
files and the appropriate Vercel environment scopes.

| Variable                        | Scope                 | Purpose                                                        |
| ------------------------------- | --------------------- | -------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | Browser/build         | Supabase project URL                                           |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser/build         | Publishable client key                                         |
| `VITE_APP_URL`                  | Browser/build         | Canonical app origin for delivery URLs                         |
| `SUPABASE_URL`                  | Server                | Supabase project URL                                           |
| `SUPABASE_PUBLISHABLE_KEY`      | Server                | Server-side Auth client key                                    |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server only           | Privileged server functions; never expose to browser           |
| `DELIVERY_TOKEN_ENC_KEY`        | Server only           | Key matching the stored token ciphertext                         |
| `SUPABASE_DB_URL`               | Local tooling only    | Optional Drizzle CLI database connection                       |

`DELIVERY_TOKEN_ENC_KEY` must match the key used for the ciphertext. The
Lovable secret value cannot be read in this session, so matching has not been
verified. The Supabase publishable key is intended for browser use; the
service-role and token-encryption keys are not.

## Vercel readiness checklist

- [x] Verify and inventory the independent target before the schema write.
- [x] Apply and verify the fresh application schema and private bucket.
- [x] Apply and verify the profile-update and atomic-link-rotation follow-ups.
- [ ] Provision the first administrator through an owner-authorized Supabase
      Auth process.
- [ ] Decide whether any Auth users or application records should be
      selectively transferred; stop if the supported Auth process cannot
      preserve required identities, password hashes, and UUIDs.
- [ ] Securely configure and verify the matching delivery encryption key
      without placing it in source control.
- [ ] Configure Vercel Production variables from the table above. Put
      `SUPABASE_SERVICE_ROLE_KEY`, `DELIVERY_TOKEN_ENC_KEY`, and any explicitly
      approved one-time secret in server-only scopes; do not set reset/bootstrap
      values by default.
- [ ] Set `VITE_APP_URL` to the canonical production origin. Configure a
      separate Preview value only if preview delivery links are intended.
- [ ] Set Node.js 22, install command `bun install`, and build command
      `bun run build`. Leave Vercel's output directory to the TanStack/Nitro Vercel
      adapter unless build verification establishes a required override.
- [ ] Configure Supabase Auth Site URL/redirect allowlist and verify the
      private bucket policy.
- [ ] Run `bun run typecheck`, `bun run lint`, `bun run test`, and
      `bun run build` before creating
      or deploying the Vercel project.
- [ ] Perform a controlled cutover only after application tests pass. Keep
      Lovable and its backups available; do not retire them as part of this
      preparation.

## Not performed

No Auth user or administrator was created, no local/production environment
secret was configured, no source database or Storage data was restored, and no
Lovable setting or Vercel project was changed.
