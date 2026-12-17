import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { formatTime, pad, todaysDoses, useStore } from "@/lib/meds";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "دوائي — الرئيسية" },
      { name: "description", content: "موعد دوائك القادم وما أخذته اليوم في شاشة واحدة بسيطة." },
      { property: "og:title", content: "دوائي — تذكير الأدوية" },
      { property: "og:description", content: "موعد دوائك القادم وما أخذته اليوم في شاشة واحدة بسيطة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const store = useStore();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const doses = now ? todaysDoses(store, now) : [];
  const next = doses.find((d) => d.status === "due" || d.status === "upcoming");
  const taken = doses.filter((d) => d.status === "taken").length;
  const missed = doses.filter((d) => d.status === "missed").length;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border-2 bg-card p-6 text-center">
        <p className="text-xl text-muted-foreground">🕒 الساعة الآن</p>
        <p className="text-[2.4rem] font-extrabold" aria-live="polite">
          {now ? formatTime(`${pad(now.getHours())}:${pad(now.getMinutes())}`) : "—"}
        </p>
      </section>

      <section className="rounded-3xl border-2 border-primary bg-accent p-6">
        <h2 className="text-[1.6rem] font-extrabold">💊 الدواء القادم</h2>
        {next ? (
          <div className="mt-2">
            <p className="text-[1.6rem] font-extrabold text-primary">{next.med.name}</p>
            <p className="text-xl">{next.med.dose} — الساعة {formatTime(next.time)}</p>
          </div>
        ) : (
          <p className="mt-2 text-xl">{store.meds.length ? "لا توجد أدوية أخرى اليوم 👍" : "لم تُضِف أي دواء بعد"}</p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-4">
        <section className="rounded-3xl border-2 bg-success-soft p-5 text-center">
          <p className="text-[2.4rem] font-extrabold text-secondary">{taken}</p>
          <p className="text-xl font-bold">✅ أخذتها اليوم</p>
        </section>
        <section className="rounded-3xl border-2 bg-alert-soft p-5 text-center">
          <p className="text-[2.4rem] font-extrabold text-destructive">{missed}</p>
          <p className="text-xl font-bold">❌ فاتتني</p>
        </section>
      </div>

      <Link to="/medicines" className="flex min-h-24 items-center justify-center rounded-3xl bg-primary text-[1.6rem] font-extrabold text-primary-foreground">
        ➕ إضافة دواء
      </Link>
      <Link to="/family" className="flex min-h-24 items-center justify-center rounded-3xl border-2 border-primary bg-card text-[1.5rem] font-extrabold text-primary">
        👨‍👩‍👧 العيلة — اربط موبايل قريبك
      </Link>
    </div>
  );
}
