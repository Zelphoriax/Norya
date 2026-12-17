"use client";

import { useEffect, useMemo, useState } from "react";
import * as N from "@/lib/norya";

// Prise de rendez-vous pour l'audit offert, branchée sur le CRM Norya (Supabase) :
// les créneaux sont ceux de l'équipe, la réservation crée le RDV dans le CRM
// et l'artisan reçoit un SMS de confirmation. Clé publique (anon), comme sur noryalead.com.
const SUPABASE_URL = "https://byrmapbnxnsxifpafbds.supabase.co";
const SUPABASE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ5cm1hcGJueG5zeGlmcGFmYmRzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwODI2MjIsImV4cCI6MjExMTY1ODYyMn0.Hz0SrMEqCow4Pv6F_nCm_HWejPAj8ElbkZXrJ_xaLX0";

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || "La réservation a échoué, réessayez.");
  return data as T;
}

const TZ = "Europe/Paris";
const jourCle = (d: Date) => d.toLocaleDateString("fr-CA", { timeZone: TZ }); // AAAA-MM-JJ
const jourCourt = (d: Date) =>
  d.toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const jourLong = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const heure = (d: Date) => d.toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).replace(":", "h");

export default function RdvForm() {
  const [creneaux, setCreneaux] = useState<Date[] | null>(null);
  const [chargement, setChargement] = useState<"ok" | "erreur" | "en-cours">("en-cours");
  const [jour, setJour] = useState("");
  const [choix, setChoix] = useState<Date | null>(null);
  const [envoi, setEnvoi] = useState<"idle" | "sending" | "error">("idle");
  const [erreur, setErreur] = useState("");
  const [fait, setFait] = useState<{ quand: Date; tel: string; jeton: string } | null>(null);

  const charger = () => {
    setChargement("en-cours");
    rpc<{ debut: string }[]>("creneaux_libres", { p_jours: 14 })
      .then((rows) => {
        const min = Date.now() + 2 * 3600e3 + 60e3;
        // Pas d'appel le week-end : seuls les créneaux du lundi au vendredi sont proposés.
        const semaine = (d: Date) => !["sam.", "dim."].includes(d.toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "short" }));
        setCreneaux(rows.map((r) => new Date(r.debut)).filter((d) => d.getTime() > min && semaine(d)).sort((a, b) => +a - +b));
        setChargement("ok");
      })
      .catch(() => setChargement("erreur"));
  };
  useEffect(charger, []);

  const jours = useMemo(() => {
    const m = new Map<string, Date[]>();
    for (const d of creneaux ?? []) {
      const k = jourCle(d);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(d);
    }
    return [...m.entries()].slice(0, 6);
  }, [creneaux]);

  useEffect(() => {
    if (!jour && jours.length) setJour(jours[0][0]);
  }, [jours, jour]);

  async function reserver(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!choix) {
      setErreur("Choisissez d'abord un créneau.");
      setEnvoi("error");
      return;
    }
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setEnvoi("sending");
    try {
      const jeton = await rpc<string>("reserver_rdv", {
        p_debut: choix.toISOString(),
        p_nom: f.nom,
        p_entreprise: f.entreprise,
        p_telephone: f.telephone,
        p_email: null,
        p_message: f.metier ? `Métier : ${f.metier}. Audit demandé depuis le nouveau site.` : "Audit demandé depuis le nouveau site.",
        p_setter: null,
        p_fiche: null,
      });
      setFait({ quand: choix, tel: f.telephone, jeton });
    } catch (ex) {
      setErreur((ex as Error).message);
      setEnvoi("error");
      setChoix(null);
      charger();
    }
  }

  if (fait) {
    return (
      <div className="rdv rdv-fait">
        <p className="rdv-ok">C'est réservé.</p>
        <p className="rdv-quand">
          {majuscule(jourLong(fait.quand))} à {heure(fait.quand)}
        </p>
        <p className="muted">
          On vous appelle au {fait.tel} pour vous présenter votre audit, en 30 minutes. Vous recevez un SMS de
          confirmation, puis un rappel la veille.
        </p>
        <a className="link" href={`${N.SITE}/#rdv-suivi=${fait.jeton}`} target="_blank" rel="noreferrer">
          Déplacer ou annuler le rendez-vous
        </a>
      </div>
    );
  }

  const duJour = jours.find(([k]) => k === jour)?.[1] ?? [];

  return (
    <form className="rdv" onSubmit={reserver}>
      <p className="rdv-etape">1. Choisissez un créneau</p>
      {chargement === "en-cours" && <p className="muted">Chargement des créneaux…</p>}
      {chargement === "erreur" && (
        <p className="error">
          Les créneaux ne se chargent pas. <button type="button" className="link" onClick={charger}>Réessayer</button> ou
          écrivez-nous à <a href={`mailto:${N.EMAIL}`}>{N.EMAIL}</a>.
        </p>
      )}
      {chargement === "ok" && !jours.length && (
        <p className="muted">
          Aucun créneau libre en ce moment. Écrivez-nous à <a href={`mailto:${N.EMAIL}`}>{N.EMAIL}</a>, on vous rappelle.
        </p>
      )}
      {jours.length > 0 && (
        <>
          <div className="rdv-jours" role="tablist" aria-label="Jour">
            {jours.map(([k, liste]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={k === jour}
                className={k === jour ? "on" : ""}
                onClick={() => { setJour(k); setChoix(null); }}
              >
                {majuscule(jourCourt(liste[0]))}
              </button>
            ))}
          </div>
          <div className="rdv-heures" aria-label="Heure">
            {duJour.map((d) => (
              <button
                key={d.toISOString()}
                type="button"
                className={choix?.getTime() === d.getTime() ? "on" : ""}
                aria-pressed={choix?.getTime() === d.getTime()}
                onClick={() => { setChoix(d); setEnvoi("idle"); }}
              >
                {heure(d)}
              </button>
            ))}
          </div>
        </>
      )}

      <p className="rdv-etape">2. Vos coordonnées</p>
      <div className="rdv-champs">
        <input name="nom" placeholder="Nom et prénom" autoComplete="name" required minLength={2} />
        <input name="entreprise" placeholder="Entreprise" autoComplete="organization" required />
        <input name="telephone" type="tel" placeholder="Téléphone" autoComplete="tel" required pattern="[0-9 +().-]{9,}" />
        <select name="metier" defaultValue="">
          <option value="">Votre métier</option>
          {N.metiers.map((m) => <option key={m}>{m}</option>)}
          <option>Autre corps d'état</option>
        </select>
      </div>

      <button type="submit" className="primary" disabled={envoi === "sending" || !choix}>
        {envoi === "sending" ? "Réservation…" : choix ? `Réserver le ${jourCourt(choix)} à ${heure(choix)}` : "Choisissez un créneau"}
      </button>
      {envoi === "error" && <p className="error">{erreur}</p>}
      <p className="muted rdv-note">Gratuit, sans engagement, 30 minutes par téléphone. Confirmation par SMS.</p>
    </form>
  );
}
