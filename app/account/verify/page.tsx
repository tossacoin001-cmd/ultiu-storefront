"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { confirmSignup } from "@/lib/data/customer";
import { onceForKey } from "@/lib/once";
import { isNextNavigation } from "@/lib/next-errors";

function VerifyContent() {
  const searchParams = useSearchParams();
  const code = searchParams.get("code");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;

    // confirmSignup redirects to /account on success. Must be called from
    // client code, not awaited during a Server Component's render:
    // cookies().set() (setting the session) is only allowed inside a
    // genuine Server Action invocation. The code is single-use, and React
    // runs effects twice in development, so it is sent once per code.
    onceForKey("confirm-signup", code, confirmSignup)
      .then((result) => {
        if (result?.error) setError(result.error);
      })
      .catch((err) => {
        // Success redirects by rejecting with Next's redirect error.
        if (isNextNavigation(err)) return;
        setError("We couldn't reach the server to confirm your email. Please open the link again.");
      });
  }, [code]);

  if (!code) {
    return (
      <p className="mt-3 text-graphite">
        This confirmation link is missing its code. Please use the link from your email.
      </p>
    );
  }

  return (
    <p role={error ? "alert" : "status"} className="mt-3 text-graphite">
      {error ?? "Confirming your email…"}
    </p>
  );
}

export default function VerifyPage() {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="font-headline text-3xl font-medium tracking-tight text-ink">
        Confirm your email
      </h1>

      <Suspense fallback={<p className="mt-3 text-graphite">Confirming your email…</p>}>
        <VerifyContent />
      </Suspense>

      <div className="mt-8">
        <Link href="/account/register" className="text-signal hover:underline">
          Back to sign up
        </Link>
      </div>
    </div>
  );
}
