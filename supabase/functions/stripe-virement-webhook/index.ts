/**
 * Webhook Stripe des paiements clients (carte, prélèvement, virement…).
 *
 * Quand le paiement d'une entreprise aboutit, Stripe prévient ici. On vérifie la signature (secret STRIPE_VIREMENT_WEBHOOK_SECRET),
 * puis :
 *  - payment_intent.succeeded : la fiche passe en « Paiement reçu »
 *    (onboarding) et le paiement est noté, une seule fois même si Stripe
 *    renvoie l'événement ;
 *  - payment_intent.partially_funded : on note ce qui reste à recevoir.
 *
 * Pas de JWT : Stripe n'a pas de session Supabase, c'est la signature qui
 * authentifie.
 */
import { createClient } from "jsr:@supabase/supabase-js@2";

const SECRET = Deno.env.get("STRIPE_VIREMENT_WEBHOOK_SECRET") ?? "";
const db = () => createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } });

/** Vérifie l'en-tête Stripe-Signature (HMAC SHA-256, tolérance 5 minutes). */
async function signatureValide(brut: string, entete: string): Promise<boolean> {
  if (!SECRET) return false;
  const parts = Object.fromEntries(entete.split(",").map(p => p.split("=")).filter(p => p.length === 2)) as Record<string, string>;
  const ts = Number(parts.t);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const signes = entete.split(",").filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(`${ts}.${brut}`)));
  const hex = [...mac].map(b => b.toString(16).padStart(2, "0")).join("");
  return signes.some(s => s.length === hex.length && [...s].every((c, i) => c === hex[i]));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Méthode non autorisée", { status: 405 });
  const brut = await req.text();
  if (!await signatureValide(brut, req.headers.get("stripe-signature") ?? "")) {
    return new Response("Signature invalide", { status: 400 });
  }
  let ev: any;
  try { ev = JSON.parse(brut); } catch { return new Response("Illisible", { status: 400 }); }

  const pi = ev?.data?.object;
  const fiche = pi?.metadata?.fiche_id;
  if (!fiche || pi?.object !== "payment_intent") return new Response("ignoré", { status: 200 });

  const base = db();
  if (ev.type === "payment_intent.succeeded") {
    const { error } = await base.rpc("paiement_recu_stripe", { p_fiche: fiche, p_pi: pi.id, p_montant: pi.amount_received / 100, p_jeton: pi.metadata?.jeton ?? null });
    if (error) return new Response("Erreur : " + error.message, { status: 500 });
  } else if (ev.type === "payment_intent.partially_funded") {
    const reste = pi.next_action?.display_bank_transfer_instructions?.amount_remaining;
    if (typeof reste === "number") {
      const { error } = await base.rpc("virement_partiel_stripe", { p_fiche: fiche, p_pi: pi.id, p_reste: reste / 100 });
      if (error) return new Response("Erreur : " + error.message, { status: 500 });
    }
  }
  return new Response("ok", { status: 200 });
});
