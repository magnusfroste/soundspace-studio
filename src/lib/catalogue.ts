import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// The catalogue (songs and playlists) lives in the player app. This app never reads or writes
// it directly: every call goes through the `catalogue` edge function, which talks to the
// player's door for agents (/mcp) with a token kept on the server.

export interface CataloguePlaylist {
  id: string;
  title: string;
  description?: string | null;
  cover_image_url?: string | null;
}

export interface CatalogueStatus {
  connected: boolean;
  url: string | null;
  error?: string;
}

export interface CatalogueSongInput {
  audio_url: string;
  title: string;
  artist?: string;
  genre?: string;
  mood?: string;
  bpm?: number;
  key_scale?: string;
  time_signature?: string;
  duration?: number;
  lyrics?: string;
  prompt?: string;
  cover_url?: string;
  origin_source?: string;
}

export interface CatalogueSong {
  id: string;
  title: string;
  artist?: string | null;
  file_url?: string | null;
  cover_url?: string | null;
  [key: string]: unknown;
}

/** The error text of a failed edge function call: its `{ error }` body when there is one. */
export async function functionErrorText(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await (error.context as Response).json();
      if (body && typeof body.error === "string" && body.error) return body.error;
    } catch {
      // The answer was not JSON: fall through to the general message
    }
  }
  return error instanceof Error ? error.message : String(error);
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("catalogue", { body });
  if (error) throw new Error(await functionErrorText(error));
  return data as T;
}

/** Is the catalogue reachable with the server's token? Never throws: a failure is `connected: false`. */
export async function catalogueStatus(): Promise<CatalogueStatus> {
  try {
    const status = await call<CatalogueStatus>({ action: "status" });
    return { connected: Boolean(status?.connected), url: status?.url ?? null, error: status?.error };
  } catch (e) {
    return { connected: false, url: null, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function cataloguePlaylists(): Promise<CataloguePlaylist[]> {
  const data = await call<{ playlists?: CataloguePlaylist[] }>({ action: "playlists" });
  return data?.playlists ?? [];
}

/** Hand a finished song to the catalogue; the player fetches `audio_url` itself and keeps the file. */
export async function deliverSong(song: CatalogueSongInput, playlistId?: string): Promise<CatalogueSong> {
  const data = await call<{ song?: CatalogueSong }>({
    action: "deliver",
    song,
    ...(playlistId ? { playlist_id: playlistId } : {}),
  });
  if (!data?.song?.id) throw new Error("The catalogue did not answer with the new song");
  return data.song;
}
