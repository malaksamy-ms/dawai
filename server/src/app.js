import { createServer } from "node:http";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { REASONS, findMissed, formatTime, isValidTimeZone } from "./logic.js";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const CODE_TTL_MS = 30 * 60 * 1000;
const MAX_BODY = 200_000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * @param {{db: import("better-sqlite3").Database, push: {send: Function}, now?: () => number}} deps
 */
export function createApp({ db, push, now = Date.now }) {
  // ---------- مساعدات ----------
  const q = {
    patientById: db.prepare("SELECT * FROM patients WHERE id = ?"),
    relativeById: db.prepare("SELECT * FROM relatives WHERE id = ?"),
    relativesOf: db.prepare(
      "SELECT r.* FROM relatives r JOIN links l ON l.relative_id = r.id WHERE l.patient_id = ?",
    ),
    patientsOf: db.prepare(
      "SELECT p.* FROM patients p JOIN links l ON l.patient_id = p.id WHERE l.relative_id = ?",
    ),
  };

  function authed(req, role) {
    const h = req.headers.authorization ?? "";
    const m = /^Bearer ([A-Za-z0-9_-]{8,64})\.([A-Za-z0-9_-]{16,128})$/.exec(h);
    if (!m) throw new HttpError(401, "غير مصرّح");
    const row = (role === "patient" ? q.patientById : q.relativeById).get(m[1]);
    const given = Buffer.from(sha(m[2]));
    const real = Buffer.from(row?.secret_hash ?? sha("x"));
    if (!row || given.length !== real.length || !timingSafeEqual(given, real)) {
      throw new HttpError(401, "غير مصرّح");
    }
    return row;
  }

  const newCreds = () => ({ id: randomBytes(9).toString("base64url"), secret: randomBytes(24).toString("base64url") });

  async function notifyRelatives(patientId, msg) {
    for (const r of q.relativesOf.all(patientId)) {
      if (!r.fcm_token) continue;
      const res = await push.send(r.fcm_token, msg);
      if (res === "invalid") db.prepare("UPDATE relatives SET fcm_token = NULL WHERE id = ?").run(r.id);
    }
  }

  const alertView = (a) => ({
    id: a.id,
    medName: a.med_name,
    dose: a.dose,
    date: a.date,
    time: a.time,
    createdAt: a.created_at,
    reason: a.reason,
    reasonLabel: a.reason ? (REASONS[a.reason] ?? null) : null,
    reasonNote: a.reason_note,
    reasonAt: a.reason_at,
    takenLateAt: a.resolved_at,
  });

  // ---------- الفحص الدوري: بيشوف مين فاتته جرعة ----------
  async function tick(nowMs = now()) {
    const patients = db
      .prepare("SELECT DISTINCT p.* FROM patients p JOIN links l ON l.patient_id = p.id")
      .all();
    let created = 0;
    for (const p of patients) {
      const meds = JSON.parse(p.meds_json);
      const taken = new Set(
        db.prepare("SELECT dose_key FROM taken WHERE patient_id = ?").all(p.id).map((r) => r.dose_key),
      );
      const firstSeen = new Map(
        db.prepare("SELECT slot, first_seen FROM med_seen WHERE patient_id = ?").all(p.id).map((r) => [r.slot, r.first_seen]),
      );
      const missed = findMissed({ meds, tz: p.tz, nowMs, takenKeys: taken, firstSeen });
      for (const m of missed) {
        const r = db
          .prepare(
            `INSERT OR IGNORE INTO alerts (patient_id, dose_key, med_name, dose, date, time, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(p.id, m.key, m.name, m.dose, m.date, m.time, nowMs);
        if (r.changes === 1) {
          created++;
          await notifyRelatives(p.id, {
            title: "⚠️ جرعة فاتت",
            body: `${p.name || "قريبك"}: جرعة ${m.name} (${m.dose}) ميعادها ${formatTime(m.time)} لسه ما اتسجّلتش.`,
            data: { type: "missed", patientId: p.id, alertId: String(r.lastInsertRowid) },
          });
        }
      }
    }
    return created;
  }

  // ---------- الراوتر ----------
  const routes = [];
  const route = (method, pattern, fn) => {
    const keys = [];
    const re = new RegExp("^" + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "$");
    routes.push({ method, re, keys, fn });
  };

  // مريض: تسجيل أول مرة
  route("POST", "/api/patient/register", async ({ body }) => {
    const c = newCreds();
    const tz = isValidTimeZone(body.tz) ? body.tz : "Africa/Cairo";
    db.prepare("INSERT INTO patients (id, secret_hash, name, tz) VALUES (?, ?, ?, ?)").run(
      c.id, sha(c.secret), str(body.name, 60), tz,
    );
    return c;
  });

  // مريض: كود ربط جديد (٦ أرقام، صالح ٣٠ دقيقة)
  route("POST", "/api/patient/code", async ({ req }) => {
    const p = authed(req, "patient");
    let code;
    do {
      code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    } while (db.prepare("SELECT 1 FROM patients WHERE code = ? AND code_expires > ?").get(code, now()));
    const expires = now() + CODE_TTL_MS;
    db.prepare("UPDATE patients SET code = ?, code_expires = ? WHERE id = ?").run(code, expires, p.id);
    return { code, expiresAt: expires };
  });

  // مريض: مزامنة الجدول + الجرعات المأخوذة
  route("PUT", "/api/patient/sync", async ({ req, body }) => {
    const p = authed(req, "patient");
    const meds = (Array.isArray(body.meds) ? body.meds : []).slice(0, 60).map((m) => ({
      id: str(m?.id, 64),
      name: str(m?.name, 80),
      dose: str(m?.dose, 80),
      times: (Array.isArray(m?.times) ? m.times : []).filter((t) => /^\d{1,2}:\d{2}$/.test(t)).slice(0, 12),
    })).filter((m) => m.id && m.name);
    const tz = isValidTimeZone(body.tz) ? body.tz : p.tz;
    const name = str(body.name, 60) || p.name;
    const t = now();

    const tx = db.transaction(() => {
      db.prepare("UPDATE patients SET meds_json = ?, tz = ?, name = ?, synced_at = ? WHERE id = ?").run(
        JSON.stringify(meds), tz, name, t, p.id,
      );
      const seen = db.prepare("INSERT OR IGNORE INTO med_seen (patient_id, slot, first_seen) VALUES (?, ?, ?)");
      for (const m of meds) for (const time of m.times) seen.run(p.id, `${m.id}|${time}`, t);
      const ins = db.prepare("INSERT OR IGNORE INTO taken (patient_id, dose_key, taken_at) VALUES (?, ?, ?)");
      const newlyTaken = [];
      for (const k of (Array.isArray(body.taken) ? body.taken : []).slice(0, 500)) {
        const key = str(k?.key, 200);
        const at = Number(k?.takenAt);
        if (key && Number.isFinite(at) && ins.run(p.id, key, at).changes === 1) newlyTaken.push(key);
      }
      // أي تنبيه كان اتبعت للجرعة دي → اتحل (أخدها متأخر)
      const resolved = [];
      for (const key of newlyTaken) {
        const a = db.prepare("SELECT * FROM alerts WHERE patient_id = ? AND dose_key = ? AND resolved_at IS NULL").get(p.id, key);
        if (a) {
          db.prepare("UPDATE alerts SET resolved_at = ? WHERE id = ?").run(t, a.id);
          resolved.push(a);
        }
      }
      return resolved;
    });
    const resolved = tx();
    for (const a of resolved) {
      await notifyRelatives(p.id, {
        title: "✅ أخد الدوا",
        body: `${name || "قريبك"} سجّل إنه أخد ${a.med_name} (متأخر).`,
        data: { type: "resolved", patientId: p.id, alertId: String(a.id) },
      });
    }
    return { ok: true };
  });

  // مريض: التنبيهات اللي لسه ما اتحددش سببها + مين متابعه
  route("GET", "/api/patient/status", async ({ req }) => {
    const p = authed(req, "patient");
    const pending = db
      .prepare("SELECT * FROM alerts WHERE patient_id = ? AND reason IS NULL AND resolved_at IS NULL ORDER BY id DESC LIMIT 10")
      .all(p.id)
      .map(alertView);
    const relatives = q.relativesOf.all(p.id).map((r) => ({ id: r.id, name: r.name }));
    return { pending, relatives };
  });

  // مريض: يقول ليه فاتته الجرعة
  route("POST", "/api/patient/alerts/:id/reason", async ({ req, body, params }) => {
    const p = authed(req, "patient");
    const reason = str(body.reason, 20);
    if (!(reason in REASONS)) throw new HttpError(400, "سبب غير معروف");
    const note = str(body.note, 200) || null;
    const a = db.prepare("SELECT * FROM alerts WHERE id = ? AND patient_id = ?").get(Number(params.id), p.id);
    if (!a) throw new HttpError(404, "التنبيه مش موجود");
    db.prepare("UPDATE alerts SET reason = ?, reason_note = ?, reason_at = ? WHERE id = ?").run(reason, note, now(), a.id);
    await notifyRelatives(p.id, {
      title: "ℹ️ سبب الجرعة الفايتة",
      body: `${p.name || "قريبك"} قال عن ${a.med_name}: ${REASONS[reason]}${note ? " — " + note : ""}`,
      data: { type: "reason", patientId: p.id, alertId: String(a.id) },
    });
    return { ok: true };
  });

  route("DELETE", "/api/patient/links/:relativeId", async ({ req, params }) => {
    const p = authed(req, "patient");
    db.prepare("DELETE FROM links WHERE patient_id = ? AND relative_id = ?").run(p.id, params.relativeId);
    return { ok: true };
  });

  // قريب: ربط بكود المريض (بيعمل حساب جديد لو أول مرة)
  const failures = new Map(); // ip -> {n, until}
  route("POST", "/api/relative/join", async ({ req, body, ip }) => {
    const f = failures.get(ip);
    if (f && f.n >= 8 && f.until > now()) throw new HttpError(429, "محاولات كتير. جرّب بعد شوية.");
    const code = str(body.code, 6);
    const p = /^\d{6}$/.test(code)
      ? db.prepare("SELECT * FROM patients WHERE code = ? AND code_expires > ?").get(code, now())
      : null;
    if (!p) {
      const cur = f && f.until > now() ? f : { n: 0, until: now() + 15 * 60 * 1000 };
      failures.set(ip, { n: cur.n + 1, until: cur.until });
      throw new HttpError(404, "الكود غلط أو انتهت صلاحيته");
    }
    let rel;
    let creds = null;
    if (req.headers.authorization) {
      rel = authed(req, "relative");
    } else {
      creds = newCreds();
      db.prepare("INSERT INTO relatives (id, secret_hash, name) VALUES (?, ?, ?)").run(creds.id, sha(creds.secret), str(body.name, 60));
      rel = q.relativeById.get(creds.id);
    }
    if (str(body.name, 60)) db.prepare("UPDATE relatives SET name = ? WHERE id = ?").run(str(body.name, 60), rel.id);
    db.prepare("INSERT OR IGNORE INTO links (patient_id, relative_id, created_at) VALUES (?, ?, ?)").run(p.id, rel.id, now());
    // الكود يستخدم مرة واحدة
    db.prepare("UPDATE patients SET code = NULL, code_expires = NULL WHERE id = ?").run(p.id);
    return { credentials: creds, patient: { id: p.id, name: p.name } };
  });

  route("PUT", "/api/relative/token", async ({ req, body }) => {
    const r = authed(req, "relative");
    const token = str(body.token, 4096);
    if (!token) throw new HttpError(400, "token مطلوب");
    // نفس التوكن ما يفضلش عند حساب تاني
    db.prepare("UPDATE relatives SET fcm_token = NULL WHERE fcm_token = ? AND id != ?").run(token, r.id);
    db.prepare("UPDATE relatives SET fcm_token = ? WHERE id = ?").run(token, r.id);
    return { ok: true };
  });

  // قريب: كل اللي بيتابعهم + تنبيهاتهم
  route("GET", "/api/relative/feed", async ({ req }) => {
    const r = authed(req, "relative");
    return {
      patients: q.patientsOf.all(r.id).map((p) => ({
        id: p.id,
        name: p.name,
        lastSyncAt: p.synced_at,
        alerts: db
          .prepare("SELECT * FROM alerts WHERE patient_id = ? ORDER BY id DESC LIMIT 30")
          .all(p.id)
          .map(alertView),
      })),
    };
  });

  route("DELETE", "/api/relative/links/:patientId", async ({ req, params }) => {
    const r = authed(req, "relative");
    db.prepare("DELETE FROM links WHERE patient_id = ? AND relative_id = ?").run(params.patientId, r.id);
    return { ok: true };
  });

  route("GET", "/health", async () => ({ ok: true }));

  // ---------- HTTP ----------
  async function readBody(req) {
    if (req.method === "GET" || req.method === "DELETE") return {};
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > MAX_BODY) throw new HttpError(413, "الطلب كبير");
      chunks.push(c);
    }
    if (!size) return {};
    try {
      const v = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      return v && typeof v === "object" ? v : {};
    } catch {
      throw new HttpError(400, "JSON غير صالح");
    }
  }

  const handler = async (req, res) => {
    const send = (status, obj) => {
      res.writeHead(status, {
        "content-type": "application/json; charset=utf-8",
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "authorization, content-type",
        "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
      });
      res.end(JSON.stringify(obj));
    };
    try {
      if (req.method === "OPTIONS") return send(204, {});
      const path = new URL(req.url ?? "/", "http://x").pathname;
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(path);
        if (!m) continue;
        const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        const ip = (req.headers["x-forwarded-for"]?.toString().split(",")[0] ?? req.socket.remoteAddress ?? "").trim();
        return send(200, await r.fn({ req, body: await readBody(req), params, ip }));
      }
      send(404, { error: "مش موجود" });
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, { error: e.message });
      console.error(e);
      send(500, { error: "خطأ في السيرفر" });
    }
  };

  return { handler, tick, server: () => createServer(handler) };
}
