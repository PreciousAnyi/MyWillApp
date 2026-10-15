/**
 * Nigerian phone numbers: accepts "+234XXXXXXXXXX", "234XXXXXXXXXX" or "0XXXXXXXXXX"
 * (10 digits after the prefix), with optional spaces/dashes. Normalizes to E.164.
 */
export function normalizeNgPhone(input: string): string | null {
  const cleaned = input.trim().replace(/[\s\-().]/g, "");
  let national: string | null = null;
  if (/^\+234\d{10}$/.test(cleaned)) national = cleaned.slice(4);
  else if (/^234\d{10}$/.test(cleaned)) national = cleaned.slice(3);
  else if (/^0\d{10}$/.test(cleaned)) national = cleaned.slice(1);
  if (!national) return null;
  // Nigerian mobile/landline numbers never start with 0 after the trunk prefix.
  if (national.startsWith("0")) return null;
  return `+234${national}`;
}

export function formatNgPhone(e164: string): string {
  const m = /^\+234(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : e164;
}
