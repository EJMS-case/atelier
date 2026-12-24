// ── THE WIDGET'S FEED ───────────────────────────────────────────────────────
// Her iPhone widget "Atelier Today" cannot sign in, so it GETs
// /functions/v1/widget-feed/<code>. This function holds no privilege of its
// own: it asks migration 0041's `widget_outfits` as `anon`, and the database
// decides whether the code is the current one (user_settings `widget_feed`).
// Read only. Deployed with verify_jwt off, because the code IS the check.

Deno.serve(async (req: Request) => {
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  if (req.method !== "GET") return reply(405, { error: "read only" });
  const code = new URL(req.url).pathname.split("/").filter(Boolean).pop() ?? "";
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(code)) return reply(404, { error: "not found" });

  const key = Deno.env.get("SUPABASE_ANON_KEY")!;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/widget_outfits`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ feed_token: code }),
  });
  if (!r.ok) return reply(502, { error: "unavailable" });
  const data = await r.json();
  return data ? reply(200, data) : reply(404, { error: "not found" });
});
