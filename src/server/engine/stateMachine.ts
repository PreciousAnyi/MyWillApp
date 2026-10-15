/**
 * The dead man's switch, as a pure function. No I/O, no clock: the caller passes `now`.
 *
 *   active ──(interval elapsed)──▶ reminding ──(last 7 days of grace)──▶ warning ──(grace over)──▶ released
 *      ▲                                                                                              │
 *      └──────────────────────────── owner checks in (any stage, cancels everything) ◀────────────────┘
 *
 * Timeline for one cycle (dueAt = lastCheckin + interval, graceEnd = dueAt + grace):
 *   reminding: owner reminders at dueAt + 0, +3, +7 days, then every 7 days, on chosen channels
 *   warning:   from graceEnd - 7 days, one reminder per day on ALL channels,
 *              and trustees are told (once) the owner hasn't responded
 *   released:  at graceEnd, trustees receive their release links (once)
 *
 * Idempotency: every send is keyed by (cycleDueAt, stage). The caller passes the stages
 * already logged for this cycle, so running twice at the same instant sends nothing new.
 * Only the most recent due stage is sent; missed older stages are never back-filled.
 */
import { DAY_MS } from "@/lib/format";

export type ProfileStatus = "active" | "reminding" | "warning" | "released";

export interface EngineProfile {
  status: ProfileStatus;
  lastCheckinAt: Date | null;
  /** Used as the starting point when the owner has never checked in. */
  createdAt: Date;
  intervalDays: number;
  graceDays: number;
}

export interface SentStage {
  stage: string;
  cycleDueAt: Date;
}

export type EngineAction =
  | { type: "remind_owner"; stage: string }
  | { type: "warn_owner"; stage: string }
  | { type: "notify_trustees_unreachable"; stage: "trustee_warning" }
  | { type: "release"; stage: "release" };

export interface Decision {
  status: ProfileStatus;
  cycleDueAt: Date;
  warningStartsAt: Date;
  graceEndsAt: Date;
  /** When the engine next has something to do (for display and next_reminder_at). */
  nextEventAt: Date | null;
  actions: EngineAction[];
}

export const WARNING_WINDOW_DAYS = 7;

/** Reminder offsets in days after dueAt: 0, 3, 7, 14, 21, ... */
export function reminderOffsets(untilDayExclusive: number): number[] {
  const out: number[] = [];
  for (const d of [0, 3, 7]) if (d < untilDayExclusive) out.push(d);
  for (let d = 14; d < untilDayExclusive; d += 7) out.push(d);
  return out;
}

export function cycleTimes(p: Pick<EngineProfile, "lastCheckinAt" | "createdAt" | "intervalDays" | "graceDays">) {
  const base = p.lastCheckinAt ?? p.createdAt;
  const cycleDueAt = new Date(base.getTime() + p.intervalDays * DAY_MS);
  const graceEndsAt = new Date(cycleDueAt.getTime() + p.graceDays * DAY_MS);
  const warningDays = Math.min(WARNING_WINDOW_DAYS, p.graceDays);
  const warningStartsAt = new Date(graceEndsAt.getTime() - warningDays * DAY_MS);
  return { cycleDueAt, graceEndsAt, warningStartsAt };
}

export function evaluate(profile: EngineProfile, sent: SentStage[], now: Date): Decision {
  const { cycleDueAt, graceEndsAt, warningStartsAt } = cycleTimes(profile);
  const sentThisCycle = new Set(
    sent.filter((s) => s.cycleDueAt.getTime() === cycleDueAt.getTime()).map((s) => s.stage),
  );
  const base = { cycleDueAt, warningStartsAt, graceEndsAt };
  const t = now.getTime();

  // Released stays released until the owner checks in (which resets lastCheckinAt and status).
  if (profile.status === "released") {
    return { ...base, status: "released", nextEventAt: null, actions: [] };
  }

  // 1. Interval not yet elapsed: nothing to do.
  if (t < cycleDueAt.getTime()) {
    return { ...base, status: "active", nextEventAt: cycleDueAt, actions: [] };
  }

  // 4. Grace expired: release (exactly once per cycle).
  if (t >= graceEndsAt.getTime()) {
    const actions: EngineAction[] = sentThisCycle.has("release") ? [] : [{ type: "release", stage: "release" }];
    return { ...base, status: "released", nextEventAt: null, actions };
  }

  // 3. Warning window: daily owner warnings on all channels + one trustee heads-up.
  if (t >= warningStartsAt.getTime()) {
    const dayIndex = Math.floor((t - warningStartsAt.getTime()) / DAY_MS);
    const stage = `warning_day_${dayIndex}`;
    const actions: EngineAction[] = [];
    if (!sentThisCycle.has(stage)) actions.push({ type: "warn_owner", stage });
    if (!sentThisCycle.has("trustee_warning")) {
      actions.push({ type: "notify_trustees_unreachable", stage: "trustee_warning" });
    }
    const nextDay = new Date(warningStartsAt.getTime() + (dayIndex + 1) * DAY_MS);
    const nextEventAt = nextDay.getTime() < graceEndsAt.getTime() ? nextDay : graceEndsAt;
    return { ...base, status: "warning", nextEventAt, actions };
  }

  // 2. Reminding: send the most recent due reminder if it hasn't gone out.
  const elapsedDays = Math.floor((t - cycleDueAt.getTime()) / DAY_MS);
  const warningDay = Math.round((warningStartsAt.getTime() - cycleDueAt.getTime()) / DAY_MS);
  const offsets = reminderOffsets(warningDay);
  const due = offsets.filter((d) => d <= elapsedDays);
  const latest = due[due.length - 1];
  const actions: EngineAction[] = [];
  if (latest !== undefined) {
    const stage = `reminder_d${latest}`;
    if (!sentThisCycle.has(stage)) actions.push({ type: "remind_owner", stage });
  }
  const nextOffset = offsets.find((d) => d > elapsedDays);
  const nextEventAt =
    nextOffset !== undefined ? new Date(cycleDueAt.getTime() + nextOffset * DAY_MS) : warningStartsAt;
  return { ...base, status: "reminding", nextEventAt, actions };
}
