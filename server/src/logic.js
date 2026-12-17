// منطق بحت (من غير شبكة ولا قاعدة بيانات) — سهل الاختبار.

/** نفس MISSED_AFTER_MIN في التطبيق (src/lib/meds.ts): بعد كام دقيقة الجرعة تعتبر فايتة. */
export const GRACE_MIN = 60;
/** مش هنبعت تنبيه لجرعة فاتت بقالها أكتر من كده (عشان مفيش تنبيهات قديمة بعد توقف السيرفر). */
export const MAX_LATE_MIN = 6 * 60;

export const toMinutes = (t) => {
  const [h, m] = String(t).split(":");
  return Number(h ?? 0) * 60 + Number(m ?? 0);
};

const pad = (n) => String(n).padStart(2, "0");

export function formatTime(t) {
  const mins = toMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h < 12 ? "صباحًا" : "مساءً";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${period}`;
}

export function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return typeof tz === "string" && tz.length > 0;
  } catch {
    return false;
  }
}

/** التاريخ المحلي (YYYY-MM-DD) ودقايق اليوم في منطقة زمنية معيّنة. */
export function localParts(nowMs, tz) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(fmt.formatToParts(new Date(nowMs)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/**
 * الجرعات الفايتة دلوقتي.
 * - meds: [{id,name,dose,times:["08:00"]}]
 * - takenKeys: Set بمفاتيح الجرعات المسجّلة "medId|YYYY-MM-DD|HH:MM" (نفس صيغة التطبيق)
 * - firstSeen: Map "medId|HH:MM" -> وقت أول مرة السيرفر شاف الميعاد ده (ms)
 *   عشان لو حد ضاف دواء الساعة 6 مساءً بميعاد 8 صباحًا ما نعتبرهوش فايت.
 */
export function findMissed({ meds, tz, nowMs, takenKeys, firstSeen }) {
  const nowMinuteMs = Math.floor(nowMs / 60000) * 60000;
  const today = localParts(nowMs, tz);
  const yesterday = localParts(nowMs - 24 * 3600 * 1000, tz);
  const days = [
    { date: today.date, nowMin: today.minutes },
    // جرعة 11:30 مساءً بتتحسب فايتة بعد نص الليل
    { date: yesterday.date, nowMin: today.minutes + 1440 },
  ];
  const out = [];
  for (const med of meds) {
    for (const time of med.times ?? []) {
      for (const d of days) {
        const late = d.nowMin - toMinutes(time);
        if (late <= GRACE_MIN || late > MAX_LATE_MIN) continue;
        const key = `${med.id}|${d.date}|${time}`;
        if (takenKeys.has(key)) continue;
        const seen = firstSeen.get(`${med.id}|${time}`);
        const scheduledAt = nowMinuteMs - late * 60000;
        if (seen === undefined || seen > scheduledAt) continue;
        out.push({ key, medId: med.id, name: med.name, dose: med.dose, time, date: d.date });
      }
    }
  }
  return out;
}

export const REASONS = {
  forgot: "نسيت",
  no_medicine: "الدوا خلص أو مش معايا",
  unwell: "كنت تعبان/ة",
  away: "كنت برّه البيت",
  other: "سبب تاني",
};
