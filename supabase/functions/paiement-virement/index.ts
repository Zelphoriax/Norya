/**
 * Lien de paiement Stripe pour un devis.
 *
 * Le devis porte un lien durable vers cette fonction. Quand le client l'ouvre,
 * on crée (ou on reprend) une page de paiement Stripe Checkout, où il choisit
 * son moyen de paiement : carte bancaire (Apple Pay et Google Pay compris),
 * prélèvement SEPA, virement bancaire vers un IBAN dédié, PayPal… selon ce qui
 * est activé dans le compte Stripe. Le webhook stripe-virement-webhook passe
 * ensuite la fiche en « Paiement reçu » dès que le paiement aboutit.
 *
 * Une page Checkout expire au bout de 24 heures : c'est pour ça que le devis
 * porte notre lien, qui en recrée une à chaque besoin, et pas celui de Stripe.
 *
 * Appels :
 *  - GET ?t=<jeton> : public, c'est le lien du devis. Redirige vers Stripe.
 *  - POST { action: "etat" } : administrateur, la clé Stripe est-elle en place.
 *  - POST { action: "lien", fiche_id, montant, libelle } : administrateur ou
 *    commercial de la fiche. Fixe le montant du prochain paiement et renvoie
 *    le lien à transmettre.
 *
 * La clé secrète ne quitte jamais le serveur : secret STRIPE_SECRET_KEY.
 */
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = () => createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } });
const CLE = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const SITE = Deno.env.get("NORYA_URL") ?? "https://noryalead.com";
const ORIGINES = [SITE, "https://noryalead.com"];
const LIEN = `${Deno.env.get("SUPABASE_URL") ?? ""}/functions/v1/paiement-virement`;

/* Moyens proposés au client. Ceux qui ne sont pas activés dans Stripe sont
   retirés automatiquement : il suffit de les activer dans le tableau de bord. */
const MOYENS = ["card", "sepa_debit", "customer_balance", "paypal", "klarna"];

function cors(origine: string | null): Record<string, string> {
  const ok = origine && (ORIGINES.includes(origine) || /^https:\/\/[a-z0-9-]+\.vyrawatch\.workers\.dev$/.test(origine));
  return {
    "Access-Control-Allow-Origin": ok ? origine! : ORIGINES[0],
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

/** Appel à l'API Stripe, corps encodé comme Stripe l'attend (a[b][c]=v). */
async function stripe(methode: string, chemin: string, params: Record<string, unknown> = {}, cleIdem?: string) {
  const corps = new URLSearchParams();
  const aplatir = (v: unknown, cle: string) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x, i) => aplatir(x, `${cle}[${i}]`));
    else if (typeof v === "object") Object.entries(v as Record<string, unknown>).forEach(([k, x]) => aplatir(x, `${cle}[${k}]`));
    else corps.append(cle, String(v));
  };
  Object.entries(params).forEach(([k, v]) => aplatir(v, k));
  const get = methode === "GET";
  const r = await fetch(`https://api.stripe.com/v1/${chemin}${get && [...corps].length ? "?" + corps : ""}`, {
    method: methode,
    headers: {
      Authorization: `Bearer ${CLE}`,
      ...(get ? {} : { "Content-Type": "application/x-www-form-urlencoded" }),
      ...(cleIdem ? { "Idempotency-Key": cleIdem } : {}),
    },
    body: get ? undefined : corps,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message ?? `Stripe a refusé la demande (${r.status}).`);
  return j;
}

const redirige = (url: string) => new Response(null, { status: 303, headers: { Location: url } });
const retour = (etat: string) => redirige(`${SITE}/?paiement=${etat}`);

