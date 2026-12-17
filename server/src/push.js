// إرسال الإشعارات عبر Firebase Cloud Messaging.
// لو FIREBASE_SERVICE_ACCOUNT_JSON مش متظبط، بنكتب الإشعار في اللوج بس (للتجربة المحلية).

/** @returns {{ send(token: string, msg: {title:string, body:string, data?:Record<string,string>}): Promise<"ok"|"invalid"|"error"> }} */
export async function createPushSender(env = process.env) {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    console.warn("⚠️ FIREBASE_SERVICE_ACCOUNT_JSON مش متظبط — الإشعارات هتتكتب في اللوج بس.");
    return {
      async send(token, msg) {
        console.log("[push:dry-run]", token.slice(0, 8), msg.title, "|", msg.body);
        return "ok";
      },
    };
  }
  const admin = (await import("firebase-admin")).default;
  if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
  }
  return {
    async send(token, { title, body, data = {} }) {
      try {
        await admin.messaging().send({
          token,
          notification: { title, body },
          data,
          android: { priority: "high", notification: { channelId: "dawai-family", sound: "default" } },
          apns: { headers: { "apns-priority": "10" }, payload: { aps: { sound: "default" } } },
        });
        return "ok";
      } catch (e) {
        const code = e?.code ?? "";
        if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
          return "invalid";
        }
        console.error("push failed", code, e?.message);
        return "error";
      }
    },
  };
}
