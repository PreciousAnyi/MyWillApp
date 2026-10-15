/**
 * Normalizes a security-question answer before hashing/verifying:
 * lowercase, trim, strip punctuation, collapse whitespace.
 * "  Mrs. Adebayo-Okon! " -> "mrs adebayookon"
 */
export function normalizeAnswer(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip accents (e.g. Yoruba tone marks)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const SUGGESTED_QUESTIONS = [
  "What was the name of your primary school?",
  "Who was your favourite teacher?",
  "What was your childhood nickname?",
  "What is the name of your hometown or village?",
  "What was the name of your first pet?",
  "What street did you grow up on?",
  "What was the first name of your best friend in secondary school?",
  "What is your mother's maiden name?",
] as const;

export const FAMILY_PASSPHRASE_LABEL = "Family passphrase";
/** Fraction of answers that must match during release verification. */
export const REQUIRED_CORRECT_RATIO = 0.75;
