"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { markAssetReviewedAction } from "../actions";

export function ReviewAssetButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      aria-label={`${name} is still correct`}
      onClick={() =>
        start(async () => {
          const res = await markAssetReviewedAction(id);
          if (res.ok) toast.success(res.message ?? "Saved.");
          else toast.error(res.error);
          router.refresh();
        })
      }
    >
      <Check className="size-4" aria-hidden /> Still correct
    </Button>
  );
}
