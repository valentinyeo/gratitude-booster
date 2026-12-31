// The real save service on a real SQLite file, with a stand-in for Cloudflare Access that signs its own tokens
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const pictures = ["house", "car", "family", "calm"].map((n) => readFileSync(`prototype/pictures/${n}.jpg`));

const TEAM = "team.example.com", AUD = "the-game", email = "player@example.com";
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");

export async function account() {
  const pair = () => crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const ours = await pair(), other = await pair();
  const jwk = { ...(await crypto.subtle.exportKey("jwk", ours.publicKey)), kid: "k1" };
  const real = globalThis.fetch;
  const cohere = async (u, { headers, body }) => {
    online.asked = [headers.authorization, body.get("model"), body.get("language")];
    online.sound = Buffer.from(await body.get("file").arrayBuffer());
    const next = online.queue.shift();
    if (next) {
      await new Promise((ok) => setTimeout(ok, next.wait ?? 0));
      return next.status ? new Response("not now", { status: next.status }) : Response.json({ text: next.text });
    }
    return online.cohere === 200 ? Response.json({ text: online.words }) : new Response("the key is wrong", { status: online.cohere });
  };
  globalThis.fetch = (u, ...rest) => String(u) === "https://api.cohere.com/v2/audio/transcriptions" ? cohere(u, ...rest) : String(u) === `https://${TEAM}/cdn-cgi/access/certs` ? Promise.resolve(Response.json({ keys: [jwk] })) : real(u, ...rest);
  const now = Math.floor(Date.now() / 1000), good = { iss: `https://${TEAM}`, aud: [AUD], email: "Player@example.com", exp: now + 3600, nbf: now - 10 };
  const token = async (claims = {}, head = {}, key = ours.privateKey) => {
    const text = `${b64({ alg: "RS256", kid: "k1", ...head })}.${b64({ ...good, ...claims })}`;
    return `${text}.${Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(text))).toString("base64url")}`;
  };
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync("schema.sql", "utf8"));
  const DB = { prepare: (text) => ({ bind: (...values) => ({
    first: async () => sql.prepare(text).get(...values) ?? null,
    run: async () => ({ meta: { changes: Number(sql.prepare(text).run(...values).changes) } }),
  }) }) };
  // Stand-ins for the painter and for the place where the pictures are kept
  const AI = { run: async (model, { multipart }) => {
    const form = await new Response(multipart.body, { headers: { "content-type": multipart.contentType } }).formData();
    online.painted.push([model, form.get("prompt")]);
    const next = online.paints.shift() ?? {}, picture = pictures[(online.painted.length - 1) % pictures.length];
    await new Promise((ok) => setTimeout(ok, next.wait ?? 0));
    if (next.fail) throw new Error(next.fail);
    return { image: (next.image ?? picture).toString("base64") };
  } };
  const kept = new Map(), PICTURES = { head: async (k) => kept.has(k) ? {} : null, get: async (k) => kept.has(k) ? { body: kept.get(k) } : null, put: async (k, v) => { if (online.full) throw new Error("no room"); kept.set(k, v); } };
  const { default: worker } = await import("../site/_worker.js");
  const ask = (init, path = "/api/save", more = { COHERE_API_KEY: "stand-in" }) => worker.fetch(new Request(`https://game.example.com${path}`, init), { DB, TEAM, AUD, AI, PICTURES, ...more, ASSETS: { fetch: async () => new Response("page") } });
  const pass = await token(), guest = await token({ email: "guest@example.com" });
  const online = {
    out: false, lose: false, guest: false, cohere: 200, words: "", queue: [], paints: [], painted: [], full: false, kept,
    used: (n, who = email) => sql.prepare("INSERT INTO pictures (day, email, n) VALUES (?, ?, ?) ON CONFLICT (day, email) DO UPDATE SET n = excluded.n").run(new Date().toISOString().slice(0, 10), who, n),
    count: (who = email) => sql.prepare("SELECT n FROM pictures WHERE email = ?").get(who)?.n ?? 0,
    doc: (who = email) => { const row = sql.prepare("SELECT doc FROM saves WHERE email = ? ORDER BY rev DESC LIMIT 1").get(who); return row && JSON.parse(row.doc); },
    // an account that already took over one browser's game from the old page
    async moved() { const r = await ask({ method: "PUT", headers: { "cf-access-jwt-assertion": pass, "x-game": "2" }, body: JSON.stringify({ rev: 0, doc: { state: { chain: [], past: [], gold: 0 }, marks: { "old:first": 1 } } }) }); assert.equal(r.status, 200); },
    async answer(q, r) {
      const body = Buffer.concat(await q.toArray());
      const headers = { ...q.headers, ...(online.out ? {} : { "cf-access-jwt-assertion": online.guest ? guest : pass }) };
      const got = await ask({ method: q.method, headers, ...(["PUT", "POST"].includes(q.method) ? { body } : {}) }, q.url);
      if (online.lose && q.method === "PUT") return r.destroy();
      r.writeHead(got.status, Object.fromEntries(got.headers));
      r.end(Buffer.from(await got.arrayBuffer()));
    },
    async hears() {
      const say = async (body, { t = pass, extra = { "x-game": "1" }, method = "POST", more } = {}) => { const r = await ask({ method, headers: { ...(t && { "cf-access-jwt-assertion": t }), ...extra }, ...(method === "POST" && { body }) }, "/api/hear", more); return [r.status, await r.text()]; };
      const sound = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(400)]);
      online.words = " hello ";
      assert.deepEqual(await say(sound), [200, '{"text":"hello"}']);
      assert.deepEqual(online.asked, ["Bearer stand-in", "cohere-transcribe-2.0", "auto"]);
      delete online.asked;
      assert.equal((await say(sound, { t: null }))[0], 401, "only the player can dictate");
      assert.equal((await say(sound, { extra: {} }))[0], 405, "another website cannot dictate in his name");
      assert.equal((await say(null, { method: "GET" }))[0], 405);
      assert.equal((await say(Buffer.alloc(1_200_001)))[0], 413);
      assert.equal((await say(Buffer.from("not a recording".repeat(9))))[0], 400);
      assert.equal((await say(sound, { more: {} }))[0], 503, "without a key it says so");
      assert.equal(online.asked, undefined, "none of these reached Cohere");
      online.cohere = 401;
      const refused = await say(sound);
      assert.ok(refused[0] === 502 && !/stand-in|key/.test(refused[1]), "a refused key is never his sign-in's fault, and nothing about it leaks");
      online.cohere = 200;
    },
    // Everything the vision board's pictures may and may not do
    async draws() {
      const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, asks = async (method, path, { t = pass, extra = { "x-game": "2" }, body = JSON.stringify({ words: " a  red\ncar " }), more } = {}) => ask({ method, headers: { ...(t && { "cf-access-jwt-assertion": t }), ...extra }, ...(method === "PUT" && { body }) }, `/api/picture/${path}`, more), status = async (...a) => (await asks(...a)).status;
      assert.deepEqual([await status("GET", id(1)), await status("PUT", id(1)), await status("PUT", id(1))], [404, 200, 200]);
      assert.deepEqual(online.painted, [["@cf/black-forest-labs/flux-2-klein-4b", "A warm, bright, dreamy, family-friendly photograph, natural light, no text: a red car"]], "asking again paints nothing new");
      const seen = await asks("GET", id(1), { extra: {} });
      assert.deepEqual([seen.status, seen.headers.get("content-type"), Buffer.from(await seen.arrayBuffer()).equals(pictures[0])], [200, "image/jpeg", true], "a picture only needs the sign-in");
      assert.match(seen.headers.get("cache-control"), /^private/);
      assert.deepEqual([await status("GET", id(1), { t: guest }), await status("GET", id(1), { t: null }), await status("PUT", id(2), { t: null })], [404, 401, 401], "nobody sees or paints for someone else");
      assert.equal(await status("PUT", id(2), { extra: {} }), 405, "another website cannot paint in his name");
      for (const path of ["../saves", "x", `${id(1)}/x`, id(1).toUpperCase().replaceAll("0", "A"), `${encodeURIComponent("guest@example.com/")}${id(1)}`]) assert.equal(await status("GET", path), 404, path);
      for (const body of ["", "nope", "{}", '{"words":"  "}', '{"words":7}', "null", JSON.stringify({ words: "x".repeat(301) })]) assert.equal(await status("PUT", id(2), { body }), 400, body.slice(0, 20));
      assert.equal(await status("PUT", id(2), { more: { AI: undefined } }), 501);
      assert.deepEqual([online.painted.length, online.count()], [1, 1], "none of these reached the painter");
      online.paints.push({ fail: "3030: Input prompt contains NSFW content." }, { fail: "boom" });
      assert.deepEqual([await status("PUT", id(2)), await status("PUT", id(2)), online.count()], [422, 502, 1], "a picture that wasn't painted isn't counted");
      online.paints.push({ image: Buffer.from("<html>") });
      assert.deepEqual([await status("PUT", id(2)), await status("GET", id(2))], [502, 404], "only a real picture is kept");
      online.full = true;
      assert.equal(await status("PUT", id(2)), 502);
      online.full = false;
      online.used(17);
      const rush = await Promise.all([1, 2, 3, 4, 5, 6].map((n) => status("PUT", id(10 + n))));
      assert.deepEqual(rush.sort(), [200, 200, 200, 429, 429, 429], "never more than 20 a day, also all at once");
      assert.deepEqual([await (await asks("PUT", id(30))).json(), await status("PUT", id(1)), await status("PUT", id(31), { t: guest })], [{ error: "you" }, 200, 200], "what hangs there stays, and the others can go on");
      online.used(70, "third@example.com");
      assert.deepEqual(await (await asks("PUT", id(32), { t: guest })).json(), { error: "all" }, "never more than 90 a day for everyone together");
      sql.exec("DELETE FROM pictures");
      online.kept.clear();
      online.painted.length = 0;
    },
    async refuses() {
      const get = async (t, v = "2") => (await ask({ headers: { "x-game": v, ...(t && { "cf-access-jwt-assertion": t }) } })).status;
      assert.equal(await get(pass), 200);
      for (const [why, t] of Object.entries({
        "no token": null, "nonsense": "a.b.c", "empty parts": "bnVsbA.bnVsbA.YQ", "another app": await token({ aud: ["other"] }), "another team": await token({ iss: "https://evil.example.com" }),
        "expired": await token({ exp: now - 1 }), "no email": await token({ email: undefined }), "someone else's key": await token({}, {}, other.privateKey), "unsigned": `${b64({ alg: "none" })}.${b64(good)}.`,
        "a changed email": [pass.split(".")[0], b64({ ...good, email: "thief@example.com" }), pass.split(".")[2]].join("."),
      })) assert.equal(await get(t), 401, `refuses ${why}`);
      const put = async (body, extra = { "x-game": "2" }, t = pass) => (await ask({ method: "PUT", headers: { "cf-access-jwt-assertion": t, ...extra }, body: JSON.stringify(body) })).status;
      const doc = { state: { chain: [], past: [], gold: 1 }, marks: {} };
      assert.equal(await put({ rev: 0, doc }, {}), 405, "another website cannot save in his name");
      assert.deepEqual([await get(pass, "1"), await put({ rev: 0, doc }, { "x-game": "1" }), online.doc()], [404, 404, undefined], "a tab from an older version neither reads nor writes the save");
      for (const bad of [{ gold: 5 }, { ...doc, marks: null }]) assert.equal(await put({ rev: 0, doc: bad }), 400, "only a real save is kept");
      assert.deepEqual([await put({ rev: 0, doc }, undefined, guest), await put({ rev: 0, doc }, undefined, guest), await put({ rev: 1, doc }, undefined, guest)], [200, 409, 200], "an old save never overwrites a newer one");
      assert.equal((await (await ask({ headers: { "cf-access-jwt-assertion": pass, "x-game": "2" } })).json()).doc, null, "players never see each other's save");
      assert.deepEqual([await put({ rev: 0, doc, who: email }, undefined, guest), await put({ rev: 0, doc, who: "guest@example.com" })], [409, 409], "a game never lands in someone else's account");
      sql.exec("DELETE FROM saves");
    },
  };
  return online;
}
