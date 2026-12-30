"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Trash } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { deleteAssetAction } from "../actions";

export function DeleteAssetButton({ id, name, redirectTo }: { id: string; name: string; redirectTo?: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} className="text-danger" aria-label={`Delete ${name}`}>
        <Trash className="size-4" aria-hidden /> Delete
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Delete this asset?"
        description={
          <>
            <strong className="text-text">{name}</strong> and any document attached to it will be permanently removed. This can&apos;t be undone.
          </>
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteAssetAction(id);
                  if (res.ok) {
                    toast.success(res.message ?? "Deleted.");
                    setOpen(false);
                    if (redirectTo) router.push(redirectTo);
                  } else toast.error(res.error);
                })
              }
            >
              Yes, delete
            </Button>
          </>
        }
      />
    </>
  );
}
