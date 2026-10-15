/**
 * Guards free-text fields against secrets we must never store:
 * payment card numbers (13-19 digits passing Luhn) and BVN/NIN (11 digits near those words).
 * Runs on the client for instant feedback AND on the server (authoritative).
 */

export type SensitiveFinding = "card_number" | "bvn_nin";

export const SENSITIVE_MESSAGES: Record<SensitiveFinding, string> = {
  card_number:
    "This looks like a card number. Please remove it. Record where the asset is, not the keys.",
  bvn_nin:
    "This looks like a BVN or NIN. Please remove it. MyWillApp never stores BVN or NIN.",
};

export function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

interface DigitRun {
  digits: string;
  start: number;
  end: number;
  precededByPlus: boolean;
}

/** Maximal runs of digits where single spaces or dashes may separate groups. */
function digitRuns(text: string): DigitRun[] {
  const runs: DigitRun[] = [];
  const re = /\d(?:[ -]?\d)*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    runs.push({
      digits: m[0].replace(/[ -]/g, ""),
      start: m.index,
      end: m.index + m[0].length,
      precededByPlus: m.index > 0 && text[m.index - 1] === "+",
    });
  }
  return runs;
}

const ID_WORDS = /\b(bvn|nin|bank verification number|national identification number|national id(?:entity)? number)\b/gi;
const NEARBY_CHARS = 40;

export function findSensitive(text: string | null | undefined): SensitiveFinding | null {
  if (!text) return null;
  const runs = digitRuns(text);

  for (const run of runs) {
    const len = run.digits.length;
    if (len >= 13 && len <= 19 && luhnValid(run.digits)) {
      // Nigerian phone numbers in international form (+234 803 123 4567) are 13 digits
      // and pass Luhn ~10% of the time. They are not card numbers.
      const looksLikeNgPhone = len === 13 && run.digits.startsWith("234");
      if (!looksLikeNgPhone && !run.precededByPlus) return "card_number";
    }
  }

  const idWordPositions: Array<[number, number]> = [];
  let w: RegExpExecArray | null;
  ID_WORDS.lastIndex = 0;
  while ((w = ID_WORDS.exec(text)) !== null) idWordPositions.push([w.index, w.index + w[0].length]);
  if (idWordPositions.length > 0) {
    for (const run of runs) {
      if (run.digits.length !== 11) continue;
      const near = idWordPositions.some(
        ([s, e]) => Math.abs(run.start - e) <= NEARBY_CHARS || Math.abs(s - run.end) <= NEARBY_CHARS,
      );
      if (near) return "bvn_nin";
    }
  }
  return null;
}

/** Returns the first problem across several fields, keyed by field name. */
export function findSensitiveInFields<T extends Record<string, unknown>>(
  fields: T,
): { field: keyof T; finding: SensitiveFinding } | null {
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value !== "string") continue;
    const finding = findSensitive(value);
    if (finding) return { field: key as keyof T, finding };
  }
  return null;
}
