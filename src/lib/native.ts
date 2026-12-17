import { Capacitor } from "@capacitor/core";
import type { Med } from "./meds";

/** true لما التطبيق شغال جوه غلاف أندرويد/آيفون (مش في المتصفح). */
export const isNative = () => typeof window !== "undefined" && Capacitor.isNativePlatform();
const isAndroid = () => Capacitor.getPlatform() === "android";

const CHANNEL_ID = "dawai-reminders";
/** iOS بيسمح بـ 64 إشعار مجدول بس. */
const IOS_LIMIT = 64;

export type ReminderStatus = {
  permission: "granted" | "denied" | "prompt";
  /** أندرويد 12+: هل مسموح بالمنبّهات الدقيقة؟ null = مش مطلوب (آيفون/أندرويد قديم). */
  exact: boolean | null;
  scheduled: number;
};

/** رقم ثابت لكل (دواء + ميعاد) عشان نقدر نلغيه/نحدّثه. */
function notificationId(medId: string, time: string): number {
  let h = 0x811c9dc5;
  const s = `${medId}|${time}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 2147483646) + 1;
}

async function plugin() {
  return (await import("@capacitor/local-notifications")).LocalNotifications;
}

async function exactStatus(): Promise<boolean | null> {
  if (!isAndroid()) return null;
  try {
    const LN = await plugin();
    return (await LN.checkExactNotificationSetting()).exact_alarm === "granted";
  } catch {
    return null;
  }
}

/**
 * يمسح كل التذكيرات القديمة ويجدول تذكير يومي متكرر لكل (دواء، ميعاد).
 * بيشتغل حتى والتطبيق مقفول، وبيتعاد جدولته بعد ريستارت الموبايل (أندرويد).
 */
export async function syncNativeReminders(meds: Med[]): Promise<ReminderStatus | null> {
  if (!isNative()) return null;
  const LN = await plugin();

  let perm = (await LN.checkPermissions()).display;
  if (perm !== "granted" && meds.length > 0) {
    perm = (await LN.requestPermissions()).display;
  }
  const permission: ReminderStatus["permission"] =
    perm === "granted" ? "granted" : perm === "denied" ? "denied" : "prompt";

  // امسح القديم الأول عشان الأدوية/المواعيد المحذوفة متفضلش ترن
  const pending = await LN.getPending();
  if (pending.notifications.length) {
    await LN.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
  }
  if (permission !== "granted" || meds.length === 0) {
    return { permission, exact: await exactStatus(), scheduled: 0 };
  }

  if (isAndroid()) {
    await LN.createChannel({
      id: CHANNEL_ID,
      name: "تذكير الأدوية",
      description: "تنبيهات مواعيد الأدوية",
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
    });
  }

  let notifications = meds.flatMap((med) =>
    med.times.map((time) => {
      const [h, m] = time.split(":").map(Number);
      return {
        id: notificationId(med.id, time),
        title: "🔔 وقت الدواء",
        body: `${med.name} — ${med.dose}`,
        channelId: CHANNEL_ID,
        // second: 0 ضروري — من غيره أندرويد بيضرب عند ثواني الوقت الحالي
        schedule: { on: { hour: h ?? 0, minute: m ?? 0, second: 0 }, allowWhileIdle: true },
        extra: { medId: med.id, time },
      };
    }),
  );
  if (!isAndroid()) notifications = notifications.slice(0, IOS_LIMIT);

  await LN.schedule({ notifications });
  return { permission, exact: await exactStatus(), scheduled: notifications.length };
}

/** يفتح شاشة إعدادات النظام لتفعيل المنبّهات الدقيقة (أندرويد 12+). */
export async function openExactAlarmSettings() {
  if (!isAndroid()) return;
  const LN = await plugin();
  await LN.changeExactNotificationSetting();
}
