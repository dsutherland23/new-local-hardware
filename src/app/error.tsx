"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-red-600">Something went wrong</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">We couldn&apos;t load this page</h1>
      <p className="mt-3 text-sm text-slate-600">
        This is on our side, not yours. Please try again — your cart is safe.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-slate-400">Reference: {error.digest}</p>}
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-600"
        >
          Try again
        </button>
        <a href="/" className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100">
          Go to homepage
        </a>
      </div>
    </div>
  );
}
