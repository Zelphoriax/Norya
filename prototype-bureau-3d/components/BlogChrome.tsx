import Link from "next/link";
import { garantie, EMAIL } from "@/lib/norya";

// En-tête et pied communs aux pages du blog (même habillage que la version texte).
export function BlogBar() {
  return (
    <header className="tm-bar blog-bar">
      <Link href="/" className="brand">
        Norya
      </Link>
      <nav className="tm-nav" aria-label="Blog">
        <Link href="/blog">Tous les articles</Link>
      </nav>
      <Link href="/" className="tm-close">
        Revenir au bureau <span aria-hidden>×</span>
      </Link>
    </header>
  );
}

export function BlogFoot() {
  return (
    <>
      <aside className="blog-garantie">
        <p>{garantie}</p>
        <Link className="tm-cta" href="/#contact">
          Demander l&apos;audit gratuit
        </Link>
      </aside>
      <footer className="tm-foot">
        <p>
          © 2026 Norya SAS · <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
        </p>
      </footer>
    </>
  );
}