/** Ouvre la page Stripe du lien : reprend la page encore ouverte, sinon en crée une. */
async function ouvrir(jeton: string): Promise<Response> {
  if (!CLE || !/^[0-9a-f-]{36}$/.test(jeton)) return retour("introuvable");
  const base = db();
  const { data: f } = await base.from("fiches").select("id, entreprise, email, donnees")
    .eq("donnees->paiement_lien->>jeton", jeton).maybeSingle();
  if (!f) return retour("introuvable");
  const d = (f.donnees ?? {}) as Record<string, any>;
  const l = d.paiement_lien as Record<string, any>;
  if (l.paye_le) return retour("deja");

  if (l.session) {
    try {
      const s = await stripe("GET", `checkout/sessions/${l.session}`);
      if (s.status === "open" && s.url) return redirige(s.url);
      if (s.status === "complete") return retour("en-cours");
    } catch { /* page disparue : on en crée une autre */ }
  }

  let client = String(d.stripe_client ?? "");
  if (!client) {
    const c = await stripe("POST", "customers", {
      name: String(f.entreprise ?? "").slice(0, 200) || "Client Norya",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email ?? "")) ? f.email : undefined,
      metadata: { fiche_id: f.id },
    }, `client-${f.id}`);
    client = c.id;
  }

  const meta = { fiche_id: f.id, jeton, devis: String(d.devis?.numero ?? ""), libelle: String(l.libelle ?? "") };
  let moyens = [...MOYENS], s: any = null, derniere = "";
  for (let essai = 0; essai < MOYENS.length && !s; essai++) {
    try {
      s = await stripe("POST", "checkout/sessions", {
        mode: "payment",
        customer: client,
        payment_method_types: moyens,
        payment_method_options: moyens.includes("customer_balance")
          ? { customer_balance: { funding_type: "bank_transfer", bank_transfer: { type: "eu_bank_transfer", eu_bank_transfer: { country: "FR" } } } }
          : undefined,
        line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: Math.round(Number(l.montant) * 100),
          product_data: { name: `${l.libelle || "Paiement"} · Programme Norya`, description: [meta.devis && `Devis ${meta.devis}`, f.entreprise].filter(Boolean).join(" · ") || undefined } } }],
        payment_intent_data: { metadata: meta, description: `${l.libelle || "Paiement"} · ${f.entreprise ?? ""}`.slice(0, 300) },
        metadata: meta,
        locale: "fr",
        success_url: `${SITE}/?paiement=merci`,
        cancel_url: `${SITE}/?paiement=annule`,
      });
    } catch (e) {
      derniere = (e as Error).message;
      const refuse = moyens.find(m => derniere.includes(m));
      if (!refuse || moyens.length === 1) break;
      moyens = moyens.filter(m => m !== refuse);
    }
  }
  if (!s) { console.error("Checkout :", derniere); return retour("indisponible"); }

  await base.from("fiches").update({
    donnees: { ...d, stripe_client: client, paiement_lien: { ...l, session: s.id, moyens } },
  }).eq("id", f.id);
  return redirige(s.url);
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  const rep = (corps: unknown, statut = 200) =>
    new Response(JSON.stringify(corps), { status: statut, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });

  if (req.method === "GET") {
    try { return await ouvrir(new URL(req.url).searchParams.get("t") ?? ""); }
    catch (e) { console.error(e); return retour("indisponible"); }
  }
  if (req.method !== "POST") return rep({ error: "Méthode non autorisée." }, 405);

  const base = db();
  const jetonAuth = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await base.auth.getUser(jetonAuth);
  if (!u?.user) return rep({ error: "Connexion requise." }, 401);
  const { data: moi } = await base.from("profiles").select("role, is_active").eq("id", u.user.id).single();
  if (!moi?.is_active) return rep({ error: "Compte inactif." }, 403);
  const admin = moi.role === "admin";

  let corps: Record<string, unknown>;
  try { corps = await req.json(); } catch { return rep({ error: "Requête illisible." }, 400); }

  if (corps.action === "etat") {
    if (!admin) return rep({ error: "Réservé à l'administrateur." }, 403);
    if (!CLE) return rep({ configure: false });
    try {
      const compte = await stripe("GET", "account");
      return rep({ configure: true, mode: CLE.includes("_live_") ? "live" : "test", nom: compte?.settings?.dashboard?.display_name ?? "" });
    } catch (e) {
      return rep({ configure: true, erreur: (e as Error).message });
    }
  }

  if (corps.action !== "lien") return rep({ error: "Action inconnue." }, 400);
  if (!CLE) return rep({ error: "Stripe n'est pas encore branché : la clé secrète manque dans Supabase." }, 503);

  const ficheId = String(corps.fiche_id ?? "");
  const montant = Math.round(Number(corps.montant) * 100) / 100;
  const libelle = String(corps.libelle ?? "").slice(0, 80);
  if (!(montant >= 10 && montant <= 50000)) return rep({ error: "Montant invalide (entre 10 € et 50 000 €)." }, 400);

  const { data: f } = await base.from("fiches").select("id, responsable_id, intervenants, donnees").eq("id", ficheId).maybeSingle();
  if (!f) return rep({ error: "Fiche introuvable." }, 404);
  const sienne = f.responsable_id === u.user.id || (f.intervenants ?? []).includes(u.user.id);
  if (!admin && !sienne) return rep({ error: "Cette fiche ne vous est pas attribuée." }, 403);

  const d = (f.donnees ?? {}) as Record<string, any>;
  const l = d.paiement_lien as Record<string, any> | undefined;
  /* Même montant, même étape, pas encore payé : le lien existant reste valable. */
  if (l?.jeton && !l.paye_le && l.montant === montant && l.libelle === libelle) {
    return rep({ url: `${LIEN}?t=${l.jeton}`, montant, libelle });
  }
  /* Une page Stripe encore ouverte pour l'ancien montant est fermée. */
  if (l?.session && !l.paye_le) {
    try { await stripe("POST", `checkout/sessions/${l.session}/expire`); } catch { /* déjà close */ }
  }
  const jeton = crypto.randomUUID();
  await base.from("fiches").update({
    donnees: { ...d, paiement_lien: { jeton, montant, libelle, cree_le: new Date().toISOString(), cree_par: u.user.id } },
  }).eq("id", f.id);
  return rep({ url: `${LIEN}?t=${jeton}`, montant, libelle });
});
