import { createFileRoute } from "@tanstack/react-router";
import { formatTime, useStore } from "@/lib/meds";

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "دوائي — السجل" },
      { name: "description", content: "سجل الأدوية التي أخذتها." },
      { property: "og:title", content: "دوائي — السجل" },
      { property: "og:description", content: "سجل الأدوية التي أخذتها." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: History,
});

function History() {
  const { log } = useStore();
  return (
    <div className="space-y-5">
      <h1 className="text-[1.7rem] font-extrabold">📋 السجل</h1>
      {log.length === 0 && <p className="text-xl text-muted-foreground">لم تسجّل أي دواء بعد.</p>}
      <ul className="space-y-4">
        {log.slice(0, 100).map((l) => (
          <li key={l.key} className="rounded-3xl border-2 bg-card p-5">
            <p className="text-[1.5rem] font-extrabold">✅ {l.name}</p>
            <p className="text-xl">{l.dose} — موعده {formatTime(l.time)}</p>
            <p className="text-lg text-muted-foreground">
              {new Date(l.takenAt).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
