// The real save service on a real SQLite file, with a stand-in for Cloudflare Access that signs its own tokens
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const TEAM = "team.example.com", AUD = "the-game", email = "player@example.com";
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");

export async function account() {
  const pair = () => crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const ours = await pair(), other = await pair();
  const jwk = { ...(await crypto.subtle.exportKey("jwk", ours.publicKey)), kid: "k1" };
  const real = globalThis.fetch;
  globalThis.fetch = (u, ...rest) => String(u) === `https://${TEAM}/cdn-cgi/access/certs` ? Promise.resolve(Response.json({ keys: [jwk] })) : real(u, ...rest);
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
  const { default: worker } = await import("../site/_worker.js");
  const ask = (init, path = "/api/save") => worker.fetch(new Request(`https://game.example.com${path}`, init), { DB, TEAM, AUD, ASSETS: { fetch: async () => new Response("page") } });
  const pass = await token();
  const online = {
    out: false, lose: false,
    doc: () => { const row = sql.prepare("SELECT doc FROM saves ORDER BY rev DESC LIMIT 1").get(); return row && JSON.parse(row.doc); },
    async answer(q, r) {
      const body = Buffer.concat(await q.toArray());
      const headers = { ...q.headers, ...(online.out ? {} : { "cf-access-jwt-assertion": pass }) };
      const got = await ask({ method: q.method, headers, ...(q.method === "PUT" ? { body } : {}) });
      if (online.lose && q.method === "PUT") return r.destroy();
      r.writeHead(got.status, Object.fromEntries(got.headers));
      r.end(await got.text());
    },
    async refuses() {
      const get = async (t) => (await ask({ headers: t ? { "cf-access-jwt-assertion": t } : {} })).status;
      assert.equal(await get(pass), 200);
      for (const [why, t] of Object.entries({
        "no token": null, "nonsense": "a.b.c", "empty parts": "bnVsbA.bnVsbA.YQ", "another app": await token({ aud: ["other"] }), "another team": await token({ iss: "https://evil.example.com" }),
        "expired": await token({ exp: now - 1 }), "no email": await token({ email: undefined }), "someone else's key": await token({}, {}, other.privateKey), "unsigned": `${b64({ alg: "none" })}.${b64(good)}.`,
        "a changed email": [pass.split(".")[0], b64({ ...good, email: "thief@example.com" }), pass.split(".")[2]].join("."),
      })) assert.equal(await get(t), 401, `refuses ${why}`);
      const put = async (body, extra = { "x-game": "1" }, t = pass) => (await ask({ method: "PUT", headers: { "cf-access-jwt-assertion": t, ...extra }, body: JSON.stringify(body) })).status;
      const doc = { state: { chain: [], past: [], gold: 1 }, marks: {} }, guest = await token({ email: "guest@example.com" });
      assert.equal(await put({ rev: 0, doc }, {}), 405, "another website cannot save in his name");
      for (const bad of [{ gold: 5 }, { ...doc, marks: null }]) assert.equal(await put({ rev: 0, doc: bad }), 400, "only a real save is kept");
      assert.deepEqual([await put({ rev: 0, doc }, undefined, guest), await put({ rev: 0, doc }, undefined, guest), await put({ rev: 1, doc }, undefined, guest)], [200, 409, 200], "an old save never overwrites a newer one");
      assert.equal((await (await ask({ headers: { "cf-access-jwt-assertion": pass } })).json()).doc, null, "players never see each other's save");
      sql.exec("DELETE FROM saves");
    },
  };
  return online;
}
