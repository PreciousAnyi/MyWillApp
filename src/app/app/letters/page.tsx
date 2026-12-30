import { AlertTriangle, Pencil, Plus, UserRound, Users } from "lucide-react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getPlan } from "@/config/plans";
import { formatDate } from "@/lib/format";
import { requireOnboardedUser } from "@/server/auth/session";
import { listLetters } from "@/server/data/letters";
import { listBeneficiaries } from "@/server/data/trustees";
import { DeleteLetterButton } from "./delete-letter-button";

export const metadata: Metadata = { title: "Letters" };

export default async function LettersPage() {
  const { profile } = await requireOnboardedUser();
  const [letters, people] = await Promise.all([listLetters(profile.userId), listBeneficiaries(profile.userId)]);
  const nameOf = new Map(people.map((p) => [p.id, p.fullName]));
  const plan = getPlan(profile.plan);
  const atLimit = plan.maxLetters !== null && letters.length >= plan.maxLetters;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">Letters</h1>
          <p className="mt-1 max-w-xl text-[15px] text-muted">
            Words for the people you love, kept private and only delivered if something happens to you.
          </p>
        </div>
        {letters.length > 0 &&
          (atLimit ? (
            <ButtonLink href="/app/plans" variant="secondary">
              Upgrade to write more
            </ButtonLink>
          ) : (
            <ButtonLink href="/app/letters/new">
              <Plus className="size-5" aria-hidden /> Write a letter
            </ButtonLink>
          ))}
      </div>

      {letters.length === 0 ? (
        <EmptyState
          art="letter"
          title="What would you want them to know?"
          body="A thank you, a story, some advice, or simply that you love them. You can change it whenever you like."
          action={
            <ButtonLink href="/app/letters/new">
              <Plus className="size-5" aria-hidden /> Write your first letter
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {letters.map((l) => (
            <li key={l.id}>
              <Card className="flex h-full flex-col p-5">
                <h2 className="text-lg font-semibold">{l.title}</h2>
                <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-muted">{l.body}</p>
                {l.to === null ? (
                  <p className="mt-3 flex items-center gap-1.5 text-[14px] font-medium text-warning-text">
                    <AlertTriangle className="size-4 shrink-0" aria-hidden /> Nobody will get this. Edit to choose someone.
                  </p>
                ) : (
                  <p className="mt-3 flex items-center gap-1.5 text-[14px] text-muted">
                    {l.to === "all" ? <Users className="size-4 shrink-0" aria-hidden /> : <UserRound className="size-4 shrink-0" aria-hidden />}
                    {l.to === "all" ? "For all your beneficiaries" : `Only for ${nameOf.get(l.to) ?? "someone who is no longer a beneficiary"}`}
                    <span aria-hidden>·</span> {formatDate(l.updatedAt)}
                  </p>
                )}
                <div className="mt-auto flex gap-2 pt-4">
                  <ButtonLink href={`/app/letters/${l.id}`} variant="secondary" size="sm" className="flex-1">
                    <Pencil className="size-4" aria-hidden /> Read or edit
                  </ButtonLink>
                  <DeleteLetterButton id={l.id} title={l.title} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
