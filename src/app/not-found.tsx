import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-24 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-amber-600">404 — Page Not Found</p>
      <h1 className="mt-2 text-3xl font-bold text-slate-900">We couldn&apos;t find that page</h1>
      <p className="mt-3 text-sm text-slate-600">
        The product, category, or page you requested may have moved or is no longer available.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Back to Homepage
        </Link>
        <Link
          href="/shop"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
        >
          Browse Catalogue
        </Link>
      </div>
    </div>
  );
}
