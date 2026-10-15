/**
 * International phone numbers. Requires a country code ("+44 7700 900123" or "0044 7700 900123"),
 * with optional spaces, dashes, dots or brackets. Normalizes to E.164 (+ then 8 to 15 digits).
 * Numbers without a country code are rejected: "07700…" could be British or Nigerian.
 */
export function normalizePhone(input: string): string | null {
  let cleaned = input.trim().replace(/[\s\-().]/g, "");
  if (cleaned.startsWith("00")) cleaned = `+${cleaned.slice(2)}`;
  if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) return null;
  // A common slip is keeping the local trunk 0 after the country code: "+234 0803…", "+44 07700…".
  const trunk = /^\+(234|44|233|254|27|353|61|64|49|33|39|31|91)0(\d+)$/.exec(cleaned);
  if (trunk) cleaned = `+${trunk[1]}${trunk[2]}`;
  return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
}

export function formatPhone(e164: string): string {
  const ng = /^\+234(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (ng) return `+234 ${ng[1]} ${ng[2]} ${ng[3]}`;
  const uk = /^\+44(\d{4})(\d{6})$/.exec(e164);
  if (uk) return `+44 ${uk[1]} ${uk[2]}`;
  const na = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (na) return `+1 ${na[1]} ${na[2]} ${na[3]}`;
  return e164;
}
