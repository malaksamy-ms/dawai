import { useEffect, useState } from "react";
import { actions, formatTime, speak, todaysDoses, useStore, vibrate, type Dose } from "@/lib/meds";

export function ReminderWatcher() {
  const store = useStore();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(id);
  }, []);

  const due: Dose | undefined = now
    ? todaysDoses(store, now).find((d) => d.status === "due" && (store.snoozed[d.key] ?? 0) < now.getTime())
    : undefined;

  const text = due ? `حان موعد دواء ${due.med.name}. الجرعة: ${due.med.dose}` : "";
  useEffect(() => {
    if (!text) return;
    vibrate();
    speak(text);
  }, [text]);

  if (!due) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="rem-title" className="fixed inset-0 z-50 flex items-center justify-center bg-background p-5">
      <div className="w-full max-w-xl space-y-6 text-center">
        <p className="text-2xl font-bold text-primary">🔔 وقت الدواء</p>
        <h1 id="rem-title" className="text-[2.2rem] leading-tight font-extrabold">💊 {due.med.name}</h1>
        <p className="text-[2rem] font-bold">💉 {due.med.dose}</p>
        <p className="text-[2rem] font-bold">🕒 {formatTime(due.time)}</p>
        <button onClick={() => speak(text)} className="min-h-14 rounded-2xl border-2 bg-card px-6 text-xl font-bold">
          🔊 اسمع التذكير
        </button>
        <div className="grid gap-4">
          <button onClick={() => actions.take(due.med, due.time)} className="min-h-24 rounded-3xl bg-secondary text-[1.6rem] font-extrabold text-secondary-foreground">
            ✅ أخذت الدواء
          </button>
          <button onClick={() => actions.snooze(due.key, 10)} className="min-h-24 rounded-3xl border-4 border-primary bg-card text-[1.6rem] font-extrabold text-primary">
            ⏰ ذكرني بعد قليل
          </button>
        </div>
      </div>
    </div>
  );
}
