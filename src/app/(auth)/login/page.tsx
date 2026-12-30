import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { googleSignInReady } from "@/server/capabilities";
import { GoogleButton, OrDivider } from "../google-button";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; idle?: string }> }) {
  const { next, error, idle } = await searchParams;
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-3xl font-semibold">Welcome back</h1>
      <p className="mt-2 text-[15px] text-muted">Log in to check in and keep your list up to date.</p>
      {idle && !error && <p className="mt-4 rounded-xl bg-surface-2 p-3 text-sm">We signed you out to keep your list private. Log in to carry on.</p>}
      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">
          That link didn&apos;t work or has expired. Please log in or request a new link.
        </p>
      )}
      <div className="mt-6">
        {googleSignInReady() && (
          <>
            <GoogleButton next={next} />
            <OrDivider />
          </>
        )}
        <LoginForm next={next} />
      </div>
      <p className="mt-6 text-center text-[15px] text-muted">
        New here?{" "}
        <Link href="/signup" className="font-semibold text-primary-ink underline-offset-4 hover:underline">
          Create a free account
        </Link>
      </p>
    </Card>
  );
}
