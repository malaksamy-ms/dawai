import { useEffect, useState } from "react";
import { useStore } from "@/lib/meds";
import {
  isNative,
  openExactAlarmSettings,
  syncNativeReminders,
  type ReminderStatus,
} from "@/lib/native";

/**
 * داخل تطبيق الموبايل فقط: يجدول إشعارات النظام لكل مواعيد الأدوية (تشتغل والتطبيق مقفول)،
 * ويظهر تنبيه واضح لو الإذن مش متفعّل — عشان التذكير ميفشلش بصمت.
 */
export function NativeReminders() {
  const { meds } = useStore();
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  // بصمة المواعيد: بنعيد الجدولة بس لما الأدوية/المواعيد تتغيّر فعلًا
  const signature = JSON.stringify(meds.map((m) => [m.id, m.name, m.dose, m.times]));

  useEffect(() => {
    if (!isNative()) return;
    let cancelled = false;
    const run = () =>
      syncNativeReminders(meds)
        .then((s) => !cancelled && setStatus(s))
        .catch((e) => console.error("reminder sync failed", e));
    run();
    // لما المستخدم يرجع من إعدادات النظام نعيد الفحص
    const onVisible = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  if (!status || meds.length === 0) return null;

  if (status.permission === "denied") {
    return (
      <div
        role="alert"
        className="mx-5 mt-4 rounded-3xl border-2 border-destructive bg-alert-soft p-4 text-xl leading-relaxed"
      >
        <p className="font-extrabold">⚠️ الإشعارات مقفولة</p>
        <p>
          التذكير مش هيرن والتطبيق مقفول. افتح إعدادات الموبايل ← التطبيقات ← دوائي ← الإشعارات،
          وشغّلها.
        </p>
      </div>
    );
  }

  if (status.exact === false) {
    return (
      <div
        role="alert"
        className="mx-5 mt-4 rounded-3xl border-2 border-destructive bg-alert-soft p-4 text-xl leading-relaxed"
      >
        <p className="font-extrabold">⚠️ التذكير ممكن يتأخر</p>
        <p>اسمح للتطبيق بالمنبّهات الدقيقة عشان التذكير يرن في ميعاده بالظبط.</p>
        <button
          onClick={() => openExactAlarmSettings().catch(() => {})}
          className="mt-3 min-h-16 w-full rounded-2xl bg-primary px-4 text-2xl font-extrabold text-primary-foreground"
        >
          ⏰ السماح بالمنبّهات
        </button>
      </div>
    );
  }
  return null;
}
