# Agent rules

- This is the studio half of SoundSpace: accounts, drafts (`ai_generations`, bucket `songs`) and providers. It has no catalogue tables. Songs and playlists live in the player app; kept code reaches them only through `supabase.functions.invoke('catalogue', …)` (browser, `src/lib/catalogue.ts`) or `catalogue(tool, args)` from `supabase/functions/_shared/catalogue.ts` (edge functions). Never add `from('songs')`, `from('playlists')` or `from('playlist_songs')` here.
- Genre/mood normalization lives in `supabase/functions/_shared/metadata.ts` (used by the import functions; tested from `src/test/metadata.test.ts`).
- Edge-function auth goes through `supabase/functions/_shared/auth.ts` (`authorize`): a signed-in user, with `admin: true` the `admin` role (RPC `has_role`), or the service-role key for internal callers.
- The edge functions run under Node on Shipholm: import packages as `https://esm.sh/<pkg>` or `npm:<pkg>` and keep the package in `dependencies`; no other `https://` imports.
