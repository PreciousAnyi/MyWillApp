import type { Metadata } from "next";
import { requireOnboardedUser } from "@/server/auth/session";
import { listBeneficiaries } from "@/server/data/trustees";
import { LetterForm } from "../letter-form";

export const metadata: Metadata = { title: "Write a letter" };

export default async function NewLetterPage() {
  const { profile } = await requireOnboardedUser();
  const people = await listBeneficiaries(profile.userId);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Write a letter</h1>
      <LetterForm id={null} defaults={{ title: "", body: "", to: people.length ? "" : "all" }} people={people} />
    </div>
  );
}
