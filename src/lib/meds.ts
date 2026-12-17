import { useSyncExternalStore } from "react";

export type Med = { id: string; name: string; dose: string; times: string[] };
export type LogEntry = { key: string; medId: string; name: string; dose: string; date: string; time: string; takenAt: number };
type Settings = { largeText: boolean; highContrast: boolean };
type State = {
  meds: Med[];
  log: LogEntry[];
  snoozed: Record<string, number>;
  settings: Settings;
  emergency: { name: string; phone: string };
};

const KEY = "dawai-state-v1";
const empty: State = {
  meds: [],
  log: [],
  snoozed: {},
  settings: { largeText: false, highContrast: false },
  emergency: { name: "", phone: "" },
};
let state: State = empty;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...empty, ...(JSON.parse(raw) as Partial<State>) };
  } catch {
    /* ignore */
  }
}
function set(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  load();
  listeners.add(l);
  queueMicrotask(l);
  return () => listeners.delete(l);
}
export function useStore(): State {
  return useSyncExternalStore(subscribe, () => (load(), state), () => empty);
}

export const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const doseKey = (medId: string, date: string, time: string) => `${medId}|${date}|${time}`;
export const toMinutes = (t: string) => {
  const [h, m] = t.split(":");
  return Number(h ?? 0) * 60 + Number(m ?? 0);
};

export function formatTime(t: string) {
  const mins = toMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h < 12 ? "صباحًا" : "مساءً";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${period}`;
}

/** Minutes after the scheduled time before an untaken dose counts as missed. */
export const MISSED_AFTER_MIN = 60;

export type Dose = { med: Med; time: string; key: string; status: "taken" | "missed" | "due" | "upcoming" };

export function todaysDoses(s: Pick<State, "meds" | "log">, now: Date): Dose[] {
  const date = dateKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const taken = new Set(s.log.map((l) => l.key));
  const list: Dose[] = [];
  for (const med of s.meds) {
    for (const time of med.times) {
      const key = doseKey(med.id, date, time);
      const t = toMinutes(time);
      const status = taken.has(key)
        ? "taken"
        : nowMin - t > MISSED_AFTER_MIN
          ? "missed"
          : nowMin >= t
            ? "due"
            : "upcoming";
      list.push({ med, time, key, status });
    }
  }
  return list.sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
}

export const actions = {
  addMed(m: Omit<Med, "id">) {
    set({ ...state, meds: [...state.meds, { ...m, id: `${Date.now()}` }] });
  },
  removeMed(id: string) {
    set({ ...state, meds: state.meds.filter((m) => m.id !== id) });
  },
  take(med: Med, time: string, now = new Date()) {
    const date = dateKey(now);
    const key = doseKey(med.id, date, time);
    if (state.log.some((l) => l.key === key)) return;
    set({
      ...state,
      log: [{ key, medId: med.id, name: med.name, dose: med.dose, date, time, takenAt: now.getTime() }, ...state.log],
    });
  },
  snooze(key: string, minutes = 10) {
    set({ ...state, snoozed: { ...state.snoozed, [key]: Date.now() + minutes * 60000 } });
  },
  setSettings(p: Partial<Settings>) {
    set({ ...state, settings: { ...state.settings, ...p } });
  },
  setEmergency(e: { name: string; phone: string }) {
    set({ ...state, emergency: e });
  },
};

export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ar-EG";
  u.rate = 0.85;
  window.speechSynthesis.speak(u);
}
export function vibrate() {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate([400, 200, 400, 200, 400]);
}
