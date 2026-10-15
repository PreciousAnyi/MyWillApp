export function normalizeAnswer(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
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
export const REQUIRED_CORRECT_RATIO = 0.75;
