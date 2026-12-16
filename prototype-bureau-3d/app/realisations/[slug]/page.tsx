import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { realisations, realisationBySlug, methode, SITE } from "@/lib/norya";
import { BlogFoot } from "@/components/BlogChrome";

export function generateStaticParams() {
  return realisations.map((r) => ({ slug: r.slug }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/realisations/[slug]">): Promise<Metadata> {
  const r = realisationBySlug((await params).slug);
  if (!r) return {};
  const description = `${r.nom}, ${r.metier.toLowerCase()} à ${r.ville} : ce que Norya a fait pour son image en ligne.`;
  return {
    title: `${r.nom} · Réalisation Norya`,
    description,
    alternates: { canonical: `/realisations/${r.slug}` },
    openGraph: { title: `${r.nom} · Réalisation Norya`, description, images: [r.img] },
  };
}

export default async function RealisationPage({ params }: PageProps<"/realisations/[slug]">) {
  const r = realisationBySlug((await params).slug);
  if (!r) notFound();
  const autres = realisations.filter((o) => o.slug !== r.slug);
  const ld = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: `${r.nom} : site internet, fiche Google et avis`,
    url: `${SITE}/realisations/${r.slug}`,
    image: `${SITE}${r.img}`,
    creator: { "@id": `${SITE}/#norya` },
    about: { "@type": "LocalBusiness", name: r.nom, address: { "@type": "PostalAddress", addressLocality: r.ville, addressCountry: "FR" } },
  };

  return (
    <div className="blog real-page">
      <header className="tm-bar blog-bar">
        <Link href="/#ecran-projets" className="real-retour">
          <span aria-hidden>←</span> Retour aux réalisations
        </Link>
        <nav className="tm-nav" aria-label="Réalisations">
          {realisations.map((o) => (
            <Link key={o.slug} href={`/realisations/${o.slug}`} aria-current={o.slug === r.slug ? "page" : undefined}>
              {o.nom}
            </Link>
          ))}
        </nav>
        <Link href="/" className="tm-close">
          Revenir au bureau <span aria-hidden>×</span>
        </Link>
      </header>

      <main className="tm-page">
        <article className="real-article">
          <header className="real-hero">
            <p className="blog-kicker">
              Réalisation · {r.ville}
            </p>
            <h1>{r.nom}</h1>
            <p className="tm-lead">{r.metier}</p>
            <p className="real-accroche">{r.accroche}</p>
          </header>

          <figure className="real-capture">
            <div className="real-browser" aria-hidden>
              <span />
              <span />
              <span />
              <em>{r.site}</em>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.img} alt={`Page d'accueil du site de ${r.nom}`} width={900} height={750} />
            <figcaption>La page d&apos;accueil du site, telle que la voient les clients de {r.nom}.</figcaption>
          </figure>

          <ul className="real-chiffres">
            {r.chiffres.map(([v, l]) => (
              <li key={l}>
                <strong>{v}</strong>
                <span>{l}</span>
              </li>
            ))}
          </ul>

          <section>
            <h2>Le client</h2>
            <p>{r.client}</p>
          </section>

          <section>
            <h2>L&apos;enjeu</h2>
            <p>{r.enjeu}</p>
          </section>

          <section>
            <h2>Ce qu&apos;on a fait</h2>
            <ul className="tm-list">
              {r.fait.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2>Comment on a travaillé</h2>
            <ol className="real-etapes">
              {methode.map((m) => (
                <li key={m.titre}>
                  <strong>{m.titre}</strong>
                  <span>{m.texte}</span>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2>Le résultat aujourd&apos;hui</h2>
            <p>
              Un client qui cherche {r.nom} trouve la même image partout : un site clair, une fiche Google complète et une
              note de {r.note} ★ sur {r.avis} avis. {r.texte}
            </p>
          </section>
        </article>

        <section className="blog-autres">
          <h2>Les autres réalisations</h2>
          <ul className="blog-list">
            {autres.map((o) => (
              <li key={o.slug}>
                <Link href={`/realisations/${o.slug}`} className="real-mini">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.img} alt="" loading="lazy" />
                  <h3>{o.nom}</h3>
                  <p>
                    {o.metier} · {o.ville}
                  </p>
                  <span className="blog-more">Voir le projet</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <BlogFoot />
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </div>
  );
}
