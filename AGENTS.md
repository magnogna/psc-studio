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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- All .dsf2 reading/writing lives in `src/lib/dsf2/container.ts` (reverse-engineered format: 0x800 sectors at 0x138, 2016-byte payload, index-sector chains, 1 MB zlib chunks); everything runs client-side so files never leave the user's browser.
- Edits mutate per-section XML DOMs via `store.ts` `mutate()`; only dirty sections are re-serialized so untouched sections stay byte-identical.
- Archive insertion (`insert.ts`) copies items plus linked children across sections via (TpPrnt, IdPrnt) and assigns new IdND values.
- Local archive updates use atomic IndexedDB updates and field patches, not stale full-entry replacements, to preserve consecutive and concurrent edits.
- DSF2 regression fixtures are generated from synthetic data in test helpers; never commit real user documents as fixtures.
- Architecture changes remain staged and documented before implementation; a separately hosted Python API cannot run inside the deployed TanStack app.
