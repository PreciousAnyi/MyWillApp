import { describe, expect, it } from "vitest";
import { evaluate, reminderOffsets, type EngineProfile, type SentStage } from "@/server/engine/stateMachine";

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-01-01T09:00:00Z");
const at = (days: number, hours = 0) => new Date(T0.getTime() + days * DAY + hours * 3600_000);

const profile = (over: Partial<EngineProfile> = {}): EngineProfile => ({
  status: "active",
  lastCheckinAt: T0,
  createdAt: T0,
  intervalDays: 90,
  graceDays: 30,
  ...over,
});

/** Runs the machine like the engine does: hourly, recording what was "sent". */
function simulate(p: EngineProfile, untilDays: number) {
  const sent: SentStage[] = [];
  const timeline: Array<{ day: number; stage: string; status: string }> = [];
  let status = p.status;
  for (let h = 0; h <= untilDays * 24; h++) {
    const now = at(0, h);
    const d = evaluate({ ...p, status }, sent, now);
    for (const a of d.actions) {
      sent.push({ stage: a.stage, cycleDueAt: d.cycleDueAt });
      timeline.push({ day: Math.floor(h / 24), stage: a.stage, status: d.status });
    }
    status = d.status;
  }
  return { timeline, status };
}

describe("state machine", () => {
  it("does nothing before the interval elapses", () => {
    for (const day of [0, 1, 45, 89]) {
      const d = evaluate(profile(), [], at(day, 23));
      expect(d.status).toBe("active");
      expect(d.actions).toEqual([]);
    }
    expect(evaluate(profile(), [], at(89, 23)).nextEventAt).toEqual(at(90));
  });

  it("uses createdAt when the user has never checked in", () => {
    const d = evaluate(profile({ lastCheckinAt: null, createdAt: at(10) }), [], at(95));
    expect(d.status).toBe("active");
  });

  it("starts reminding exactly when the interval elapses", () => {
    const d = evaluate(profile(), [], at(90));
    expect(d.status).toBe("reminding");
    expect(d.actions).toEqual([{ type: "remind_owner", stage: "reminder_d0" }]);
  });

  it("sends reminders at day 0, +3, +7 then weekly, and only once each", () => {
    // 90-day interval, 60-day grace: warning starts at grace day 53.
    const { timeline } = simulate(profile({ graceDays: 60 }), 90 + 52);
    const reminders = timeline.filter((t) => t.stage.startsWith("reminder"));
    expect(reminders.map((r) => [r.day, r.stage])).toEqual([
      [90, "reminder_d0"],
      [93, "reminder_d3"],
      [97, "reminder_d7"],
      [104, "reminder_d14"],
      [111, "reminder_d21"],
      [118, "reminder_d28"],
      [125, "reminder_d35"],
      [132, "reminder_d42"],
      [139, "reminder_d49"],
    ]);
  });

  it("never sends a stage before its time has elapsed", () => {
    expect(evaluate(profile(), [{ stage: "reminder_d0", cycleDueAt: at(90) }], at(92, 23)).actions).toEqual([]);
    expect(evaluate(profile(), [{ stage: "reminder_d0", cycleDueAt: at(90) }], at(93)).actions).toEqual([
      { type: "remind_owner", stage: "reminder_d3" },
    ]);
  });

  it("does not back-fill missed reminders (only the latest due stage)", () => {
    const d = evaluate(profile(), [], at(98));
    expect(d.actions).toEqual([{ type: "remind_owner", stage: "reminder_d7" }]);
  });

  it("enters warning in the last 7 days of grace: daily owner warnings + one trustee alert", () => {
    // grace 30 -> warning starts at day 90+23 = 113, release at day 120.
    const d = evaluate(profile(), [], at(113));
    expect(d.status).toBe("warning");
    expect(d.actions).toEqual([
      { type: "warn_owner", stage: "warning_day_0" },
      { type: "notify_trustees_unreachable", stage: "trustee_warning" },
    ]);

    const { timeline } = simulate(profile(), 119);
    const warnings = timeline.filter((t) => t.status === "warning");
    expect(warnings.filter((w) => w.stage.startsWith("warning_day")).map((w) => w.day)).toEqual([113, 114, 115, 116, 117, 118, 119]);
    expect(warnings.filter((w) => w.stage === "trustee_warning")).toHaveLength(1);
  });

  it("releases exactly once when grace expires", () => {
    const d = evaluate(profile(), [], at(120));
    expect(d.status).toBe("released");
    expect(d.actions).toEqual([{ type: "release", stage: "release" }]);

    const { timeline, status } = simulate(profile(), 140);
    expect(status).toBe("released");
    expect(timeline.filter((t) => t.stage === "release")).toHaveLength(1);
    expect(timeline.find((t) => t.stage === "release")?.day).toBe(120);
  });

  it("stays released with no further actions until the owner checks in", () => {
    const d = evaluate(profile({ status: "released" }), [], at(200));
    expect(d.status).toBe("released");
    expect(d.actions).toEqual([]);
  });

  it("a check-in at any stage resets everything to active", () => {
    for (const day of [95, 115, 125]) {
      // Owner checks in on `day`: lastCheckinAt moves, status resets (as recordCheckin does).
      const after = profile({ lastCheckinAt: at(day), status: "active" });
      const old: SentStage[] = [
        { stage: "reminder_d0", cycleDueAt: at(90) },
        { stage: "warning_day_0", cycleDueAt: at(90) },
      ];
      const d = evaluate(after, old, at(day, 1));
      expect(d.status).toBe("active");
      expect(d.actions).toEqual([]);
      expect(d.cycleDueAt).toEqual(at(day + 90));
    }
  });

  it("a new cycle after check-in sends its own reminders (stages are per cycle)", () => {
    const after = profile({ lastCheckinAt: at(100) });
    const old: SentStage[] = [{ stage: "reminder_d0", cycleDueAt: at(90) }];
    expect(evaluate(after, old, at(190)).actions).toEqual([{ type: "remind_owner", stage: "reminder_d0" }]);
  });

  it("is idempotent: evaluating twice at the same instant sends nothing new", () => {
    for (const day of [90, 93, 113, 116, 120]) {
      const sent: SentStage[] = [];
      const first = evaluate(profile(), sent, at(day, 5));
      first.actions.forEach((a) => sent.push({ stage: a.stage, cycleDueAt: first.cycleDueAt }));
      expect(first.actions.length).toBeGreaterThan(0);
      const second = evaluate(profile(), sent, at(day, 5));
      expect(second.actions).toEqual([]);
      expect(second.status).toBe(first.status);
    }
  });

  it("respects other intervals and grace periods (30 / 14)", () => {
    const p = profile({ intervalDays: 30, graceDays: 14 });
    expect(evaluate(p, [], at(29)).status).toBe("active");
    expect(evaluate(p, [], at(30)).status).toBe("reminding");
    expect(evaluate(p, [], at(37)).status).toBe("warning"); // 30+14-7
    expect(evaluate(p, [], at(44)).status).toBe("released");
    expect(reminderOffsets(7)).toEqual([0, 3]);
  });
});
