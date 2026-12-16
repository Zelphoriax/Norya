import { createClient } from "jsr:@supabase/supabase-js@2";

/**
 * SMS envoyés à l'artisan pour son rendez-vous, par Brevo (secret BREVO_API_KEY).
 * Appelée par la base avec { id, type } :
 *  - confirmation : à la prise du RDV (déclencheur sur rdv, relance par pg_cron) ;
 *  - veille : rappel la veille à 18 h ; heure : rappel 1 h avant (pg_cron).
 * Chaque type part une seule fois : sms_confirme_le, sms_veille_le, sms_heure_le.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JSON_H = { "Content-Type": "application/json" };
const rep = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: JSON_H });

/* Numéro au format international sans « + » (ex. 33612345678), ou null. */
function numeroInternational(brut: string | null): string | null {
  if (!brut) return null;
  const t = brut.trim();
  let d = t.replace(/\D/g, "");
  if (t.startsWith("+")) return d.length >= 10 ? d : null;
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.length === 10 && d.startsWith("0")) d = "33" + d.slice(1);
  else if (d.length === 9) d = "33" + d;
  return d.length >= 10 && d.length <= 15 ? d : null;
}

/* « mardi 17/12 à 14h30 », heure de Paris. Que des caractères SMS simples. */
function quand(iso: string): string {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(iso));
  const v = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${v("weekday")} ${v("day")}/${v("month")} à ${v("hour")}h${v("minute")}`;
}

async function envoyerBrevo(cle: string, numero: string, texte: string, tag: string) {
  const corps = JSON.stringify({ sender: "Norya", recipient: numero, content: texte, type: "transactional", tag: "rdv-" + tag });
  const r = await fetch("https://api.brevo.com/v3/transactionalSMS/sms", {
    method: "POST", headers: { "api-key": cle, "Content-Type": "application/json", accept: "application/json" }, body: corps,
  });
  const txt = await r.text();
  return { ok: r.ok, status: r.status, txt: txt.slice(0, 300) };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return rep({ erreur: "methode" }, 405);
  let id = "", type = "confirmation";
  try { const b = await req.json(); id = String(b?.id ?? ""); type = String(b?.type ?? "confirmation"); } catch { /* corps invalide */ }
  if (!UUID.test(id)) return rep({ erreur: "id" }, 400);
  const colonne = ({ confirmation: "sms_confirme_le", veille: "sms_veille_le", heure: "sms_heure_le" } as Record<string, string>)[type];
  if (!colonne) return rep({ erreur: "type" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } });
  const { data: r } = await sb.from("rdv")
    .select("id, debut, statut, telephone, fiche_id, sms_confirme_le, sms_veille_le, sms_heure_le, sms_essais").eq("id", id).maybeSingle();
  if (!r) return rep({ erreur: "introuvable" }, 404);
  if ((r as Record<string, unknown>)[colonne]) return rep({ deja: true });
  if (!["a_attribuer", "attribue"].includes(r.statut) || new Date(r.debut).getTime() <= Date.now()) return rep({ ignore: "rdv passé ou annulé" });
  if (type === "confirmation" && (r.sms_essais ?? 0) >= 3) return rep({ ignore: "trop d'essais" });

  let tel = r.telephone as string | null;
  if (!numeroInternational(tel) && r.fiche_id) {
    const { data: f } = await sb.from("fiches").select("telephone").eq("id", r.fiche_id).maybeSingle();
    tel = f?.telephone ?? tel;
  }
  const numero = numeroInternational(tel);
  if (!numero) {
    await sb.from("rdv").update({ sms_essais: 3, sms_erreur: "Numéro de téléphone absent ou invalide" }).eq("id", id);
    return rep({ ignore: "numero" });
  }

  const cle = Deno.env.get("BREVO_API_KEY");
  if (!cle) {
    await sb.from("rdv").update({ sms_erreur: "SMS non configuré (clé Brevo absente)" }).eq("id", id);
    return rep({ ignore: "brevo absent" });
  }

  const q = quand(r.debut), au = tel?.trim();
  const texte = type === "veille"
    ? `Norya : rappel, votre rendez-vous est demain, ${q}. Un conseiller vous appellera au ${au}.`
    : type === "heure"
    ? `Norya : votre rendez-vous est dans 1 heure, ${q.slice(q.indexOf("à "))}. Un conseiller vous appellera au ${au}.`
    : `Norya : votre rendez-vous est confirmé le ${q}. Un conseiller vous appellera à cette heure-là au ${au}.`;
  const envoi = await envoyerBrevo(cle, numero, texte, type);
  if (envoi.ok) {
    await sb.from("rdv").update({ [colonne]: new Date().toISOString(), sms_erreur: null }).eq("id", id);
    return rep({ envoye: true });
  }
  const maj: Record<string, unknown> = { sms_erreur: `Brevo ${envoi.status} (${type}) : ${envoi.txt}` };
  if (type === "confirmation") maj.sms_essais = (r.sms_essais ?? 0) + 1;
  await sb.from("rdv").update(maj).eq("id", id);
  return rep({ erreur: "brevo", status: envoi.status }, 502);
});
