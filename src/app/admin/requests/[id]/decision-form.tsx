"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { decideAction } from "../../actions";

export function DecisionForm({ id, ready }: { id: string; ready: boolean }) {
  const [note, setNote] = useState("");
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  const decide = (approve: boolean) =>
    start(async () => {
      const res = await decideAction({ id, approve, note });
      if (res.ok) {
        toast.success(res.message ?? "Saved.");
        router.refresh();
      } else toast.error(res.error);
    });

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Decision</h2>
      {!ready && <p className="text-[15px] text-muted">Approval unlocks once enough trusted people have verified and uploaded evidence. You can reject at any time.</p>}
      <Field label="Note (saved to the audit log)" htmlFor="note">
        <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="What did you check?" />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="danger" loading={pending} onClick={() => decide(false)}>
          Reject
        </Button>
        <Button loading={pending} disabled={!ready} onClick={() => decide(true)}>
          Approve and release
        </Button>
      </div>
    </Card>
  );
}
