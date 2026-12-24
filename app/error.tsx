"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

/**
 * Site-wide error page. Shown inside the normal header and footer instead
 * of Next's bare "Application error" screen, with a retry that re-fetches.
 */
export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="font-headline text-3xl font-medium tracking-tight text-ink">
        Something went wrong
      </h1>
      <p className="mt-3 text-graphite">
        That page didn&apos;t load. It&apos;s usually temporary, so try again in a moment.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Button
          size="lg"
          onClick={() => unstable_retry()}
          className="bg-deep text-white hover:bg-deep/90"
        >
          Try again
        </Button>
        <Link href="/shop" className={buttonVariants({ size: "lg", variant: "outline" })}>
          Back to the shop
        </Link>
      </div>
      {error.digest && (
        <p className="mt-6 text-xs text-graphite">Reference: {error.digest}</p>
      )}
    </div>
  );
}
