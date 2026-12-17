import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useStore, formatTime } from "@/lib/meds";
import {
  REASON_CHOICES,
  apiConfigured,
  fetchPatientStatus,
  sendReason,
  setupRelativePush,
  syncPatient,
  useFamily,
  type ServerAlert,
} from "@/lib/family";

/**
 * شغّال في الخلفية طول ما التطبيق مفتوح:
 * - لو المستخدم مفعّل "حد يتابعني": يرفع الجدول والجرعات للسيرفر، ويسأله "ليه فاتتك الجرعة؟".
 * - لو المستخدم بيتابع حد: يسجّل الموبايل لاستقبال الإشعارات ويفتح شاشة العيلة لما يضغط على إشعار.
 * (اكتشاف الجرعة الفايتة نفسه بيحصل على السيرفر، فبيشتغل حتى لو التطبيق مقفول.)
 */
export function FamilySync() {
  const { meds, log } = useStore();
  const fam = useFamily();
  const navigate = useNavigate();
  const [pending, setPending] = useState<ServerAlert[]>([]);
  const [busy, setBusy] = useState(false);
  const latest = useRef({ meds, log });
  latest.current = { meds, log };

  const signature = JSON.stringify([
    meds.map((m) => [m.id, m.name, m.dose, m.times]),
    log.length,
    log[0]?.key ?? "",
  ]);
  const patientId = fam.patient?.id;

  useEffect(() => {
    if (!patientId || !apiConfigured()) return;
    let cancelled = false;
    const run = async () => {
      try {
        await syncPatient(latest.current.meds, latest.current.log);
        const st = await fetchPatientStatus();
        if (!cancelled) setPending(st.pending);
      } catch (e) {
        console.warn("family sync failed", e);
      }
    };
    const debounce = setTimeout(run, 800);
    const every = setInterval(run, 5 * 60 * 1000);
    const onVisible = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(debounce);
      clearInterval(every);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [patientId, signature]);

  const relativeId = fam.relative?.id;
  useEffect(() => {
    if (!relativeId || !apiConfigured()) return;
    setupRelativePush((opened) => {
      if (opened) navigate({ to: "/family" }).catch(() => {});
    }).catch((e) => console.warn("push setup failed", e));
  }, [relativeId, navigate]);

  const first = pending[0];
  if (!first) return null;
  return (
    <div
      role="alert"
      className="mx-5 mt-4 rounded-3xl border-2 border-destructive bg-alert-soft p-4 text-xl leading-relaxed"
    >
      <p className="font-extrabold">⚠️ فاتتك جرعة {first.medName}</p>
      <p>ميعادها كان {formatTime(first.time)}. قريبك اتبلّغ. قوله ليه:</p>
      <div className="mt-3 grid gap-3">
        {REASON_CHOICES.map((r) => (
          <button
            key={r.code}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await sendReason(first.id, r.code);
                setPending((p) => p.filter((a) => a.id !== first.id));
              } catch (e) {
                console.warn(e);
              } finally {
                setBusy(false);
              }
            }}
            className="min-h-16 rounded-2xl border-2 bg-card px-4 text-xl font-extrabold disabled:opacity-60"
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  );
}
