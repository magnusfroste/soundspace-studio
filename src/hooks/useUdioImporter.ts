import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { functionErrorText } from "@/lib/catalogue";

interface ImportResult {
  title: string;
  artist: string;
  duration: number;
  /** The song's id in the catalogue (the player app) */
  song_id: string;
  /** Public address of this app's own copy of the audio (bucket `songs`, `imports/…`) */
  audio_url?: string;
}

/** Transcribes the audio; the function writes the lyrics to the song in the catalogue itself. */
async function transcribeLyrics(songId: string, fileUrl: string) {
  try {
    const { data, error } = await supabase.functions.invoke("transcribe-lyrics", {
      body: { song_id: songId, audio_url: fileUrl },
    });
    if (error || !data?.success) {
      console.warn("Auto-transcribe skipped:", error?.message || data?.error);
      return null;
    }
    return data.lyrics as string;
  } catch (e) {
    console.warn("Auto-transcribe failed:", e);
    return null;
  }
}

export function useUdioImporter() {
  const [results, setResults] = useState<ImportResult[]>([]);

  const importMutation = useMutation({
    mutationFn: async (url: string) => {
      const { data, error } = await supabase.functions.invoke("import-udio", {
        body: { url },
      });

      if (error) throw new Error(await functionErrorText(error));
      if (!data?.success) throw new Error(data?.error || "Import failed");

      return data as { success: true } & ImportResult;
    },
    onSuccess: async (data) => {
      setResults((prev) => [data, ...prev]);
      toast.success(`Imported "${data.title}" by ${data.artist}`);

      // Auto-transcribe lyrics in background, from this app's own copy of the audio
      if (data.audio_url) {
        toast.info("Extracting lyrics...");
        const lyrics = await transcribeLyrics(data.song_id, data.audio_url);
        if (lyrics) {
          toast.success("Lyrics extracted successfully!");
        } else {
          toast.info("No vocals detected — instrumental track");
        }
      }
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  return {
    importSong: importMutation.mutate,
    isImporting: importMutation.isPending,
    results,
    clearResults: () => setResults([]),
  };
}
