import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { actions, formatTime, useStore } from "@/lib/meds";

export const Route = createFileRoute("/medicines")({
  head: () => ({
    meta: [
      { title: "دوائي — الأدوية" },
      { name: "description", content: "أضف أدويتك ومواعيدها بخطوات بسيطة." },
      { property: "og:title", content: "دوائي — الأدوية" },
      { property: "og:description", content: "أضف أدويتك ومواعيدها بخطوات بسيطة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Medicines,
});

const presets = [
  { label: "الصبح", time: "08:00" },
  { label: "الضهر", time: "14:00" },
  { label: "بالليل", time: "21:00" },
];
const field = "mt-2 block min-h-16 w-full rounded-2xl border-2 border-input bg-card px-4 text-[1.3rem] font-bold";

function Medicines() {
  const { meds } = useStore();
  const [name, setName] = useState("");
  const [dose, setDose] = useState("قرص واحد");
  const [times, setTimes] = useState<string[]>(["08:00"]);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");

  const toggle = (t: string) => setTimes((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("من فضلك اكتب اسم الدواء");
    if (!times.length) return setError("من فضلك اختر موعدًا واحدًا على الأقل");
    actions.addMed({ name: name.trim(), dose: dose.trim() || "قرص واحد", times: [...times].sort() });
    setName("");
    setTimes(["08:00"]);
    setError("");
  };

  return (
    <div className="space-y-8">
      <h1 className="text-[1.7rem] font-extrabold">💊 الأدوية</h1>
      <form onSubmit={save} className="space-y-5 rounded-3xl border-2 bg-card p-5">
        <h2 className="text-[1.4rem] font-extrabold">➕ إضافة دواء جديد</h2>
        <label className="block text-xl font-bold">
          اسم الدواء
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: كونكور" />
        </label>
        <label className="block text-xl font-bold">
          الجرعة
          <input className={field} value={dose} onChange={(e) => setDose(e.target.value)} />
        </label>
        <fieldset>
          <legend className="text-xl font-bold">امتى تاخده؟</legend>
          <div className="mt-2 grid grid-cols-3 gap-3">
            {presets.map((p) => (
              <button type="button" key={p.time} aria-pressed={times.includes(p.time)} onClick={() => toggle(p.time)}
                className="min-h-20 rounded-2xl border-2 bg-card text-xl font-bold aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                {p.label}
                <span className="block text-base">{formatTime(p.time)}</span>
              </button>
            ))}
          </div>
          <label className="mt-4 block text-lg font-bold">
            أو اختر وقتًا آخر
            <div className="mt-2 flex gap-3">
              <input type="time" className={field + " mt-0"} value={custom} onChange={(e) => setCustom(e.target.value)} />
              <button type="button" onClick={() => custom && !times.includes(custom) && setTimes([...times, custom])}
                className="min-h-16 shrink-0 rounded-2xl border-2 border-primary px-5 text-xl font-bold text-primary">إضافة</button>
            </div>
          </label>
          {times.filter((t) => !presets.some((p) => p.time === t)).map((t) => (
            <p key={t} className="mt-2 text-lg">🕒 {formatTime(t)} <button type="button" className="text-destructive underline" onClick={() => toggle(t)}>إزالة</button></p>
          ))}
        </fieldset>
        {error && <p role="alert" className="text-xl font-bold text-destructive">{error}</p>}
        <button className="min-h-20 w-full rounded-3xl bg-secondary text-[1.4rem] font-extrabold text-secondary-foreground">✅ حفظ الدواء</button>
      </form>

      <section className="space-y-4">
        <h2 className="text-[1.4rem] font-extrabold">أدويتي ({meds.length})</h2>
        {meds.length === 0 && <p className="text-xl text-muted-foreground">لا توجد أدوية بعد.</p>}
        {meds.map((m) => (
          <article key={m.id} className="rounded-3xl border-2 bg-card p-5">
            <h3 className="text-[1.6rem] font-extrabold text-primary">{m.name}</h3>
            <p className="text-xl">💉 {m.dose}</p>
            <p className="text-xl">🕒 {m.times.map(formatTime).join(" — ")}</p>
            <button onClick={() => confirm(`هل تريد حذف ${m.name}؟`) && actions.removeMed(m.id)}
              className="mt-3 min-h-14 rounded-2xl border-2 border-destructive px-5 text-lg font-bold text-destructive">🗑️ حذف</button>
          </article>
        ))}
      </section>
    </div>
  );
}
