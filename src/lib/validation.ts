import { z } from "zod";
import { isCommonPassword } from "./common-passwords";
import { findSensitive, SENSITIVE_MESSAGES } from "./sensitive-guard";
import { normalizePhone } from "./phone";

// Our CSP forbids eval; tell zod not to probe for it (avoids CSP violation reports).
z.config({ jitless: true });

export function safeText(max: number, opts: { required?: boolean; label?: string } = {}) {
  const base = opts.required
    ? z.string().trim().min(1, `${opts.label ?? "This field"} is required`).max(max, `Keep it under ${max} characters`)
    : z.string().trim().max(max, `Keep it under ${max} characters`);
  return base.superRefine((val, ctx) => {
    const finding = findSensitive(val);
    if (finding) ctx.addIssue({ code: "custom", message: SENSITIVE_MESSAGES[finding] });
  });
}

const optionalSafeText = (max: number) => safeText(max).optional().default("");

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "That password is too long")
  .refine((pw) => !isCommonPassword(pw), "That password is too common. Try a short sentence you'll remember.");

export const emailSchema = z.email("Enter a valid email address").trim().toLowerCase().max(254);

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Tell us your name").max(100),
  email: emailSchema,
  password: passwordSchema,
  acknowledge: z.literal(true, { error: "Please confirm you understand MyWillApp is not a legal will" }),
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(128),
});

export const forgotSchema = z.object({ email: emailSchema });

export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

export const changePasswordSchema = resetSchema;

export const phoneSchema = z
  .string()
  .trim()
  .refine((v) => normalizePhone(v) !== null, "Include the country code, like +44 7700 900123 or +234 803 123 4567");

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Tell us your name").max(100),
  phone: z.union([z.literal(""), phoneSchema]).optional().default(""),
});

export const ASSET_CATEGORIES = [
  { value: "bank_account", label: "Bank account" },
  { value: "fintech_wallet", label: "Fintech wallet" },
  { value: "investment", label: "Investment / Stocks" },
  { value: "mutual_fund", label: "Mutual fund / Savings" },
  { value: "land", label: "Land" },
  { value: "property", label: "House / Property" },
  { value: "vehicle", label: "Vehicle" },
  { value: "business", label: "Business" },
  { value: "insurance_pension", label: "Insurance / Pension" },
  { value: "other", label: "Other" },
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number]["value"];
const categoryValues = ASSET_CATEGORIES.map((c) => c.value) as [AssetCategory, ...AssetCategory[]];

export function categoryLabel(value: string): string {
  return ASSET_CATEGORIES.find((c) => c.value === value)?.label ?? "Other";
}

export const assetSchema = z.object({
  category: z.enum(categoryValues, { error: "Choose a category" }),
  name: safeText(120, { required: true, label: "Name" }),
  institution: optionalSafeText(120),
  identifierHint: optionalSafeText(120),
  estimatedValueNgn: z
    .union([z.literal(""), z.coerce.number().min(0, "Value can't be negative").max(1e13, "That value looks too large")])
    .optional()
    .default(""),
  location: optionalSafeText(300),
  notes: optionalSafeText(4000),
});
export type AssetInput = z.input<typeof assetSchema>;
export type AssetParsed = z.output<typeof assetSchema>;

export const TRUSTEE_ROLES = [
  { value: "beneficiary", label: "Beneficiary", help: "Gets access to your inventory after verification" },
  { value: "verifier", label: "Verifier", help: "Confirms you can no longer respond" },
  { value: "both", label: "Both", help: "Confirms and gets access" },
] as const;
export type TrusteeRole = (typeof TRUSTEE_ROLES)[number]["value"];

export const trusteeSchema = z.object({
  fullName: z.string().trim().min(2, "Enter their full name").max(100),
  relationship: z.string().trim().min(2, "e.g. Wife, Brother, Daughter").max(60),
  phone: phoneSchema,
  email: z.union([z.literal(""), emailSchema]).optional().default(""),
  role: z.enum(["beneficiary", "verifier", "both"]),
});
export type TrusteeInput = z.input<typeof trusteeSchema>;

export const securityQuestionsSchema = z.object({
  items: z
    .array(
      z.object({
        question: z.string().trim().min(5, "Write a question").max(200),
        answer: z.string().trim().min(1, "Add an answer").max(200),
      }),
    )
    .min(3, "Add at least 3 questions")
    .max(5, "You can add up to 5 questions"),
  passphrase: z.union([z.literal(""), z.string().trim().min(4, "Use at least 4 characters").max(200)]).optional().default(""),
});
export type SecurityQuestionsInput = z.input<typeof securityQuestionsSchema>;

export const CHECKIN_INTERVALS = [30, 60, 90] as const;
export const GRACE_PERIODS = [14, 30, 60] as const;

export const checkinSettingsSchema = z.object({
  intervalDays: z.coerce.number().refine((v) => (CHECKIN_INTERVALS as readonly number[]).includes(v), "Choose 30, 60 or 90 days"),
  graceDays: z.coerce.number().refine((v) => (GRACE_PERIODS as readonly number[]).includes(v), "Choose 14, 30 or 60 days"),
  channels: z.array(z.enum(["email", "sms", "whatsapp"])).min(1, "Pick at least one way to reach you"),
});

export const releaseAnswersSchema = z.object({
  token: z.string().min(20).max(200),
  answers: z.array(z.string().max(200)).max(5),
  passphrase: z.string().max(200).optional().default(""),
});

export const letterSchema = z.object({
  title: safeText(120, { required: true, label: "A title" }),
  body: safeText(20_000, { required: true, label: "Your letter" }),
  to: z.string().min(1, "Choose who it's for"),
});
export type LetterInput = z.input<typeof letterSchema>;

export const MAX_PAUSE_DAYS = 180;
export const pauseSchema = z.object({ until: z.iso.date("Choose the day you'll be back") });

export const twoStepCodeSchema = z
  .string()
  .transform((v) => v.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "Enter the 6 numbers from your app"));
