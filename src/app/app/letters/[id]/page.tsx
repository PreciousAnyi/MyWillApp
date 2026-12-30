import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOnboardedUser } from "@/server/auth/session";
import { getLetter } from "@/server/data/letters";
import { listBeneficiaries } from "@/server/data/trustees";
import { LetterForm } from "../letter-form";

export const metadata: Metadata = { title: "Your letter" };

export default async function EditLetterPage({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireOnboardedUser();
  const { id } = await params;
  const [letter, people] = await Promise.all([getLetter(profile.userId, id), listBeneficiaries(profile.userId)]);
  if (!letter) notFound();
  const to = letter.to === "all" || people.some((p) => p.id === letter.to) ? letter.to! : "";
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Your letter</h1>
      <LetterForm id={letter.id} defaults={{ title: letter.title, body: letter.body, to }} people={people} />
    </div>
  );
}
