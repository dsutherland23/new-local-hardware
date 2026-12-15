import { notFound } from "next/navigation";
import { queryOne } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pg = await queryOne<{ title: string; seo_title: string; seo_description: string }>(
    "SELECT title, seo_title, seo_description FROM content_pages WHERE slug = $1 AND is_published = TRUE",
    [slug]
  );
  if (!pg) return { title: "Page Not Found", robots: { index: false } };
  return {
    title: pg.seo_title || pg.title,
    description: pg.seo_description || pg.title,
    alternates: { canonical: `/pages/${slug}` },
  };
}

export default async function ContentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await queryOne<{ title: string; body_markdown: string; updated_at: string }>(
    "SELECT title, body_markdown, updated_at FROM content_pages WHERE slug = $1 AND is_published = TRUE",
    [slug]
  );

  if (!page) notFound();

  const lines = page.body_markdown.split("\n");

  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10">
        <h1 className="text-3xl font-bold text-slate-900">{page.title}</h1>
        <p className="mt-2 text-xs text-slate-500">
          Last updated: {new Date(page.updated_at).toLocaleDateString("en-JM", { timeZone: "America/Jamaica" })}
        </p>

        <div className="mt-6 space-y-3 text-sm leading-relaxed text-slate-700">
          {lines.map((line, i) => {
            const trimmed = line.trim();
            if (!trimmed) return <div key={i} className="h-1" />;
            if (trimmed.startsWith("## ")) {
              return <h2 key={i} className="pt-4 text-xl font-bold text-slate-900">{trimmed.slice(3)}</h2>;
            }
            if (trimmed.startsWith("### ")) {
              return <h3 key={i} className="pt-3 text-base font-bold text-slate-900">{trimmed.slice(4)}</h3>;
            }
            if (trimmed.startsWith("- ")) {
              return <li key={i} className="ml-5 list-disc">{trimmed.slice(2).replace(/\*\*/g, "")}</li>;
            }
            return <p key={i}>{trimmed.replace(/\*\*/g, "")}</p>;
          })}
        </div>
      </div>
    </article>
  );
}
