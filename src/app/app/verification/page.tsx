import type { Metadata } from "next";
import { Card, Notice } from "@/components/ui/card";
import { ShieldCheck } from "@/components/ui/icons";
import { requireOnboardedUser } from "@/server/auth/session";
import { listQuestions } from "@/server/data/securityQuestions";
import { QuestionsForm } from "./questions-form";

export const metadata: Metadata = { title: "Security questions" };

export default async function VerificationPage() {
  const { profile } = await requireOnboardedUser();
  const { questions, hasPassphrase } = await listQuestions(profile.userId);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Security questions</h1>
        <p className="mt-1 max-w-xl text-[15px] text-muted">
          Your trusted people will need to answer these before they can see anything. Choose things the people closest to you would know, but a stranger wouldn&apos;t.
        </p>
      </div>
      <Notice tone="success" icon={<ShieldCheck className="size-5 text-success" aria-hidden />}>
        Answers are turned into secure one-way hashes before they&apos;re saved. Even we can&apos;t read them. Capital letters, spaces and punctuation don&apos;t matter.
      </Notice>
      {questions.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold">Your current questions</h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-[15px]">
            {questions.map((q) => (
              <li key={q.id}>{q.question}</li>
            ))}
          </ol>
          <p className="mt-3 text-[14px] text-muted">
            {hasPassphrase ? "Shared passphrase is set." : "No shared passphrase yet."} To change anything, fill in the form below. It replaces the whole set.
          </p>
        </Card>
      )}
      <QuestionsForm existing={questions.map((q) => q.question)} />
    </div>
  );
}
