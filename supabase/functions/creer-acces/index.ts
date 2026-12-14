/**
 * Création d'un accès par l'administrateur : agence partenaire ou setter
 * rattaché à une agence. Une agence partenaire peut aussi créer le compte
 * de ses propres setters (jamais une agence, jamais pour une autre agence). Le compte est créé déjà confirmé, avec le mot de
 * passe provisoire que l'administrateur transmet ; la personne le change
 * ensuite par « Mot de passe oublié ».
 *
 * Seul un administrateur ou une agence partenaire connectés peuvent l'appeler : le jeton de l'appelant est
 * vérifié, puis son rôle relu en base.
 */
import { createClient } from "jsr:@supabase/supabase-js@2";

/** Client service_role : contourne la RLS, jamais exposé au navigateur. */
const db = () => createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } });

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

Deno.serve(async (req) => {
  const h = cors(req.headers.get("origin"));
  const rep = (corps: unknown, statut = 200) =>
    new Response(JSON.stringify(corps), { status: statut, headers: { ...h, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return rep({ error: "Méthode non autorisée." }, 405);

  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = db();
  const { data: u } = await admin.auth.getUser(jeton);
  if (!u?.user) return rep({ error: "Connexion requise." }, 401);
  const { data: moi } = await admin.from("profiles").select("role, is_active").eq("id", u.user.id).single();
  const estAgence = moi?.role === "partenaire";
  if (!(moi?.role === "admin" || estAgence) || !moi.is_active) return rep({ error: "Réservé à l'administrateur." }, 403);

  let corps: Record<string, unknown>;
  try { corps = await req.json(); } catch { return rep({ error: "Requête illisible." }, 400); }
  const email = String(corps.email ?? "").trim().toLowerCase();
  const mdp = String(corps.password ?? "");
  const nom = String(corps.full_name ?? "").trim().slice(0, 120);
  /* Une agence ne crée que des setters, rattachés à elle-même. */
  const role = !estAgence && corps.role === "partenaire" ? "partenaire" : "commercial";
  const agence = estAgence ? u.user.id : role === "commercial" ? String(corps.agence_id ?? "") : "";
  const taux = Math.round(Number(corps.taux_setters ?? 20));

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return rep({ error: "Adresse e-mail invalide." }, 400);
  if (mdp.length < 8) return rep({ error: "Le mot de passe provisoire doit faire 8 caractères au moins." }, 400);
  if (!nom) return rep({ error: "Nom requis." }, 400);
  if (role === "partenaire" && !(taux >= 0 && taux <= 100)) return rep({ error: "Taux entre 0 et 100 %." }, 400);
  if (role === "commercial") {
    const { data: ag } = await admin.from("profiles").select("id").eq("id", agence).eq("role", "partenaire").maybeSingle();
    if (!ag) return rep({ error: "Agence introuvable." }, 400);
  }

  const { data: cree, error } = await admin.auth.admin.createUser({
    email, password: mdp, email_confirm: true, user_metadata: { full_name: nom },
  });
  if (error || !cree?.user) {
    const deja = /already|registered|exists/i.test(error?.message ?? "");
    return rep({ error: deja ? "Un compte existe déjà avec cette adresse." : "Création impossible : " + (error?.message ?? "") }, 400);
  }

  const profil: Record<string, unknown> = { full_name: nom, role, is_active: true };
  if (role === "partenaire") Object.assign(profil, { taux_setters: taux });
  else Object.assign(profil, { agence_id: agence, mission: "setter" });
  const { error: e2 } = await admin.from("profiles").upsert({ id: cree.user.id, email, ...profil });
  if (e2) {
    await admin.auth.admin.deleteUser(cree.user.id);
    return rep({ error: "Profil non enregistré : " + e2.message }, 500);
  }
  return rep({ id: cree.user.id });
});
