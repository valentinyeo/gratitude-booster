// Serves the game and keeps each player's save. Cloudflare Access does the sign-in, this checks its signature on every call.
const VERSION = "2"; // of the save. Raise it when a page from before would lose something new
const PAINTER = "@cf/black-forest-labs/flux-2-klein-4b", EACH = 20, ALL = 90; // pictures a day, for one player and for everyone together: that stays within Cloudflare's free amount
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

// Paints one wish for the vision board and keeps the picture under the player's name. Asking again for the same one paints nothing new
async function draw(request, env, email, id) {
  if (!env.AI || !env.PICTURES) return reply(501, { error: "no painter" });
  let words;
  try { words = JSON.parse(await request.text()).words; } catch { return reply(400, { error: "not json" }); }
  words = typeof words === "string" ? words.replace(/\s+/g, " ").trim() : "";
  if (!words || words.length > 300) return reply(400, { error: "no words" });
  const place = `${email}/${id}`;
  if (await env.PICTURES.head(place)) return reply(200, { id });
  // Counted before painting and in one statement, so many at once can't slip past. Cloudflare's free amount starts again at midnight UTC
  const day = new Date().toISOString().slice(0, 10);
  const { meta } = await env.DB.prepare(`INSERT INTO pictures (day, email, n) SELECT ?1, ?2, 1
    WHERE COALESCE((SELECT SUM(n) FROM pictures WHERE day = ?1), 0) < ?4
    ON CONFLICT (day, email) DO UPDATE SET n = pictures.n + 1 WHERE pictures.n < ?3`).bind(day, email, EACH, ALL).run();
  if (!meta.changes) {
    const mine = await env.DB.prepare("SELECT n FROM pictures WHERE day = ? AND email = ?").bind(day, email).first();
    return reply(429, { error: mine?.n >= EACH ? "you" : "all" });
  }
  let image;
  try {
    const form = new FormData();
    form.set("prompt", `A warm, bright, dreamy, family-friendly photograph, natural light, no text: ${words}`);
    form.set("width", "768");
    form.set("height", "768");
    const sent = new Response(form);
    ({ image } = await env.AI.run(PAINTER, { multipart: { body: sent.body, contentType: sent.headers.get("content-type") } }));
  } catch (e) {
    await env.DB.prepare("UPDATE pictures SET n = n - 1 WHERE day = ? AND email = ? AND n > 0").bind(day, email).run();
    return /nsfw|flagged|safety|3030/i.test(String(e?.message)) ? reply(422, { error: "words" }) : reply(502, { error: "the painter did not answer" });
  }
  try {
    const picture = bytes(image);
    if (picture[0] !== 0xff || picture[1] !== 0xd8) throw new Error("not a jpeg");
    await env.PICTURES.put(place, picture, { httpMetadata: { contentType: "image/jpeg" } });
  } catch { return reply(502, { error: "the picture got lost" }); }
  return reply(200, { id });
}

// Only ever his own: the name in front comes from the sign-in, never from the address
async function show(env, email, id) {
  const picture = await env.PICTURES?.get(`${email}/${id}`);
  if (!picture) return reply(404, { error: "no picture" });
  return new Response(picture.body, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff", "cross-origin-resource-policy": "same-origin" } });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    const [, id] = pathname.match(/^\/api\/picture\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/) ?? [], game = request.headers.get("x-game");
    if (!id && pathname !== "/api/save" && pathname !== "/api/hear") return reply(404, { error: "not found" });
    const email = await player(request, env);
    if (!email) return reply(401, { error: "signed out" });
    // The custom header keeps other websites from saving, or dictating, in his name
    if (pathname === "/api/hear") return request.method === "POST" && game ? hear(request, env) : reply(405, { error: "not allowed" });
    // An <img> can't send that header, so looking only needs the sign-in
    if (id) return request.method === "GET" ? show(env, email, id) : request.method === "PUT" && game ? draw(request, env, email, id) : reply(405, { error: "not allowed" });
    if (request.method === "PUT" && !game) return reply(405, { error: "not allowed" });
    // A tab still open from an older version would drop what it doesn't know. It takes this as "no online save", keeps its game in the browser and joins again after a reload
    if (game !== VERSION) return reply(404, { error: "reload the page" });
    if (request.method === "GET") return reply(200, await latest(env, email));
    if (request.method === "PUT") return store(request, env, email);
    return reply(405, { error: "not allowed" });
  },
};
