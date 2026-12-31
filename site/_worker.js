// Serves the game and keeps each player's save. Cloudflare Access does the sign-in, this checks its signature on every call.
const LIMIT = 1_500_000, SOUND = 1_200_000; // about 37 seconds of 16 kHz speech
let certs = { at: 0, keys: [] };

const bytes = (s) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function signer(kid, team) {
  const known = () => certs.keys.find((k) => k.kid === kid);
  // Access rotates its keys, so an unknown one is worth a fresh look, at most once a minute
  if (!known() && Date.now() - certs.at > 60_000 || Date.now() - certs.at > 3_600_000) {
    const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
    if (!r.ok) throw new Error(`Access certs: ${r.status}`);
    certs = { at: Date.now(), keys: (await r.json()).keys };
  }
  return known();
}

async function player(request, env) {
  const parts = (request.headers.get("cf-access-jwt-assertion") ?? "").split(".");
  if (parts.length !== 3) return null;
  let head, claims;
  try { [head, claims] = parts.slice(0, 2).map(json); } catch { return null; }
  if (head?.alg !== "RS256" || !claims) return null;
  const now = Date.now() / 1000;
  if (claims.iss !== `https://${env.TEAM}` || ![claims.aud].flat().includes(env.AUD) || !(claims.exp > now) || claims.nbf > now + 60) return null;
  const jwk = await signer(head.kid, env.TEAM);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  let signature;
  try { signature = bytes(parts[2]); } catch { return null; }
  const real = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  return real && typeof claims.email === "string" ? claims.email.toLowerCase() : null;
}

// One row per player per day: the newest is the save, the older ones are daily backups
async function latest(env, email) {
  const row = await env.DB.prepare("SELECT rev, doc FROM saves WHERE email = ? ORDER BY rev DESC LIMIT 1").bind(email).first();
  return { rev: row?.rev ?? 0, doc: row ? JSON.parse(row.doc) : null, who: email };
}

async function store(request, env, email) {
  const text = await request.text();
  if (text.length > LIMIT) return reply(413, { error: "too big" });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: "not json" }); }
  const { rev, doc, who } = body ?? {};
  if (!Number.isInteger(rev) || rev < 0 || !Array.isArray(doc?.state?.chain) || !Array.isArray(doc.state.past) || !Number.isFinite(doc.state.gold) || !doc.marks || typeof doc.marks !== "object" || Array.isArray(doc.marks)) return reply(400, { error: "not a save" });
  // The game open in the browser still belongs to whoever was signed in before: never put it into this account
  if (who && who !== email) return reply(409, await latest(env, email));
  const at = new Date().toISOString();
  // Writes only when nobody saved in between, in one statement, so two devices can never overwrite each other
  const { meta } = await env.DB.prepare(`INSERT INTO saves (email, day, rev, doc, at) SELECT ?1, ?2, ?3 + 1, ?4, ?5
    WHERE COALESCE((SELECT MAX(rev) FROM saves WHERE email = ?1), 0) = ?3
    ON CONFLICT (email, day) DO UPDATE SET rev = excluded.rev, doc = excluded.doc, at = excluded.at`).bind(email, at.slice(0, 10), rev, JSON.stringify(doc), at).run();
  return meta.changes ? reply(200, { rev: rev + 1, who: email }) : reply(409, await latest(env, email));
}

// Turns one spoken statement into text. The key stays here, and nothing he says is kept or logged
async function hear(request, env) {
  if (!env.COHERE_API_KEY) return reply(503, { error: "no dictation" });
  if (+request.headers.get("content-length") > SOUND) return reply(413, { error: "too long" });
  const sound = await request.arrayBuffer();
  if (sound.byteLength > SOUND) return reply(413, { error: "too long" });
  if (sound.byteLength < 44 || new TextDecoder().decode(sound.slice(0, 4)) !== "RIFF") return reply(400, { error: "not a recording" });
  const form = new FormData();
  form.set("model", "cohere-transcribe-2.0");
  form.set("language", "auto");
  form.set("file", new File([sound], "dictation.wav", { type: "audio/wav" }));
  try {
    const r = await fetch("https://api.cohere.com/v2/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${env.COHERE_API_KEY}` }, body: form, signal: AbortSignal.timeout(30_000) });
    // Never his sign-in's fault, so never a 401
    if (!r.ok) return reply(r.status === 429 ? 429 : 502, { error: `dictation ${r.status}` });
    const { text } = await r.json();
    return reply(200, { text: typeof text === "string" ? text.trim() : "" });
  } catch { return reply(502, { error: "dictation did not answer" }); }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (pathname !== "/api/save" && pathname !== "/api/hear") return reply(404, { error: "not found" });
    const email = await player(request, env);
    if (!email) return reply(401, { error: "signed out" });
    // The custom header keeps other websites from saving, or dictating, in his name
    if (pathname === "/api/hear") return request.method === "POST" && request.headers.get("x-game") === "1" ? hear(request, env) : reply(405, { error: "not allowed" });
    if (request.method === "GET") return reply(200, await latest(env, email));
    if (request.method === "PUT" && request.headers.get("x-game") === "1") return store(request, env, email);
    return reply(405, { error: "not allowed" });
  },
};
