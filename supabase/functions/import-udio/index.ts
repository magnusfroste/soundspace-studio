import { normalizeGenre, normalizeMood } from "../_shared/metadata.ts";
import { authorize, isSafePublicUrl, fetchLimited } from "../_shared/auth.ts";
import lamejs from "https://esm.sh/@breezystack/lamejs@1.2.7";
import { catalogue } from "../_shared/catalogue.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const UDIO_API = 'https://www.udio.com/api/songs';

/** Convert WAV ArrayBuffer to MP3 Uint8Array (128 kbps) */
function wavToMp3(wavBuffer: ArrayBuffer): Uint8Array {
  const dv = new DataView(wavBuffer);
  const numChannels = dv.getUint16(22, true);
  const sampleRate = dv.getUint32(24, true);
  const bitsPerSample = dv.getUint16(34, true);
  let dataOffset = 12;
  while (dataOffset < dv.byteLength - 8) {
    const id = String.fromCharCode(dv.getUint8(dataOffset), dv.getUint8(dataOffset+1), dv.getUint8(dataOffset+2), dv.getUint8(dataOffset+3));
    const sz = dv.getUint32(dataOffset + 4, true);
    if (id === "data") { dataOffset += 8; break; }
    dataOffset += 8 + sz;
  }
  const bps = bitsPerSample / 8;
  const samplesPerCh = Math.floor((wavBuffer.byteLength - dataOffset) / bps / numChannels);
  const left = new Int16Array(samplesPerCh);
  const right = numChannels > 1 ? new Int16Array(samplesPerCh) : left;
  for (let i = 0; i < samplesPerCh; i++) {
    const off = dataOffset + i * numChannels * bps;
    if (bitsPerSample === 16) {
      left[i] = dv.getInt16(off, true);
      if (numChannels > 1) right[i] = dv.getInt16(off + 2, true);
    } else if (bitsPerSample === 32) {
      left[i] = Math.max(-32768, Math.min(32767, Math.round(dv.getFloat32(off, true) * 32767)));
      if (numChannels > 1) right[i] = Math.max(-32768, Math.min(32767, Math.round(dv.getFloat32(off + 4, true) * 32767)));
    } else {
      const b = off; let v = (dv.getUint8(b+2)<<16)|(dv.getUint8(b+1)<<8)|dv.getUint8(b);
      if (v & 0x800000) v |= ~0xFFFFFF; left[i] = v >> 8;
      if (numChannels > 1) { const b2=off+3; let v2=(dv.getUint8(b2+2)<<16)|(dv.getUint8(b2+1)<<8)|dv.getUint8(b2); if(v2&0x800000)v2|=~0xFFFFFF; right[i]=v2>>8; }
    }
  }
  const enc = new lamejs.Mp3Encoder(numChannels, sampleRate, 128);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < samplesPerCh; i += 1152) {
    const l = left.subarray(i, i+1152);
    const r = numChannels > 1 ? right.subarray(i, i+1152) : l;
    const buf = numChannels > 1 ? enc.encodeBuffer(l, r) : enc.encodeBuffer(l);
    if (buf.length > 0) parts.push(new Uint8Array(buf));
  }
  const flush = enc.flush();
  if (flush.length > 0) parts.push(new Uint8Array(flush));
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const auth = await authorize(req, { admin: true });
  if (!auth.ok) return auth.response;

  try {
    const { url } = await req.json();
    if (!url || typeof url !== 'string') {
      return new Response(
        JSON.stringify({ success: false, error: 'URL is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Extract song ID from Udio URL
    const match = url.match(/udio\.com\/songs\/([\w-]+)/);
    if (!match) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid Udio URL. Expected format: https://www.udio.com/songs/<song-id>' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const songId = match[1];
    console.log('Fetching Udio song:', songId);

    // Fetch song metadata from Udio API
    const metaRes = await fetch(`${UDIO_API}?songIds=${songId}`);
    if (!metaRes.ok) {
      console.error('Udio API response:', metaRes.status);
      return new Response(
        JSON.stringify({ success: false, error: `Udio API returned ${metaRes.status}. The song may be private or not exist.` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const metaData = await metaRes.json();
    const song = metaData?.songs?.[0];
    if (!song) {
      return new Response(
        JSON.stringify({ success: false, error: 'Song not found on Udio' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const title = song.title || 'Untitled';
    const artist = song.artist || 'Unknown Artist';
    const audioUrl = song.song_path; // CDN URL to the audio file
    const coverUrl = song.image_path || null;
    const duration = Math.round(song.duration || 0);
    const tags = song.tags || [];
    const prompt = song.prompt || null;

    console.log('Udio metadata:', JSON.stringify({ title, artist, duration, tags, prompt: prompt?.slice(0, 100) }));

    if (!audioUrl) {
      return new Response(
        JSON.stringify({ success: false, error: 'No audio URL found for this song' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log(`Downloading audio: ${title} by ${artist} (${duration}s)`);

    // Download the audio file
    const MAX_BYTES = 100 * 1024 * 1024;
    let audioRes: Response;
    let audioBlob: ArrayBuffer;
    try {
      if (!isSafePublicUrl(audioUrl)) throw new Error('Invalid audio URL');
      const r = await fetchLimited(audioUrl, MAX_BYTES);
      audioRes = r.res;
      const ct = (audioRes.headers.get('content-type') || '').toLowerCase();
      if (!audioRes.ok || !(ct.startsWith('audio/') || ct === 'application/octet-stream')) throw new Error('Downloaded file is not audio');
      audioBlob = r.bytes.buffer.slice(r.bytes.byteOffset, r.bytes.byteOffset + r.bytes.byteLength) as ArrayBuffer;
    } catch (e) {
      return new Response(
        JSON.stringify({ success: false, error: e instanceof Error ? e.message : 'Failed to download audio from Udio CDN' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    const isWav = audioUrl.includes('.wav') || audioRes.headers.get('content-type')?.includes('audio/wav');

    // Convert WAV→MP3 if needed, otherwise keep original
    let uploadData: Uint8Array | ArrayBuffer = audioBlob;
    const contentType = 'audio/mpeg';
    const fileName = `imports/udio-${songId}-${crypto.randomUUID().slice(0, 8)}.mp3`;

    if (isWav) {
      console.log(`Converting WAV (${audioBlob.byteLength} bytes) to MP3...`);
      uploadData = wavToMp3(audioBlob);
      console.log(`Converted to MP3: ${(uploadData as Uint8Array).length} bytes`);
    } else {
      uploadData = new Uint8Array(audioBlob);
    }

    // Upload to Supabase Storage
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const { error: uploadError } = await supabase.storage
      .from('songs')
      .upload(fileName, uploadData, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      return new Response(
        JSON.stringify({ success: false, error: 'Failed to upload audio to storage' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // The address the catalogue fetches the file from. Inside a function SUPABASE_URL can be
    // the server's own loopback address, so the public address is made from the request's.
    const { data: publicUrlData } = supabase.storage
      .from('songs')
      .getPublicUrl(fileName);

    const fileUrl = publicUrlData.publicUrl.replace(supabaseUrl.replace(/\/+$/, ''), new URL(req.url).origin);

    // Derive genre/mood from tags
    const genre = tags.map((t: string) => normalizeGenre(t)).find(Boolean) ?? null;
    const mood = tags.map((t: string) => normalizeMood(t)).find(Boolean) ?? null;

    // The song goes to the catalogue in the player app, which fetches the file itself.
    // This app has no songs table: its copy under imports/ is all it keeps.
    let catalogueSongId: string;
    try {
      const newSong = {
        audio_url: fileUrl,
        title,
        artist,
        duration,
        genre,
        mood,
        prompt,
        cover_url: coverUrl,
        origin_source: 'udio_import',
      };
      // What is not known is left out rather than sent as null
      const added = await catalogue('add_song', Object.fromEntries(Object.entries(newSong).filter(([, v]) => v != null)));
      catalogueSongId = added?.song?.id ?? added?.id;
      if (!catalogueSongId) throw new Error('The catalogue did not answer with the new song');
    } catch (e) {
      console.error('Catalogue error:', e);
      return new Response(
        JSON.stringify({ success: false, error: `Failed to save song to catalog: ${e instanceof Error ? e.message : String(e)}` }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Song imported successfully:', catalogueSongId);

    return new Response(
      JSON.stringify({
        success: true,
        title,
        artist,
        duration,
        song_id: catalogueSongId,
        audio_url: fileUrl, // this app's copy, for transcribe-lyrics
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Import error:', error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
