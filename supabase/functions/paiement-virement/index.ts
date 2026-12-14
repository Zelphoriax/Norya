/**
 * Virement par Stripe pour un devis.
 *
 * Stripe donne à chaque entreprise cliente un IBAN qui lui est propre. Le
 * virement qui y arrive est rapproché tout seul du paiement en attente, et le
 * webhook stripe-virement-webhook passe alors la fiche en « Paiement reçu ».
 *
 * Actions (corps JSON) :
 *  - { action: "etat" } : administrateur, dit si la clé Stripe est en place
 *    et si elle est en mode test ou live.
 *  - { action: "creer", fiche_id, montant, libelle } : administrateur ou
 *    commercial responsable de la fiche. Crée (ou reprend) le paiement en
 *    attente et renvoie l'IBAN, le BIC, le titulaire et la référence.
 *
 * La clé secrète ne quitte jamais le serveur : elle est lue dans le secret
 * STRIPE_SECRET_KEY de Supabase.
 */
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = () => createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } });
const CLE = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const ORIGINES = [Deno.env.get("NORYA_URL") ?? "https://noryalead.com", "https://noryalead.com"];

function cors(origine: string | null): Record<string, string> {
  const ok = origine && (ORIGINES.includes(origine) || /^https:\/\/[a-z0-9-]+\.vyrawatch\.workers\.dev$/.test(origine));
  return {
    "Access-Control-Allow-Origin": ok ? origine! : ORIGINES[0],
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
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

/** Coordonnées de virement lues sur un PaymentIntent en attente. */
function coordonnees(pi: Record<string, any>) {
  const ins = pi?.next_action?.display_bank_transfer_instructions;
  if (!ins) return null;
  const adr = (ins.financial_addresses ?? []).find((a: any) => a.iban) ?? {};
  return {
    pi: pi.id,
    statut: pi.status,
    montant: pi.amount / 100,
    reste: (ins.amount_remaining ?? pi.amount) / 100,
    iban: adr.iban?.iban ?? "",
    bic: adr.iban?.bic ?? "",
    titulaire: adr.iban?.account_holder_name ?? "",
    pays: adr.iban?.country ?? "",
    reference: ins.reference ?? "",
    url: ins.hosted_instructions_url ?? "",
  };
}

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  const rep = (corps: unknown, statut = 200) =>
    new Response(JSON.stringify(corps), { status: statut, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return rep({ error: "Méthode non autorisée." }, 405);

  const base = db();
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: u } = await base.auth.getUser(jeton);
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

  if (corps.action !== "creer") return rep({ error: "Action inconnue." }, 400);
  if (!CLE) return rep({ error: "Stripe n'est pas encore branché : la clé secrète manque dans Supabase." }, 503);

  const ficheId = String(corps.fiche_id ?? "");
  const montant = Math.round(Number(corps.montant) * 100);
  const libelle = String(corps.libelle ?? "").slice(0, 120);
  if (!(montant >= 1000 && montant <= 5000000)) return rep({ error: "Montant invalide (entre 10 € et 50 000 €)." }, 400);

  const { data: f } = await base.from("fiches").select("id, entreprise, email, responsable_id, intervenants, etape, donnees").eq("id", ficheId).maybeSingle();
  if (!f) return rep({ error: "Fiche introuvable." }, 404);
  const sienne = f.responsable_id === u.user.id || (f.intervenants ?? []).includes(u.user.id);
  if (!admin && !sienne) return rep({ error: "Cette fiche ne vous est pas attribuée." }, 403);

  const d = (f.donnees ?? {}) as Record<string, any>;
  const numero = String(d.devis?.numero ?? "");
  try {
    /* Un paiement déjà en attente pour ce même montant est simplement repris. */
    const ancien = d.virement as Record<string, any> | undefined;
    if (ancien?.pi) {
      const pi = await stripe("GET", `payment_intents/${ancien.pi}`);
      if (pi.status === "requires_action" && pi.amount === montant) {
        const c = coordonnees(pi);
        if (c) return rep(c);
      }
      if (pi.status === "requires_action" && pi.amount !== montant) {
        const reste = pi.next_action?.display_bank_transfer_instructions?.amount_remaining ?? pi.amount;
        if (reste !== pi.amount) return rep({ error: "Un virement partiel est déjà arrivé sur le paiement en cours : contactez Aksel pour changer le montant." }, 409);
        await stripe("POST", `payment_intents/${ancien.pi}/cancel`);
      }
    }

    /* Le client Stripe de l'entreprise : c'est lui qui porte l'IBAN dédié. */
    let client = String(d.stripe_client ?? "");
    if (!client) {
      const c = await stripe("POST", "customers", {
        name: String(f.entreprise ?? "").slice(0, 200) || "Client Norya",
        email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email ?? "")) ? f.email : undefined,
        metadata: { fiche_id: f.id },
      }, `client-${f.id}`);
      client = c.id;
    }

    const pi = await stripe("POST", "payment_intents", {
      amount: montant,
      currency: "eur",
      customer: client,
      payment_method_types: ["customer_balance"],
      payment_method_data: { type: "customer_balance" },
      payment_method_options: { customer_balance: { funding_type: "bank_transfer", bank_transfer: { type: "eu_bank_transfer", eu_bank_transfer: { country: "FR" } } } },
      confirm: true,
      description: [libelle || "Programme Norya", numero && `devis ${numero}`, f.entreprise].filter(Boolean).join(" · ").slice(0, 300),
      metadata: { fiche_id: f.id, devis: numero, libelle, cree_par: u.user.id },
    });
    const c = coordonnees(pi);
    if (!c) return rep({ error: "Stripe n'a pas renvoyé de coordonnées de virement. Vérifiez que les virements bancaires sont activés dans Stripe (Paramètres, Moyens de paiement)." }, 502);

    await base.from("fiches").update({
      donnees: { ...d, stripe_client: client, virement: { ...c, libelle, cree_le: new Date().toISOString() } },
    }).eq("id", f.id);
    return rep(c);
  } catch (e) {
    return rep({ error: (e as Error).message }, 502);
  }
});
