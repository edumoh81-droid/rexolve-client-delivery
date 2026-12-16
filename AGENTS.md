<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Admin screens read and write through the browser backend client under admin-only access rules; use a server function only for work that needs the service role (delivery links, admin accounts, certificates, payment re-checks). Why: one enforcement point per table.
- Client portal code never queries the database from the browser: every portal action is a public server function in `src/lib/portal.functions.ts` that first calls `resolveDelivery(token)`. Why: the delivery link is the client's only credential.
- There is no payment system (the owner removed it): a client may download once `isProjectUnlocked` in `src/lib/delivery-rules.ts` says the project is ready. The payment tables and columns are deprecated; do not read or write them.
- Uploads go through `src/lib/upload-items.ts` (folders become one ZIP) and `uploadPrivateFile`; the app adds no size or count limits of its own.
- Delivery tokens are looked up by SHA-256 hash; the encrypted copy exists only so admins can re-display the link. Never log or return a token outside admin server functions.
- Project files and previews live in the private `project-files` bucket and reach clients only as short-lived signed URLs created server-side.
- The logo is white: render `<Logo />` only on `bg-ink` surfaces.
