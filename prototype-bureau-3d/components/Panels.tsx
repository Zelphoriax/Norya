"use client";

import { useEffect, useState } from "react";
import data from "@/scenes.json";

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
const methode = ["On localise le problème", "On le traite simplement", "Vous en voyez l'effet", "Tout est clair dès le départ"];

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

const realisations = [
  { nom: "Breizh Bâtiment", ville: "Rennes", site: "breizhbatiment.fr", note: "5,0 ★ · 36 avis", img: "/real/breizh-site.webp" },
  { nom: "Les 12 Travaux", ville: "Vezin-le-Coquet", site: "les12travaux.bzh", note: "4,9 ★ · 23 avis", img: "/real/douze-site.webp" },
  { nom: "STAC", ville: "Saint-Grégoire", site: "stac35.com", note: "4,7 ★ · 23 avis", img: "/real/stac-site.webp" },
];

function Realisations() {
  return (
    <>
      <p className="muted">Leur site, leur fiche Google, leurs avis : ce que leurs clients voient aujourd&apos;hui.</p>
      <div className="reals">
        {realisations.map((r) => (
          <a key={r.nom} className="real" href={`https://${r.site}`} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.img} alt={`Site de ${r.nom}`} />
            <strong>{r.nom}</strong>
            <span>Réalisation · {r.ville}</span>
            <span>Fiche Google {r.note}</span>
          </a>
        ))}
      </div>
    </>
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

// Une fois agrandi, l'écran déborde : le contenu se limite à la partie visible.
function visibleInset(r: Rect) {
  const s = zoomScale(r);
  const top = Math.max(0, (1 - 100 / (r.h * s)) / 2) * 100;
  const side = Math.max(0, (1 - 100 / (r.w * s)) / 2) * 100;
  return `${top}% ${side}%`;
}

// Version texte : la même information, sans 3D, mise en page comme une vraie page.
export function TextVersion({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="textmode" role="dialog" aria-label="Version texte">
      <header className="tm-bar">
        <span className="brand">Norya</span>
        <nav className="tm-nav" aria-label="Sommaire">
          {scenes.map((s) => (
            <a key={s.id} href={`#tm-${s.id}`}>
              {s.label}
            </a>
          ))}
        </nav>
        <button className="tm-close" onClick={onClose}>
          Revenir au bureau <span aria-hidden>×</span>
        </button>
      </header>

      <article className="tm-page">
        <section className="tm-hero">
          <p className="tm-kicker">Visibilité en ligne des artisans et entreprises du bâtiment</p>
          <h1>Vous perdez des clients sans le savoir.</h1>
          <p className="tm-intro">
            Site, fiche Google, avis : on repère ce qui vous coûte des demandes, on le corrige simplement, et vous en
            voyez l&apos;effet.
          </p>
        </section>

        <section id="tm-film" className="tm-section">
          <p className="tm-num">01</p>
          <div>
            <h2>La méthode</h2>
            <ol className="tm-steps">
              {methode.map((m, n) => (
                <li key={m}>
                  <span>{String(n + 1).padStart(2, "0")}</span>
                  {m}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="tm-projets" className="tm-section">
          <p className="tm-num">02</p>
          <div>
            <h2>Réalisations</h2>
            <p className="tm-lead">Leur site, leur fiche Google, leurs avis : ce que leurs clients voient aujourd&apos;hui.</p>
            <ul className="tm-reals">
              {realisations.map((r) => (
                <li key={r.nom}>
                  <a href={`https://${r.site}`} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.img} alt={`Site de ${r.nom}`} />
                    <strong>{r.nom}</strong>
                    <span>{r.ville}</span>
                    <span>Fiche Google {r.note}</span>
                    <span className="tm-site">{r.site} ↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="tm-contact" className="tm-section">
          <p className="tm-num">03</p>
          <div>
            <h2>Audit offert</h2>
            <p className="tm-lead">Votre audit est gratuit.</p>
            <p className="tm-p">
              On analyse votre fiche Google, votre site et vos avis, puis on vous présente le résultat en 30 minutes,
              par téléphone ou en visio. Sans engagement.
            </p>
            <div className="tm-form">
              <ContactForm />
            </div>
          </div>
        </section>

        <footer className="tm-foot">Norya · prototype</footer>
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
