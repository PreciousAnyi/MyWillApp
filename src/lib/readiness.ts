/** What an owner should look at next. Pure, so it's easy to test. */
import { DAY_MS } from "./format";

export const STALE_AFTER_DAYS = 180;

export interface ReadinessInput {
  assets: Array<{ id: string; name: string; reviewedAt: Date; sharing: { all: boolean; trusteeIds?: string[] } }>;
  trustees: Array<{ id: string; fullName: string; role: string; inviteStatus: string }>;
  letters: Array<{ title: string; to: string | null }>;
}

export interface ReadinessItem {
  key: string;
  tone: "warning" | "info";
  text: string;
  href: string;
  action: string;
}

const first = (n: string) => n.split(" ")[0] ?? n;

export function readiness(input: ReadinessInput, now = new Date()): ReadinessItem[] {
  const out: ReadinessItem[] = [];
  const beneficiaries = input.trustees.filter((t) => t.role !== "verifier");

  if (input.trustees.length > 0 && beneficiaries.length === 0 && (input.assets.length > 0 || input.letters.length > 0)) {
    out.push({ key: "no-beneficiary", tone: "warning", text: "Nobody can receive what you've recorded yet. Your trusted people are all verifiers.", href: "/app/trustees", action: "Choose a beneficiary" });
  }
  for (const t of input.trustees.filter((t) => t.inviteStatus === "declined")) {
    out.push({ key: `declined-${t.id}`, tone: "warning", text: `${t.fullName} said they can't be your trusted person.`, href: "/app/trustees", action: "Choose someone else" });
  }
  const orphaned = input.assets.filter((a) => !a.sharing.all && (a.sharing.trusteeIds?.length ?? 0) === 0);
  if (orphaned.length === 1) {
    out.push({ key: "orphan-asset", tone: "warning", text: `${orphaned[0]!.name} isn't shared with anyone.`, href: `/app/assets/${orphaned[0]!.id}/edit`, action: "Choose who gets it" });
  } else if (orphaned.length > 1) {
    out.push({ key: "orphan-asset", tone: "warning", text: `${orphaned.length} assets aren't shared with anyone.`, href: "/app/assets", action: "See your assets" });
  }
  if (input.letters.some((l) => l.to === null)) {
    out.push({ key: "orphan-letter", tone: "warning", text: "A letter has nobody to go to, because that person was removed.", href: "/app/letters", action: "Choose who it's for" });
  }
  const stale = input.assets.filter((a) => now.getTime() - a.reviewedAt.getTime() > STALE_AFTER_DAYS * DAY_MS);
  if (stale.length > 0) {
    out.push({
      key: "stale",
      tone: "info",
      text: stale.length === 1 ? `You haven't checked ${stale[0]!.name} for over 6 months.` : `You haven't checked ${stale.length} of your assets for over 6 months.`,
      href: "/app/assets",
      action: "Review",
    });
  }
  const unasked = input.trustees.filter((t) => t.inviteStatus === "none");
  if (unasked.length > 0) {
    out.push({
      key: "unasked",
      tone: "info",
      text: unasked.length === 1 ? `${first(unasked[0]!.fullName)} doesn't know you've chosen them.` : `${unasked.length} people don't know you've chosen them.`,
      href: "/app/trustees",
      action: "Ask if they're willing",
    });
  }
  return out;
}
