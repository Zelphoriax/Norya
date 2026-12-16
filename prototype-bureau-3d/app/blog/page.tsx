import type { Metadata } from "next";
import Link from "next/link";
import { articles } from "@/lib/blog";
import { BlogBar, BlogFoot } from "@/components/BlogChrome";

export const metadata: Metadata = {
  title: "Blog · Norya, l'image en ligne des entreprises du bâtiment",
  description:
    "Combien coûte et combien rapporte un site internet, pourquoi une fiche Google complète, comment être mis en avant en ligne : des réponses chiffrées et sourcées pour les artisans et les entreprises du bâtiment.",
  alternates: { canonical: "/blog" },
};

export default function Blog() {
  return (
    <div className="blog">
      <BlogBar />
      <main className="tm-page">
        <header className="tm-hero blog-hero">
          <p className="blog-kicker">Le blog Norya</p>
          <h1>Votre image en ligne, expliquée simplement</h1>
          <p className="tm-intro">
            Ce que coûte un site, ce qu&apos;il peut rapporter, ce dont il a vraiment besoin, et pourquoi votre fiche Google
            et vos avis comptent autant. Chaque chiffre renvoie à sa source.
          </p>
        </header>
        <ul className="blog-list">
          {articles.map((a) => (
            <li key={a.slug}>
              <Link href={`/blog/${a.slug}`}>
                <h2>{a.titre}</h2>
                <p>{a.description}</p>
                <span className="blog-more">Lire l&apos;article · {a.lecture} min</span>
              </Link>
            </li>
          ))}
        </ul>
        <BlogFoot />
      </main>
    </div>
  );
}
