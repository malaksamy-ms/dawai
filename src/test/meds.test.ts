import { describe, expect, it } from "vitest";
import { todaysDoses, doseKey, dateKey } from "@/lib/meds";

const med = { id: "1", name: "أسبرين", dose: "قرص", times: ["08:00", "20:00"] };
describe("todaysDoses", () => {
  it("marks a dose missed more than an hour after its time, and taken when logged", () => {
    const now = new Date(2026, 0, 1, 9, 30);
    const d = todaysDoses({ meds: [med], log: [] }, now);
    expect(d.map((x) => x.status)).toEqual(["missed", "upcoming"]);
    const key = doseKey("1", dateKey(now), "08:00");
    const log = [{ key, medId: "1", name: "", dose: "", date: "", time: "08:00", takenAt: 0 }];
    expect(todaysDoses({ meds: [med], log }, now)[0]?.status).toBe("taken");
  });
});
