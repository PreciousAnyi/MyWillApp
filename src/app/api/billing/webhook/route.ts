import { NextResponse } from "next/server";
import { getPayments } from "@/server/billing/paystack";
import { applyPaymentEvent } from "@/server/billing/subscriptions";
import { InvalidSignatureError } from "@/server/billing/types";
import { logger } from "@/server/logger";

export const dynamic = "force-dynamic";

/** Paystack calls this. Anything other than 200 makes it try again later. */
export async function POST(req: Request) {
  const payments = getPayments();
  if (!payments) return new NextResponse("Not found", { status: 404 });
  try {
    const event = await payments.parseWebhook(await req.text(), req.headers.get("x-paystack-signature"));
    if (event) await applyPaymentEvent(event);
    return NextResponse.json({ received: true });
  } catch (err) {
    if (err instanceof InvalidSignatureError) return new NextResponse("Bad signature", { status: 401 });
    logger.error({ err }, "payment webhook failed");
    return new NextResponse("Try again", { status: 500 });
  }
}
