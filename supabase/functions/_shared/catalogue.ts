// The way to the catalogue. Finished songs live in the player app; this app hands them over
// through the player's door for agents (/mcp), with a token – as any agent would.
//   CATALOGUE_URL    the player's address, e.g. https://soundspace.shipholm.dev
//   CATALOGUE_TOKEN  a token made on the player's "Agents (MCP)" page

export function catalogueUrl(): string | null {
  const url = (Deno.env.get("CATALOGUE_URL") || "").trim().replace(/\/+$/, "").replace(/\/mcp$/, "");
  return url || null;
}

let seq = 0;

/** Call one MCP tool of the player and return its result. Throws an Error with a readable message. */
export async function catalogue(tool: string, args: Record<string, unknown> = {}): Promise<any> {
  const url = catalogueUrl(), token = (Deno.env.get("CATALOGUE_TOKEN") || "").trim();
  if (!url) throw new Error("The catalogue is not connected: CATALOGUE_URL is not set");
  if (!token) throw new Error("The catalogue is not connected: CATALOGUE_TOKEN is not set");
  let res: Response;
  try {
    res = await fetch(`${url}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method: "tools/call", params: { name: tool, arguments: args } }),
      signal: AbortSignal.timeout(180_000),
    });
  } catch (e) {
    throw new Error(`The catalogue at ${url} did not answer (${e instanceof Error ? e.message : e})`);
  }
  const text = await res.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  if (res.status === 401 || res.status === 403) throw new Error("The catalogue refused the token (CATALOGUE_TOKEN) – make a new one on the player's Agents (MCP) page");
  if (!res.ok && !body?.error) throw new Error(`The catalogue answered ${res.status}`);
  if (body?.error) throw new Error(`The catalogue: ${body.error.message || JSON.stringify(body.error)}`);
  const result = body?.result;
  if (!result) throw new Error("The catalogue gave an answer this app does not understand");
  const said = (result.content || []).map((c: any) => c?.text).filter(Boolean).join(" ");
  if (result.isError) throw new Error(said || `The catalogue refused ${tool}`);
  if (result.structuredContent !== undefined) return result.structuredContent;
  try { return JSON.parse(said); } catch { return said; }
}
