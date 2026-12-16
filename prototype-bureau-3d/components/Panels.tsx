"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import EdgeBlurMarqueeHero from "@/components/ui/edge-blur-marquee-hero";
import GlassShatter, { type ShatterCard } from "@/components/ui/glass-shatter";
import { ATLAS, BBD_ASSETS } from "@/components/ui/broken-by-design";
import { articles } from "@/lib/blog";
import data from "@/scenes.json";
import * as N from "@/lib/norya";

const { scenes } = data;

// Le contenu de chaque écran, repris du site noryalead.com.
const content: Record<string, React.ReactNode> = {
  film: <FilmLoop />,
  projets: <Realisations />,
  contact: (
    <>
      <p className="lead">Votre audit est gratuit.</p>
      <p className="muted">
        On analyse votre fiche Google, votre site et vos avis, puis on vous présente le résultat en 30 minutes,
        par téléphone ou en visio. Sans engagement.
      </p>
      <ContactForm />
    </>
  ),
};

// Le film : les images du film de noryalead.com en fondu, avec la méthode en quatre temps.
const filmFrames = [0, 1, 2, 3, 4, 5, 6].map((i) => `/film/f${i}.webp`);
const methode = N.methode.map((m) => m.titre);

function FilmLoop() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % filmFrames.length), 2600);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="film">
      {filmFrames.map((src, n) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt="" className={n === i ? "is-on" : ""} />
      ))}
      <div className="film-text">
        <p className="film-title">Vous perdez des clients sans le savoir.</p>
        <ol className="film-steps">
          {methode.map((m, n) => (
            <li key={m} className={n === i % methode.length ? "is-on" : ""}>
              {m}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

// Les réalisations en ruban : il défile lentement, se courbe et fond sur les bords ; un clic ouvre la page du projet.
const cartes = N.realisations.map((r) => ({
  id: r.slug,
  src: r.img,
  alt: `${r.nom}, ${r.metier.toLowerCase()} à ${r.ville}`,
  title: r.nom,
  caption: `${r.ville} · Google ${r.note} ★ · ${r.avis} avis`,
}));

function Realisations() {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  // Carte choisie : elle éclate en verre, les autres disparaissent, puis la page du projet s'ouvre.
  const [boom, setBoom] = useState<{
    card: ShatterCard & { id: string };
    box: { x: number; y: number; w: number; h: number };
    origin: { x: number; y: number };
  } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // le verre des éclats est chargé dès l'ouverture de l'écran, pour être prêt au premier clic
    new Image().src = `${BBD_ASSETS}/${ATLAS.desktop.url}`;
    const read = () => (setW(el.offsetWidth), setH(el.offsetHeight));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // la carte tient dans la hauteur du ruban, avec de la marge pour la courbe des bords
  const ch = Math.round(Math.min(w * 0.25 * 0.95, h * 0.66));
  const cw = Math.round(ch / 0.95);
  return (
    <div className="reals-ruban">
      <div className="ruban" ref={box}>
        {w > 0 && (
          <EdgeBlurMarqueeHero
            rowImages={[[...cartes, ...cartes]]}
            rows={1}
            directions={["rtl"]}
            speed={Math.max(12, w * 0.022)}
            hoverPause
            cardWidth={cw}
            cardHeight={ch}
            phoneCardWidth={cw}
            phoneCardHeight={ch}
            cardGap={Math.round(w * 0.025)}
            radius={Math.round(cw * 0.04)}
            sharp={58}
            curve={60}
            depth={45}
            blur={12}
            stretch={70}
            smear={40}
            rainbow={35}
            wobble={8}
            sideFade={6}
            edgeFade={9}
            backdrop={false}
            background="#ffffff"
            cardBandColor="#ffffff"
            hidden={!!boom}
            onCardClick={(c, b) => {
              if (!c.id || boom) return;
              router.prefetch(`/realisations/${c.id}`);
              setBoom({ card: { ...c, id: c.id }, box: b, origin: { x: b.px, y: b.py } });
            }}
          />
        )}
      </div>
      {boom && (
        <GlassShatter
          card={boom.card}
          box={boom.box}
          origin={boom.origin}
          onDone={() => {
            // le retour du navigateur ramène sur cet écran, pas devant la porte
            window.history.replaceState(null, "", "/#ecran-projets");
            router.push(`/realisations/${boom.card.id}`);
          }}
        />
      )}
    </div>
  );
}

type Scene = (typeof scenes)[number];
type Rect = Scene["screen"];

// Agrandissement qui fait remplir tout l'affichage par l'écran (léger débord pour cacher les bordures).
export const zoomScale = (r: Rect) => Math.max(100 / r.w, 100 / r.h) * 1.03;

// L'écran de l'objet, posé exactement sur l'écran du rendu 3D, qui s'allume puis affiche son contenu.
export function Screen({ scene, off, onClose }: { scene: Scene; off: boolean; onClose: () => void }) {
  const r = scene.screen;
  return (
    <section
      className={`screen screen--${scene.theme} ${off ? "is-off" : ""}`}
      style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` }}
      role="dialog"
      aria-label={scene.label}
    >
      <div className="screen-content" style={{ inset: visibleInset(r) }}>
        <button className="close" onClick={onClose} aria-label="Revenir au bureau">
          ×
        </button>
        <h2>{scene.label}</h2>
        {content[scene.id]}
      </div>
    </section>
  );
}

// Le dossier : vu de dessus, le message s'écrit sur la page de droite en quatre temps, puis la vue revient au bureau.
const STEP_MS = 3200;
export function PlanStory({ scene, off, onDone }: { scene: Scene; off: boolean; onDone: () => void }) {
  const r = (scene as Scene & { spot: Rect }).spot;
  const [i, setI] = useState(0);
  // chaque étape est une nouvelle page : la page lue se tourne vers la gauche et découvre la suivante
  const [turning, setTurning] = useState<number | null>(null);
  const next = useCallback(() => {
    if (i < N.planMessage.length - 1) {
      setTurning(i);
      setI(i + 1);
    } else onDone();
  }, [i, onDone]);
  useEffect(() => {
    if (off) return;
    const t = setTimeout(next, i === N.planMessage.length - 1 ? STEP_MS + 600 : STEP_MS);
    return () => clearTimeout(t);
  }, [i, off, next]);
  return (
    <section className={`plan-story ${off ? "is-off" : ""}`} aria-label={scene.label} onClick={next}>
      <div className="plan-spot" style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` }} />
      <div className="plan-book" style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` }}>
        <PlanPage n={i} live />
        {turning !== null && <PlanPage key={`turn${turning}`} n={turning} turning onEnd={() => setTurning(null)} />}
      </div>
      <button className="close" onClick={(e) => (e.stopPropagation(), onDone())} aria-label="Revenir au bureau">
        ×
      </button>
    </section>
  );
}

function PlanPage({ n, live, turning, onEnd }: { n: number; live?: boolean; turning?: boolean; onEnd?: () => void }) {
  const m = N.planMessage[n];
  return (
    <div
      className={`plan-card ${turning ? "plan-turn" : ""}`}
      aria-live={live ? "polite" : undefined}
      aria-hidden={turning || undefined}
      onAnimationEnd={turning ? (e) => e.target === e.currentTarget && onEnd?.() : undefined}
    >
      <p key={`t${n}`} className="plan-titre">{m.titre}</p>
      <p key={`m${n}`} className="plan-texte">{m.texte}</p>
      <div className="plan-dots" aria-hidden>
        {N.planMessage.map((_, k) => (
          <span key={k} className={k === n ? "is-on" : k < n ? "is-done" : ""} />
        ))}
      </div>
      <span className="plan-folio" aria-hidden>{n + 1} / {N.planMessage.length}</span>
    </div>
  );
}

// Une fois agrandi, l'écran déborde : le contenu se limite à la partie visible.
function visibleInset(r: Rect) {
  const s = zoomScale(r);
  const top = Math.max(0, (1 - 100 / (r.h * s)) / 2) * 100;
  const side = Math.max(0, (1 - 100 / (r.w * s)) / 2) * 100;
  return `${top}% ${side}%`;
}

// Version texte : tout Norya en une page lisible et bien structurée, présente dans le HTML pour les moteurs de recherche.
export function TextVersion({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const sommaire = [
    ["methode", "La méthode"],
    ["audit", "L'audit"],
    ["programme", "Le programme"],
    ["metiers", "Métiers"],
    ["realisations", "Réalisations"],
    ["equipe", "Qui sommes-nous"],
    ["blog", "Blog"],
    ["faq", "FAQ"],
    ["contact", "Contact"],
  ];
  return (
    <div className={`textmode ${open ? "is-open" : ""}`} role="dialog" aria-label="Version texte" aria-hidden={!open}>
      <header className="tm-bar">
        <span className="brand">Norya</span>
        <nav className="tm-nav" aria-label="Sommaire">
          {sommaire.map(([id, label]) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
        <button className="tm-close" onClick={onClose} tabIndex={open ? 0 : -1}>
          Revenir au bureau <span aria-hidden>×</span>
        </button>
      </header>

      <article className="tm-page">
        <header className="tm-hero">
          <h1>Norya, l&apos;image en ligne des artisans et des entreprises du bâtiment</h1>
          <p className="tm-claim">{N.accroche}</p>
          <p className="tm-intro">{N.presentation}</p>
          <a className="tm-cta" href="#contact">
            Demander l&apos;audit gratuit
          </a>
        </header>

        <section id="methode" className="tm-section">
          <h2>La méthode en quatre temps</h2>
          <ul className="tm-steps">
            {N.methode.map((m) => (
              <li key={m.titre}>{m.texte}</li>
            ))}
          </ul>
        </section>

        <section id="audit" className="tm-section">
          <h2>L&apos;audit de présence en ligne, offert</h2>
          <p className="tm-p">{N.audit.intro}</p>
          <div className="tm-grid">
            {N.audit.volets.map((v) => (
              <article key={v.titre} className="tm-card">
                <h3>{v.titre}</h3>
                <p>{v.texte}</p>
              </article>
            ))}
          </div>
          <p className="tm-p">{N.audit.resultat}</p>
        </section>

        <section id="programme" className="tm-section">
          <h2>{N.programme.nom}</h2>
          <p className="tm-price">
            {N.programme.prix.toLocaleString("fr-FR")} €<span>, prix confirmé avant de commencer</span>
          </p>
          <p className="tm-p">{N.programme.texte}</p>
          <ul className="tm-list">
            {N.programme.contenu.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="tm-garantie">{N.garantie}</p>
        </section>

        <section id="metiers" className="tm-section">
          <h2>Les métiers que nous accompagnons</h2>
          <p className="tm-p">
            Artisans et entreprises du bâtiment, seuls ou en équipe, quel que soit le corps d&apos;état :
          </p>
          <ul className="tm-tags">
            {N.metiers.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </section>

        <section id="realisations" className="tm-section">
          <h2>Nos réalisations</h2>
          <p className="tm-p">Leur site, leur fiche Google, leurs avis : ce que leurs clients voient aujourd&apos;hui.</p>
          <ul className="tm-reals">
            {N.realisations.map((r) => (
              <li key={r.nom}>
                <a href={`/realisations/${r.slug}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.img} alt={`Site internet de ${r.nom}, ${r.ville}`} loading="lazy" width={640} height={480} />
                </a>
                <h3>{r.nom}</h3>
                <p className="tm-meta">
                  {r.ville} · Fiche Google {r.note} ★ sur {r.avis} avis
                </p>
                <p>{r.texte}</p>
                <a className="tm-site" href={`/realisations/${r.slug}`}>
                  Voir le projet en détail
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section id="equipe" className="tm-section">
          <h2>Qui sommes-nous</h2>
          <p className="tm-lead">{N.equipe.titre}</p>
          <p className="tm-p">
            {N.equipe.nom}, {N.equipe.role.toLowerCase()} chez Norya. {N.equipe.texte}
          </p>
          <h3 className="tm-h3">Nos engagements</h3>
          <ul className="tm-list">
            {N.equipe.engagements.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </section>

        <section id="blog" className="tm-section">
          <h2>Le blog</h2>
          <p className="tm-p">
            Ce que coûte un site, ce qu&apos;il peut vous rapporter, et ce que vos clients regardent avant de vous appeler :
            des réponses claires, chiffrées et sourcées.
          </p>
          <ul className="blog-list">
            {articles.map((a) => (
              <li key={a.slug}>
                <a href={`/blog/${a.slug}`}>
                  <h3>{a.titre}</h3>
                  <p>{a.description}</p>
                  <span className="blog-more">Lire l&apos;article · {a.lecture} min</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="tm-p">
            <a href="/blog">Tous les articles du blog</a>
          </p>
        </section>

        <section id="faq" className="tm-section">
          <h2>Questions fréquentes</h2>
          <dl className="tm-faq">
            {N.faq.map((f) => (
              <div key={f.q}>
                <dt>{f.q}</dt>
                <dd>
                  {f.r.split("\n\n").map((para) => (
                    <p key={para}>{para}</p>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="contact" className="tm-section">
          <h2>Demander votre audit gratuit</h2>
          <p className="tm-p">
            Dites-nous votre métier : on vous dit franchement ce qui vous freine, sans engagement. Vous pouvez aussi nous
            écrire à <a href={`mailto:${N.EMAIL}`}>{N.EMAIL}</a>.
          </p>
          <div className="tm-form">
            <ContactForm />
          </div>
        </section>

        <footer className="tm-foot">
          <p>© 2026 Norya SAS · <a href={`mailto:${N.EMAIL}`}>{N.EMAIL}</a></p>
        </footer>
      </article>
    </div>
  );
}

const steps = [
  { key: "profil", q: "Vous êtes plutôt…", options: ["Artisan", "Entreprise du bâtiment", "Autre activité"] },
  { key: "besoin", q: "Et aujourd’hui ?", options: ["Je n’ai pas de site", "Mon image en ligne ne me ressemble plus", "Je veux plus d’avis et de visibilité"] },
  { key: "canal", q: "Comment on se parle ?", options: ["Par téléphone", "En visio"] },
] as const;

function ContactForm() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");

  const pick = (key: string, value: string) => {
    setAnswers((a) => ({ ...a, [key]: value }));
    setStep((s) => s + 1);
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("sending");
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch("/api/lead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...answers, ...form }),
    }).catch(() => null);
    if (res?.ok) return setStatus("done");
    setError((await res?.json().catch(() => null))?.error ?? "L’envoi a échoué, réessayez.");
    setStatus("error");
  }

  if (status === "done") return <p>Merci ! On vous recontacte très vite pour votre audit.</p>;

  const total = steps.length + 1;
  return (
    <div className="contact">
      <p className="muted">Question {step + 1} sur {total}</p>
      {step < steps.length ? (
        <fieldset>
          <legend>{steps[step].q}</legend>
          <div className="choices">
            {steps[step].options.map((o) => (
              <button key={o} type="button" onClick={() => pick(steps[step].key, o)}>
                {o}
              </button>
            ))}
          </div>
        </fieldset>
      ) : (
        <form onSubmit={submit}>
          <label>
            Votre nom ou votre marque
            <input name="name" required />
          </label>
          <label>
            Votre e-mail
            <input name="email" type="email" required />
          </label>
          <label>
            Votre téléphone (facultatif)
            <input name="phone" type="tel" />
          </label>
          <label>
            Un message (facultatif)
            <textarea name="message" rows={3} />
          </label>
          <button type="submit" className="primary" disabled={status === "sending"}>
            {status === "sending" ? "Envoi…" : "Envoyer"}
          </button>
          {status === "error" && <p className="error">{error}</p>}
        </form>
      )}
      {step > 0 && (
        <button type="button" className="link" onClick={() => setStep((s) => s - 1)}>
          ← Question précédente
        </button>
      )}
    </div>
  );
}
