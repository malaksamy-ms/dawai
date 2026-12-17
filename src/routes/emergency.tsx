import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { actions, useStore } from "@/lib/meds";

export const Route = createFileRoute("/emergency")({
  head: () => ({
    meta: [
      { title: "دوائي — الطوارئ" },
      { name: "description", content: "اتصل بالإسعاف أو بأحد أفراد عائلتك بضغطة واحدة." },
      { property: "og:title", content: "دوائي — الطوارئ" },
      { property: "og:description", content: "اتصل بالإسعاف أو بأحد أفراد عائلتك بضغطة واحدة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Emergency,
});

const field = "mt-2 block min-h-16 w-full rounded-2xl border-2 border-input bg-card px-4 text-[1.3rem] font-bold";

function Emergency() {
  const { emergency } = useStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setName(emergency.name);
    setPhone(emergency.phone);
  }, [emergency.name, emergency.phone]);

  return (
    <div className="space-y-6">
      <h1 className="text-[1.7rem] font-extrabold">🆘 الطوارئ</h1>
      <a href="tel:123" className="flex min-h-28 items-center justify-center rounded-3xl bg-destructive text-[1.8rem] font-extrabold text-destructive-foreground">
        🚑 اتصل بالإسعاف 123
      </a>
      {emergency.phone && (
        <a href={`tel:${emergency.phone}`} className="flex min-h-24 items-center justify-center rounded-3xl bg-primary text-[1.6rem] font-extrabold text-primary-foreground">
          📞 اتصل بـ {emergency.name || emergency.phone}
        </a>
      )}
      <form
        className="space-y-4 rounded-3xl border-2 bg-card p-5"
        onSubmit={(e) => {
          e.preventDefault();
          actions.setEmergency({ name: name.trim(), phone: phone.trim() });
          setSaved(true);
        }}
      >
        <h2 className="text-[1.4rem] font-extrabold">شخص قريب منك</h2>
        <label className="block text-xl font-bold">الاسم
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: ابني أحمد" />
        </label>
        <label className="block text-xl font-bold">رقم التليفون
          <input className={field} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01xxxxxxxxx" />
        </label>
        <button className="min-h-20 w-full rounded-3xl bg-secondary text-[1.4rem] font-extrabold text-secondary-foreground">✅ حفظ</button>
        {saved && <p role="status" className="text-xl font-bold text-secondary">تم الحفظ</p>}
      </form>
    </div>
  );
}
