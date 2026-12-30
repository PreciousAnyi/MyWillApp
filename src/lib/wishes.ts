import { z } from "zod";
import { safeText } from "./validation";

export const WISH_FIELDS = [
  { key: "service", label: "Burial or funeral", help: "Burial or cremation, church, mosque or somewhere else.", placeholder: "e.g. A simple service at St. Mary's, then home to Nnewi." },
  { key: "restingPlace", label: "Resting place", help: "Where you'd like to be laid to rest.", placeholder: "e.g. The family compound in Umudim, beside my father." },
  { key: "peopleToTell", label: "People to tell first", help: "Names and how to reach them.", placeholder: "e.g. Uncle Obi, my choir leader Mrs Cole, the Lagos alumni group." },
  { key: "papers", label: "Where important papers are", help: "Your will, your lawyer, birth and marriage certificates, land papers.", placeholder: "e.g. Brown envelope in the bedroom safe. My lawyer is Barrister Eze in Surulere." },
  { key: "care", label: "Children, parents and pets", help: "Who should look after the people and animals who depend on you.", placeholder: "e.g. My sister Ngozi has agreed to look after the children." },
  { key: "anythingElse", label: "Anything else", help: "Songs, colours, things you would not want.", placeholder: "e.g. Please don't borrow money for a big party." },
] as const;

export type WishKey = (typeof WISH_FIELDS)[number]["key"];
export type Wishes = Record<WishKey, string>;

const field = safeText(2000).optional().default("");
export const wishesSchema = z.object({
  service: field,
  restingPlace: field,
  peopleToTell: field,
  papers: field,
  care: field,
  anythingElse: field,
});
export type WishesInput = z.input<typeof wishesSchema>;

export const EMPTY_WISHES: Wishes = { service: "", restingPlace: "", peopleToTell: "", papers: "", care: "", anythingElse: "" };

export function hasWishes(w: Wishes | null | undefined): w is Wishes {
  return Boolean(w && Object.values(w).some((v) => v.trim()));
}
