import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { articles, articleBySlug } from "@/lib/blog";
import { SITE } from "@/lib/norya";
import { BlogBar, BlogFoot } from "@/components/BlogChrome";

export function generateStaticParams() {
  return articles.map((a) => ({ slug: a.slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const a = articleBySlug((await params).slug);
  if (!a) return {};
  return {
    title: `${a.titre} · Norya`,
    description: a.description,
    alternates: { canonical: `/blog/${a.slug}` },
    openGraph: { type: "article", title: a.titre, description: a.description, publishedTime: a.date },
  };
}

const dateFr = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default async function ArticlePage({ params }: PageProps<"/blog/[slug]">) {
  const a = articleBySlug((await params).slug);
  if (!a) notFound();
  const autres = articles.filter((o) => o.slug !== a.slug).slice(0, 3);
  const ld = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: a.titre,
    description: a.description,
    datePublished: a.date,
    url: `${SITE}/blog/${a.slug}`,
    author: { "@type": "Organization", name: "Norya", url: SITE },
    publisher: { "@id": `${SITE}/#norya` },
    citation: a.sources.map((s) => s.url),
  };
  return (
    <div className="blog">
      <BlogBar />
      <main className="tm-page">
        <article className="blog-article">
          <header className="blog-head">
            <p className="blog-kicker">
              <Link href="/blog">Blog</Link> · {dateFr(a.date)} · {a.lecture} min de lecture
            </p>
            <h1>{a.titre}</h1>
            <p className="tm-intro">{a.description}</p>
          </header>
          {a.blocs.map((b) => (
            <section key={b.h}>
              <h2>{b.h}</h2>
              {b.p?.map((t) => <p key={t}>{t}</p>)}
              {b.liste && (
                <ul className="tm-list">
                  {b.liste.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <section className="blog-sources">
            <h2>Sources</h2>
            <ol>
              {a.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noopener">
                    {s.nom}
                  </a>
                </li>
              ))}
            </ol>
          </section>
        </article>
        <nav className="blog-autres" aria-label="À lire aussi">
          <h2>À lire aussi</h2>
          <ul className="blog-list">
            {autres.map((o) => (
              <li key={o.slug}>
                <Link href={`/blog/${o.slug}`}>
                  <h3>{o.titre}</h3>
                  <span className="blog-more">Lire l&apos;article · {o.lecture} min</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <BlogFoot />
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </div>
  );
}
