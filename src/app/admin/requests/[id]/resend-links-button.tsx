"use client";

import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useActionTransition } from "@/lib/use-action-transition";
import { resendLinksAction } from "../../actions";

export function ResendLinksButton({ id }: { id: string }) {
  const [pending, start] = useActionTransition();
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await resendLinksAction(id);
          if (res.ok) toast.success(res.message ?? "Sent.");
          else toast.error(res.error);
        })
      }
    >
      <Send className="size-4" aria-hidden /> Send everyone a fresh link
    </Button>
  );
}
