import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Called while someone is typing or reading, so the middleware keeps their sign-in open. */
export const GET = () => new NextResponse(null, { status: 204 });
