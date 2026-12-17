import { Link } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { actions, useStore } from "@/lib/meds";
import { ReminderWatcher } from "./ReminderWatcher";
import { InstallButton } from "./InstallButton";
import { NativeReminders } from "./NativeReminders";
import { FamilySync } from "./FamilySync";

const nav = [
  { to: "/", label: "الرئيسية", icon: "🏠" },
  { to: "/medicines", label: "الأدوية", icon: "💊" },
  { to: "/history", label: "السجل", icon: "📋" },
  { to: "/emergency", label: "الطوارئ", icon: "🆘" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { settings } = useStore();
  useEffect(() => {
    document.documentElement.classList.toggle("large", settings.largeText);
    document.documentElement.classList.toggle("contrast", settings.highContrast);
  }, [settings]);

  const toggle = "min-h-14 rounded-2xl border-2 px-4 text-lg font-bold aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:border-primary bg-card";
  return (
    <div className="safe-top safe-pb mx-auto flex min-h-screen max-w-2xl flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <span className="text-2xl font-extrabold text-primary">💊 دوائي</span>
        <div className="flex gap-2">
          <button className={toggle} aria-pressed={settings.largeText} onClick={() => actions.setSettings({ largeText: !settings.largeText })}>
            أ+ تكبير الخط
          </button>
          <button className={toggle} aria-pressed={settings.highContrast} onClick={() => actions.setSettings({ highContrast: !settings.highContrast })}>
            ◐ وضوح أعلى
          </button>
        </div>
      </header>
      <InstallButton />
      <NativeReminders />
      <FamilySync />
      <main className="flex-1 px-5 py-6">{children}</main>
      <nav aria-label="القائمة الرئيسية" className="safe-bottom fixed inset-x-0 bottom-0 border-t-2 bg-card">
        <ul className="mx-auto grid max-w-2xl grid-cols-4">
          {nav.map((n) => (
            <li key={n.to}>
              <Link
                to={n.to}
                activeOptions={{ exact: true }}
                className="flex min-h-24 flex-col items-center justify-center gap-1 text-xl font-bold text-muted-foreground data-[status=active]:bg-accent data-[status=active]:text-primary"
              >
                <span aria-hidden className="text-3xl">{n.icon}</span>
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <ReminderWatcher />
    </div>
  );
}
