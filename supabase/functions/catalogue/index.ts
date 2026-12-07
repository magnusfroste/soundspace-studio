// What the studio's pages ask the catalogue (the player app). Admins only; the token stays here.
//   { action: "status" }                        -> { connected, url, error? }
//   { action: "playlists" }                     -> { playlists: [{ id, title, description, cover_image_url }] }
//   { action: "deliver", song, playlist_id? }   -> { song }
//   { action: "update_song", id, ...fields }    -> { song }
import { authorize, authCorsHeaders } from "../_shared/auth.ts";
import { catalogue, catalogueUrl } from "../_shared/catalogue.ts";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...authCorsHeaders, "Content-Type": "application/json" } });

const SONG_FIELDS = ["title", "artist", "genre", "mood", "bpm", "key_scale", "time_signature", "duration", "lyrics", "prompt", "cover_url", "origin_source"];
const given = (from: Record<string, unknown>) =>
  Object.fromEntries(SONG_FIELDS.filter((k) => from?.[k] !== undefined && from[k] !== null && from[k] !== "").map((k) => [k, from[k]]));

// The player fetches audio_url itself. When it cannot reach this app's address (or the file is
// only known by an address inside this app), the file is sent along instead – for files that fit
// in one request.
const INLINE_MAX = 13e6;
async function ownFile(audioUrl: string, req: Request): Promise<Uint8Array | null> {
  let u: URL;
  try { u = new URL(audioUrl, req.url); } catch { return null; }
  if (!u.pathname.startsWith("/storage/v1/object/public/")) return null;
  const mine = [new URL(req.url).host, req.headers.get("x-forwarded-host"), req.headers.get("host"), new URL(Deno.env.get("SUPABASE_URL")!).host];
  if (!mine.includes(u.host)) return null;
  const res = await fetch(Deno.env.get("SUPABASE_URL")! + u.pathname);
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  return bytes.length <= INLINE_MAX ? bytes : null;
}
const base64 = (bytes: Uint8Array) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: authCorsHeaders });
  const auth = await authorize(req, { admin: true });
  if (!auth.ok) return auth.response;
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "The request is not JSON" }); }

  try {
    switch (body?.action) {
      case "status": {
        const url = catalogueUrl();
        try {
          const stats = await catalogue("library_stats", {});
          return json(200, { connected: true, url, songs: stats?.songs ?? null });
        } catch (e) {
          return json(200, { connected: false, url, error: e instanceof Error ? e.message : String(e) });
        }
      }
      case "playlists": {
        const out = await catalogue("list_playlists", {});
        const playlists = (out?.playlists ?? out ?? []).map((p: any) => ({ id: p.id, title: p.title, description: p.description ?? null, cover_image_url: p.cover_image_url ?? null }));
        return json(200, { playlists });
      }
      case "deliver": {
        const song = body.song || {};
        if (!song.audio_url || !song.title) return json(400, { error: "A song needs audio_url and title" });
        const fields = { ...given(song), ...(body.playlist_id ? { playlist_id: body.playlist_id } : {}) };
        let out: any;
        try {
          out = await catalogue("add_song", { ...fields, audio_url: new URL(song.audio_url, req.url).href });
        } catch (e) {
          const bytes = await ownFile(song.audio_url, req).catch(() => null);
          if (!bytes) throw e;
          out = await catalogue("add_song", { ...fields, audio_base64: base64(bytes) });
        }
        return json(200, { song: out?.song ?? out });
      }
      case "update_song": {
        if (!body.id) return json(400, { error: "update_song needs the song's id" });
        const out = await catalogue("update_song", { id: body.id, ...given(body) });
        return json(200, { song: out?.song ?? out });
      }
      default:
        return json(400, { error: "Unknown action – use status, playlists, deliver or update_song" });
    }
  } catch (e) {
    return json(502, { error: e instanceof Error ? e.message : String(e) });
  }
});
