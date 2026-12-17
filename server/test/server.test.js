import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
import { openDb } from "../src/db.js";
import { findMissed, localParts } from "../src/logic.js";

// 2026-12-17 — القاهرة UTC+2 شتاءً
const at = (hhmm, day = "2026-12-17") => Date.parse(`${day}T${hhmm}:00+02:00`);

async function setup(startMs) {
  let clock = startMs;
  const sent = [];
  const push = { async send(token, msg) { sent.push({ token, ...msg }); return "ok"; } };
  const app = createApp({ db: openDb(), push, now: () => clock });
  const server = app.server();
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, { body, auth } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${auth.id}.${auth.secret}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, json: await res.json() };
  };
  return {
    app, sent, call, close: () => server.close(),
    setClock: (ms) => { clock = ms; },
  };
}

async function pair(s, { name = "ماما" } = {}) {
  const patient = (await s.call("POST", "/api/patient/register", { body: { name, tz: "Africa/Cairo" } })).json;
  const { code } = (await s.call("POST", "/api/patient/code", { auth: patient })).json;
  const j = (await s.call("POST", "/api/relative/join", { body: { code, name: "ابني" } })).json;
  const relative = j.credentials;
  await s.call("PUT", "/api/relative/token", { auth: relative, body: { token: "tok-relative-1" } });
  return { patient, relative };
}

const meds = [{ id: "100", name: "أسبرين", dose: "قرص", times: ["08:00"] }];

test("الجرعة الفايتة بتبعت تنبيه للقريب مرة واحدة بس", async () => {
  const s = await setup(at("07:00"));
  const { patient } = await pair(s);
  await s.call("PUT", "/api/patient/sync", { auth: patient, body: { meds, taken: [], tz: "Africa/Cairo", name: "ماما" } });

  s.setClock(at("08:30"));
  assert.equal(await s.app.tick(), 0, "لسه جوه فترة السماح");
  s.setClock(at("09:05"));
  assert.equal(await s.app.tick(), 1);
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].token, "tok-relative-1");
  assert.match(s.sent[0].body, /أسبرين/);
  s.setClock(at("09:10"));
  assert.equal(await s.app.tick(), 0, "مفيش تكرار");
  assert.equal(s.sent.length, 1);
  s.close();
});

test("الجرعة المسجّلة في وقتها ما بتبعتش تنبيه", async () => {
  const s = await setup(at("07:00"));
  const { patient } = await pair(s);
  await s.call("PUT", "/api/patient/sync", {
    auth: patient,
    body: { meds, taken: [{ key: "100|2026-12-17|08:00", takenAt: at("08:10") }], tz: "Africa/Cairo" },
  });
  s.setClock(at("10:00"));
  assert.equal(await s.app.tick(), 0);
  assert.equal(s.sent.length, 0);
  s.close();
});

test("دواء اتضاف بعد ميعاده النهارده ما يتحسبش فايت", async () => {
  const s = await setup(at("12:00"));
  const { patient } = await pair(s);
  await s.call("PUT", "/api/patient/sync", { auth: patient, body: { meds, taken: [], tz: "Africa/Cairo" } });
  s.setClock(at("12:30"));
  assert.equal(await s.app.tick(), 0);
  s.close();
});

test("السبب والتسجيل المتأخر بيوصلوا للقريب", async () => {
  const s = await setup(at("07:00"));
  const { patient, relative } = await pair(s);
  await s.call("PUT", "/api/patient/sync", { auth: patient, body: { meds, taken: [], tz: "Africa/Cairo", name: "ماما" } });
  s.setClock(at("09:05"));
  await s.app.tick();

  const st = (await s.call("GET", "/api/patient/status", { auth: patient })).json;
  assert.equal(st.pending.length, 1);
  assert.equal(st.relatives.length, 1);

  const bad = await s.call("POST", `/api/patient/alerts/${st.pending[0].id}/reason`, { auth: patient, body: { reason: "x" } });
  assert.equal(bad.status, 400);
  const ok = await s.call("POST", `/api/patient/alerts/${st.pending[0].id}/reason`, { auth: patient, body: { reason: "forgot" } });
  assert.equal(ok.status, 200);
  assert.match(s.sent.at(-1).body, /نسيت/);
  assert.equal((await s.call("GET", "/api/patient/status", { auth: patient })).json.pending.length, 0);

  s.setClock(at("09:40"));
  await s.call("PUT", "/api/patient/sync", {
    auth: patient,
    body: { meds, taken: [{ key: "100|2026-12-17|08:00", takenAt: at("09:39") }], tz: "Africa/Cairo", name: "ماما" },
  });
  assert.match(s.sent.at(-1).title, /أخد الدوا/);

  const feed = (await s.call("GET", "/api/relative/feed", { auth: relative })).json;
  assert.equal(feed.patients.length, 1);
  const a = feed.patients[0].alerts[0];
  assert.equal(a.reason, "forgot");
  assert.equal(a.reasonLabel, "نسيت");
  assert.ok(a.takenLateAt);
  s.close();
});

test("كود غلط / مستخدم مرتين / توكن غلط", async () => {
  const s = await setup(at("07:00"));
  const patient = (await s.call("POST", "/api/patient/register", { body: { name: "ماما" } })).json;
  const { code } = (await s.call("POST", "/api/patient/code", { auth: patient })).json;
  assert.equal((await s.call("POST", "/api/relative/join", { body: { code: "000000" } })).status, 404);
  assert.equal((await s.call("POST", "/api/relative/join", { body: { code } })).status, 200);
  assert.equal((await s.call("POST", "/api/relative/join", { body: { code } })).status, 404, "الكود مرة واحدة");
  assert.equal((await s.call("GET", "/api/relative/feed", { auth: { id: "abcdefghij", secret: "x".repeat(32) } })).status, 401);
  assert.equal((await s.call("PUT", "/api/patient/sync", { body: {} })).status, 401);
  s.close();
});

test("كود منتهي بعد ٣٠ دقيقة", async () => {
  const s = await setup(at("07:00"));
  const patient = (await s.call("POST", "/api/patient/register", { body: {} })).json;
  const { code } = (await s.call("POST", "/api/patient/code", { auth: patient })).json;
  s.setClock(at("07:31"));
  assert.equal((await s.call("POST", "/api/relative/join", { body: { code } })).status, 404);
  s.close();
});

test("جرعة ١١:٣٠ مساءً بتتحسب فايتة بعد نص الليل", () => {
  const firstSeen = new Map([["1|23:30", at("20:00")]]);
  const m = [{ id: "1", name: "س", dose: "ص", times: ["23:30"] }];
  const r = findMissed({ meds: m, tz: "Africa/Cairo", nowMs: at("00:40", "2026-12-18"), takenKeys: new Set(), firstSeen });
  assert.equal(r.length, 1);
  assert.equal(r[0].date, "2026-12-17");
  assert.equal(localParts(at("00:40", "2026-12-18"), "Africa/Cairo").date, "2026-12-18");
});

test("مفيش تنبيه لو الجرعة فاتت بقالها أكتر من ٦ ساعات (بعد توقف السيرفر مثلًا)", () => {
  const firstSeen = new Map([["1|08:00", at("06:00")]]);
  const m = [{ id: "1", name: "س", dose: "ص", times: ["08:00"] }];
  const r = findMissed({ meds: m, tz: "Africa/Cairo", nowMs: at("15:00"), takenKeys: new Set(), firstSeen });
  assert.equal(r.length, 0);
});
